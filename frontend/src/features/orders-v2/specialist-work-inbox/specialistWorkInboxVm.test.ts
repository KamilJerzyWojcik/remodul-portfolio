import { describe, expect, it } from 'vitest'
import type { OrdersV2ListItem } from '../ordersV2Api'
import { buildSpecialistWorkInboxRows, filterSpecialistWorkInboxRows } from './specialistWorkInboxVm'

function makeRow(overrides: Partial<OrdersV2ListItem> & Pick<OrdersV2ListItem, 'orderId' | 'businessStatus'>): OrdersV2ListItem {
  return {
    orderId: overrides.orderId,
    orderNumber: overrides.orderNumber ?? `ZLV2-${overrides.orderId}`,
    createdAt: overrides.createdAt ?? '2026-02-20T10:00:00.000Z',
    executionDate: overrides.executionDate ?? '2026-03-20',
    location: overrides.location ?? 'Warszawa, ul. Testowa 1',
    formStage: overrides.formStage ?? 'ZbieranieInformacji',
    businessStatus: overrides.businessStatus,
    requiresAction: overrides.requiresAction ?? false,
    missingFieldsCount: overrides.missingFieldsCount ?? 0,
    exceptionMode: overrides.exceptionMode ?? false,
    awaitingExceptionDecision: overrides.awaitingExceptionDecision ?? false,
    specialistDataComplete: overrides.specialistDataComplete ?? true,
    coordinatorDataComplete: overrides.coordinatorDataComplete ?? true,
    coordinatorStage2State: overrides.coordinatorStage2State,
    estimatedAmount: overrides.estimatedAmount ?? '1200',
    modernizationProtocolApproved: overrides.modernizationProtocolApproved,
    subcontractorAssigned: overrides.subcontractorAssigned ?? false,
    crewStatus: overrides.crewStatus ?? null,
    foremanWorkflowStatus: overrides.foremanWorkflowStatus,
    workDocumentationReadyForSealing: overrides.workDocumentationReadyForSealing,
    sealedWorkDocumentationCreated: overrides.sealedWorkDocumentationCreated,
    partnerContact: overrides.partnerContact,
    foremanContact: overrides.foremanContact,
    warehousemanContact: overrides.warehousemanContact,
    warehouseTransportRequired: overrides.warehouseTransportRequired,
    createdBySpecialist: overrides.createdBySpecialist,
  }
}

describe('specialistWorkInboxVm', () => {
  it('mapuje kanoniczne statusy na proste stany pracy specjalisty', () => {
    const rows = buildSpecialistWorkInboxRows([
      makeRow({ orderId: 'draft', businessStatus: 'Draft', formStage: 'Inicjalizacja', specialistDataComplete: false }),
      makeRow({ orderId: 'missing', businessStatus: 'DoUzupelnienia', specialistDataComplete: false }),
      makeRow({
        orderId: 'waiting-coordinator',
        businessStatus: 'DoUzupelnienia',
        specialistDataComplete: true,
        coordinatorDataComplete: false,
        estimatedAmount: '',
      }),
      makeRow({
        orderId: 'ready',
        businessStatus: 'Gotowe72h',
        coordinatorStage2State: 'ReadyForExecution',
      }),
      makeRow({
        orderId: 'in-progress',
        businessStatus: 'WRealizacji',
        formStage: 'WRealizacji',
        workDocumentationReadyForSealing: true,
        sealedWorkDocumentationCreated: false,
      }),
      makeRow({
        orderId: 'documents',
        businessStatus: 'WRealizacji',
        formStage: 'WRealizacji',
        coordinatorStage2State: 'ReadyForExecution',
        workDocumentationReadyForSealing: false,
        sealedWorkDocumentationCreated: false,
      }),
      makeRow({
        orderId: 'awaiting-modernization-protocol',
        businessStatus: 'WystawianieFaktury',
        formStage: 'WystawianieFaktury',
        modernizationProtocolApproved: false,
      }),
      makeRow({
        orderId: 'modernization-protocol-approved',
        businessStatus: 'WystawianieFaktury',
        formStage: 'WystawianieFaktury',
        modernizationProtocolApproved: true,
      }),
      makeRow({ orderId: 'done', businessStatus: 'FakturaWystawiona', formStage: 'WystawianieFaktury' }),
      makeRow({ orderId: 'closed', businessStatus: 'Zamkniete', formStage: 'WystawianieFaktury' }),
    ])

    const statusById = new Map(rows.map((row) => [row.orderId, row.statusLabelKey]))
    expect(statusById.get('draft')).toBe('ordersV2.specialistWorkInbox.status.draft')
    expect(statusById.get('missing')).toBe('ordersV2.specialistWorkInbox.status.missingSpecialistData')
    expect(statusById.get('waiting-coordinator')).toBe('ordersV2.specialistWorkInbox.status.waitingCoordinator')
    expect(statusById.get('ready')).toBe('ordersV2.specialistWorkInbox.status.readyForExecution')
    expect(statusById.get('in-progress')).toBe('ordersV2.specialistWorkInbox.status.inProgress')
    expect(statusById.get('documents')).toBe('ordersV2.specialistWorkInbox.status.documents')
    expect(statusById.get('awaiting-modernization-protocol')).toBe('ordersV2.specialistWorkInbox.status.awaitingModernizationProtocol')
    expect(statusById.get('modernization-protocol-approved')).toBe('ordersV2.specialistWorkInbox.status.modernizationProtocolApproved')
    expect(statusById.get('done')).toBe('ordersV2.specialistWorkInbox.status.done')
    expect(statusById.get('closed')).toBe('ordersV2.specialistWorkInbox.status.closed')
  })

  it('dla WRealizacji z brakujaca dokumentacja nie pokazuje mylacego stanu danych uzupelnionych', () => {
    const [row] = buildSpecialistWorkInboxRows([
      makeRow({
        orderId: 'documents',
        businessStatus: 'WRealizacji',
        formStage: 'WRealizacji',
        coordinatorStage2State: 'ReadyForExecution',
        workDocumentationReadyForSealing: false,
        sealedWorkDocumentationCreated: false,
      }),
    ])

    expect(row.statusLabelKey).toBe('ordersV2.specialistWorkInbox.status.documents')
    expect(row.missingLabelKey).toBe('ordersV2.specialistWorkInbox.missing.workDocumentation')
    expect(row.nextActionLabelKey).toBe('ordersV2.specialistWorkInbox.nextAction.trackDocumentation')
  })

  it('traktuje Gotowe72h jako czekanie na koordynatora dopoki etap koordynatora nie jest gotowy', () => {
    const rows = buildSpecialistWorkInboxRows([
      makeRow({
        orderId: 'waiting-estimate-and-crew',
        businessStatus: 'Gotowe72h',
        specialistDataComplete: true,
        coordinatorDataComplete: false,
        coordinatorStage2State: 'AwaitingEstimateAndCrew',
        estimatedAmount: '',
      }),
      makeRow({
        orderId: 'waiting-warehouse',
        businessStatus: 'Gotowe72h',
        specialistDataComplete: true,
        coordinatorStage2State: 'AwaitingWarehouseObjects',
        estimatedAmount: '2100',
        warehouseTransportRequired: true,
      }),
      makeRow({
        orderId: 'ready',
        businessStatus: 'Gotowe72h',
        coordinatorStage2State: 'ReadyForExecution',
      }),
    ])

    const statusById = new Map(rows.map((row) => [row.orderId, row]))
    expect(statusById.get('waiting-estimate-and-crew')?.statusLabelKey).toBe(
      'ordersV2.specialistWorkInbox.status.waitingCoordinator',
    )
    expect(statusById.get('waiting-estimate-and-crew')?.missingLabelKey).toBe(
      'ordersV2.specialistWorkInbox.missing.estimateOrCrew',
    )
    expect(statusById.get('waiting-warehouse')?.statusLabelKey).toBe(
      'ordersV2.specialistWorkInbox.status.waitingCoordinator',
    )
    expect(statusById.get('waiting-warehouse')?.missingLabelKey).toBe(
      'ordersV2.specialistWorkInbox.missing.warehouseObjects',
    )
    expect(statusById.get('ready')?.statusLabelKey).toBe('ordersV2.specialistWorkInbox.status.readyForExecution')
  })

  it('nie przykrywa statusow protokolu modernizacji przez gotowy etap koordynatora', () => {
    const rows = buildSpecialistWorkInboxRows([
      makeRow({
        orderId: 'awaiting-modernization-protocol',
        businessStatus: 'WystawianieFaktury',
        formStage: 'WystawianieFaktury',
        coordinatorStage2State: 'ReadyForExecution',
        modernizationProtocolApproved: false,
      }),
      makeRow({
        orderId: 'modernization-protocol-approved',
        businessStatus: 'WystawianieFaktury',
        formStage: 'WystawianieFaktury',
        coordinatorStage2State: 'ReadyForExecution',
        modernizationProtocolApproved: true,
      }),
    ])

    const statusById = new Map(rows.map((row) => [row.orderId, row.statusLabelKey]))
    expect(statusById.get('awaiting-modernization-protocol')).toBe(
      'ordersV2.specialistWorkInbox.status.awaitingModernizationProtocol',
    )
    expect(statusById.get('modernization-protocol-approved')).toBe('ordersV2.specialistWorkInbox.status.modernizationProtocolApproved')
  })

  it('mapuje partnera, brygadziste i magazyniera z listowego read-modelu', () => {
    const [row] = buildSpecialistWorkInboxRows([
      makeRow({
        orderId: 'actors',
        businessStatus: 'WRealizacji',
        formStage: 'WRealizacji',
        partnerContact: { fullName: 'Anna Partner', phone: '+48 500 400 300' },
        foremanContact: { fullName: 'Adam Brygadzista', phone: '+48 700 222 555' },
        warehousemanContact: { fullName: 'Jan Magazynier', phone: '+48 700 123 444' },
        warehouseTransportRequired: true,
      }),
    ])

    expect(row.partnerLabel).toBe('Anna Partner')
    expect(row.foremanLabel).toBe('Adam Brygadzista')
    expect(row.warehousemanLabel).toBe('Jan Magazynier')
  })

  it('mapuje specjaliste wystawiajacego zlecenie i dodaje go do wyszukiwarki', () => {
    const [row] = buildSpecialistWorkInboxRows([
      makeRow({
        orderId: 'created-by',
        businessStatus: 'Draft',
        createdBySpecialist: {
          accountId: 'specialist-1',
          displayName: 'Anna Specjalistka',
          login: 'anna.spec@example.com',
        },
      }),
    ])

    expect(row.createdBySpecialistLabel).toBe('Anna Specjalistka')
    expect(filterSpecialistWorkInboxRows([row], 'all', 'anna specjalistka')).toHaveLength(1)
  })

  it('filtry dzialaja lokalnie na zbudowanych wierszach', () => {
    const rows = buildSpecialistWorkInboxRows([
      makeRow({ orderId: 'missing', businessStatus: 'DoUzupelnienia', specialistDataComplete: false }),
      makeRow({ orderId: 'waiting', businessStatus: 'DoUzupelnienia', specialistDataComplete: true, estimatedAmount: '' }),
      makeRow({
        orderId: 'documents',
        businessStatus: 'WRealizacji',
        formStage: 'WRealizacji',
        workDocumentationReadyForSealing: false,
        sealedWorkDocumentationCreated: false,
      }),
      makeRow({
        orderId: 'ready',
        businessStatus: 'Gotowe72h',
        coordinatorStage2State: 'ReadyForExecution',
      }),
      makeRow({
        orderId: 'in-progress',
        businessStatus: 'WRealizacji',
        formStage: 'WRealizacji',
        workDocumentationReadyForSealing: true,
        sealedWorkDocumentationCreated: false,
      }),
      makeRow({ orderId: 'done', businessStatus: 'FakturaWystawiona', formStage: 'WystawianieFaktury' }),
    ])

    expect(filterSpecialistWorkInboxRows(rows, 'requiresAction').map((row) => row.orderId)).toEqual(['missing'])
    expect(filterSpecialistWorkInboxRows(rows, 'waitingCoordinator').map((row) => row.orderId)).toEqual(['waiting'])
    expect(filterSpecialistWorkInboxRows(rows, 'inProgress').map((row) => row.orderId)).toEqual(['in-progress'])
    expect(filterSpecialistWorkInboxRows(rows, 'documents').map((row) => row.orderId)).toEqual(['documents'])
    expect(filterSpecialistWorkInboxRows(rows, 'done').map((row) => row.orderId)).toEqual(['done'])
    expect(filterSpecialistWorkInboxRows(rows, 'all')).toHaveLength(6)
  })
})
