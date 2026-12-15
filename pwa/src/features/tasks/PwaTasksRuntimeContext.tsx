import React, { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { isAbortError, isSessionLossApiError } from '../../shared/api/apiClient'
import { useAuth } from '../auth/AuthContext'
import { useOrdersRealtime } from './OrdersRealtimeProvider'
import type { OrdersRealtimeEvent } from './ordersRealtime'
import {
  maxLastSeenRealtimeEventId,
  nextLastSeenRealtimeEventId,
  normalizeOrdersRuntimeOrderId,
} from './ordersRuntimeRealtimeSync'
import { decideOrdersInboxEvent } from '../_shared/ordersInboxRuntime/ordersInboxRefreshPolicy'
import { useOrdersRealtimeCatchUp } from './ordersRuntimeRealtimeCatchUp'
import { getForemanTaskDetail, listForemanTasks } from './tasksApi'
import { createPwaTasksRuntimeScopeKey } from './tasksRuntimeScope'
import type { ForemanTaskDetail, ForemanTaskListItem } from './taskTypes'
import { tasksOfflineStore, type PwaTasksOfflineStore, type PwaTasksSnapshot } from './tasksOfflineStore'

export type PwaTasksSyncState = 'preparing' | 'offline' | 'reconnecting' | 'synced' | 'error'

export type PwaTasksRuntimeValue = {
  isHydrated: boolean
  hasOfflineSnapshot: boolean
  canPersistOffline: boolean
  tasks: ForemanTaskListItem[]
  details: Record<string, ForemanTaskDetail>
  syncState: PwaTasksSyncState
  lastSuccessfulSyncAt: string | null
  refreshTasks: () => Promise<void>
  refreshTaskDetails: (orderId: string) => Promise<void>
  retainCompletedTaskDetail: (orderId: string) => void
}

type RuntimeState = {
  isHydrated: boolean
  hasOfflineSnapshot: boolean
  canPersistOffline: boolean
  tasks: ForemanTaskListItem[]
  details: Record<string, ForemanTaskDetail>
  syncState: PwaTasksSyncState
  lastSuccessfulSyncAt: string | null
  lastSeenRealtimeEventId: number | null
  outbox: PwaTasksSnapshot['outbox']
  retainedCompletedOrderIds: string[]
}

type SyncReason = 'bootstrap' | 'manual' | 'realtime' | 'reconnect'
type RefreshRequest = {
  generation: number
  ownerKey: string
  controller: AbortController
}

const PwaTasksRuntimeContext = createContext<PwaTasksRuntimeValue | null>(null)

function createEmptyRuntimeState(isOnline: boolean): RuntimeState {
  return {
    isHydrated: false,
    hasOfflineSnapshot: false,
    canPersistOffline: true,
    tasks: [],
    details: {},
    syncState: isOnline ? 'preparing' : 'offline',
    lastSuccessfulSyncAt: null,
    lastSeenRealtimeEventId: null,
    outbox: [],
    retainedCompletedOrderIds: [],
  }
}

function hasOfflineSnapshot(snapshot: PwaTasksSnapshot | null): boolean {
  return !!snapshot && snapshot.lastSuccessfulSyncAt !== null
}

function normalizeRetainedCompletedOrderIds(orderIds: readonly string[] | null | undefined): string[] {
  return Array.from(new Set((orderIds ?? []).map((orderId) => orderId.trim()).filter(Boolean)))
}

function getLastSeenRealtimeEventId(snapshot: PwaTasksSnapshot | null | RuntimeState): number | null {
  return snapshot?.lastSeenRealtimeEventId ?? null
}

async function fetchTaskDetails(tasks: ForemanTaskListItem[],
  signal: AbortSignal,
  currentDetails: Record<string, ForemanTaskDetail>,
  retainedCompletedOrderIds: readonly string[] = [],
): Promise<Record<string, ForemanTaskDetail>> {
  const currentTaskIds = new Set(tasks.map((task) => task.orderId))
  const retainedTaskIds = new Set(retainedCompletedOrderIds)
  const nextDetails: Record<string, ForemanTaskDetail> = {}

  for (const [orderId, detail] of Object.entries(currentDetails)) {
    if (currentTaskIds.has(orderId) || retainedTaskIds.has(orderId)) {
      nextDetails[orderId] = detail
    }
  }

  const detailResults = await Promise.allSettled(
    tasks.map(async (task) => ({
      orderId: task.orderId,
      detail: await getForemanTaskDetail(task.orderId, signal),
    })),
  )

  for (const result of detailResults) {
    if (result.status === 'fulfilled') {
      nextDetails[result.value.orderId] = result.value.detail
    } else if (isAbortError(result.reason)) {
      throw result.reason
    } else if (isSessionLossApiError(result.reason)) {
      throw result.reason
    }
  }

  return nextDetails
}

export function PwaTasksRuntimeProvider({
  children,
  store = tasksOfflineStore,
}: {
  children: React.ReactNode
  store?: PwaTasksOfflineStore
}) {
  const { session, sessionTrust, status, handleConfirmedSessionLoss } = useAuth()
  const {
    reconnectVersion: realtimeReconnectVersion,
    status: realtimeStatus,
    subscribe: subscribeRealtime,
  } = useOrdersRealtime()
  const ownerKey = createPwaTasksRuntimeScopeKey(session)
  const [isOnline, setIsOnline] = useState(() => (typeof window === 'undefined' ? true : window.navigator.onLine))
  const [state, setState] = useState<RuntimeState>(() => createEmptyRuntimeState(typeof window === 'undefined' ? true : window.navigator.onLine))
  const stateRef = useRef(state)
  const ownerKeyRef = useRef(ownerKey)
  const refreshPromiseRef = useRef<Promise<void> | null>(null)
  const activeRefreshTokenRef = useRef(0)
  const activeRefreshRef = useRef<RefreshRequest | null>(null)
  const queuedReasonRef = useRef<SyncReason | null>(null)
  const queuedRealtimeEventIdRef = useRef<number | null>(null)
  const pendingReconnectRef = useRef(false)
  const hasSyncedCurrentOwnerRef = useRef(false)
  const runtimeGenerationRef = useRef(0)
  const hydratedOwnerKeyRef = useRef(ownerKey)
  const lastSeenRealtimeEventIdRef = useRef<number | null>(null)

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
  }, [])

  const isCurrentRefresh = useCallback((request: RefreshRequest) => {
    return (
      request.generation === runtimeGenerationRef.current
      && ownerKeyRef.current === request.ownerKey
    )
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined
    }

    const handleOnline = () => {
      pendingReconnectRef.current = true
      setIsOnline(true)
    }

    const handleOffline = () => {
      cancelActiveRefresh()
      setIsOnline(false)
      setState((current) => ({
        ...current,
        syncState: 'offline',
      }))
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [cancelActiveRefresh])

  useEffect(() => {
    if (!ownerKey || status !== 'authenticated') {
      hydratedOwnerKeyRef.current = ownerKey
      lastSeenRealtimeEventIdRef.current = null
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
      hasSyncedCurrentOwnerRef.current = false
      pendingReconnectRef.current = false
    }
    cancelActiveRefresh()
    setState(createEmptyRuntimeState(isOnline))

    void (async () => {
      let canPersistOffline = false
      let snapshot: PwaTasksSnapshot | null = null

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

      lastSeenRealtimeEventIdRef.current = getLastSeenRealtimeEventId(snapshot)
      startTransition(() => {
        setState({
          isHydrated: true,
          hasOfflineSnapshot: hasOfflineSnapshot(snapshot),
          canPersistOffline,
          tasks: snapshot?.tasks ?? [],
          details: snapshot?.details ?? {},
          syncState: isOnline ? (hasOfflineSnapshot(snapshot) ? 'synced' : 'preparing') : 'offline',
          lastSuccessfulSyncAt: snapshot?.lastSuccessfulSyncAt ?? null,
          lastSeenRealtimeEventId: getLastSeenRealtimeEventId(snapshot),
          outbox: snapshot?.outbox ?? [],
          retainedCompletedOrderIds: normalizeRetainedCompletedOrderIds(snapshot?.retainedCompletedOrderIds),
        })
      })
    })()

    return () => {
      disposed = true
    }
  }, [cancelActiveRefresh, isOnline, ownerKey, status, store])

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
    activeRefreshTokenRef.current = refreshToken
    activeRefreshRef.current = request

    const refreshPromise = (async () => {
      const startSyncState: PwaTasksSyncState = reason === 'reconnect' ? 'reconnecting' : 'preparing'
      startTransition(() => {
        setState((current) => ({
          ...current,
          syncState: startSyncState,
        }))
      })

      try {
        const tasks = await listForemanTasks(request.controller.signal)
        if (!isCurrentRefresh(request)) {
          return
        }

        const details = await fetchTaskDetails(
          tasks,
          request.controller.signal,
          stateRef.current.details,
          stateRef.current.retainedCompletedOrderIds,
        )
        if (!isCurrentRefresh(request)) {
          return
        }

        const lastSeenRealtimeEventId = queuedRealtimeEventIdForRefresh == null
          ? lastSeenRealtimeEventIdRef.current
          : Math.max(lastSeenRealtimeEventIdRef.current ?? 0, queuedRealtimeEventIdForRefresh)
        const snapshot: PwaTasksSnapshot = {
          tasks,
          details,
          lastSuccessfulSyncAt: new Date().toISOString(),
          lastSeenRealtimeEventId: maxLastSeenRealtimeEventId(lastSeenRealtimeEventIdRef.current, lastSeenRealtimeEventId),
          outbox: stateRef.current.outbox,
          retainedCompletedOrderIds: stateRef.current.retainedCompletedOrderIds,
        }

        lastSeenRealtimeEventIdRef.current = snapshot.lastSeenRealtimeEventId ?? null
        await store.writeSnapshot(ownerKey, snapshot)
        if (!isCurrentRefresh(request)) {
          return
        }

        hasSyncedCurrentOwnerRef.current = true
        pendingReconnectRef.current = false
        if (
          queuedRealtimeEventIdForRefresh != null
          && queuedRealtimeEventIdRef.current != null
          && queuedRealtimeEventIdRef.current <= queuedRealtimeEventIdForRefresh
        ) {
          queuedRealtimeEventIdRef.current = null
        }

        const nextState: RuntimeState = {
          isHydrated: true,
          hasOfflineSnapshot: true,
          canPersistOffline: stateRef.current.canPersistOffline,
          tasks: snapshot.tasks,
          details: snapshot.details,
          syncState: 'synced',
          lastSuccessfulSyncAt: snapshot.lastSuccessfulSyncAt,
          lastSeenRealtimeEventId: snapshot.lastSeenRealtimeEventId ?? null,
          outbox: snapshot.outbox,
          retainedCompletedOrderIds: snapshot.retainedCompletedOrderIds ?? [],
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

  const refreshKnownOrderDetail = useCallback(async (event: OrdersRealtimeEvent) => {
    if (!ownerKey || !session || status !== 'authenticated' || sessionTrust !== 'verified' || !isOnline) {
      return
    }

    const eventLastSeen = nextLastSeenRealtimeEventId(lastSeenRealtimeEventIdRef.current, event)
    const generation = runtimeGenerationRef.current
    try {
      const detail = await getForemanTaskDetail(event.orderId)
      if (generation !== runtimeGenerationRef.current || ownerKeyRef.current !== ownerKey) {
        return
      }

      const current = stateRef.current
      const details = {
        ...current.details,
        [event.orderId]: detail,
      }
      const snapshot: PwaTasksSnapshot = {
        tasks: current.tasks,
        details,
        lastSuccessfulSyncAt: current.lastSuccessfulSyncAt,
        lastSeenRealtimeEventId: maxLastSeenRealtimeEventId(lastSeenRealtimeEventIdRef.current, eventLastSeen),
        outbox: current.outbox,
        retainedCompletedOrderIds: current.retainedCompletedOrderIds,
      }

      lastSeenRealtimeEventIdRef.current = snapshot.lastSeenRealtimeEventId ?? null
      await store.writeSnapshot(ownerKey, snapshot)
      if (generation !== runtimeGenerationRef.current || ownerKeyRef.current !== ownerKey) {
        return
      }

      const nextState: RuntimeState = {
        ...stateRef.current,
        details,
        hasOfflineSnapshot: true,
        lastSeenRealtimeEventId: snapshot.lastSeenRealtimeEventId ?? null,
        retainedCompletedOrderIds: snapshot.retainedCompletedOrderIds ?? [],
        syncState: 'synced',
      }
      stateRef.current = nextState
      startTransition(() => {
        setState(nextState)
      })
    } catch (error) {
      if (isSessionLossApiError(error)) {
        handleConfirmedSessionLoss('generic')
      }
    }
  }, [handleConfirmedSessionLoss, isOnline, ownerKey, session, sessionTrust, status, store])

  const refreshTaskListFromRealtime = useCallback(async (event: OrdersRealtimeEvent) => {
    if (!ownerKey || !session || status !== 'authenticated' || sessionTrust !== 'verified' || !isOnline) {
      return
    }

    const eventLastSeen = nextLastSeenRealtimeEventId(lastSeenRealtimeEventIdRef.current, event)
    const generation = runtimeGenerationRef.current
    try {
      const tasks = await listForemanTasks()
      if (generation !== runtimeGenerationRef.current || ownerKeyRef.current !== ownerKey) {
        return
      }

      const taskIds = new Set(tasks.map((task) => task.orderId))
      const retainedTaskIds = new Set(stateRef.current.retainedCompletedOrderIds)
      const currentDetails = Object.fromEntries(
        Object.entries(stateRef.current.details).filter(([orderId]) => taskIds.has(orderId) || retainedTaskIds.has(orderId)),
      )
      const details = await fetchTaskDetails(
        tasks,
        new AbortController().signal,
        currentDetails,
        stateRef.current.retainedCompletedOrderIds,
      )
      if (generation !== runtimeGenerationRef.current || ownerKeyRef.current !== ownerKey) {
        return
      }

      const snapshot: PwaTasksSnapshot = {
        tasks,
        details,
        lastSuccessfulSyncAt: new Date().toISOString(),
        lastSeenRealtimeEventId: maxLastSeenRealtimeEventId(lastSeenRealtimeEventIdRef.current, eventLastSeen),
        outbox: stateRef.current.outbox,
        retainedCompletedOrderIds: stateRef.current.retainedCompletedOrderIds,
      }

      lastSeenRealtimeEventIdRef.current = snapshot.lastSeenRealtimeEventId ?? null
      await store.writeSnapshot(ownerKey, snapshot)
      if (generation !== runtimeGenerationRef.current || ownerKeyRef.current !== ownerKey) {
        return
      }

      hasSyncedCurrentOwnerRef.current = true
      const nextState: RuntimeState = {
        ...stateRef.current,
        hasOfflineSnapshot: true,
        tasks: snapshot.tasks,
        details: snapshot.details,
        lastSuccessfulSyncAt: snapshot.lastSuccessfulSyncAt,
        lastSeenRealtimeEventId: snapshot.lastSeenRealtimeEventId ?? null,
        retainedCompletedOrderIds: snapshot.retainedCompletedOrderIds ?? [],
        syncState: 'synced',
      }
      stateRef.current = nextState
      startTransition(() => {
        setState(nextState)
      })
    } catch (error) {
      if (isSessionLossApiError(error)) {
        handleConfirmedSessionLoss('generic')
      }
    }
  }, [handleConfirmedSessionLoss, isOnline, ownerKey, session, sessionTrust, status, store])

  const handleRealtimeEvent = useCallback((event: OrdersRealtimeEvent) => {
    if (!event.orderId) {
      return
    }

    const current = stateRef.current
    const retained = new Set(current.retainedCompletedOrderIds.map(normalizeOrdersRuntimeOrderId))
    const isRetained = (orderId: string) => retained.has(normalizeOrdersRuntimeOrderId(orderId))
    // Centralized decision shared by every role runtime (see ordersInboxRefreshPolicy).
    // Worker keeps a flat list, so `alwaysRefreshList: false` — a known/listed order is a
    // targeted detail refresh, while an unknown order falls back to a full list refresh.
    // Retained-completed orders are excluded from both the listed and detail sets so their
    // events fall back to a list refresh (drops them once the backend removes them), matching
    // the historical worker behaviour.
    const decision = decideOrdersInboxEvent({
      event,
      lastSeenEventId: lastSeenRealtimeEventIdRef.current,
      listedOrderIds: current.tasks.map((task) => task.orderId).filter((orderId) => !isRetained(orderId)),
      detailOrderIds: Object.keys(current.details).filter((orderId) => !isRetained(orderId)),
      openedOrderIds: [],
      alwaysRefreshList: false,
    })

    if (decision.stale) {
      return
    }

    if (refreshPromiseRef.current) {
      if (event.eventId != null) {
        queuedRealtimeEventIdRef.current = Math.max(queuedRealtimeEventIdRef.current ?? 0, event.eventId)
      }
      queuedReasonRef.current = queuedReasonRef.current ?? 'realtime'
      return
    }

    void (decision.refreshDetailOrderId ? refreshKnownOrderDetail(event) : refreshTaskListFromRealtime(event))
  }, [refreshKnownOrderDetail, refreshTaskListFromRealtime])

  useEffect(() => {
    if (!ownerKey || !isOnline || status !== 'authenticated' || sessionTrust !== 'verified' || !state.isHydrated) {
      return
    }

    if (pendingReconnectRef.current) {
      void runRefresh('reconnect')
      return
    }

    if (!hasSyncedCurrentOwnerRef.current) {
      void runRefresh('bootstrap')
    }
  }, [isOnline, ownerKey, runRefresh, sessionTrust, state.isHydrated, status])

  useEffect(() => {
    return subscribeRealtime(handleRealtimeEvent)
  }, [handleRealtimeEvent, subscribeRealtime])

  const retainCompletedTaskDetail = useCallback((orderId: string) => {
    const retainedOrderId = orderId.trim()
    if (!ownerKey || !retainedOrderId) {
      return
    }

    const current = stateRef.current
    if (!current.details[retainedOrderId]) {
      return
    }

    const retainedCompletedOrderIds = normalizeRetainedCompletedOrderIds([
      ...current.retainedCompletedOrderIds,
      retainedOrderId,
    ])
    const lastSuccessfulSyncAt = current.lastSuccessfulSyncAt ?? new Date().toISOString()
    const snapshot: PwaTasksSnapshot = {
      tasks: current.tasks,
      details: current.details,
      lastSuccessfulSyncAt,
      lastSeenRealtimeEventId: current.lastSeenRealtimeEventId,
      outbox: current.outbox,
      retainedCompletedOrderIds,
    }
    const nextState: RuntimeState = {
      ...current,
      hasOfflineSnapshot: true,
      lastSuccessfulSyncAt,
      retainedCompletedOrderIds,
    }

    stateRef.current = nextState
    startTransition(() => {
      setState(nextState)
    })
    void store.writeSnapshot(ownerKey, snapshot).catch(() => undefined)
  }, [ownerKey, store])

  const refreshTaskDetails = useCallback(async (orderId: string) => {
    const normalizedOrderId = orderId.trim()
    if (!normalizedOrderId || !ownerKey || !session || status !== 'authenticated' || sessionTrust !== 'verified' || !isOnline) {
      return
    }

    const generation = runtimeGenerationRef.current
    try {
      const detail = await getForemanTaskDetail(normalizedOrderId)
      if (generation !== runtimeGenerationRef.current || ownerKeyRef.current !== ownerKey) {
        return
      }

      const current = stateRef.current
      const lastSuccessfulSyncAt = new Date().toISOString()
      const details = {
        ...current.details,
        [normalizedOrderId]: detail,
      }
      const nextState: RuntimeState = {
        ...current,
        details,
        hasOfflineSnapshot: true,
        lastSuccessfulSyncAt,
        syncState: 'synced',
      }
      const snapshot: PwaTasksSnapshot = {
        tasks: nextState.tasks,
        details: nextState.details,
        lastSuccessfulSyncAt,
        lastSeenRealtimeEventId: nextState.lastSeenRealtimeEventId,
        outbox: nextState.outbox,
        retainedCompletedOrderIds: nextState.retainedCompletedOrderIds,
      }

      stateRef.current = nextState
      startTransition(() => {
        setState(nextState)
      })
      await store.writeSnapshot(ownerKey, snapshot).catch(() => undefined)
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

  const refreshTasks = useCallback(() => runRefresh('manual'), [runRefresh])

  const getRealtimeCatchUpAfterEventId = useCallback(() => lastSeenRealtimeEventIdRef.current ?? 0, [])
  const handleRealtimeCatchUpEvents = useCallback((events: readonly OrdersRealtimeEvent[]) => {
    for (const event of events) {
      handleRealtimeEvent(event)
    }
  }, [handleRealtimeEvent])

  useOrdersRealtimeCatchUp({
    authStatus: status,
    getAfterEventId: getRealtimeCatchUpAfterEventId,
    isHydrated: state.isHydrated,
    isOnline,
    onEvents: handleRealtimeCatchUpEvents,
    onSessionLoss: handleConfirmedSessionLoss,
    ownerKey,
    reconnectVersion: realtimeReconnectVersion,
    realtimeStatus,
    sessionTrust,
  })

  const value = useMemo<PwaTasksRuntimeValue>(() => ({
    isHydrated: state.isHydrated,
    hasOfflineSnapshot: state.hasOfflineSnapshot,
    canPersistOffline: state.canPersistOffline,
    tasks: state.tasks,
    details: state.details,
    syncState: state.syncState,
    lastSuccessfulSyncAt: state.lastSuccessfulSyncAt,
    refreshTasks,
    refreshTaskDetails,
    retainCompletedTaskDetail,
  }), [
    refreshTaskDetails,
    refreshTasks,
    retainCompletedTaskDetail,
    state.canPersistOffline,
    state.details,
    state.hasOfflineSnapshot,
    state.isHydrated,
    state.lastSuccessfulSyncAt,
    state.syncState,
    state.tasks,
  ])

  return <PwaTasksRuntimeContext.Provider value={value}>{children}</PwaTasksRuntimeContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePwaTasksRuntime(): PwaTasksRuntimeValue {
  const value = useContext(PwaTasksRuntimeContext)
  if (!value) {
    throw new Error('usePwaTasksRuntime must be used within <PwaTasksRuntimeProvider>')
  }

  return value
}
