import type { OrdersRealtimeEvent } from '../../tasks/ordersRealtime'
import {
  isDetailInvalidatingChangeKind,
  isStaleOrdersRealtimeEvent,
  nextLastSeenRealtimeEventId,
  normalizeOrdersRuntimeOrderId,
  shouldRefreshOrderDetailFromRealtime,
} from '../../tasks/ordersRuntimeRealtimeSync'

function containsNormalized(orderIds: Iterable<string>, normalizedOrderId: string): boolean {
  for (const orderId of orderIds) {
    if (normalizeOrdersRuntimeOrderId(orderId) === normalizedOrderId) {
      return true
    }
  }

  return false
}

/**
 * Single, framework-free policy that every role runtime shares to turn an inbound
 * `OrderChanged` event into refresh intent. Replaces the four divergent per-context
 * queue strategies (eventId-only, orderId-set, pending-array+drain, inline full refresh).
 */
export type OrdersInboxEventDecision = {
  /** Event id is at or below the consumed cursor: a duplicate from multi-group fan-out. */
  stale: boolean
  /** A fresh, list-affecting change: refetch the list so membership/bucket changes show. */
  refreshList: boolean
  /** The specific order whose detail we already hold/opened/list and should refetch. */
  refreshDetailOrderId: string | null
  /**
   * Candidate cursor after this event. The runtime commits it to state only AFTER a
   * successful refetch, so an unconsumed event stays recoverable through catch-up.
   */
  nextLastSeenEventId: number | null
}

export function decideOrdersInboxEvent(input: {
  event: OrdersRealtimeEvent
  lastSeenEventId: number | null
  listedOrderIds: Iterable<string>
  detailOrderIds: Iterable<string>
  openedOrderIds?: Iterable<string>
  /**
   * When true (default) any fresh, detail-invalidating event refetches the list — the
   * proven behaviour of bucketed roles (partner/warehouseman/coordinator) whose list
   * membership and ordering can shift on every status change. When false (worker flat
   * list), the list is refetched only when the event targets an order that is NOT
   * currently listed (new order / StartExecution / a completed order leaving the list),
   * so known-order events stay a targeted detail refresh.
   */
  alwaysRefreshList?: boolean
}): OrdersInboxEventDecision {
  const { event, lastSeenEventId, listedOrderIds, detailOrderIds, openedOrderIds, alwaysRefreshList = true } = input

  if (!event.orderId) {
    return { stale: false, refreshList: false, refreshDetailOrderId: null, nextLastSeenEventId: lastSeenEventId }
  }

  if (isStaleOrdersRealtimeEvent(lastSeenEventId, event)) {
    return { stale: true, refreshList: false, refreshDetailOrderId: null, nextLastSeenEventId: lastSeenEventId }
  }

  const normalizedOrderId = normalizeOrdersRuntimeOrderId(event.orderId)
  const isListed = containsNormalized(listedOrderIds, normalizedOrderId)
  const refreshList = isDetailInvalidatingChangeKind(event.changeKind) && (alwaysRefreshList || !isListed)
  const refreshDetail = shouldRefreshOrderDetailFromRealtime({
    event,
    currentDetailOrderIds: detailOrderIds,
    listedOrderIds,
    openedOrderIds,
  })

  return {
    stale: false,
    refreshList,
    refreshDetailOrderId: refreshDetail ? event.orderId : null,
    nextLastSeenEventId: nextLastSeenRealtimeEventId(lastSeenEventId, event),
  }
}
