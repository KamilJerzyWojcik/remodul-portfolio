import type { OrdersV2CoordinatorTimeline } from '../ordersV2Api'
import {
  buildCoordinatorOverviewTimelineItems,
  coordinatorForemanCroStatusKey,
  coordinatorGeneratedWorkDocumentationPdfStatusKey,
  coordinatorOperationalStatusKey,
  formatCoordinatorAmount,
  resolveModernizationProtocolGenerateActionState,
  resolveWorkDocumentationReviewActionState,
  translateCoordinatorEventLabel,
} from './coordinatorFlowDisplay'
import { COORDINATOR_FLOW_STEP_IDS } from './coordinatorFlowModel'

function makeTimeline(overrides?: Partial<OrdersV2CoordinatorTimeline>): OrdersV2CoordinatorTimeline {
  return {
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    businessStatus: 'WRealizacji',
    formStage: 'WRealizacji',
    activeStepId: 'workDocumentationReview',
    steps: COORDINATOR_FLOW_STEP_IDS.map((stepId) => ({
      stepId,
      status: stepId === 'workDocumentationReview' ? 'active' : 'pending',
      blockers: [],
    })),
    decisionItems: [],
    specialistSnapshot: {
      dataComplete: true,
      keysLocation: '',
      oldTechnologyPdf: '',
      newTechnologyPdf: '',
      workGuidelines: '',
      copperInstallationScope: '',
      aggregatesLocation: '',
      crewWorkLimitations: '',
      itemsToTake: '',
      warehouseTransportRequired: false,
      itemsToWarehouse: '',
      warehousemanId: null,
      warehousemanName: '',
      additionalInformation: '',
    },
    coordinatorSnapshot: {
      coordinatorStage2State: 'ReadyForExecution',
      dataComplete: true,
      estimatedAmount: '2100',
      croRequired: false,
      croQuantityKg: null,
      crewMode: 'own',
      subcontractorAssigned: false,
      subcontractorId: null,
      subcontractorName: null,
      foremanWorkerId: null,
      foreman: '',
      workerIds: [],
      workers: '',
      warehouseDeliveryObjects: [],
    },
    executionSnapshot: {
      executionStartedAt: '2026-03-10T08:00:00Z',
      executionDoneAt: null,
      foremanWorkflowStatus: 'W_REALIZACJI',
      workDocumentationReadyForSealing: false,
      generatedWorkDocumentationPdf: null,
      workDocumentationApproval: null,
      sealedWorkDocumentationPdf: null,
    },
    invoiceSnapshot: {
      invoiceIssued: false,
      modernizationProtocolApproved: false,
      canIssueInvoice: false,
      paymentCompleted: false,
    },
    ...overrides,
  }
}

function t(key: string): string {
  return translations[key] ?? key
}

const translations: Record<string, string> = {
  'ordersV2.coordinatorFlow.events.SystemEvent': 'Zdarzenie systemowe',
  'ordersV2.coordinatorFlow.events.ForemanWorkDocumentationMediaGroup': 'Brygadzista uzupełnił zdjęcia dokumentacji prac',
  'ordersV2.coordinatorFlow.events.ForemanDuringCompleted': 'Brygadzista zakonczyl etap prac',
  'ordersV2.coordinatorFlow.workDocumentationStatus.generated.current': 'Aktualny PDF',
  'ordersV2.coordinatorFlow.operationalStatus.waitingForemanWorkDocumentation': 'Czeka na dokumentacje prac brygadzisty',
  'ordersV2.coordinatorFlow.operationalStatus.waitingForemanStartDecision': 'Czeka na decyzje: Start prac',
  'ordersV2.coordinatorFlow.operationalStatus.completeCoordinatorCro': 'Uzupelnij CRO koordynatora',
  'ordersV2.coordinatorFlow.operationalStatus.waitingForemanCroMeasurement': 'Czeka na pomiar CRO brygadzisty',
  'ordersV2.coordinatorFlow.operationalStatus.workDocumentationReview': 'Sprawdz dokumentacje prac',
  'ordersV2.coordinatorFlow.operationalStatus.waitingPartnerCorrection': 'Czeka na korekte partnera',
}

describe('coordinatorFlowDisplay', () => {
  test('event labels fall back to neutral text instead of raw i18n keys', () => {
    expect(translateCoordinatorEventLabel(t, 'UnknownBackendEvent')).toBe('Zdarzenie systemowe')
    expect(translateCoordinatorEventLabel(t, 'ForemanDuringCompleted')).toBe('Brygadzista zakonczyl etap prac')
  })

  test('overview groups noisy foreman photo events and keeps them on workDocumentation review', () => {
    const items = buildCoordinatorOverviewTimelineItems([
      {
        itemId: 'item-1',
        stepId: 'waitingForSpecialistData',
        eventType: 'ForemanMediaCompleted',
        actorRole: 'Brygadzista',
        occurredAt: '2026-03-10T08:20:10Z',
        payload: null,
      },
      {
        itemId: 'item-2',
        stepId: 'waitingForSpecialistData',
        eventType: 'ForemanMediaTagsUpdated',
        actorRole: 'Brygadzista',
        occurredAt: '2026-03-10T08:20:20Z',
        payload: null,
      },
      {
        itemId: 'item-3',
        stepId: 'waitingForSpecialistData',
        eventType: 'ForemanDuringShotUpserted',
        actorRole: 'Brygadzista',
        occurredAt: '2026-03-10T08:20:30Z',
        payload: null,
      },
    ])

    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      eventType: 'ForemanWorkDocumentationMediaGroup',
      stepId: 'workDocumentationReview',
      groupedCount: 3,
    })
    expect(translateCoordinatorEventLabel(t, items[0].eventType)).toBe('Brygadzista uzupełnił zdjęcia dokumentacji prac')
  })

  test('overview remaps backend history prefixes to the right coordinator steps', () => {
    const items = buildCoordinatorOverviewTimelineItems([
      {
        itemId: 'item-1',
        stepId: 'waitingForSpecialistData',
        eventType: 'ModernizationProtocolUpdated',
        actorRole: 'Partner',
        occurredAt: '2026-03-10T09:20:10Z',
        payload: null,
      },
      {
        itemId: 'item-2',
        stepId: 'waitingForSpecialistData',
        eventType: 'InvoicePaymentNoteUpdated',
        actorRole: 'Koordynator',
        occurredAt: '2026-03-10T09:21:10Z',
        payload: null,
      },
    ])

    expect(items.map((item) => item.stepId)).toEqual(['workDocumentationReview', 'invoice'])
  })

  test('wire workDocumentation status is translated through coordinator display keys', () => {
    const timeline = makeTimeline({
      executionSnapshot: {
        ...makeTimeline().executionSnapshot,
        generatedWorkDocumentationPdf: {
          fileName: 'work-documentation.pdf',
          generatedAtUtc: '2026-03-10T09:00:00Z',
          isDraft: false,
          isStale: false,
          status: 'current',
        },
      },
    })

    expect(t(coordinatorGeneratedWorkDocumentationPdfStatusKey(timeline))).toBe('Aktualny PDF')
  })

  test('amounts are formatted as PLN and operational status follows the active step', () => {
    const timeline = makeTimeline()

    expect(formatCoordinatorAmount('2100', 'pl', 'Brak danych')).toContain('PLN')
    expect(t(coordinatorOperationalStatusKey(timeline, 'workDocumentationReview'))).toBe('Czeka na dokumentacje prac brygadzisty')
  })

  test('workDocumentation review blocks execution close until partner protocol is approved', () => {
    const timeline = makeTimeline({
      executionSnapshot: {
        ...makeTimeline().executionSnapshot,
        foremanWorkflowStatus: 'ZAMKNIETA',
        workDocumentationReadyForSealing: true,
        generatedWorkDocumentationPdf: {
          fileName: 'work-documentation.pdf',
          generatedAtUtc: '2026-03-10T09:00:00Z',
          isDraft: false,
          isStale: false,
          status: 'current',
        },
        workDocumentationApproval: {
          state: 'approved',
          approvedAtUtc: '2026-03-10T10:00:00Z',
          isValid: true,
        },
      },
    })

    expect(resolveWorkDocumentationReviewActionState(timeline)).toMatchObject({
      canGenerateWorkDocumentation: false,
      canApproveWorkDocumentation: false,
      canMarkExecutionDone: false,
      blockerKey: 'ordersV2.coordinatorFlow.workDocumentation.blockers.approveModernizationProtocol',
    })
  })

  test('workDocumentation review leaves only execution close enabled after partner protocol approval', () => {
    const timeline = makeTimeline({
      executionSnapshot: {
        ...makeTimeline().executionSnapshot,
        foremanWorkflowStatus: 'ZAMKNIETA',
        workDocumentationReadyForSealing: true,
        generatedWorkDocumentationPdf: {
          fileName: 'work-documentation.pdf',
          generatedAtUtc: '2026-03-10T09:00:00Z',
          isDraft: false,
          isStale: false,
          status: 'current',
        },
        workDocumentationApproval: {
          state: 'approved',
          approvedAtUtc: '2026-03-10T10:00:00Z',
          isValid: true,
        },
        modernizationProtocol: {
          state: 'approved',
          generatedFileName: 'protocol.pdf',
          generatedAtUtc: '2026-03-10T10:10:00Z',
          signedFileName: 'signed-protocol.pdf',
          signedPackageKind: 'pdf',
          signedFilesCount: 1,
          signedSubmittedAtUtc: '2026-03-10T10:20:00Z',
          approvedAtUtc: '2026-03-10T10:30:00Z',
          lastUpdatedAtUtc: '2026-03-10T10:30:00Z',
          coordinatorComment: null,
          revisionRequestedAtUtc: null,
        },
      },
    })

    expect(resolveWorkDocumentationReviewActionState(timeline)).toMatchObject({
      canGenerateWorkDocumentation: false,
      canApproveWorkDocumentation: false,
      canMarkExecutionDone: true,
      blockerKey: null,
    })
  })

  test('workDocumentation review maps start-work pending review to a business blocker and operational status', () => {
    const timeline = makeTimeline({
      executionSnapshot: {
        ...makeTimeline().executionSnapshot,
        foremanWorkflow: {
          before: {
            status: 'pending_review',
            photosCount: 3,
            submittedAt: '2026-03-10T08:20:00Z',
            decidedAt: null,
            decidedByRole: null,
            decisionNote: null,
          },
          during: {
            status: 'blocked',
            objectsCount: 0,
            croStatus: 'not_required',
            croQuantityKg: null,
            completedAt: null,
          },
          after: {
            status: 'blocked',
            photosCount: 0,
            submittedAt: null,
            decidedAt: null,
            decidedByRole: null,
            decisionNote: null,
          },
          blockers: ['FOREMAN_BEFORE_DECISION_REQUIRED'],
        },
      },
    })

    expect(resolveWorkDocumentationReviewActionState(timeline)).toMatchObject({
      canGenerateWorkDocumentation: false,
      canApproveWorkDocumentation: false,
      canMarkExecutionDone: false,
      blockerKey: 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForStartWorkDecision',
    })
    expect(t(coordinatorOperationalStatusKey(timeline, 'workDocumentationReview'))).toBe('Czeka na decyzje: Start prac')
  })

  test('workDocumentation review allows current PDF generation after coordinator accepts after-work evidence', () => {
    const timeline = makeTimeline({
      executionSnapshot: {
        ...makeTimeline().executionSnapshot,
        foremanWorkflow: {
          before: {
            status: 'approved',
            photosCount: 3,
            submittedAt: '2026-03-10T08:20:00Z',
            decidedAt: '2026-03-10T08:30:00Z',
            decidedByRole: 'Koordynator',
            decisionNote: null,
          },
          during: {
            status: 'complete',
            objectsCount: 1,
            croStatus: 'not_required',
            croQuantityKg: null,
            completedAt: '2026-03-10T09:00:00Z',
          },
          after: {
            status: 'approved',
            photosCount: 2,
            submittedAt: '2026-03-10T09:20:00Z',
            decidedAt: '2026-03-10T09:30:00Z',
            decidedByRole: 'Koordynator',
            decisionNote: null,
          },
          blockers: ['FOREMAN_FINALIZATION_REQUIRED'],
        },
      },
    })

    expect(resolveWorkDocumentationReviewActionState(timeline)).toMatchObject({
      canGenerateWorkDocumentation: true,
      canApproveWorkDocumentation: false,
      canMarkExecutionDone: false,
      blockerKey: 'ordersV2.coordinatorFlow.workDocumentation.blockers.generateCurrentPdf',
    })
    expect(t(coordinatorOperationalStatusKey(timeline, 'workDocumentationReview'))).toBe('Sprawdz dokumentacje prac')
  })

  test('workDocumentation review blocks all actions when CRO is deferred to coordinator', () => {
    const timeline = makeTimeline({
      executionSnapshot: {
        ...makeTimeline().executionSnapshot,
        foremanWorkflow: {
          before: {
            status: 'approved',
            photosCount: 3,
            submittedAt: '2026-03-10T08:20:00Z',
            decidedAt: '2026-03-10T08:30:00Z',
            decidedByRole: 'Koordynator',
            decisionNote: null,
          },
          during: {
            status: 'complete',
            objectsCount: 1,
            croStatus: 'deferred_to_coordinator',
            croQuantityKg: null,
            completedAt: '2026-03-10T09:00:00Z',
          },
          after: {
            status: 'approved',
            photosCount: 2,
            submittedAt: '2026-03-10T09:20:00Z',
            decidedAt: '2026-03-10T09:30:00Z',
            decidedByRole: 'Koordynator',
            decisionNote: null,
          },
          blockers: ['FOREMAN_FINALIZATION_REQUIRED'],
        },
      },
    })

    expect(resolveWorkDocumentationReviewActionState(timeline)).toMatchObject({
      canGenerateWorkDocumentation: false,
      canApproveWorkDocumentation: false,
      canMarkExecutionDone: false,
      blockerKey: 'ordersV2.coordinatorFlow.workDocumentation.blockers.completeCoordinatorCro',
    })
    expect(resolveModernizationProtocolGenerateActionState(timeline)).toEqual({
      canGenerate: false,
      blockerKey: 'ordersV2.coordinatorFlow.workDocumentation.blockers.completeCoordinatorCro',
    })
    expect(t(coordinatorOperationalStatusKey(timeline, 'workDocumentationReview'))).toBe('Uzupelnij CRO koordynatora')
  })

  test('workDocumentation review blocks actions while foreman CRO measurement is pending', () => {
    const timeline = makeTimeline({
      executionSnapshot: {
        ...makeTimeline().executionSnapshot,
        foremanWorkflow: {
          before: {
            status: 'approved',
            photosCount: 3,
            submittedAt: '2026-03-10T08:20:00Z',
            decidedAt: '2026-03-10T08:30:00Z',
            decidedByRole: 'Koordynator',
            decisionNote: null,
          },
          during: {
            status: 'complete',
            objectsCount: 1,
            croStatus: 'pending_measurement',
            croQuantityKg: null,
            completedAt: '2026-03-10T09:00:00Z',
          },
          after: {
            status: 'approved',
            photosCount: 2,
            submittedAt: '2026-03-10T09:20:00Z',
            decidedAt: '2026-03-10T09:30:00Z',
            decidedByRole: 'Koordynator',
            decisionNote: null,
          },
          blockers: ['FOREMAN_FINALIZATION_REQUIRED'],
        },
      },
    })

    expect(resolveWorkDocumentationReviewActionState(timeline)).toMatchObject({
      canGenerateWorkDocumentation: false,
      canApproveWorkDocumentation: false,
      canMarkExecutionDone: false,
      blockerKey: 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForCroMeasurement',
    })
    expect(t(coordinatorOperationalStatusKey(timeline, 'workDocumentationReview'))).toBe('Czeka na pomiar CRO brygadzisty')
  })

  test('CRO status keys expose coordinator and measurement-specific labels', () => {
    expect(coordinatorForemanCroStatusKey('deferred_to_coordinator')).toBe(
      'ordersV2.coordinatorFlow.workDocumentation.foreman.croStatus.deferred_to_coordinator',
    )
    expect(coordinatorForemanCroStatusKey('confirmed_by_coordinator')).toBe(
      'ordersV2.coordinatorFlow.workDocumentation.foreman.croStatus.confirmed_by_coordinator',
    )
  })

  test('modernization protocol generate is blocked while foreman after stage is pending review', () => {
    const timeline = makeTimeline({
      executionSnapshot: {
        ...makeTimeline().executionSnapshot,
        foremanWorkflow: {
          before: {
            status: 'approved',
            photosCount: 3,
            submittedAt: '2026-03-10T08:20:00Z',
            decidedAt: '2026-03-10T08:30:00Z',
            decidedByRole: 'Koordynator',
            decisionNote: null,
          },
          during: {
            status: 'complete',
            objectsCount: 1,
            croStatus: 'not_required',
            croQuantityKg: null,
            completedAt: '2026-03-10T09:00:00Z',
          },
          after: {
            status: 'pending_review',
            photosCount: 2,
            submittedAt: '2026-03-10T09:20:00Z',
            decidedAt: null,
            decidedByRole: null,
            decisionNote: null,
          },
          blockers: ['FOREMAN_AFTER_DECISION_REQUIRED'],
        },
      },
    })

    expect(resolveModernizationProtocolGenerateActionState(timeline)).toEqual({
      canGenerate: false,
      blockerKey: 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForAfterWorkDecision',
    })
  })

  test('modernization protocol generate is unlocked after foreman after stage is approved', () => {
    const timeline = makeTimeline({
      executionSnapshot: {
        ...makeTimeline().executionSnapshot,
        foremanWorkflow: {
          before: {
            status: 'approved',
            photosCount: 3,
            submittedAt: '2026-03-10T08:20:00Z',
            decidedAt: '2026-03-10T08:30:00Z',
            decidedByRole: 'Koordynator',
            decisionNote: null,
          },
          during: {
            status: 'complete',
            objectsCount: 1,
            croStatus: 'not_required',
            croQuantityKg: null,
            completedAt: '2026-03-10T09:00:00Z',
          },
          after: {
            status: 'approved',
            photosCount: 2,
            submittedAt: '2026-03-10T09:20:00Z',
            decidedAt: '2026-03-10T09:30:00Z',
            decidedByRole: 'Koordynator',
            decisionNote: null,
          },
          blockers: ['FOREMAN_FINALIZATION_REQUIRED'],
        },
        generatedWorkDocumentationPdf: {
          fileName: 'work-documentation.pdf',
          generatedAtUtc: '2026-03-10T09:40:00Z',
          isDraft: false,
          isStale: false,
          status: 'current',
        },
        workDocumentationApproval: {
          state: 'approved',
          approvedAtUtc: '2026-03-10T09:45:00Z',
          isValid: true,
        },
      },
    })

    expect(resolveModernizationProtocolGenerateActionState(timeline)).toEqual({
      canGenerate: true,
      blockerKey: null,
    })
  })
})
