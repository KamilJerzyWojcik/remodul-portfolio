import type {
  OrdersV2BusinessStatus,
  OrdersV2CoordinatorDecisionItem,
  OrdersV2CoordinatorFlowStepId,
  OrdersV2CoordinatorForemanDuringSnapshot,
  OrdersV2CoordinatorForemanEvidenceSnapshot,
  OrdersV2CoordinatorForemanWorkflowSnapshot,
  OrdersV2CoordinatorTimeline,
} from '../ordersV2Api'
import {
  coordinatorBusinessStatusKey,
  coordinatorEventLabelKey,
} from './coordinatorFlowText'

type Translator = (key: string) => string

export type WorkDocumentationReviewActionState = {
  canGenerateWorkDocumentation: boolean
  canApproveWorkDocumentation: boolean
  canMarkExecutionDone: boolean
  blockerKey: string | null
}

export type ModernizationProtocolGenerateActionState = {
  canGenerate: boolean
  blockerKey: string | null
}

export type CoordinatorOverviewTimelineItem = OrdersV2CoordinatorDecisionItem & {
  groupedCount?: number
}

export function translateCoordinatorEventLabel(t: Translator, eventType: string): string {
  const key = coordinatorEventLabelKey(eventType)
  const label = t(key)
  if (label === key || label.startsWith('ordersV2.coordinatorFlow.')) {
    return t('ordersV2.coordinatorFlow.events.SystemEvent')
  }

  return label
}

export function buildCoordinatorOverviewTimelineItems(
  decisionItems: OrdersV2CoordinatorDecisionItem[],
): CoordinatorOverviewTimelineItem[] {
  const result: CoordinatorOverviewTimelineItem[] = []

  for (const item of decisionItems) {
    const normalizedItem: CoordinatorOverviewTimelineItem = {
      ...item,
      stepId: normalizeCoordinatorOverviewStep(item.eventType, item.stepId),
    }
    const groupEventType = overviewTimelineGroupEventType(item.eventType)

    if (!groupEventType) {
      result.push(normalizedItem)
      continue
    }

    const groupKey = overviewTimelineGroupKey(normalizedItem, groupEventType)
    const previous = result[result.length - 1]
    if (previous && overviewTimelineGroupKey(previous, previous.eventType) === groupKey) {
      previous.groupedCount = (previous.groupedCount ?? 1) + 1
      continue
    }

    result.push({
      ...normalizedItem,
      itemId: `${normalizedItem.itemId}:group`,
      eventType: groupEventType,
      groupedCount: 1,
    })
  }

  return result
}

export function coordinatorGeneratedWorkDocumentationPdfStatusKey(timeline: OrdersV2CoordinatorTimeline): string {
  const pdf = timeline.executionSnapshot.generatedWorkDocumentationPdf
  if (!pdf) return 'ordersV2.coordinatorFlow.workDocumentationStatus.generated.missing'
  if (pdf.isStale || pdf.status === 'stale') return 'ordersV2.coordinatorFlow.workDocumentationStatus.generated.stale'
  if (pdf.isDraft || pdf.status === 'draft') return 'ordersV2.coordinatorFlow.workDocumentationStatus.generated.draft'
  return 'ordersV2.coordinatorFlow.workDocumentationStatus.generated.current'
}

export function workDocumentationApprovalStatusKey(timeline: OrdersV2CoordinatorTimeline): string {
  const approval = timeline.executionSnapshot.workDocumentationApproval
  if (!approval) return 'ordersV2.coordinatorFlow.workDocumentationStatus.approval.missing'
  if (!approval.isValid) return 'ordersV2.coordinatorFlow.workDocumentationStatus.approval.invalid'
  if (approval.state === 'approved') return 'ordersV2.coordinatorFlow.workDocumentationStatus.approval.approved'
  return 'ordersV2.coordinatorFlow.workDocumentationStatus.approval.pending'
}

export function coordinatorSealedWorkDocumentationPdfStatusKey(timeline: OrdersV2CoordinatorTimeline): string {
  const pdf = timeline.executionSnapshot.sealedWorkDocumentationPdf
  if (!pdf) return 'ordersV2.coordinatorFlow.workDocumentationStatus.sealed.missing'
  return 'ordersV2.coordinatorFlow.workDocumentationStatus.sealed.sealed'
}

export function getCoordinatorForemanWorkflowSnapshot(
  timeline: OrdersV2CoordinatorTimeline,
): OrdersV2CoordinatorForemanWorkflowSnapshot {
  if (timeline.executionSnapshot.foremanWorkflow) {
    return timeline.executionSnapshot.foremanWorkflow
  }

  if (
    timeline.executionSnapshot.foremanWorkflowStatus === 'ZAMKNIETA'
    || timeline.executionSnapshot.workDocumentationReadyForSealing
    || timeline.executionSnapshot.generatedWorkDocumentationPdf !== null
    || timeline.executionSnapshot.executionDoneAt !== null
  ) {
    return {
      before: emptyEvidence('approved'),
      during: {
        status: 'complete',
        objectsCount: 0,
        croStatus: 'not_required',
        croQuantityKg: null,
        completedAt: timeline.executionSnapshot.executionDoneAt,
      },
      after: emptyEvidence('approved'),
      blockers: [],
    }
  }

  return {
    before: emptyEvidence('not_started'),
    during: {
      status: 'blocked',
      objectsCount: 0,
      croStatus: 'not_required',
      croQuantityKg: null,
      completedAt: null,
    },
    after: emptyEvidence('blocked'),
    blockers: ['FOREMAN_BEFORE_REQUIRED'],
  }
}

export function coordinatorForemanEvidenceStatusKey(
  status: OrdersV2CoordinatorForemanEvidenceSnapshot['status'],
): string {
  return `ordersV2.coordinatorFlow.workDocumentation.foreman.evidenceStatus.${status}`
}

export function coordinatorForemanDuringStatusKey(
  status: OrdersV2CoordinatorForemanDuringSnapshot['status'],
): string {
  return `ordersV2.coordinatorFlow.workDocumentation.foreman.duringStatus.${status}`
}

export function coordinatorForemanCroStatusKey(status: string): string {
  if (
    status === 'not_required'
    || status === 'missing'
    || status === 'complete'
    || status === 'pending_measurement'
    || status === 'deferred_to_coordinator'
    || status === 'measured'
    || status === 'confirmed_by_coordinator'
  ) {
    return `ordersV2.coordinatorFlow.workDocumentation.foreman.croStatus.${status}`
  }

  return 'ordersV2.coordinatorFlow.workDocumentation.foreman.croStatus.missing'
}

export function formatCoordinatorAmount(
  amount: string | null | undefined,
  language: 'pl' | 'en',
  missingValue: string,
): string {
  const normalized = amount?.trim().replace(/\s/g, '').replace(',', '.') ?? ''
  if (!normalized) return missingValue

  const numericAmount = Number(normalized)
  if (!Number.isFinite(numericAmount)) {
    return `${amount} PLN`
  }

  return new Intl.NumberFormat(language === 'pl' ? 'pl-PL' : 'en-US', {
    style: 'currency',
    currency: 'PLN',
    currencyDisplay: 'code',
  }).format(numericAmount)
}

export function coordinatorOperationalStatusKey(
  timeline: OrdersV2CoordinatorTimeline,
  activeStepId: OrdersV2CoordinatorFlowStepId,
): string {
  if (activeStepId === 'workDocumentationReview') {
    const actionState = resolveWorkDocumentationReviewActionState(timeline)
    if (actionState.blockerKey === 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForStartWorkDecision') {
      return 'ordersV2.coordinatorFlow.operationalStatus.waitingForemanStartDecision'
    }
    if (actionState.blockerKey === 'ordersV2.coordinatorFlow.workDocumentation.blockers.completeCoordinatorCro') {
      return 'ordersV2.coordinatorFlow.operationalStatus.completeCoordinatorCro'
    }
    if (actionState.blockerKey === 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForCroMeasurement') {
      return 'ordersV2.coordinatorFlow.operationalStatus.waitingForemanCroMeasurement'
    }
    if (actionState.blockerKey === 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForDemolitionCro') {
      return 'ordersV2.coordinatorFlow.operationalStatus.waitingForemanDemolitionCro'
    }
    if (actionState.blockerKey === 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForAfterWorkDecision') {
      return 'ordersV2.coordinatorFlow.operationalStatus.waitingForemanAfterWorkDecision'
    }
    if (actionState.blockerKey?.startsWith('ordersV2.coordinatorFlow.workDocumentation.blockers.waitingFor')) {
      return 'ordersV2.coordinatorFlow.operationalStatus.waitingForemanWorkDocumentation'
    }
    return 'ordersV2.coordinatorFlow.operationalStatus.workDocumentationReview'
  }

  return operationalStatusByStep[activeStepId] ?? coordinatorBusinessStatusKey(timeline.businessStatus as OrdersV2BusinessStatus)
}

export function resolveWorkDocumentationReviewActionState(timeline: OrdersV2CoordinatorTimeline): WorkDocumentationReviewActionState {
  const foremanWorkflow = getCoordinatorForemanWorkflowSnapshot(timeline)
  const foremanBlockerKey = resolveForemanBlockerKey(foremanWorkflow)
  const croBlockerKey = resolveCroCompletionBlockerKey(foremanWorkflow.during)
  const currentPdfReady = hasCurrentGeneratedWorkDocumentationPdf(timeline)
  const approvalReady = hasValidWorkDocumentationApproval(timeline)

  if (foremanBlockerKey) {
    return {
      canGenerateWorkDocumentation: false,
      canApproveWorkDocumentation: false,
      canMarkExecutionDone: false,
      blockerKey: foremanBlockerKey,
    }
  }

  if (croBlockerKey) {
    return {
      canGenerateWorkDocumentation: false,
      canApproveWorkDocumentation: false,
      canMarkExecutionDone: false,
      blockerKey: croBlockerKey,
    }
  }

  if (!currentPdfReady) {
    return {
      canGenerateWorkDocumentation: true,
      canApproveWorkDocumentation: false,
      canMarkExecutionDone: false,
      blockerKey: 'ordersV2.coordinatorFlow.workDocumentation.blockers.generateCurrentPdf',
    }
  }

  if (!approvalReady) {
    return {
      canGenerateWorkDocumentation: true,
      canApproveWorkDocumentation: true,
      canMarkExecutionDone: false,
      blockerKey: 'ordersV2.coordinatorFlow.workDocumentation.blockers.approveWorkDocumentation',
    }
  }

  if (!hasApprovedModernizationProtocol(timeline)) {
    return {
      canGenerateWorkDocumentation: false,
      canApproveWorkDocumentation: false,
      canMarkExecutionDone: false,
      blockerKey: 'ordersV2.coordinatorFlow.workDocumentation.blockers.approveModernizationProtocol',
    }
  }

  return {
    canGenerateWorkDocumentation: false,
    canApproveWorkDocumentation: false,
    canMarkExecutionDone: timeline.executionSnapshot.workDocumentationReadyForSealing,
    blockerKey: null,
  }
}

// Mirrors the backend gates enforced in
// OrdersGenerateModernizationProtocolPdfCommandHandlerEf. The coordinator
// may only generate the modernization protocol once K3 is approved and the
// work-documentation PDF has a valid coordinator approval.
export function resolveModernizationProtocolGenerateActionState(
  timeline: OrdersV2CoordinatorTimeline,
): ModernizationProtocolGenerateActionState {
  const protocolState = timeline.executionSnapshot.modernizationProtocol?.state ?? 'not-generated'
  if (protocolState === 'approved') {
    return {
      canGenerate: false,
      blockerKey: 'ordersV2.coordinatorFlow.modernizationProtocol.blockers.alreadyApproved',
    }
  }

  const foremanWorkflow = getCoordinatorForemanWorkflowSnapshot(timeline)
  const blockerKey = resolveForemanBlockerKey(foremanWorkflow)
    ?? resolveCroCompletionBlockerKey(foremanWorkflow.during)
    ?? resolveWorkDocumentationProtocolBlockerKey(timeline)
  return {
    canGenerate: blockerKey === null,
    blockerKey,
  }
}

function resolveWorkDocumentationProtocolBlockerKey(timeline: OrdersV2CoordinatorTimeline): string | null {
  if (!hasCurrentGeneratedWorkDocumentationPdf(timeline)) {
    return 'ordersV2.coordinatorFlow.modernizationProtocol.blockers.workDocumentationPdfRequired'
  }

  if (!hasValidWorkDocumentationApproval(timeline)) {
    return 'ordersV2.coordinatorFlow.modernizationProtocol.blockers.workDocumentationApprovalRequired'
  }

  return null
}

function resolveForemanBlockerKey(foremanWorkflow: OrdersV2CoordinatorForemanWorkflowSnapshot): string | null {
  const blocker = foremanWorkflow.blockers.find((item) => item !== 'FOREMAN_FINALIZATION_REQUIRED')
  if (blocker) {
    return coordinatorForemanWorkDocumentationBlockerKey(blocker)
  }

  if (foremanWorkflow.before.status === 'pending_review') {
    return 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForStartWorkDecision'
  }
  if (foremanWorkflow.before.status !== 'approved') {
    return 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForStartWork'
  }
  if (foremanWorkflow.during.status !== 'complete') {
    return 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForDemolitionCro'
  }
  if (foremanWorkflow.after.status === 'pending_review') {
    return 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForAfterWorkDecision'
  }
  if (foremanWorkflow.after.status !== 'approved') {
    return 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForAfterWork'
  }

  return null
}

function resolveCroCompletionBlockerKey(during: OrdersV2CoordinatorForemanDuringSnapshot): string | null {
  if (during.status !== 'complete') {
    return null
  }

  if (during.croStatus === 'deferred_to_coordinator') {
    return 'ordersV2.coordinatorFlow.workDocumentation.blockers.completeCoordinatorCro'
  }

  if (during.croStatus === 'pending_measurement' || during.croStatus === 'missing') {
    return 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForCroMeasurement'
  }

  return null
}

function coordinatorForemanWorkDocumentationBlockerKey(blocker: string): string {
  const blockerKeys: Record<string, string> = {
    FOREMAN_BEFORE_DECISION_REQUIRED: 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForStartWorkDecision',
    FOREMAN_BEFORE_REQUIRED: 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForStartWork',
    FOREMAN_DURING_REQUIRED: 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForDemolitionCro',
    FOREMAN_AFTER_DECISION_REQUIRED: 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForAfterWorkDecision',
    FOREMAN_AFTER_REQUIRED: 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForAfterWork',
    FOREMAN_FINALIZATION_REQUIRED: 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForAfterWork',
  }

  return blockerKeys[blocker] ?? 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForForeman'
}

function emptyEvidence(status: OrdersV2CoordinatorForemanEvidenceSnapshot['status']): OrdersV2CoordinatorForemanEvidenceSnapshot {
  return {
    status,
    photosCount: 0,
    submittedAt: null,
    decidedAt: null,
    decidedByRole: null,
    decisionNote: null,
  }
}

function hasCurrentGeneratedWorkDocumentationPdf(timeline: OrdersV2CoordinatorTimeline): boolean {
  const pdf = timeline.executionSnapshot.generatedWorkDocumentationPdf
  return Boolean(pdf && !pdf.isDraft && !pdf.isStale && pdf.status === 'current')
}

function hasValidWorkDocumentationApproval(timeline: OrdersV2CoordinatorTimeline): boolean {
  const approval = timeline.executionSnapshot.workDocumentationApproval
  return Boolean(approval && approval.isValid && approval.state === 'approved')
}

function hasApprovedModernizationProtocol(timeline: OrdersV2CoordinatorTimeline): boolean {
  return timeline.executionSnapshot.modernizationProtocol?.state === 'approved'
}

function overviewTimelineGroupEventType(eventType: string): string | null {
  if (
    eventType === 'ForemanMediaCompleted'
    || eventType === 'ForemanMediaTagsUpdated'
    || eventType === 'ForemanDuringShotUpserted'
  ) {
    return 'ForemanWorkDocumentationMediaGroup'
  }

  if (
    eventType === 'ForemanDuringObjectUpserted'
    || eventType === 'ForemanDuringCroGasSaved'
  ) {
    return 'ForemanWorkDocumentationDataGroup'
  }

  return null
}

function overviewTimelineGroupKey(item: Pick<CoordinatorOverviewTimelineItem, 'actorRole' | 'eventType' | 'occurredAt' | 'stepId'>, eventType: string): string {
  return [
    item.stepId,
    item.actorRole,
    eventType,
    item.occurredAt.slice(0, 16),
  ].join('|')
}

function normalizeCoordinatorOverviewStep(
  eventType: string,
  currentStepId: OrdersV2CoordinatorFlowStepId,
): OrdersV2CoordinatorFlowStepId {
  if (
    eventType.startsWith('Foreman')
    || eventType.startsWith('GeneratedWorkDocumentation')
    || eventType.startsWith('ModernizationProtocol')
    || eventType.startsWith('WorkDocumentation')
    || eventType.startsWith('ExecutionMarked')
  ) {
    return 'workDocumentationReview'
  }

  if (eventType.startsWith('Settlement') || eventType.startsWith('Invoice')) {
    return 'invoice'
  }

  if (eventType === 'OrderClosed') {
    return 'paymentClose'
  }

  return currentStepId
}

const operationalStatusByStep: Partial<Record<OrdersV2CoordinatorFlowStepId, string>> = {
  waitingForSpecialistData: 'ordersV2.coordinatorFlow.operationalStatus.waitingForSpecialistData',
  exceptionDecision: 'ordersV2.coordinatorFlow.operationalStatus.exceptionDecision',
  warehouseObjects: 'ordersV2.coordinatorFlow.operationalStatus.warehouseObjects',
  estimate: 'ordersV2.coordinatorFlow.operationalStatus.estimate',
  crewAssignment: 'ordersV2.coordinatorFlow.operationalStatus.crewAssignment',
  executionHandoff: 'ordersV2.coordinatorFlow.operationalStatus.executionHandoff',
  invoice: 'ordersV2.coordinatorFlow.operationalStatus.invoice',
  paymentClose: 'ordersV2.coordinatorFlow.operationalStatus.paymentClose',
  completed: 'ordersV2.coordinatorFlow.operationalStatus.completed',
}
