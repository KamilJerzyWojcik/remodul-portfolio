import type {
  OrdersV2CoordinatorFlowStepId,
  OrdersV2CoordinatorTimeline,
  OrdersV2CoordinatorTimelineStep,
  OrdersV2CoordinatorTimelineStepStatus,
  OrdersV2WarehouseDeliveryObjectInput,
} from '../ordersV2Api'

export const COORDINATOR_FLOW_STEP_IDS: OrdersV2CoordinatorFlowStepId[] = [
  'waitingForSpecialistData',
  'exceptionDecision',
  'warehouseObjects',
  'estimate',
  'crewAssignment',
  'executionHandoff',
  'workDocumentationReview',
  'invoice',
  'paymentClose',
  'completed',
]

export type CoordinatorFlowValidation = {
  summaryKey: string
  fieldErrors: Record<string, string>
}

export type CoordinatorCrewAssignmentDraft =
  | {
      crewMode: 'own'
      foremanWorkerId: string | null
      workerIds: string[]
    }
  | {
      crewMode: 'subcontractor'
      subcontractorId: string | null
    }

export type ForemanDecisionDraft = {
  decision: 'approve' | 'requestRevision'
  note: string
  field: 'foremanBeforeNote' | 'foremanAfterNote'
}

export type CoordinatorFlowViewModel = {
  activeStepId: OrdersV2CoordinatorFlowStepId
  steps: OrdersV2CoordinatorTimelineStep[]
}

const validationSummaryKey = 'ordersV2.coordinatorFlow.validation.summary'

export function resolveCoordinatorActiveStep(timeline: OrdersV2CoordinatorTimeline): OrdersV2CoordinatorFlowStepId {
  if (COORDINATOR_FLOW_STEP_IDS.includes(timeline.activeStepId)) {
    return timeline.activeStepId
  }

  if (timeline.businessStatus === 'Zamkniete') {
    return 'completed'
  }

  if (timeline.businessStatus === 'Kara72h') {
    return 'exceptionDecision'
  }

  if (!timeline.specialistSnapshot.dataComplete) {
    return 'waitingForSpecialistData'
  }

  if (
    timeline.specialistSnapshot.warehouseTransportRequired
    && timeline.coordinatorSnapshot.warehouseDeliveryObjects.length === 0
  ) {
    return 'warehouseObjects'
  }

  if (timeline.businessStatus === 'WRealizacji') {
    return 'workDocumentationReview'
  }

  if (timeline.businessStatus === 'WystawianieFaktury') {
    if (timeline.executionSnapshot.modernizationProtocol?.state !== 'approved') {
      return 'workDocumentationReview'
    }

    return timeline.invoiceSnapshot.invoiceIssued ? 'paymentClose' : 'invoice'
  }

  if (timeline.businessStatus === 'FakturaWystawiona') {
    return 'paymentClose'
  }

  if (timeline.coordinatorSnapshot.estimatedAmount.trim().length === 0) {
    return 'estimate'
  }

  if (!timeline.coordinatorSnapshot.dataComplete) {
    return 'crewAssignment'
  }

  if (timeline.businessStatus === 'Gotowe72h') {
    return 'executionHandoff'
  }

  return timeline.activeStepId
}

export function buildCoordinatorFlowViewModel(timeline: OrdersV2CoordinatorTimeline): CoordinatorFlowViewModel {
  const activeStepId = resolveCoordinatorActiveStep(timeline)
  const activeIndex = COORDINATOR_FLOW_STEP_IDS.indexOf(activeStepId)

  return {
    activeStepId,
    steps: COORDINATOR_FLOW_STEP_IDS.map((stepId, index) => {
      const backendStep = timeline.steps.find((step) => step.stepId === stepId)
      return {
        stepId,
        status: resolveStepStatus(index, activeIndex),
        blockers: backendStep?.blockers ?? [],
      }
    }),
  }
}

export function validateWarehouseObjectsStep(items: OrdersV2WarehouseDeliveryObjectInput[]): CoordinatorFlowValidation {
  const fieldErrors: Record<string, string> = {}
  const seenNames = new Map<string, number>()
  items.forEach((item, index) => {
    const normalizedName = item.name.trim()
    if (normalizedName.length === 0) {
      fieldErrors[`objects.${index}.name`] = 'ordersV2.coordinatorFlow.warehouseObjects.errors.nameRequired'
      return
    }

    const duplicateKey = normalizedName.toLowerCase()
    if (seenNames.has(duplicateKey)) {
      fieldErrors[`objects.${index}.name`] = 'ordersV2.coordinatorFlow.warehouseObjects.errors.duplicateName'
    } else {
      seenNames.set(duplicateKey, index)
    }

    const quantity = item.quantity ?? 1
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
      fieldErrors[`objects.${index}.quantity`] = 'ordersV2.coordinatorFlow.warehouseObjects.errors.quantityRange'
    }
  })

  return buildValidation(fieldErrors)
}

export function validateEstimateStep(estimatedAmount: string): CoordinatorFlowValidation {
  const normalized = estimatedAmount.trim().replace(',', '.')
  const amount = Number(normalized)
  const fieldErrors: Record<string, string> = {}

  if (normalized.length === 0) {
    fieldErrors.estimatedAmount = 'ordersV2.coordinatorFlow.estimate.errors.amountRequired'
  } else if (!Number.isFinite(amount) || amount <= 0) {
    fieldErrors.estimatedAmount = 'ordersV2.coordinatorFlow.estimate.errors.amountPositive'
  }

  return buildValidation(fieldErrors)
}

export function validateCrewAssignmentStep(draft: CoordinatorCrewAssignmentDraft): CoordinatorFlowValidation {
  const fieldErrors: Record<string, string> = {}

  if (draft.crewMode === 'subcontractor') {
    if (!draft.subcontractorId) {
      fieldErrors.subcontractorId = 'ordersV2.coordinatorFlow.crew.errors.subcontractorRequired'
    }
    return buildValidation(fieldErrors)
  }

  if (!draft.foremanWorkerId) {
    fieldErrors.foremanWorkerId = 'ordersV2.coordinatorFlow.crew.errors.foremanRequired'
  } else if (!draft.workerIds.includes(draft.foremanWorkerId)) {
    fieldErrors.foremanWorkerId = 'ordersV2.coordinatorFlow.crew.errors.foremanMustBeSelected'
  }
  if (draft.workerIds.length === 0) {
    fieldErrors.workerIds = 'ordersV2.coordinatorFlow.crew.errors.workersRequired'
  }

  return buildValidation(fieldErrors)
}

export function validateForemanDecisionStep(draft: ForemanDecisionDraft): CoordinatorFlowValidation {
  const fieldErrors: Record<string, string> = {}
  if (draft.decision === 'requestRevision' && draft.note.trim().length === 0) {
    fieldErrors[draft.field] = 'ordersV2.coordinatorFlow.workDocumentation.foreman.errors.noteRequired'
  }

  return buildValidation(fieldErrors)
}

function resolveStepStatus(index: number, activeIndex: number): OrdersV2CoordinatorTimelineStepStatus {
  if (index < activeIndex) {
    return 'complete'
  }
  if (index === activeIndex) {
    return 'active'
  }
  return 'pending'
}

function buildValidation(fieldErrors: Record<string, string>): CoordinatorFlowValidation {
  return {
    summaryKey: validationSummaryKey,
    fieldErrors,
  }
}
