import { describe, expect, test } from 'vitest'
import { COORDINATOR_FLOW_STEP_IDS } from '../coordinator-flow/coordinatorFlowModel'
import type { OrdersV2CoordinatorTimeline } from '../ordersV2Api'
import { buildDetailsVm } from './coordinatorPlannerDetailsVm'

function makeTimeline(overrides?: Partial<OrdersV2CoordinatorTimeline>): OrdersV2CoordinatorTimeline {
  return {
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    businessStatus: 'Gotowe72h',
    formStage: 'ZbieranieInformacji',
    activeStepId: 'crewAssignment',
    steps: COORDINATOR_FLOW_STEP_IDS.map((stepId) => ({
      stepId,
      status: stepId === 'crewAssignment' ? 'active' : 'pending',
      blockers: stepId === 'crewAssignment' ? ['ordersV2.coordinatorFlow.crew.errors.foremanRequired'] : [],
    })),
    decisionItems: [],
    specialistSnapshot: {
      dataComplete: true,
      keysLocation: 'Portiernia',
      oldTechnologyPdf: 'old.pdf',
      newTechnologyPdf: 'new.pdf',
      workGuidelines: 'Ostroznie',
      copperInstallationScope: 'Zakres A',
      aggregatesLocation: 'Dach',
      crewWorkLimitations: '08:00-16:00',
      itemsToTake: 'Drabina',
      warehouseTransportRequired: false,
      itemsToWarehouse: '',
      warehousemanId: null,
      warehousemanName: '',
      additionalInformation: '',
    },
    coordinatorSnapshot: {
      coordinatorStage2State: 'AwaitingEstimateAndCrew',
      dataComplete: false,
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

describe('coordinatorPlannerDetailsVm', () => {
  test('builds action card data from current coordinator timeline step', () => {
    const vm = buildDetailsVm(makeTimeline())

    expect(vm.action?.activeStepId).toBe('crewAssignment')
    expect(vm.action?.titleKey).toBe('ordersV2.coordinatorFlow.steps.crewAssignment.title')
    expect(vm.action?.descriptionKey).toBe('ordersV2.coordinatorFlow.steps.crewAssignment.description')
    expect(vm.action?.statusKey).toBe('ordersV2.coordinatorFlow.operationalStatus.crewAssignment')
    expect(vm.action?.blockerKeys).toEqual(['ordersV2.coordinatorFlow.crew.errors.foremanRequired'])
    expect(vm.action?.openHref).toBe('/orders-v2/orders/order-1')
  })

  test('returns empty action when timeline is not loaded yet', () => {
    const vm = buildDetailsVm(null)

    expect(vm.action).toBeNull()
  })
})
