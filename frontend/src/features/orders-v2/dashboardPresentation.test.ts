import { describe, expect, it } from 'vitest'
import type { OrdersV2ListItem } from './ordersV2Api'
import { enrichAndSortDashboardRows } from './dashboardPresentation'

function makeRow(
  overrides: Partial<OrdersV2ListItem> & Pick<OrdersV2ListItem, 'orderId' | 'orderNumber' | 'executionDate'>,
): OrdersV2ListItem {
  return {
    orderId: overrides.orderId,
    orderNumber: overrides.orderNumber,
    createdAt: overrides.createdAt ?? '2026-02-19T10:00:00.000Z',
    executionDate: overrides.executionDate,
    formStage: overrides.formStage ?? 'ZbieranieInformacji',
    businessStatus: overrides.businessStatus ?? 'DoUzupelnienia',
    requiresAction: overrides.requiresAction ?? true,
    missingFieldsCount: overrides.missingFieldsCount ?? 0,
    exceptionMode: overrides.exceptionMode ?? false,
    awaitingExceptionDecision: overrides.awaitingExceptionDecision ?? false,
    specialistDataComplete: overrides.specialistDataComplete ?? false,
    coordinatorDataComplete: overrides.coordinatorDataComplete ?? false,
    coordinatorStage2State: overrides.coordinatorStage2State,
    estimatedAmount: overrides.estimatedAmount ?? '',
    modernizationProtocolApproved: overrides.modernizationProtocolApproved,
    subcontractorAssigned: overrides.subcontractorAssigned ?? false,
    crewStatus: overrides.crewStatus ?? null,
  }
}

describe('enrichAndSortDashboardRows', () => {
  it('dla koordynatora sortuje rekordy wedlug operacyjnego priorytetu, a nie createdAt', () => {
    const rows = [
      makeRow({
        orderId: 'order-awaiting-modernization-protocol',
        orderNumber: 'ZLV2-003',
        createdAt: '2026-02-21T09:00:00.000Z',
        executionDate: '2026-03-08',
        businessStatus: 'WRealizacji',
        formStage: 'WRealizacji',
        modernizationProtocolApproved: false,
      }),
      makeRow({
        orderId: 'order-exception',
        orderNumber: 'ZLV2-001',
        createdAt: '2026-02-19T09:00:00.000Z',
        executionDate: '2026-02-22',
        exceptionMode: true,
        awaitingExceptionDecision: true,
      }),
      makeRow({
        orderId: 'order-waiting-specialist',
        orderNumber: 'ZLV2-002',
        createdAt: '2026-02-22T09:00:00.000Z',
        executionDate: '2026-03-01',
        specialistDataComplete: false,
        estimatedAmount: '',
      }),
    ]

    const result = enrichAndSortDashboardRows(rows, 'Koordynator')
    expect(result.map((row) => row.orderId)).toEqual([
      'order-exception',
      'order-waiting-specialist',
      'order-awaiting-modernization-protocol',
    ])
  })

  it('mapuje nastepna akcje per rola i stan', () => {
    const specialistRows = enrichAndSortDashboardRows(
      [
        makeRow({
          orderId: 'order-specialist',
          orderNumber: 'ZLV2-010',
          executionDate: '2026-03-01',
          businessStatus: 'DoUzupelnienia',
        }),
      ],
      'Specjalista',
    )
    expect(specialistRows[0]?.nextActionLabel).toBe('Uzupelnij etap')

    const coordinatorRows = enrichAndSortDashboardRows(
      [
        makeRow({
          orderId: 'order-coordinator',
          orderNumber: 'ZLV2-020',
          executionDate: '2026-02-22',
          exceptionMode: true,
          awaitingExceptionDecision: true,
        }),
      ],
      'Koordynator',
    )
    expect(coordinatorRows[0]?.nextActionLabel).toBe('Podejmij decyzje')
    expect(coordinatorRows[0]?.primaryStatusLabel).toBe('Wyjatek do decyzji')
    expect(coordinatorRows[0]?.blockerLabel).toBe('Czeka na decyzje koordynatora')

    const coordinatorInvoiceRows = enrichAndSortDashboardRows(
      [
        makeRow({
          orderId: 'order-coordinator-invoice',
          orderNumber: 'ZLV2-021',
          executionDate: '2026-02-24',
          businessStatus: 'WystawianieFaktury',
          formStage: 'WystawianieFaktury',
          modernizationProtocolApproved: true,
        }),
      ],
      'Koordynator',
    )
    expect(coordinatorInvoiceRows[0]?.nextActionLabel).toBe('Wystaw fakture')
    expect(coordinatorInvoiceRows[0]?.primaryStatusLabel).toBe('Gotowe do faktury')
    expect(coordinatorInvoiceRows[0]?.blockerLabel).toBe('Faktura czeka na wystawienie')

    const subcontractorRows = enrichAndSortDashboardRows(
      [
        makeRow({
          orderId: 'order-subcontractor',
          orderNumber: 'ZLV2-030',
          executionDate: '2026-03-11',
          businessStatus: 'DoUzupelnienia',
          subcontractorAssigned: true,
        }),
      ],
      'Podwykonawca',
    )
    expect(subcontractorRows[0]?.nextActionLabel).toBe('Uzupelnij obsade')
  })

  it('dla koordynatora buduje operacyjny status, blocker i podsumowanie ekipy', () => {
    const coordinatorRows = enrichAndSortDashboardRows(
      [
        makeRow({
          orderId: 'order-own-crew',
          orderNumber: 'ZLV2-040',
          executionDate: '2026-03-12',
          specialistDataComplete: true,
          coordinatorStage2State: 'AwaitingEstimateAndCrew',
          estimatedAmount: '1200',
          subcontractorAssigned: false,
          crewStatus: 'Pending',
        }),
        makeRow({
          orderId: 'order-subcontractor',
          orderNumber: 'ZLV2-041',
          executionDate: '2026-03-13',
          specialistDataComplete: true,
          coordinatorStage2State: 'AwaitingSubcontractorCrew',
          estimatedAmount: '2200',
          subcontractorAssigned: true,
          crewStatus: 'Pending',
        }),
        makeRow({
          orderId: 'order-ready',
          orderNumber: 'ZLV2-042',
          executionDate: '2026-03-14',
          businessStatus: 'Gotowe72h',
          specialistDataComplete: true,
          coordinatorStage2State: 'ReadyForExecution',
          estimatedAmount: '3200',
          subcontractorAssigned: true,
          crewStatus: 'Completed',
        }),
      ],
      'Koordynator',
    )

    expect(coordinatorRows.find((row) => row.orderId === 'order-own-crew')).toMatchObject({
      primaryStatusLabel: 'Do wyceny i ekipy',
      blockerLabel: 'Brak kompletnej obsady',
      crewSummaryLabel: 'Wlasna ekipa - do obsadzenia',
      nextActionLabel: 'Obsadz ekipe',
    })

    expect(coordinatorRows.find((row) => row.orderId === 'order-subcontractor')).toMatchObject({
      primaryStatusLabel: 'Oczekuje na obsade podwykonawcy',
      blockerLabel: 'Podwykonawca nie domknal ekipy',
      crewSummaryLabel: 'Podwykonawca - obsada w toku',
      nextActionLabel: 'Czekaj na podwykonawce',
    })

    expect(coordinatorRows.find((row) => row.orderId === 'order-ready')).toMatchObject({
      primaryStatusLabel: 'Gotowe do realizacji',
      blockerLabel: 'Brak blockerow',
      crewSummaryLabel: 'Podwykonawca - ekipa gotowa',
      nextActionLabel: 'Start realizacji',
    })
  })

  it('dla koordynatora rozroznia brakujaca liste obiektow do magazynu klienta od wyceny', () => {
    const coordinatorRows = enrichAndSortDashboardRows(
      [
        makeRow({
          orderId: 'order-warehouse',
          orderNumber: 'ZLV2-043',
          executionDate: '2026-03-15',
          specialistDataComplete: true,
          coordinatorStage2State: 'AwaitingWarehouseObjects',
          estimatedAmount: '',
          subcontractorAssigned: false,
          crewStatus: null,
        }),
      ],
      'Koordynator',
    )

    expect(coordinatorRows[0]).toMatchObject({
      statusLabel: 'Oczekiwanie: uzupelnij obiekty do magazynu klienta',
      primaryStatusLabel: 'Czeka na obiekty do magazynu klienta',
      blockerLabel: 'Brak listy obiektow do wysylki',
      nextActionLabel: 'Uzupelnij obiekty',
    })
  })

  it('mapuje status oczekiwania dla specjalisty i koordynatora', () => {
    const specialistMissing = enrichAndSortDashboardRows(
      [
        makeRow({
          orderId: 'order-spec-1',
          orderNumber: 'ZLV2-100',
          executionDate: '2026-03-01',
          specialistDataComplete: false,
        }),
      ],
      'Specjalista',
    )
    expect(specialistMissing[0]?.statusLabel).toBe('Oczekiwanie: uzupelnij dane')

    const specialistWaitingCoordinator = enrichAndSortDashboardRows(
      [
        makeRow({
          orderId: 'order-spec-2',
          orderNumber: 'ZLV2-101',
          executionDate: '2026-03-01',
          specialistDataComplete: true,
          estimatedAmount: '',
        }),
      ],
      'Specjalista',
    )
    expect(specialistWaitingCoordinator[0]?.statusLabel).toBe('Oczekiwanie na Koordynatora')

    const coordinatorReady = enrichAndSortDashboardRows(
      [
        makeRow({
          orderId: 'order-coord-1',
          orderNumber: 'ZLV2-102',
          executionDate: '2026-03-01',
          businessStatus: 'Gotowe72h',
          coordinatorStage2State: 'ReadyForExecution',
          estimatedAmount: '1200',
        }),
      ],
      'Koordynator',
    )
    expect(coordinatorReady[0]?.statusLabel).toBe('Gotowe: rozpocznij realizacje')

    const specialistPenalty = enrichAndSortDashboardRows(
      [
        makeRow({
          orderId: 'order-spec-penalty',
          orderNumber: 'ZLV2-103',
          executionDate: '2026-03-01',
          businessStatus: 'Kara72h',
          specialistDataComplete: false,
          estimatedAmount: '',
        }),
      ],
      'Specjalista',
    )
    expect(specialistPenalty[0]?.statusLabel).toBe('Kara72h')
  })

  it('dla koordynatora pokazuje domkniecie dokumentacji prac przed zakonczeniem realizacji', () => {
    const coordinatorAwaitingSeal = enrichAndSortDashboardRows(
      [
        makeRow({
          orderId: 'order-coord-modernization-protocol',
          orderNumber: 'ZLV2-104',
          executionDate: '2026-03-01',
          formStage: 'WRealizacji',
          businessStatus: 'WRealizacji',
          workDocumentationReadyForSealing: false,
          sealedWorkDocumentationCreated: false,
        } as OrdersV2ListItem),
      ],
      'Koordynator',
    )

    expect(coordinatorAwaitingSeal[0]?.statusLabel).toBe('Do domkniecia dokumentacji prac')
    expect(coordinatorAwaitingSeal[0]?.primaryStatusLabel).toBe('Do domkniecia dokumentacji prac')
    expect(coordinatorAwaitingSeal[0]?.nextActionLabel).toBe('Domknij dokumentacje prac')
    expect(coordinatorAwaitingSeal[0]?.blockerLabel).toBe('Brakuje aktualnego i zatwierdzonego PDF')
  })

  it('dla koordynatora pokazuje oczekiwanie na zatwierdzony protokol modernizacji przed faktura', () => {
    const coordinatorAwaitingModernizationProtocol = enrichAndSortDashboardRows(
      [
        makeRow({
          orderId: 'order-coord-awaiting-modernization-protocol',
          orderNumber: 'ZLV2-105',
          executionDate: '2026-03-02',
          formStage: 'WystawianieFaktury',
          businessStatus: 'WystawianieFaktury',
          modernizationProtocolApproved: false,
          workDocumentationReadyForSealing: false,
          sealedWorkDocumentationCreated: true,
        } as OrdersV2ListItem),
      ],
      'Koordynator',
    )

    expect(coordinatorAwaitingModernizationProtocol[0]?.statusLabel).toBe('Czeka na zatwierdzony protokol modernizacji')
    expect(coordinatorAwaitingModernizationProtocol[0]?.primaryStatusLabel).toBe('Czeka na zatwierdzony protokol modernizacji')
    expect(coordinatorAwaitingModernizationProtocol[0]?.nextActionLabel).toBe('Zatwierdz protokol modernizacji')
    expect(coordinatorAwaitingModernizationProtocol[0]?.blockerLabel).toBe('Brak zatwierdzonego protokolu modernizacji')
  })

  it('dla pozycji po SLA pokazuje staly label bez odliczania dni', () => {
    const rows = enrichAndSortDashboardRows(
      [
        makeRow({
          orderId: 'order-overdue',
          orderNumber: 'ZLV2-050',
          executionDate: '2026-02-10',
          businessStatus: 'DoUzupelnienia',
        }),
      ],
      'Specjalista',
      new Date('2026-02-17T00:00:00'),
    )

    expect(rows[0]?.slaLabel).toBe('Po SLA')
  })

  it('ustawia status obsady dla dashboardow wykonawczych', () => {
    const assigned = makeRow({
      orderId: 'order-assigned',
      orderNumber: 'ZLV2-040',
      executionDate: '2026-03-12',
      subcontractorAssigned: true,
    })
    const completed = makeRow({
      orderId: 'order-completed',
      orderNumber: 'ZLV2-042',
      executionDate: '2026-03-13',
      subcontractorAssigned: true,
      requiresAction: false,
    })
    const notAssigned = makeRow({
      orderId: 'order-not-assigned',
      orderNumber: 'ZLV2-041',
      executionDate: '2026-03-15',
      subcontractorAssigned: false,
    })

    const coordinatorRows = enrichAndSortDashboardRows([assigned, completed, notAssigned], 'Koordynator')
    expect(coordinatorRows.find((row) => row.orderId === 'order-assigned')?.crewStatusLabel).toBe('')
    expect(coordinatorRows.find((row) => row.orderId === 'order-completed')?.crewStatusLabel).toBe('')
    expect(coordinatorRows.find((row) => row.orderId === 'order-not-assigned')?.crewStatusLabel).toBe('')

    const subcontractorRows = enrichAndSortDashboardRows([assigned, completed, notAssigned], 'Podwykonawca')
    expect(subcontractorRows.find((row) => row.orderId === 'order-assigned')?.crewStatusLabel).toBe('Niekompletna')
    expect(subcontractorRows.find((row) => row.orderId === 'order-completed')?.crewStatusLabel).toBe('Kompletna')
    expect(subcontractorRows.find((row) => row.orderId === 'order-not-assigned')?.crewStatusLabel).toBe('Brak')
  })
})
