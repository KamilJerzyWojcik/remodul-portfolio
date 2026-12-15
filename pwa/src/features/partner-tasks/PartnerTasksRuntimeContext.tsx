import React, { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { isAbortError, isSessionLossApiError } from '../../shared/api/apiClient'
import { useAuth } from '../auth/AuthContext'
import { useOrdersRealtime } from '../tasks/OrdersRealtimeProvider'
import type { OrdersRealtimeEvent } from '../tasks/ordersRealtime'
import { isStaleOrdersRealtimeEvent } from '../tasks/ordersRuntimeRealtimeSync'
import { createPwaTasksRuntimeScopeKey } from '../tasks/tasksRuntimeScope'
import {
  decidePartnerAfterReview,
  decidePartnerBeforeReview,
  getPartnerTaskDetails,
  listPartnerTasks,
  uploadPartnerSignedModernizationProtocol,
} from './partnerTasksApi'
import { partnerTasksOfflineStore, type PartnerTasksOfflineStore, type PartnerTasksSnapshot } from './partnerTasksOfflineStore'
import {
  usePartnerTasksBootstrapSync,
  usePartnerTasksOnlineState,
  usePartnerTasksRealtimeCatchUp,
  usePartnerTasksRealtimeSubscription,
  usePartnerTasksSnapshotHydration,
} from './partnerTasksRuntimeHooks'
import {
  createEmptyRuntimeState,
  createPartnerTasksSnapshotFromState,
  normalizePartnerTaskBuckets,
  type PartnerTasksRuntimeState, type PartnerTasksRuntimeValue,
} from './partnerTasksRuntimeModel'
import {
  createPartnerReviewMutationId,
  createPartnerRealtimeDetailIds,
  loadOpenedDetails,
  maxLastSeenRealtimeEventId,
} from './partnerTasksRuntimeSync'
import type { PartnerReviewDecision, PartnerReviewFlow } from './partnerTaskTypes'

type SyncReason = 'bootstrap' | 'manual' | 'realtime' | 'reconnect'
type RefreshRequest = {
  generation: number
  ownerKey: string
  controller: AbortController
}

const PartnerTasksRuntimeContext = createContext<PartnerTasksRuntimeValue | null>(null)
export function PartnerTasksRuntimeProvider({
  children,
  store = partnerTasksOfflineStore,
}: {
  children: React.ReactNode
  store?: PartnerTasksOfflineStore
}) {
  const { session, sessionTrust, status, handleConfirmedSessionLoss } = useAuth()
  const realtime = useOrdersRealtime()
  const ownerKey = session?.ordersRole === 'Partner' ? createPwaTasksRuntimeScopeKey(session) : null
  const [state, setState] = useState<PartnerTasksRuntimeState>(() => createEmptyRuntimeState(typeof window === 'undefined' ? true : window.navigator.onLine))
  const stateRef = useRef(state)
  const ownerKeyRef = useRef(ownerKey)
  const refreshPromiseRef = useRef<Promise<void> | null>(null)
  const activeRefreshTokenRef = useRef(0)
  const activeRefreshRef = useRef<RefreshRequest | null>(null)
  const queuedReasonRef = useRef<SyncReason | null>(null)
  const queuedRealtimeEventIdRef = useRef<number | null>(null)
  const queuedRealtimeDetailOrderIdsRef = useRef(new Set<string>())
  const pendingReconnectRef = useRef(false)
  const hasSyncedCurrentOwnerRef = useRef(false)
  const runtimeGenerationRef = useRef(0)
  const hydratedOwnerKeyRef = useRef(ownerKey)
  const lastSeenRealtimeEventIdRef = useRef<number | null>(null)
  const openedDetailIdsRef = useRef(new Set<string>())

  useEffect(() => {
    stateRef.current = state
    lastSeenRealtimeEventIdRef.current = maxLastSeenRealtimeEventId(
      lastSeenRealtimeEventIdRef.current,
      state.lastSeenRealtimeEventId,
    )
  }, [state])

  useEffect(() => {
    ownerKeyRef.current = ownerKey
  }, [ownerKey])

  const cancelActiveRefresh = useCallback(() => {
    runtimeGenerationRef.current += 1
    activeRefreshRef.current?.controller.abort()
    activeRefreshRef.current = null
    activeRefreshTokenRef.current = 0
    refreshPromiseRef.current = null
    queuedReasonRef.current = null
    queuedRealtimeEventIdRef.current = null
    queuedRealtimeDetailOrderIdsRef.current.clear()
  }, [])

  const markRuntimeOnline = useCallback(() => {
    pendingReconnectRef.current = true
  }, [])

  const markRuntimeOffline = useCallback(() => {
    setState((current) => ({
      ...current,
      syncState: 'offline',
    }))
  }, [])

  const isOnline = usePartnerTasksOnlineState(cancelActiveRefresh, markRuntimeOffline, markRuntimeOnline)

  const isCurrentRefresh = useCallback((request: RefreshRequest) => {
    return (
      request.generation === runtimeGenerationRef.current
      && ownerKeyRef.current === request.ownerKey
    )
  }, [])

  usePartnerTasksSnapshotHydration({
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
  })

  const runRefresh = useCallback((reason: SyncReason = 'manual') => {
    if (!ownerKey || !session || status !== 'authenticated' || sessionTrust !== 'verified' || !isOnline) {
      return Promise.resolve()
    }

    if (refreshPromiseRef.current) {
      queuedReasonRef.current = reason === 'reconnect' ? 'reconnect' : queuedReasonRef.current ?? reason
      return refreshPromiseRef.current
    }

    const request: RefreshRequest = {
      generation: runtimeGenerationRef.current,
      ownerKey,
      controller: new AbortController(),
    }
    const refreshToken = activeRefreshTokenRef.current + 1
    const queuedRealtimeEventIdForRefresh = reason === 'realtime' ? queuedRealtimeEventIdRef.current : null
    const queuedRealtimeDetailOrderIdsForRefresh = reason === 'realtime'
      ? new Set(queuedRealtimeDetailOrderIdsRef.current)
      : new Set<string>()
    if (reason === 'realtime') {
      queuedRealtimeEventIdRef.current = null
      queuedRealtimeDetailOrderIdsRef.current.clear()
    }
    activeRefreshTokenRef.current = refreshToken
    activeRefreshRef.current = request

    const refreshPromise = (async () => {
      const startSyncState = reason === 'reconnect' ? 'reconnecting' : 'preparing'
      startTransition(() => {
        setState((current) => ({
          ...current,
          syncState: startSyncState,
        }))
      })

      try {
        const taskBuckets = normalizePartnerTaskBuckets(await listPartnerTasks(request.controller.signal))
        if (!isCurrentRefresh(request)) {
          return
        }

        const lastSeenRealtimeEventId = queuedRealtimeEventIdForRefresh == null
          ? lastSeenRealtimeEventIdRef.current
          : Math.max(lastSeenRealtimeEventIdRef.current ?? 0, queuedRealtimeEventIdForRefresh)
        const detailsByOrderId = await loadOpenedDetails(
          taskBuckets,
          stateRef.current.detailsByOrderId,
          createPartnerRealtimeDetailIds(
            taskBuckets,
            stateRef.current.detailsByOrderId,
            openedDetailIdsRef.current,
            null,
            queuedRealtimeDetailOrderIdsForRefresh,
          ),
        )
        if (!isCurrentRefresh(request)) {
          return
        }

        const snapshot: PartnerTasksSnapshot = {
          taskBuckets,
          detailsByOrderId,
          lastSuccessfulSyncAt: new Date().toISOString(),
          lastSeenRealtimeEventId: maxLastSeenRealtimeEventId(lastSeenRealtimeEventIdRef.current, lastSeenRealtimeEventId),
        }

        lastSeenRealtimeEventIdRef.current = snapshot.lastSeenRealtimeEventId ?? null
        await store.writeSnapshot(ownerKey, snapshot)
        if (!isCurrentRefresh(request)) {
          return
        }

        hasSyncedCurrentOwnerRef.current = true
        pendingReconnectRef.current = false
        const nextState: PartnerTasksRuntimeState = {
          isHydrated: true,
          hasOfflineSnapshot: true,
          canPersistOffline: stateRef.current.canPersistOffline,
          taskBuckets: snapshot.taskBuckets,
          detailsByOrderId: snapshot.detailsByOrderId,
          syncState: 'synced',
          lastSuccessfulSyncAt: snapshot.lastSuccessfulSyncAt,
          lastSeenRealtimeEventId: snapshot.lastSeenRealtimeEventId ?? null,
        }
        stateRef.current = nextState
        startTransition(() => {
          setState(nextState)
        })
      } catch (error) {
        if (isAbortError(error) || !isCurrentRefresh(request)) {
          return
        }

        if (isSessionLossApiError(error)) {
          handleConfirmedSessionLoss(reason === 'reconnect' ? 'reconnect' : 'generic')
          return
        }

        startTransition(() => {
          setState((current) => ({
            ...current,
            isHydrated: true,
            syncState: isOnline ? 'error' : 'offline',
          }))
        })
      } finally {
        if (activeRefreshRef.current === request) {
          activeRefreshRef.current = null
        }

        if (activeRefreshTokenRef.current === refreshToken) {
          activeRefreshTokenRef.current = 0
          refreshPromiseRef.current = null
          const queuedReason = queuedReasonRef.current
          queuedReasonRef.current = null
          if (queuedReason) {
            void runRefresh(queuedReason)
          }
        }
      }
    })()

    refreshPromiseRef.current = refreshPromise
    return refreshPromise
  }, [handleConfirmedSessionLoss, isCurrentRefresh, isOnline, ownerKey, session, sessionTrust, status, store])

  const refreshTaskDetails = useCallback(async (orderId: string) => {
    openedDetailIdsRef.current.add(orderId)
    if (!ownerKey || !session || status !== 'authenticated' || sessionTrust !== 'verified' || !isOnline) {
      return
    }

    const generation = runtimeGenerationRef.current
    try {
      const details = await getPartnerTaskDetails(orderId)
      if (generation !== runtimeGenerationRef.current || ownerKeyRef.current !== ownerKey) {
        return
      }

      const lastSuccessfulSyncAt = new Date().toISOString()
      const nextState: PartnerTasksRuntimeState = {
        ...stateRef.current,
        hasOfflineSnapshot: true,
        syncState: 'synced',
        lastSuccessfulSyncAt,
        detailsByOrderId: {
          ...stateRef.current.detailsByOrderId,
          [orderId]: details,
        },
      }
      const snapshot = createPartnerTasksSnapshotFromState(
        nextState,
        lastSuccessfulSyncAt,
        maxLastSeenRealtimeEventId(lastSeenRealtimeEventIdRef.current, nextState.lastSeenRealtimeEventId),
      )
      await store.writeSnapshot(ownerKey, snapshot)
      if (generation !== runtimeGenerationRef.current || ownerKeyRef.current !== ownerKey) {
        return
      }

      stateRef.current = {
        ...nextState,
        lastSeenRealtimeEventId: snapshot.lastSeenRealtimeEventId ?? null,
      }
      startTransition(() => {
        setState(stateRef.current)
      })
    } catch (error) {
      if (isSessionLossApiError(error)) {
        handleConfirmedSessionLoss('generic')
        return
      }

      startTransition(() => {
        setState((current) => ({
          ...current,
          syncState: isOnline ? 'error' : 'offline',
        }))
      })
    }
  }, [handleConfirmedSessionLoss, isOnline, ownerKey, session, sessionTrust, status, store])

  const decidePartnerReview = useCallback(async (
    orderId: string,
    flow: PartnerReviewFlow,
    input: PartnerReviewDecision,
  ) => {
    if (!session || status !== 'authenticated' || sessionTrust !== 'verified' || !isOnline) {
      return
    }

    const payload = {
      ...input,
      note: input.note?.trim() || undefined,
      mutationId: input.mutationId ?? createPartnerReviewMutationId(),
    }

    if (flow === 'before') {
      await decidePartnerBeforeReview(orderId, payload)
    } else {
      await decidePartnerAfterReview(orderId, payload)
    }

    await Promise.all([
      refreshTaskDetails(orderId),
      runRefresh('manual'),
    ])
  }, [isOnline, refreshTaskDetails, runRefresh, session, sessionTrust, status])

  const uploadSignedModernizationProtocol = useCallback(async (orderId: string, files: File | File[]) => {
    if (!session || status !== 'authenticated' || sessionTrust !== 'verified' || !isOnline) {
      return
    }

    await uploadPartnerSignedModernizationProtocol(orderId, files)
    await Promise.all([
      refreshTaskDetails(orderId),
      runRefresh('manual'),
    ])
  }, [isOnline, refreshTaskDetails, runRefresh, session, sessionTrust, status])

  const handleRealtimeEvent = useCallback((event: OrdersRealtimeEvent) => {
    if (!event.orderId) {
      return
    }

    const currentLastSeen = lastSeenRealtimeEventIdRef.current
    if (isStaleOrdersRealtimeEvent(currentLastSeen, event)) {
      return
    }

    const hasActiveRefresh = !!refreshPromiseRef.current

    if (event.eventId != null && event.eventId > 0) {
      queuedRealtimeEventIdRef.current = Math.max(queuedRealtimeEventIdRef.current ?? 0, event.eventId)
    }

    const current = stateRef.current
    const detailIds = createPartnerRealtimeDetailIds(
      current.taskBuckets,
      current.detailsByOrderId,
      openedDetailIdsRef.current,
      event,
    )
    for (const orderId of detailIds) {
      queuedRealtimeDetailOrderIdsRef.current.add(orderId)
    }

    if (hasActiveRefresh) {
      queuedReasonRef.current = queuedReasonRef.current ?? 'realtime'
    }
    void runRefresh('realtime')
  }, [runRefresh])

  const getRealtimeCatchUpAfterEventId = useCallback(() => lastSeenRealtimeEventIdRef.current ?? 0, [])

  usePartnerTasksBootstrapSync({
    hasSyncedCurrentOwnerRef,
    isHydrated: state.isHydrated,
    isOnline,
    ownerKey,
    pendingReconnectRef,
    runRefresh,
    sessionTrust,
    status,
  })
  usePartnerTasksRealtimeSubscription(realtime.subscribe, handleRealtimeEvent)
  usePartnerTasksRealtimeCatchUp({
    getAfterEventId: getRealtimeCatchUpAfterEventId,
    handleConfirmedSessionLoss,
    handleRealtimeEvent,
    isHydrated: state.isHydrated,
    isOnline,
    ownerKey,
    reconnectVersion: realtime.reconnectVersion,
    realtimeStatus: realtime.status,
    sessionTrust,
    status,
  })

  const value = useMemo<PartnerTasksRuntimeValue>(() => ({
    isHydrated: state.isHydrated,
    hasOfflineSnapshot: state.hasOfflineSnapshot,
    canPersistOffline: state.canPersistOffline,
    taskBuckets: state.taskBuckets,
    detailsByOrderId: state.detailsByOrderId,
    syncState: state.syncState,
    lastSuccessfulSyncAt: state.lastSuccessfulSyncAt,
    refreshTasks: () => runRefresh('manual'),
    refreshTaskDetails,
    decidePartnerReview,
    uploadSignedModernizationProtocol,
  }), [
    decidePartnerReview,
    refreshTaskDetails,
    runRefresh,
    state.canPersistOffline,
    state.detailsByOrderId,
    state.hasOfflineSnapshot,
    state.isHydrated,
    state.lastSuccessfulSyncAt,
    state.syncState,
    state.taskBuckets,
    uploadSignedModernizationProtocol,
  ])

  return <PartnerTasksRuntimeContext.Provider value={value}>{children}</PartnerTasksRuntimeContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePartnerTasksRuntime(): PartnerTasksRuntimeValue {
  const value = useContext(PartnerTasksRuntimeContext)
  if (!value) {
    throw new Error('usePartnerTasksRuntime must be used within <PartnerTasksRuntimeProvider>')
  }

  return value
}
