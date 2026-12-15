import { describe, expect, test } from 'vitest'
import type { OrdersV2CoordinatorFlowStepId, OrdersV2CoordinatorTimeline } from '../ordersV2Api'
import {
  COORDINATOR_FLOW_STEP_IDS,
  buildCoordinatorFlowViewModel,
  resolveCoordinatorActiveStep,
  validateCrewAssignmentStep,
  validateEstimateStep,
  validateWarehouseObjectsStep,
} from './coordinatorFlowModel'

function makeTimeline(overrides?: Partial<OrdersV2CoordinatorTimeline>): OrdersV2CoordinatorTimeline {
  return {
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    businessStatus: 'Gotowe72h',
    formStage: 'ZbieranieInformacji',
    activeStepId: 'estimate',
    steps: COORDINATOR_FLOW_STEP_IDS.map((stepId) => ({
      stepId,
      status: stepId === 'estimate' ? 'active' : 'pending',
      blockers: [],
    })),
    decisionItems: [],
    specialistSnapshot: {
      dataComplete: true,
      keysLocation: 'Portiernia',
      oldTechnologyPdf: 'old.pdf',
      newTechnologyPdf: 'new.pdf',
      workGuidelines: 'Ostrożnie',
      copperInstallationScope: 'Zakres A',
      aggregatesLocation: 'Dach',
      crewWorkLimitations: '08:00-16:00',
      itemsToTake: 'Drabina',
      warehouseTransportRequired: false,
      itemsToWarehouse: '',
      warehousemanId: null,
      warehousemanName: '',
      warehouseRequestedObjects: [],
      additionalInformation: '',
    },
    coordinatorSnapshot: {
      coordinatorStage2State: 'AwaitingEstimateAndCrew',
      dataComplete: false,
      estimatedAmount: '',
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
      executionStartedAt: null,
      executionDoneAt: null,
      foremanWorkflowStatus: 'GOTOWA_DO_STARTU',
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

describe('coordinator flow active step resolver', () => {
  test.each([
    [
      'waitingForSpecialistData',
      makeTimeline({
        businessStatus: 'DoUzupelnienia',
        specialistSnapshot: {
          ...makeTimeline().specialistSnapshot,
          dataComplete: false,
        },
      }),
    ],
    [
      'exceptionDecision',
      makeTimeline({
        businessStatus: 'Kara72h',
      }),
    ],
    [
      'warehouseObjects',
      makeTimeline({
        coordinatorSnapshot: {
          ...makeTimeline().coordinatorSnapshot,
          coordinatorStage2State: 'AwaitingWarehouseObjects',
        },
        specialistSnapshot: {
          ...makeTimeline().specialistSnapshot,
          warehouseTransportRequired: true,
          itemsToWarehouse: 'Agregat 1x',
        },
      }),
    ],
    ['estimate', makeTimeline()],
    [
      'crewAssignment',
      makeTimeline({
        coordinatorSnapshot: {
          ...makeTimeline().coordinatorSnapshot,
          estimatedAmount: '2100',
          workerIds: [],
        },
      }),
    ],
    [
      'executionHandoff',
      makeTimeline({
        coordinatorSnapshot: {
          ...makeTimeline().coordinatorSnapshot,
          coordinatorStage2State: 'ReadyForExecution',
          dataComplete: true,
          estimatedAmount: '2100',
          foremanWorkerId: 'worker-1',
          workerIds: ['worker-1'],
          workers: 'Jan Monter',
          foreman: 'Jan Monter',
        },
      }),
    ],
    [
      'workDocumentationReview',
      makeTimeline({
        businessStatus: 'WRealizacji',
        formStage: 'WRealizacji',
        executionSnapshot: {
          ...makeTimeline().executionSnapshot,
          executionStartedAt: '2026-03-10T10:00:00Z',
          workDocumentationReadyForSealing: true,
        },
      }),
    ],
    [
      'invoice',
      makeTimeline({
        businessStatus: 'WystawianieFaktury',
        formStage: 'WystawianieFaktury',
        executionSnapshot: {
          ...makeTimeline().executionSnapshot,
          modernizationProtocol: {
            state: 'approved',
            generatedFileName: 'protocol.pdf',
            generatedAtUtc: '2026-04-03T10:00:00Z',
            signedFileName: 'signed.pdf',
            signedPackageKind: 'pdf',
            signedFilesCount: 1,
            signedSubmittedAtUtc: '2026-04-03T11:00:00Z',
            approvedAtUtc: '2026-04-03T12:00:00Z',
            lastUpdatedAtUtc: '2026-04-03T12:00:00Z',
            coordinatorComment: null,
            revisionRequestedAtUtc: null,
          },
        },
        invoiceSnapshot: {
          ...makeTimeline().invoiceSnapshot,
          canIssueInvoice: true,
        },
      }),
    ],
    [
      'workDocumentationReview',
      makeTimeline({
        businessStatus: 'WystawianieFaktury',
        formStage: 'WystawianieFaktury',
        executionSnapshot: {
          ...makeTimeline().executionSnapshot,
          modernizationProtocol: {
            state: 'signed-pending-review',
            generatedFileName: 'protocol.pdf',
            generatedAtUtc: '2026-04-03T10:00:00Z',
            signedFileName: 'signed.pdf',
            signedPackageKind: 'pdf',
            signedFilesCount: 1,
            signedSubmittedAtUtc: '2026-04-03T11:00:00Z',
            approvedAtUtc: null,
            lastUpdatedAtUtc: '2026-04-03T11:00:00Z',
            coordinatorComment: null,
            revisionRequestedAtUtc: null,
          },
        },
      }),
    ],
    [
      'paymentClose',
      makeTimeline({
        businessStatus: 'FakturaWystawiona',
        formStage: 'WystawianieFaktury',
        invoiceSnapshot: {
          ...makeTimeline().invoiceSnapshot,
          invoiceIssued: true,
          modernizationProtocolApproved: true,
          canIssueInvoice: false,
        },
      }),
    ],
    ['completed', makeTimeline({ businessStatus: 'Zamkniete' })],
  ])('resolves %s from backend timeline data', (expected, timeline) => {
    const stepId = expected as OrdersV2CoordinatorFlowStepId

    expect(resolveCoordinatorActiveStep({ ...timeline, activeStepId: stepId })).toBe(stepId)
  })

  test('falls back to local resolver when backend active step is not recognized', () => {
    expect(resolveCoordinatorActiveStep({
      ...makeTimeline({
        activeStepId: 'unknown' as OrdersV2CoordinatorTimeline['activeStepId'],
        specialistSnapshot: {
          ...makeTimeline().specialistSnapshot,
          dataComplete: false,
        },
      }),
    })).toBe('waitingForSpecialistData')
  })

  test('builds exactly one active step and keeps backend order stable', () => {
    const vm = buildCoordinatorFlowViewModel(makeTimeline())

    expect(vm.activeStepId).toBe('estimate')
    expect(vm.steps.map((step) => step.stepId)).toEqual(COORDINATOR_FLOW_STEP_IDS)
    expect(vm.steps.filter((step) => step.status === 'active')).toHaveLength(1)
    expect(vm.steps.find((step) => step.stepId === 'estimate')?.status).toBe('active')
  })
})

describe('coordinator flow step validations', () => {
  test('validates warehouse object names with summary and inline field keys', () => {
    expect(validateWarehouseObjectsStep([{ name: '' }])).toEqual({
      summaryKey: 'ordersV2.coordinatorFlow.validation.summary',
      fieldErrors: {
        'objects.0.name': 'ordersV2.coordinatorFlow.warehouseObjects.errors.nameRequired',
      },
    })
  })

  test('validates warehouse object quantity and duplicate draft names', () => {
    const validation = validateWarehouseObjectsStep([
      { name: 'Regały suche', quantity: 0 },
      { name: ' Regały suche ', quantity: 2 },
      { name: 'Kawomat', quantity: 51 },
    ])

    expect(validation.fieldErrors).toEqual({
      'objects.0.quantity': 'ordersV2.coordinatorFlow.warehouseObjects.errors.quantityRange',
      'objects.1.name': 'ordersV2.coordinatorFlow.warehouseObjects.errors.duplicateName',
      'objects.2.quantity': 'ordersV2.coordinatorFlow.warehouseObjects.errors.quantityRange',
    })
  })

  test('validates estimate as positive numeric value', () => {
    expect(validateEstimateStep('')).toEqual({
      summaryKey: 'ordersV2.coordinatorFlow.validation.summary',
      fieldErrors: {
        estimatedAmount: 'ordersV2.coordinatorFlow.estimate.errors.amountRequired',
      },
    })
    expect(validateEstimateStep('0').fieldErrors.estimatedAmount).toBe(
      'ordersV2.coordinatorFlow.estimate.errors.amountPositive',
    )
    expect(validateEstimateStep('2100').fieldErrors).toEqual({})
  })

  test('validates crew assignment for own crew and subcontractor modes', () => {
    expect(validateCrewAssignmentStep({ crewMode: 'own', foremanWorkerId: null, workerIds: [] })).toEqual({
      summaryKey: 'ordersV2.coordinatorFlow.validation.summary',
      fieldErrors: {
        foremanWorkerId: 'ordersV2.coordinatorFlow.crew.errors.foremanRequired',
        workerIds: 'ordersV2.coordinatorFlow.crew.errors.workersRequired',
      },
    })
    expect(validateCrewAssignmentStep({ crewMode: 'subcontractor', subcontractorId: null })).toEqual({
      summaryKey: 'ordersV2.coordinatorFlow.validation.summary',
      fieldErrors: {
        subcontractorId: 'ordersV2.coordinatorFlow.crew.errors.subcontractorRequired',
      },
    })
  })

  test('requires the foreman to be one of selected workers', () => {
    expect(validateCrewAssignmentStep({
      crewMode: 'own',
      foremanWorkerId: 'worker-2',
      workerIds: ['worker-1'],
    })).toEqual({
      summaryKey: 'ordersV2.coordinatorFlow.validation.summary',
      fieldErrors: {
        foremanWorkerId: 'ordersV2.coordinatorFlow.crew.errors.foremanMustBeSelected',
      },
    })
  })

})
