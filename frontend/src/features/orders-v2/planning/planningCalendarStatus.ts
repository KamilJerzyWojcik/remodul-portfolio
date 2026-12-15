import type {
  OrdersV2PlanningCalendarItem,
  OrdersV2PlanningCompletenessStatus,
} from '../ordersV2Api'

export type OrdersV2PlanningOrdersRole = 'Specjalista' | 'Koordynator' | 'Podwykonawca'

export function statusLabelKey(
  status: OrdersV2PlanningCompletenessStatus,
  ordersRole: OrdersV2PlanningOrdersRole,
): string {
  switch (status) {
    case 'MissingDetails':
      return 'ordersV2.planning.status.missingDetails'
    case 'MissingEstimate':
      return ordersRole === 'Specjalista'
        ? 'ordersV2.planning.status.awaitingEstimate'
        : 'ordersV2.planning.status.missingEstimate'
    case 'ReadyToStartExecution':
      return 'ordersV2.planning.status.readyToStartExecution'
    case 'AwaitingWorkDocumentationSeal':
      return 'ordersV2.planning.status.awaitingWorkDocumentationSeal'
    case 'AwaitingModernizationProtocol':
      return 'ordersV2.planning.status.awaitingModernizationProtocol'
    case 'Complete':
      return 'ordersV2.planning.status.complete'
    case 'Invoiced':
      return 'ordersV2.planning.status.invoiced'
    default:
      return 'ordersV2.planning.status.missingDetails'
  }
}

export function statusBadgeClass(status: OrdersV2PlanningCompletenessStatus): string {
  switch (status) {
    case 'MissingDetails':
      return 'status-badge status-badge--missing-details'
    case 'MissingEstimate':
      return 'status-badge status-badge--missing-estimate'
    case 'ReadyToStartExecution':
      return 'status-badge status-badge--ready'
    case 'AwaitingWorkDocumentationSeal':
      return 'status-badge status-badge--awaiting-work-documentation-seal'
    case 'AwaitingModernizationProtocol':
      return 'status-badge status-badge--awaiting-modernization-protocol'
    case 'Complete':
      return 'status-badge status-badge--complete'
    case 'Invoiced':
      return 'status-badge status-badge--invoiced'
    default:
      return 'status-badge status-badge--missing-details'
  }
}

export function statusCardClass(status: OrdersV2PlanningCompletenessStatus): string {
  switch (status) {
    case 'MissingDetails':
      return 'status-card status-card--missing-details'
    case 'MissingEstimate':
      return 'status-card status-card--missing-estimate'
    case 'ReadyToStartExecution':
      return 'status-card status-card--ready'
    case 'AwaitingWorkDocumentationSeal':
      return 'status-card status-card--awaiting-work-documentation-seal'
    case 'AwaitingModernizationProtocol':
      return 'status-card status-card--awaiting-modernization-protocol'
    case 'Invoiced':
      return 'status-card status-card--invoiced'
    default:
      return 'status-card status-card--default'
  }
}

export function statusPreviewClass(status: OrdersV2PlanningCompletenessStatus): string {
  switch (status) {
    case 'MissingDetails':
      return 'status-preview status-preview--missing-details'
    case 'MissingEstimate':
      return 'status-preview status-preview--missing-estimate'
    case 'ReadyToStartExecution':
      return 'status-preview status-preview--ready'
    case 'AwaitingWorkDocumentationSeal':
      return 'status-preview status-preview--awaiting-work-documentation-seal'
    case 'AwaitingModernizationProtocol':
      return 'status-preview status-preview--awaiting-modernization-protocol'
    case 'Invoiced':
      return 'status-preview status-preview--invoiced'
    default:
      return 'status-preview status-preview--default'
  }
}

export function planningStatus(entry: OrdersV2PlanningCalendarItem): OrdersV2PlanningCompletenessStatus {
  if (entry.calendarCompletenessStatus === 'Complete' && entry.businessStatus === 'Gotowe72h') {
    return 'ReadyToStartExecution'
  }

  return entry.calendarCompletenessStatus
}

export function priorityWeight(status: OrdersV2PlanningCompletenessStatus): number {
  switch (status) {
    case 'MissingDetails':
      return 0
    case 'MissingEstimate':
      return 1
    case 'ReadyToStartExecution':
      return 2
    case 'AwaitingWorkDocumentationSeal':
      return 3
    case 'AwaitingModernizationProtocol':
      return 4
    case 'Complete':
      return 7
    case 'Invoiced':
      return 8
    default:
      return 9
  }
}

export function nextStepKey(
  status: OrdersV2PlanningCompletenessStatus,
  ordersRole: OrdersV2PlanningOrdersRole,
): string | null {
  switch (status) {
    case 'MissingDetails':
      return 'ordersV2.planning.nextStep.fillDetails'
    case 'MissingEstimate':
      return ordersRole === 'Specjalista'
        ? 'ordersV2.planning.nextStep.dataComplete'
        : 'ordersV2.planning.nextStep.addEstimate'
    case 'ReadyToStartExecution':
      return 'ordersV2.planning.nextStep.startExecution'
    case 'AwaitingWorkDocumentationSeal':
      return 'ordersV2.planning.nextStep.sealWorkDocumentation'
    case 'AwaitingModernizationProtocol':
      return 'ordersV2.planning.nextStep.awaitModernizationProtocol'
    default:
      return null
  }
}

export function resolveStatusLabelKey(
  fallbackKey: string,
  status: OrdersV2PlanningCompletenessStatus,
  ordersRole: OrdersV2PlanningOrdersRole,
): string {
  if (status === 'MissingEstimate') {
    return statusLabelKey(status, ordersRole)
  }

  return fallbackKey
}

export function resolveActionLabelKey(
  fallbackKey: string,
  status: OrdersV2PlanningCompletenessStatus,
  ordersRole: OrdersV2PlanningOrdersRole,
): string {
  if (status === 'MissingEstimate' && fallbackKey === 'ordersV2.planning.nextStep.addEstimate') {
    return nextStepKey(status, ordersRole) ?? fallbackKey
  }

  return fallbackKey
}

export function isCriticalStatus(status: OrdersV2PlanningCompletenessStatus): boolean {
  return status === 'MissingDetails'
    || status === 'MissingEstimate'
    || status === 'ReadyToStartExecution'
    || status === 'AwaitingWorkDocumentationSeal'
    || status === 'AwaitingModernizationProtocol'
}
