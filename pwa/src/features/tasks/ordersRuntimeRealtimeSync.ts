import type { OrdersRealtimeStatus } from './OrdersRealtimeProvider'
import type { OrdersRealtimeEvent } from './ordersRealtime'

export const ORDERS_REALTIME_CHANGE_KIND = {
  Workflow: 'workflow',
  WorkDocumentationPdf: 'work_documentation_pdf',
  WorkDocumentationApproval: 'work_documentation_approval',
  ModernizationProtocol: 'modernization_protocol',
} as const

const DETAIL_INVALIDATING_CHANGE_KINDS = new Set<string>([
  ORDERS_REALTIME_CHANGE_KIND.Workflow,
  ORDERS_REALTIME_CHANGE_KIND.WorkDocumentationPdf,
  ORDERS_REALTIME_CHANGE_KIND.WorkDocumentationApproval,
  ORDERS_REALTIME_CHANGE_KIND.ModernizationProtocol,
])

export function normalizeOrdersRuntimeOrderId(orderId: string): string {
  return orderId.trim().toLowerCase()
}

export function isDetailInvalidatingChangeKind(changeKind: string): boolean {
  return DETAIL_INVALIDATING_CHANGE_KINDS.has(changeKind)
}

export function nextLastSeenRealtimeEventId(current: number | null, event: OrdersRealtimeEvent): number | null {
  if (event.eventId == null || event.eventId <= 0) {
    return current
  }

  return Math.max(current ?? 0, event.eventId)
}

export function maxLastSeenRealtimeEventId(current: number | null, next: number | null): number | null {
  if (current == null) {
    return next
  }

  if (next == null) {
    return current
  }

  return Math.max(current, next)
}

export function isStaleOrdersRealtimeEvent(currentLastSeenEventId: number | null, event: OrdersRealtimeEvent): boolean {
  return event.eventId != null
    && event.eventId > 0
    && currentLastSeenEventId != null
    && event.eventId <= currentLastSeenEventId
}

export function shouldRunOrdersRealtimeCatchUp(status: OrdersRealtimeStatus): boolean {
  return status === 'connected' || status === 'error'
}

export function shouldRefreshOrderDetailFromRealtime({
  event,
  currentDetailOrderIds,
  listedOrderIds,
  openedOrderIds,
}: {
  event: OrdersRealtimeEvent
  currentDetailOrderIds: Iterable<string>
  listedOrderIds?: Iterable<string>
  openedOrderIds?: Iterable<string>
}): boolean {
  if (!event.orderId) {
    return false
  }

  const eventOrderId = normalizeOrdersRuntimeOrderId(event.orderId)
  if (containsNormalizedOrderId(currentDetailOrderIds, eventOrderId)) {
    return true
  }

  if (openedOrderIds && containsNormalizedOrderId(openedOrderIds, eventOrderId)) {
    return true
  }

  return DETAIL_INVALIDATING_CHANGE_KINDS.has(event.changeKind)
    && !!listedOrderIds
    && containsNormalizedOrderId(listedOrderIds, eventOrderId)
}

function containsNormalizedOrderId(orderIds: Iterable<string>, normalizedOrderId: string): boolean {
  for (const orderId of orderIds) {
    if (normalizeOrdersRuntimeOrderId(orderId) === normalizedOrderId) {
      return true
    }
  }

  return false
}
