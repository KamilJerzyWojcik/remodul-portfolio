import { describe, expect, test, vi } from 'vitest'
import type {
  InvoiceChecklistItem,
  SettlementSnapshot,
} from '../../detailsPresentation'
import type {
  OrdersV2InitializationStageData,
  OrdersV2State,
  OrdersV2TechnicalStageData,
  OrdersV2Worker,
} from '../../ordersV2Api'
import { buildDetailsSectionVms, type BuildDetailsSectionVmsInput } from './detailsSectionVms'

function makeWorker(overrides?: Partial<OrdersV2Worker>): OrdersV2Worker {
  return {
    workerId: 'worker-1',
    subcontractorId: null,
    firstName: 'Jan',
    lastName: 'Monter',
    phone: '+48 700 111 222',
    email: 'jan@example.com',
    isActive: true,
    ...overrides,
  }
}

function makeInitializationStageData(
  overrides?: Partial<OrdersV2InitializationStageData>,
): OrdersV2InitializationStageData {
  return {
    location: 'Warszawa',
    sapNumber: 'SAP-1',
    partnerId: 'partner-1',
    specialistAccountId: 'specialist-1',
    ...overrides,
  }
}

function makeTechnicalStageData(
  overrides?: Partial<OrdersV2TechnicalStageData>,
): OrdersV2TechnicalStageData {
  return {
    keysLocation: 'Portiernia',
    oldTechnologyPdf: 'C:\\RemodulFiles\\order-1\\old.pdf',
    newTechnologyPdf: 'C:\\RemodulFiles\\order-1\\new.pdf',
    workGuidelines: 'Uwaga na piony',
    copperInstallationScope: 'Zakres A',
    aggregatesLocation: 'Magazyn',
    crewWorkLimitations: 'Po 18:00',
    itemsToTake: 'Drabina',
    warehouseTransportRequired: true,
    itemsToWarehouse: 'Miedz',
    warehousemanId: 'warehouseman-1',
    warehousemanName: 'Jan Magazynier',
    additionalInformation: 'Dodatkowa notatka',
    complete: true,
    ...overrides,
  }
}

function makeDetails(overrides?: Partial<OrdersV2State>): OrdersV2State {
  return {
    orderId: 'order-1',
    orderNumber: 'ZL-1',
    executionDate: '2026-03-05',
    location: 'Warszawa',
    clientCompanyName: 'Klient Tenant',
    contractorCompanyName: 'Wykonawca Tenant',
    createdBySpecialist: {
      accountId: 'specialist-1',
      displayName: 'Anna Specjalistka',
      login: 'anna.spec@example.com',
    },
    formStage: 'WystawianieFaktury',
    businessStatus: 'WystawianieFaktury',
    exceptionMode: false,
    awaitingExceptionDecision: false,
    subcontractorAssigned: false,
    crewStatus: 'Pending',
    coordinatorContact: 'Koordynator',
    stageData: {
      initialization: makeInitializationStageData(),
      dataCollection: {
        specialistTechnical: makeTechnicalStageData(),
        coordinatorCrew: {
          estimatedAmount: '2100',
          workers: 'Jan Monter',
          workerIds: ['worker-1'],
          foreman: 'Jan Monter',
          foremanWorkerId: 'worker-1',
          subcontractorId: '',
          delegated: false,
          crewStatus: 'Completed',
          complete: true,
          collectGasForCro: false,
        },
      },
      execution: {
        demolitionAmount: '',
        workDocumentationPdf: '',
        workDocumentationFileName: '',
        workDocumentationStoredPath: '',
        executionStartedAt: null,
        executionDoneAt: null,
      },
      invoice: {
        invoiceIssued: '',
        workDocumentationPdf: '',
        workDocumentationFileName: '',
        workDocumentationStoredPath: '',
      },
    },
    ...overrides,
  }
}

function makeSettlementSnapshot(overrides?: Partial<SettlementSnapshot>): SettlementSnapshot {
  return {
    demolitionAmount: '',
    workDocumentationPdf: '',
    invoiceIssued: '',
    foreman: '',
    workers: '',
    subcontractorId: '',
    ...overrides,
  }
}

function makeChecklist(): InvoiceChecklistItem[] {
  return [
    { key: 'executionDate', complete: true },
    { key: 'location', complete: true },
  ]
}

function makeInput(overrides?: Partial<BuildDetailsSectionVmsInput>): BuildDetailsSectionVmsInput {
  const downloadGeneratedWorkDocumentationPdf = vi.fn()
  const downloadSealedWorkDocumentationPdf = vi.fn()
  const confirmCrew = vi.fn()
  const openConfirmation = vi.fn()

  return {
    t: (key: string) => key,
    details: makeDetails(),
    settlementSnapshot: makeSettlementSnapshot(),
    calendarCompletenessStatus: 'AwaitingModernizationProtocol',
    topStatusLabel: 'status-label',
    isInvoiceStage: true,
    isSavingWorkflow: false,
    specialistChecklist: makeChecklist(),
    technicalForm: {
      isSaving: false,
    },
    subcontractorCrewForm: {
      workers: [makeWorker()],
      foremanWorkerId: 'worker-1',
      setForemanWorkerId: vi.fn(),
      workerIds: ['worker-1'],
      isWorkersDropdownOpen: false,
      isEditing: false,
      error: null,
      completed: true,
      selectedWorkers: [makeWorker()],
      foremanLabel: 'Jan Monter',
      workerLabels: 'Jan Monter',
      toggleWorkersDropdown: vi.fn(),
      toggleWorker: vi.fn(),
      enterEditMode: vi.fn(),
      confirmCrew,
    },
    downloadGeneratedWorkDocumentationPdf,
    downloadSealedWorkDocumentationPdf,
    openConfirmation,
    ...overrides,
  }
}

describe('buildDetailsSectionVms', () => {
  test('builds non-coordinator header, specialist readonly and subcontractor action vms', () => {
    const input = makeInput({
      settlementSnapshot: makeSettlementSnapshot({
        workDocumentationPdf: 'C:\\RemodulFiles\\order-1\\invoice-work-documentation.pdf',
        invoiceIssued: 'FV/1',
      }),
    })

    const result = buildDetailsSectionVms(input)

    expect(result.headerVm.baseInfoRows.map((row) => row.testId)).toEqual([
      'orders-v2-details-order-number',
      'orders-v2-details-created-by-specialist',
      'orders-v2-details-form-stage',
      'orders-v2-details-business-status',
    ])
    expect(result.headerVm.baseInfoRows[1]?.value).toBe('Anna Specjalistka')
    expect(result.specialistReadonlySectionVm.vm.title).toBe('ordersV2.details.stage4ReadonlyTitle')
    expect(result.specialistReadonlySectionVm.vm.invoiceIssued).toBe('FV/1')

    result.specialistReadonlySectionVm.actionsVm.downloadWorkDocumentation()
    result.dangerZoneSectionVm.actionsVm.cancelOrder()
    result.subcontractorExecutionVm.actionsVm.confirmCrew()

    expect(input.downloadGeneratedWorkDocumentationPdf).toHaveBeenCalledTimes(1)
    expect(input.openConfirmation).toHaveBeenCalledWith('cancelOrder')
    expect(input.subcontractorCrewForm.confirmCrew).toHaveBeenCalledTimes(1)
  })

  test('prefers sealed workDocumentation pdf for specialist readonly download', () => {
    const input = makeInput({
      details: makeDetails({
        stageData: {
          initialization: makeInitializationStageData(),
          dataCollection: {
            specialistTechnical: makeTechnicalStageData(),
            coordinatorCrew: {
              estimatedAmount: '2100',
              workers: 'Jan Monter',
              workerIds: ['worker-1'],
              foreman: 'Jan Monter',
              foremanWorkerId: 'worker-1',
              subcontractorId: '',
              delegated: false,
              crewStatus: 'Completed',
              complete: true,
              collectGasForCro: false,
            },
          },
          execution: {
            demolitionAmount: '',
            workDocumentationPdf: '',
            workDocumentationFileName: '',
            workDocumentationStoredPath: '',
            executionStartedAt: null,
            executionDoneAt: null,
          },
          invoice: {
            invoiceIssued: '',
            workDocumentationPdf: '',
            workDocumentationFileName: '',
            workDocumentationStoredPath: '',
            sealedWorkDocumentationPdf: {
              fileName: 'dokumentacja-prac-finalny.pdf',
              storedPath: 'orders/order-1/work-documentation/sealed/dokumentacja-prac-finalny.pdf',
              sealedAtUtc: '2026-03-05T10:20:00.000Z',
              sealedByUserId: 'coord-1',
              status: 'sealed',
            },
          },
        },
      }),
      settlementSnapshot: makeSettlementSnapshot({
        workDocumentationPdf: 'C:\\RemodulFiles\\order-1\\work-documentation-historyczny.pdf',
      }),
    })

    const result = buildDetailsSectionVms(input)

    expect(result.specialistReadonlySectionVm.vm.workDocumentationStoredPath).toBe(
      'orders/order-1/work-documentation/sealed/dokumentacja-prac-finalny.pdf',
    )
    expect(result.specialistReadonlySectionVm.vm.workDocumentationFileName).toBe('dokumentacja-prac-finalny.pdf')

    result.specialistReadonlySectionVm.actionsVm.downloadWorkDocumentation()

    expect(input.downloadSealedWorkDocumentationPdf).toHaveBeenCalledTimes(1)
    expect(input.downloadGeneratedWorkDocumentationPdf).not.toHaveBeenCalled()
  })
})
