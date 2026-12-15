import { useEffect, useRef } from 'react'
import { createOrdersV2RealtimeConnection, type OrdersV2RealtimeConnection } from './ordersV2Realtime'

export type ActorInboxRefresh = (orderIds: ReadonlySet<string>) => void | Promise<void>

export type UseActorInboxRealtimeRefreshOptions = {
  onError?: () => void
  createConnection?: () => OrdersV2RealtimeConnection
}

/**
 * Subscribes to the orders realtime hub via the actor inbox group and invokes
 * `onRefresh` whenever an OrderChanged event arrives, coalescing bursts so only
 * one refresh runs at a time (queued order ids are drained in a single pass).
 *
 * Mirrors the live-refresh pattern from useCoordinatorDispatchBoardPage so that
 * list/board screens (dashboard, planner, planning calendar, dispatch board)
 * share one implementation instead of duplicating connection + coalesce logic.
 *
 * The connection is created once on mount; `onRefresh`/`onError` are read through
 * refs so callers can pass fresh closures (e.g. depending on the current date
 * window) without tearing down and re-establishing the SignalR connection.
 */
export function useActorInboxRealtimeRefresh(
  onRefresh: ActorInboxRefresh,
  options?: UseActorInboxRealtimeRefreshOptions,
): void {
  const onRefreshRef = useRef(onRefresh)
  onRefreshRef.current = onRefresh
  const onErrorRef = useRef(options?.onError)
  onErrorRef.current = options?.onError
  const createConnectionRef = useRef(options?.createConnection ?? createOrdersV2RealtimeConnection)

  useEffect(() => {
    let disposed = false
    let reloading = false
    let queued = false
    const queuedOrderIds = new Set<string>()
    const connection = createConnectionRef.current()

    async function runRealtimeRefresh(orderId: string) {
      if (disposed) return
      queuedOrderIds.add(orderId)
      if (reloading) {
        queued = true
        return
      }

      reloading = true
      try {
        do {
          queued = false
          const orderIdsToRefresh = new Set(queuedOrderIds)
          queuedOrderIds.clear()
          await onRefreshRef.current(orderIdsToRefresh)
          if (disposed) return
        } while (queued && !disposed)
      } catch {
        if (!disposed) onErrorRef.current?.()
      } finally {
        reloading = false
      }
    }

    void connection.startActorInbox((event) => {
      if (!event.orderId) return
      void runRealtimeRefresh(event.orderId)
    }).catch(() => {
      if (!disposed) onErrorRef.current?.()
    })

    return () => {
      disposed = true
      void connection.stop()
    }
  }, [])
}
