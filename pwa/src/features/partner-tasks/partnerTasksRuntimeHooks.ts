import { startTransition, useCallback, useEffect, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import type { AuthStatus, SessionTrust } from '../auth/AuthContext'
import type { OrdersRealtimeHandler, OrdersRealtimeStatus } from '../tasks/OrdersRealtimeProvider'
import type { OrdersRealtimeEvent } from '../tasks/ordersRealtime'
import { useOrdersRealtimeCatchUp } from '../tasks/ordersRuntimeRealtimeCatchUp'
import type { PartnerTasksOfflineStore, PartnerTasksSnapshot } from './partnerTasksOfflineStore'
import { createEmptyRuntimeState, normalizePartnerTasksSnapshot, type PartnerTasksRuntimeState } from './partnerTasksRuntimeModel'
import { getLastSeenRealtimeEventId, hasOfflineSnapshot } from './partnerTasksRuntimeSync'

type PartnerTasksRefreshReason = 'bootstrap' | 'manual' | 'realtime' | 'reconnect'

export function usePartnerTasksOnlineState(
  cancelActiveRefresh: () => void,
  onOffline: () => void,
  onOnline: () => void,
): boolean {
  const [isOnline, setIsOnline] = useState(() => (typeof window === 'undefined' ? true : window.navigator.onLine))

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined
    }

    const handleOnline = () => {
      onOnline()
      setIsOnline(true)
    }

    const handleOffline = () => {
      cancelActiveRefresh()
      onOffline()
      setIsOnline(false)
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [cancelActiveRefresh, onOffline, onOnline])

  return isOnline
}

export function usePartnerTasksSnapshotHydration({
  cancelActiveRefresh,
  hasSyncedCurrentOwnerRef,
  hydratedOwnerKeyRef,
  isOnline,
  lastSeenRealtimeEventIdRef,
  openedDetailIdsRef,
  ownerKey,
  pendingReconnectRef,
  setState,
  stateRef,
  status,
  store,
}: {
  cancelActiveRefresh: () => void
  hasSyncedCurrentOwnerRef: MutableRefObject<boolean>
  hydratedOwnerKeyRef: MutableRefObject<string | null>
  isOnline: boolean
  lastSeenRealtimeEventIdRef: MutableRefObject<number | null>
  openedDetailIdsRef: MutableRefObject<Set<string>>
  ownerKey: string | null
  pendingReconnectRef: MutableRefObject<boolean>
  setState: Dispatch<SetStateAction<PartnerTasksRuntimeState>>
  stateRef: MutableRefObject<PartnerTasksRuntimeState>
  status: AuthStatus
  store: PartnerTasksOfflineStore
}) {
  useEffect(() => {
    if (!ownerKey || status !== 'authenticated') {
      hydratedOwnerKeyRef.current = ownerKey
      lastSeenRealtimeEventIdRef.current = null
      openedDetailIdsRef.current.clear()
      cancelActiveRefresh()
      hasSyncedCurrentOwnerRef.current = false
      pendingReconnectRef.current = false
      setState(createEmptyRuntimeState(isOnline))
      return
    }

    const ownerChanged = hydratedOwnerKeyRef.current !== ownerKey
    let disposed = false
    hydratedOwnerKeyRef.current = ownerKey
    if (ownerChanged) {
      lastSeenRealtimeEventIdRef.current = null
      openedDetailIdsRef.current.clear()
      hasSyncedCurrentOwnerRef.current = false
      pendingReconnectRef.current = false
    }
    cancelActiveRefresh()
    setState(createEmptyRuntimeState(isOnline))

    void (async () => {
      let canPersistOffline = false
      let snapshot: PartnerTasksSnapshot | null = null

      try {
        canPersistOffline = await store.canPersistOffline()
      } catch {
        canPersistOffline = false
      }

      try {
        snapshot = await store.readSnapshot(ownerKey)
      } catch {
        snapshot = null
        canPersistOffline = false
      }

      if (disposed) {
        return
      }

      const normalizedSnapshot = snapshot ? normalizePartnerTasksSnapshot(snapshot) : null
      lastSeenRealtimeEventIdRef.current = getLastSeenRealtimeEventId(normalizedSnapshot)
      const nextState: PartnerTasksRuntimeState = {
        isHydrated: true,
        hasOfflineSnapshot: hasOfflineSnapshot(normalizedSnapshot),
        canPersistOffline,
        taskBuckets: normalizedSnapshot?.taskBuckets ?? createEmptyRuntimeState(isOnline).taskBuckets,
        detailsByOrderId: normalizedSnapshot?.detailsByOrderId ?? {},
        syncState: isOnline ? (hasOfflineSnapshot(normalizedSnapshot) ? 'synced' : 'preparing') : 'offline',
        lastSuccessfulSyncAt: normalizedSnapshot?.lastSuccessfulSyncAt ?? null,
        lastSeenRealtimeEventId: getLastSeenRealtimeEventId(normalizedSnapshot),
      }
      stateRef.current = nextState
      startTransition(() => {
        setState(nextState)
      })
    })()

    return () => {
      disposed = true
    }
  }, [
    cancelActiveRefresh,
    hasSyncedCurrentOwnerRef,
    hydratedOwnerKeyRef,
    isOnline,
    lastSeenRealtimeEventIdRef,
    openedDetailIdsRef,
    ownerKey,
    pendingReconnectRef,
    setState,
    stateRef,
    status,
    store,
  ])
}

export function usePartnerTasksBootstrapSync({
  hasSyncedCurrentOwnerRef,
  isHydrated,
  isOnline,
  ownerKey,
  pendingReconnectRef,
  runRefresh,
  sessionTrust,
  status,
}: {
  hasSyncedCurrentOwnerRef: MutableRefObject<boolean>
  isHydrated: boolean
  isOnline: boolean
  ownerKey: string | null
  pendingReconnectRef: MutableRefObject<boolean>
  runRefresh: (reason?: PartnerTasksRefreshReason) => Promise<void>
  sessionTrust: SessionTrust
  status: AuthStatus
}) {
  useEffect(() => {
    if (!ownerKey || !isOnline || status !== 'authenticated' || sessionTrust !== 'verified' || !isHydrated) {
      return
    }

    if (pendingReconnectRef.current) {
      void runRefresh('reconnect')
      return
    }

    if (!hasSyncedCurrentOwnerRef.current) {
      void runRefresh('bootstrap')
    }
  }, [hasSyncedCurrentOwnerRef, isHydrated, isOnline, ownerKey, pendingReconnectRef, runRefresh, sessionTrust, status])
}

export function usePartnerTasksRealtimeSubscription(
  subscribe: (handler: OrdersRealtimeHandler) => () => void,
  handleRealtimeEvent: OrdersRealtimeHandler,
) {
  useEffect(() => subscribe(handleRealtimeEvent), [handleRealtimeEvent, subscribe])
}

export function usePartnerTasksRealtimeCatchUp({
  getAfterEventId,
  handleConfirmedSessionLoss,
  handleRealtimeEvent,
  isHydrated,
  isOnline,
  ownerKey,
  reconnectVersion,
  realtimeStatus,
  sessionTrust,
  status,
}: {
  getAfterEventId: () => number
  handleConfirmedSessionLoss: (mode?: 'generic' | 'reconnect') => void
  handleRealtimeEvent: (event: OrdersRealtimeEvent) => void
  isHydrated: boolean
  isOnline: boolean
  ownerKey: string | null
  reconnectVersion: number
  realtimeStatus: OrdersRealtimeStatus
  sessionTrust: SessionTrust
  status: AuthStatus
}) {
  const handleRealtimeEvents = useCallback((events: readonly OrdersRealtimeEvent[]) => {
    for (const event of events) {
      handleRealtimeEvent(event)
    }
  }, [handleRealtimeEvent])

  useOrdersRealtimeCatchUp({
    authStatus: status,
    getAfterEventId,
    isHydrated,
    isOnline,
    onEvents: handleRealtimeEvents,
    onSessionLoss: handleConfirmedSessionLoss,
    ownerKey,
    reconnectVersion,
    realtimeStatus,
    sessionTrust,
  })
}
