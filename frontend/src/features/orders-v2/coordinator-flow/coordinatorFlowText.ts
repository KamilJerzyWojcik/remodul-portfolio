import type {
  OrdersV2BusinessStatus,
  OrdersV2CoordinatorFlowStepId,
  OrdersV2ModernizationProtocolState,
} from '../ordersV2Api'

export function coordinatorStepTitleKey(stepId: OrdersV2CoordinatorFlowStepId): string {
  return `ordersV2.coordinatorFlow.steps.${stepId}.title`
}

export function coordinatorStepDescriptionKey(stepId: OrdersV2CoordinatorFlowStepId): string {
  return `ordersV2.coordinatorFlow.steps.${stepId}.description`
}

export function coordinatorBusinessStatusKey(status: OrdersV2BusinessStatus): string {
  return `ordersV2.coordinatorFlow.businessStatus.${status}`
}

export function coordinatorModernizationProtocolStatusKey(status: OrdersV2ModernizationProtocolState): string {
  const statusKeyByState: Record<OrdersV2ModernizationProtocolState, string> = {
    'not-generated': 'notGenerated',
    'awaiting-signature': 'awaitingSignature',
    'signed-pending-review': 'signedPendingReview',
    'revision-requested': 'revisionRequested',
    approved: 'approved',
  }

  return `ordersV2.coordinatorFlow.modernizationProtocol.status.${statusKeyByState[status]}`
}

export function coordinatorEventLabelKey(eventType: string): string {
  return `ordersV2.coordinatorFlow.events.${eventType}`
}
