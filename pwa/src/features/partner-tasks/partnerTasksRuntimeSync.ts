import type { OrdersRealtimeEvent } from '../tasks/ordersRealtime'
import {
  maxLastSeenRealtimeEventId,
  nextLastSeenRealtimeEventId,
} from '../tasks/ordersRuntimeRealtimeSync'
import { decideOrdersInboxEvent } from '../_shared/ordersInboxRuntime/ordersInboxRefreshPolicy'
import { getPartnerTaskDetails } from './partnerTasksApi'
import {
  flattenPartnerTaskBuckets,
  keepDetailsForTaskBuckets,
} from './partnerTasksRuntimeModel'
import type { PartnerTaskBuckets, PartnerTaskDetails } from './partnerTaskTypes'

export function getLastSeenRealtimeEventId(snapshot: { lastSeenRealtimeEventId?: number | null } | null): number | null {
  return snapshot?.lastSeenRealtimeEventId ?? null
}

export { maxLastSeenRealtimeEventId, nextLastSeenRealtimeEventId }

export function createPartnerReviewMutationId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function hasOfflineSnapshot(snapshot: { lastSuccessfulSyncAt: string | null } | null): boolean {
  return !!snapshot && snapshot.lastSuccessfulSyncAt !== null
}

export async function loadOpenedDetails(taskBuckets: PartnerTaskBuckets,
  currentDetails: Record<string, PartnerTaskDetails>,
  openedDetailIds: Set<string>,
): Promise<Record<string, PartnerTaskDetails>> {
  const taskIds = new Set(flattenPartnerTaskBuckets(taskBuckets).map((task) => task.orderId))
  const openedTaskIds = [...openedDetailIds].filter((orderId) => taskIds.has(orderId))
  if (openedTaskIds.length === 0) {
    return keepDetailsForTaskBuckets(currentDetails, taskBuckets)
  }

  const detailEntries = await Promise.all(openedTaskIds.map(async (orderId) => [
    orderId,
    await getPartnerTaskDetails(orderId),
  ] as const))

  return {
    ...keepDetailsForTaskBuckets(currentDetails, taskBuckets),
    ...Object.fromEntries(detailEntries),
  }
}

export function createPartnerRealtimeDetailIds(
  taskBuckets: PartnerTaskBuckets,
  currentDetails: Record<string, PartnerTaskDetails>,
  openedDetailIds: Set<string>,
  event?: OrdersRealtimeEvent | null,
  extraDetailIds: Iterable<string> = [],
): Set<string> {
  const detailIds = new Set(openedDetailIds)
  for (const orderId of extraDetailIds) {
    detailIds.add(orderId)
  }

  if (event) {
    // Staleness is gated by the caller (handleRealtimeEvent), so pass a null cursor here
    // to reuse only the centralized detail-refresh decision.
    const decision = decideOrdersInboxEvent({
      event,
      lastSeenEventId: null,
      detailOrderIds: Object.keys(currentDetails),
      listedOrderIds: flattenPartnerTaskBuckets(taskBuckets).map((task) => task.orderId),
      openedOrderIds: openedDetailIds,
    })
    if (decision.refreshDetailOrderId) {
      detailIds.add(decision.refreshDetailOrderId)
    }
  }

  return detailIds
}
