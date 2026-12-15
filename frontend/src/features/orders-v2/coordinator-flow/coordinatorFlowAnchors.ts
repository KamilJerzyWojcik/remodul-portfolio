import type { OrdersV2CoordinatorFlowStepId } from '../ordersV2Api'

export const COORDINATOR_CALENDAR_RETURN_TO = 'coordinator-calendar'
export const COORDINATOR_WORK_DOCUMENTATION_CRO_ANCHOR = 'cro'

export type CoordinatorReturnTo = typeof COORDINATOR_CALENDAR_RETURN_TO

const STEP_SECTION_IDS: Record<OrdersV2CoordinatorFlowStepId, string> = {
  waitingForSpecialistData: 'coordinator-specialist-data',
  exceptionDecision: 'coordinator-exception',
  warehouseObjects: 'coordinator-warehouse-objects',
  estimate: 'coordinator-estimate',
  crewAssignment: 'coordinator-crew',
  executionHandoff: 'coordinator-execution-start',
  workDocumentationReview: 'coordinator-work-documentation',
  invoice: 'coordinator-invoice',
  paymentClose: 'coordinator-payment',
  completed: 'coordinator-summary',
}

export function coordinatorFlowSectionId(stepId: OrdersV2CoordinatorFlowStepId): string {
  return STEP_SECTION_IDS[stepId]
}

export function resolveCoordinatorReturnTo(search: string): CoordinatorReturnTo | null {
  const params = new URLSearchParams(search)
  return params.get('returnTo') === COORDINATOR_CALENDAR_RETURN_TO
    ? COORDINATOR_CALENDAR_RETURN_TO
    : null
}

export function coordinatorReturnHref(returnTo: CoordinatorReturnTo | null): string {
  return returnTo === COORDINATOR_CALENDAR_RETURN_TO
    ? '/orders-v2/coordinator/calendar'
    : '/orders-v2/coordinator'
}

export function coordinatorOrderHref(orderId: string, returnTo: CoordinatorReturnTo | null): string {
  return `/orders-v2/orders/${orderId}${coordinatorReturnSearch(returnTo)}`
}

export function coordinatorOrderSubpageHref(
  orderId: string,
  subpage: 'overview' | 'documents' | 'workDocumentation',
  returnTo: CoordinatorReturnTo | null,
): string {
  const pathSegment = subpage === 'workDocumentation' ? 'work-documentation' : subpage
  return `/orders-v2/orders/${orderId}/${pathSegment}${coordinatorReturnSearch(returnTo)}`
}

export function coordinatorWorkDocumentationCroHref(
  orderId: string,
  returnTo: CoordinatorReturnTo | null,
): string {
  return `${coordinatorOrderSubpageHref(orderId, 'workDocumentation', returnTo)}#${COORDINATOR_WORK_DOCUMENTATION_CRO_ANCHOR}`
}

export function coordinatorFlowStepHref(
  orderId: string,
  stepId: OrdersV2CoordinatorFlowStepId,
  returnTo: CoordinatorReturnTo | null = null,
): string {
  return `${coordinatorOrderHref(orderId, returnTo)}#${coordinatorFlowSectionId(stepId)}`
}

function coordinatorReturnSearch(returnTo: CoordinatorReturnTo | null): string {
  return returnTo === COORDINATOR_CALENDAR_RETURN_TO
    ? `?returnTo=${COORDINATOR_CALENDAR_RETURN_TO}`
    : ''
}
