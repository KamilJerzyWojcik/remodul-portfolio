import { describe, expect, test, vi } from 'vitest'
import type { OrdersV2HistoryItem, OrdersV2State } from '../../ordersV2Api'
import { buildDetailsPageVm, type BuildDetailsPageVmInput } from './detailsPageVm'

function makeDetails(overrides?: Partial<OrdersV2State>): OrdersV2State {
  return {
    orderId: 'order-1',
    orderNumber: 'ZL-1',
    executionDate: '2026-03-05',
    location: 'Warszawa',
    clientCompanyName: 'Klient Tenant',
    contractorCompanyName: 'Wykonawca Tenant',
    formStage: 'WRealizacji',
    businessStatus: 'WRealizacji',
    exceptionMode: false,
    awaitingExceptionDecision: false,
    subcontractorAssigned: false,
    crewStatus: 'Pending',
    coordinatorContact: 'Koordynator',
    stageData: {
      initialization: {
        location: 'Warszawa',
        sapNumber: 'SAP-1',
        partnerId: 'partner-1',
        specialistAccountId: 'specialist-1',
      },
      dataCollection: {
        specialistTechnical: {
          keysLocation: 'Portiernia',
          oldTechnologyPdf: 'old.pdf',
          newTechnologyPdf: 'new.pdf',
          workGuidelines: 'Uwaga na piony',
          copperInstallationScope: 'Zakres A',
          aggregatesLocation: 'Magazyn',
          crewWorkLimitations: 'Po 18:00',
          itemsToTake: 'Drabina',
          warehouseTransportRequired: false,
          itemsToWarehouse: '',
          warehousemanId: '',
          warehousemanName: '',
          additionalInformation: '',
          complete: true,
        },
        coordinatorCrew: {
          estimatedAmount: '2100',
          workers: 'Jan Monter',
          workerIds: ['worker-1'],
          foreman: 'Jan Monter',
          foremanWorkerId: 'worker-1',
          subcontractorId: '',
          delegated: false,
          collectGasForCro: false,
          crewStatus: 'Completed',
          complete: true,
        },
        coordinatorStage2: {
          state: 'ReadyForExecution',
          warehouseObjectsRequired: false,
          warehouseObjectsSatisfied: true,
          coordinatorInputsSatisfied: true,
          subcontractorCrewSatisfied: true,
          complete: true,
        },
      },
      execution: {
        demolitionAmount: '',
        workDocumentationPdf: '',
        workDocumentationFileName: '',
        workDocumentationStoredPath: '',
        generatedWorkDocumentationPdf: {
          fileName: 'work-documentation.pdf',
          generatedAtUtc: '2026-03-05T11:00:00Z',
          generatedByUserId: 'coordinator-1',
          sourceFingerprint: 'fingerprint-1',
          isDraft: false,
          isStale: false,
          status: 'current',
        },
        executionStartedAt: null,
        executionDoneAt: null,
      },
      invoice: {
        invoiceIssued: '',
        workDocumentationPdf: '',
        workDocumentationFileName: '',
        workDocumentationStoredPath: '',
        generatedWorkDocumentationPdf: null,
        sealedWorkDocumentationPdf: null,
      },
    },
    ...overrides,
  }
}

function makeHistory(index: number): OrdersV2HistoryItem {
  return {
    historyEntryId: `history-${index}`,
    orderId: 'order-1',
    occurredAt: `2026-03-05T10:0${index}:00.000Z`,
    actorRole: 'Koordynator',
    eventType: 'GeneratedWorkDocumentationPdfGenerated',
    payload: {},
  }
}

function makeInput(overrides?: Partial<BuildDetailsPageVmInput>): BuildDetailsPageVmInput {
  return {
    t: (key: string) => key,
    details: makeDetails(),
    history: [makeHistory(1), makeHistory(2), makeHistory(3), makeHistory(4)],
    isHistoryExpanded: false,
    isSpecialist: false,
    isSubcontractor: false,
    intakeSnapshot: {
      location: 'Warszawa',
      sapNumber: 'SAP-1',
      partnerId: 'partner-1',
      specialistAccountId: 'specialist-1',
    },
    settlementSnapshot: {
      demolitionAmount: '',
      workDocumentationPdf: '',
      invoiceIssued: '',
      foreman: '',
      workers: '',
      subcontractorId: '',
    },
    technicalForm: {
      values: {
        activityDescription: 'Likwidacja',
        keysLocation: 'Portiernia',
        oldTechnologyPdf: 'old.pdf',
        newTechnologyPdf: 'new.pdf',
        workGuidelines: 'Uwaga na piony',
        copperInstallationScope: 'Zakres A',
        aggregatesLocation: 'Magazyn',
        aggregatesLocationAttachmentStoredPath: '',
        aggregatesLocationAttachmentFileName: '',
        aggregatesLocationAttachmentContentType: '',
        crewWorkLimitations: 'Po 18:00',
        transportNotes: '',
        warehousemanId: '',
        warehousemanName: '',
        warehouseRequestedObjects: [],
        additionalTechnicalAttachments: [],
        additionalInformation: '',
      },
      oldTechnologyFileName: 'old.pdf',
      newTechnologyFileName: 'new.pdf',
      aggregatesLocationAttachmentFileName: '',
      isUploadingOldTechnology: false,
      isUploadingNewTechnology: false,
      isUploadingAggregatesLocationAttachment: false,
      isDeletingAggregatesLocationAttachment: false,
      isUploadingAdditionalTechnicalAttachment: false,
      deletingAdditionalTechnicalAttachmentIds: new Set<string>(),
      isEditing: false,
      error: null,
      missingFields: [],
      warehousemen: [],
      warehouseObjectCatalog: [],
      isLoadingWarehousemen: false,
      isComplete: true,
      saveFeedback: null,
      isSaving: false,
      clearError: vi.fn(),
      setErrorFromUnknown: vi.fn(),
      setField: vi.fn(),
      enterEditMode: vi.fn(),
      isFieldMissing: vi.fn(() => false),
      saveTechnicalStage: vi.fn(async () => ({ saved: true, missingCount: 0 })),
      uploadTechnicalPdf: vi.fn(async () => true),
      downloadTechnicalPdf: vi.fn(async () => true),
      uploadAggregatesLocationAttachment: vi.fn(async () => true),
      downloadAggregatesLocationAttachment: vi.fn(async () => true),
      deleteAggregatesLocationAttachment: vi.fn(async () => true),
      uploadAdditionalTechnicalAttachments: vi.fn(async () => true),
      downloadAdditionalTechnicalAttachment: vi.fn(async () => true),
      deleteAdditionalTechnicalAttachment: vi.fn(async () => true),
    },
    subcontractorCrewForm: {
      workers: [],
      foremanWorkerId: '',
      setForemanWorkerId: vi.fn(),
      workerIds: [],
      isWorkersDropdownOpen: false,
      isEditing: true,
      error: null,
      completed: false,
      selectedWorkers: [],
      foremanLabel: '-',
      workerLabels: '-',
      toggleWorkersDropdown: vi.fn(),
      toggleWorker: vi.fn(),
      enterEditMode: vi.fn(),
      confirmCrew: vi.fn(async () => true),
    },
    downloadGeneratedWorkDocumentationPdf: vi.fn(),
    downloadSealedWorkDocumentationPdf: vi.fn(),
    modernizationProtocolApproved: false,
    isSavingWorkflow: false,
    openConfirmation: vi.fn(),
    ...overrides,
  }
}

describe('buildDetailsPageVm', () => {
  test('keeps details page preview-only for non-coordinator execution orders', () => {
    const result = buildDetailsPageVm(makeInput())

    expect(result.calendarCompletenessStatus).toBe('AwaitingWorkDocumentationSeal')
    expect(result.topNextActionLabel).toBe('ordersV2.details.nextAction.preview')
    expect(result.visibleHistory).toHaveLength(3)
    expect(result.showHistoryToggle).toBe(true)
    expect('showCoordinatorContext' in result).toBe(false)
  })

  test.each<[boolean, string]>([
    [false, 'AwaitingModernizationProtocol'],
    [true, 'Complete'],
  ])('maps invoice stage modernization protocol approval %s to planner status %s', (approved, expectedStatus) => {
    const result = buildDetailsPageVm(
      makeInput({
        details: makeDetails({
          formStage: 'WystawianieFaktury',
          businessStatus: 'WystawianieFaktury',
        }),
        modernizationProtocolApproved: approved,
      }),
    )

    expect(result.calendarCompletenessStatus).toBe(expectedStatus)
  })

  test('surfaces subcontractor crew action only for subcontractor role', () => {
    const result = buildDetailsPageVm(
      makeInput({
        isSubcontractor: true,
        details: makeDetails({
          subcontractorAssigned: true,
          crewStatus: 'Pending',
        }),
      }),
    )

    expect(result.topNextActionLabel).toBe('ordersV2.details.nextAction.completeCrew')
  })
})
