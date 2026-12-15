import React, { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, isAbortError, isSessionLossApiError } from '../../shared/api/apiClient'
import { useAuth } from '../auth/AuthContext'
import { useOrdersRealtime } from '../tasks/OrdersRealtimeProvider'
import type { OrdersRealtimeEvent } from '../tasks/ordersRealtime'
import { useOrdersRealtimeCatchUp } from '../tasks/ordersRuntimeRealtimeCatchUp'
import { createPwaTasksRuntimeScopeKey } from '../tasks/tasksRuntimeScope'
import {
  isStaleOrdersRealtimeEvent,
  maxLastSeenRealtimeEventId,
  nextLastSeenRealtimeEventId,
} from '../tasks/ordersRuntimeRealtimeSync'
import { getWarehousemanObjectDetail, getWarehousemanTaskDetails, listWarehousemanTasks } from './warehousemanTasksApi'
import {
  createWarehousemanObjectDetailKey,
  loadOpenedDetails,
  loadOpenedObjectDetails,
} from './warehousemanTasksRuntimeHelpers'
import {
  warehousemanTasksOfflineStore,
  type WarehousemanTasksOfflineStore,
  type WarehousemanTasksSnapshot,
} from './warehousemanTasksOfflineStore'
import type { WarehousemanObjectDetail, WarehousemanTaskDetails, WarehousemanTaskListItem } from './warehousemanTaskTypes'

export type WarehousemanTasksSyncState = 'preparing' | 'offline' | 'reconnecting' | 'synced' | 'error'
export type WarehousemanDetailStatus = 'idle' | 'loading' | 'loaded' | 'not_found' | 'error'

export type WarehousemanTasksRuntimeValue = {
  isHydrated: boolean
  hasOfflineSnapshot: boolean
  canPersistOffline: boolean
  tasks: WarehousemanTaskListItem[]
  detailsByOrderId: Record<string, WarehousemanTaskDetails>
  objectDetailsByKey: Record<string, WarehousemanObjectDetail>
  taskDetailStatusByOrderId: Record<string, WarehousemanDetailStatus>
  objectDetailStatusByKey: Record<string, WarehousemanDetailStatus>
  syncState: WarehousemanTasksSyncState
  lastSuccessfulSyncAt: string | null
  refreshTasks: () => Promise<void>
  refreshTaskDetails: (orderId: string) => Promise<void>
  refreshObjectDetail: (orderId: string, objectId: string) => Promise<void>
}

type RuntimeState = {
  isHydrated: boolean
  hasOfflineSnapshot: boolean
  canPersistOffline: boolean
  tasks: WarehousemanTaskListItem[]
  detailsByOrderId: Record<string, WarehousemanTaskDetails>
  objectDetailsByKey: Record<string, WarehousemanObjectDetail>
  taskDetailStatusByOrderId: Record<string, WarehousemanDetailStatus>
  objectDetailStatusByKey: Record<string, WarehousemanDetailStatus>
  syncState: WarehousemanTasksSyncState
  lastSuccessfulSyncAt: string | null
  lastSeenRealtimeEventId: number | null
}

type SyncReason = 'bootstrap' | 'manual' | 'realtime' | 'reconnect'

type RefreshRequest = {
  generation: number
  ownerKey: string
  controller: AbortController
}

const WarehousemanTasksRuntimeContext = createContext<WarehousemanTasksRuntimeValue | null>(null)

function createEmptyRuntimeState(isOnline: boolean): RuntimeState {
  return {
    isHydrated: false,
    hasOfflineSnapshot: false,
    canPersistOffline: true,
    tasks: [],
    detailsByOrderId: {},
    objectDetailsByKey: {},
    taskDetailStatusByOrderId: {},
    objectDetailStatusByKey: {},
    syncState: isOnline ? 'preparing' : 'offline',
    lastSuccessfulSyncAt: null,
    lastSeenRealtimeEventId: null,
  }
}

function createLoadedDetailStatuses<TDetail>(
  detailsByKey: Record<string, TDetail> | undefined,
): Record<string, WarehousemanDetailStatus> {
  return Object.fromEntries(Object.keys(detailsByKey ?? {}).map((key) => [key, 'loaded' as const]))
}

function getFailedDetailStatus(error: unknown): WarehousemanDetailStatus {
  return error instanceof ApiError && error.status === 404 ? 'not_found' : 'error'
}

function omitRecordKey<TValue>(records: Record<string, TValue>, key: string): Record<string, TValue> {
  const nextRecords = { ...records }
  delete nextRecords[key]
  return nextRecords
}

function hasOfflineSnapshot(snapshot: WarehousemanTasksSnapshot | null): boolean {
  return !!snapshot && snapshot.lastSuccessfulSyncAt !== null
}

function getLastSeenRealtimeEventId(snapshot: WarehousemanTasksSnapshot | null | RuntimeState): number | null {
  return snapshot?.lastSeenRealtimeEventId ?? null
}

export function WarehousemanTasksRuntimeProvider({
  children,
  store = warehousemanTasksOfflineStore,
}: {
  children: React.ReactNode
  store?: WarehousemanTasksOfflineStore
}) {
  const { session, sessionTrust, status, handleConfirmedSessionLoss } = useAuth()
  const {
    reconnectVersion: realtimeReconnectVersion,
    status: realtimeStatus,
    subscribe: subscribeRealtime,
  } = useOrdersRealtime()
  const ownerKey = session?.ordersRole === 'Magazynier' ? createPwaTasksRuntimeScopeKey(session) : null
  const [isOnline, setIsOnline] = useState(() => (typeof window === 'undefined' ? true : window.navigator.onLine))
  const [state, setState] = useState<RuntimeState>(() => createEmptyRuntimeState(typeof window === 'undefined' ? true : window.navigator.onLine))
  const stateRef = useRef(state)
  const ownerKeyRef = useRef(ownerKey)
  const refreshPromiseRef = useRef<Promise<void> | null>(null)
  const activeRefreshRef = useRef<RefreshRequest | null>(null)
  const activeRefreshTokenRef = useRef(0)
  const queuedReasonRef = useRef<SyncReason | null>(null)
  const queuedRealtimeEventIdRef = useRef<number | null>(null)
  const pendingReconnectRef = useRef(false)
  const hasSyncedCurrentOwnerRef = useRef(false)
  const runtimeGenerationRef = useRef(0)
  const hydratedOwnerKeyRef = useRef(ownerKey)
  const lastSeenRealtimeEventIdRef = useRef<number | null>(null)
  const openedDetailIdsRef = useRef(new Set<string>())
  const openedObjectDetailKeysRef = useRef(new Set<string>())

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
      openedDetailIdsRef.current.clear()
      openedObjectDetailKeysRef.current.clear()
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
      openedObjectDetailKeysRef.current.clear()
      hasSyncedCurrentOwnerRef.current = false
      pendingReconnectRef.current = false
    }
    cancelActiveRefresh()
    setState(createEmptyRuntimeState(isOnline))

    void (async () => {
      let canPersistOffline = false
      let snapshot: WarehousemanTasksSnapshot | null = null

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
          detailsByOrderId: snapshot?.detailsByOrderId ?? {},
          objectDetailsByKey: snapshot?.objectDetailsByKey ?? {},
          taskDetailStatusByOrderId: createLoadedDetailStatuses(snapshot?.detailsByOrderId),
          objectDetailStatusByKey: createLoadedDetailStatuses(snapshot?.objectDetailsByKey),
          syncState: isOnline ? (hasOfflineSnapshot(snapshot) ? 'synced' : 'preparing') : 'offline',
          lastSuccessfulSyncAt: snapshot?.lastSuccessfulSyncAt ?? null,
          lastSeenRealtimeEventId: getLastSeenRealtimeEventId(snapshot),
        })
      })
    })()

    return () => {
      disposed = true
    }
  }, [cancelActiveRefresh, isOnline, ownerKey, status, store])

  const runRefresh = useCallback((reason: SyncReason = 'manual', eventLastSeen: number | null = null) => {
    if (!ownerKey || !session || status !== 'authenticated' || sessionTrust !== 'verified' || !isOnline) {
      return Promise.resolve()
    }

    if (refreshPromiseRef.current) {
      queuedReasonRef.current = reason === 'reconnect' ? 'reconnect' : queuedReasonRef.current ?? reason
      queuedRealtimeEventIdRef.current = maxLastSeenRealtimeEventId(queuedRealtimeEventIdRef.current, eventLastSeen)
      return refreshPromiseRef.current
    }

    const request: RefreshRequest = {
      generation: runtimeGenerationRef.current,
      ownerKey,
      controller: new AbortController(),
    }
    const refreshToken = activeRefreshTokenRef.current + 1
    activeRefreshTokenRef.current = refreshToken
    activeRefreshRef.current = request

    const refreshPromise = (async () => {
      const startSyncState: WarehousemanTasksSyncState = reason === 'reconnect' ? 'reconnecting' : 'preparing'
      startTransition(() => {
        setState((current) => ({
          ...current,
          syncState: startSyncState,
        }))
      })

      try {
        const tasks = await listWarehousemanTasks(request.controller.signal)
        if (!isCurrentRefresh(request)) {
          return
        }

        const detailsByOrderId = await loadOpenedDetails(
          tasks,
          stateRef.current.detailsByOrderId,
          openedDetailIdsRef.current,
        )
        if (!isCurrentRefresh(request)) {
          return
        }

        const objectDetailsByKey = await loadOpenedObjectDetails(
          tasks,
          stateRef.current.objectDetailsByKey,
          openedObjectDetailKeysRef.current,
        )
        if (!isCurrentRefresh(request)) {
          return
        }

        const lastSeenRealtimeEventId = maxLastSeenRealtimeEventId(lastSeenRealtimeEventIdRef.current, eventLastSeen)
        const snapshot: WarehousemanTasksSnapshot = {
          tasks,
          detailsByOrderId,
          objectDetailsByKey,
          lastSuccessfulSyncAt: new Date().toISOString(),
          lastSeenRealtimeEventId,
        }

        await store.writeSnapshot(ownerKey, snapshot)
        if (!isCurrentRefresh(request)) {
          return
        }

        lastSeenRealtimeEventIdRef.current = snapshot.lastSeenRealtimeEventId ?? null
        hasSyncedCurrentOwnerRef.current = true
        pendingReconnectRef.current = false

        const nextState: RuntimeState = {
          isHydrated: true,
          hasOfflineSnapshot: true,
          canPersistOffline: stateRef.current.canPersistOffline,
          tasks: snapshot.tasks,
          detailsByOrderId: snapshot.detailsByOrderId,
          objectDetailsByKey: snapshot.objectDetailsByKey ?? {},
          taskDetailStatusByOrderId: createLoadedDetailStatuses(snapshot.detailsByOrderId),
          objectDetailStatusByKey: createLoadedDetailStatuses(snapshot.objectDetailsByKey),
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
          const queuedEventLastSeen = queuedRealtimeEventIdRef.current
          queuedReasonRef.current = null
          queuedRealtimeEventIdRef.current = null
          if (queuedReason) {
            void runRefresh(queuedReason, queuedEventLastSeen)
          }
        }
      }
    })()

    refreshPromiseRef.current = refreshPromise
    return refreshPromise
  }, [
    handleConfirmedSessionLoss,
    isCurrentRefresh,
    isOnline,
    ownerKey,
    session,
    sessionTrust,
    status,
    store,
  ])

  const refreshTasks = useCallback(async () => {
    if (refreshPromiseRef.current) {
      queuedReasonRef.current = queuedReasonRef.current ?? 'manual'
      await refreshPromiseRef.current
    }

    await runRefresh('manual')
  }, [runRefresh])

  const refreshTaskDetails = useCallback(async (orderId: string) => {
    openedDetailIdsRef.current.add(orderId)
    if (!ownerKey || !session || status !== 'authenticated' || sessionTrust !== 'verified' || !isOnline) {
      return
    }

    const generation = runtimeGenerationRef.current
    const loadingState: RuntimeState = {
      ...stateRef.current,
      taskDetailStatusByOrderId: {
        ...stateRef.current.taskDetailStatusByOrderId,
        [orderId]: 'loading',
      },
    }
    stateRef.current = loadingState
    startTransition(() => {
      setState(loadingState)
    })

    try {
      const details = await getWarehousemanTaskDetails(orderId)
      if (generation !== runtimeGenerationRef.current || ownerKeyRef.current !== ownerKey) {
        return
      }

      const lastSuccessfulSyncAt = new Date().toISOString()
      const nextState: RuntimeState = {
        ...stateRef.current,
        hasOfflineSnapshot: true,
        syncState: 'synced',
        lastSuccessfulSyncAt,
        detailsByOrderId: {
          ...stateRef.current.detailsByOrderId,
          [orderId]: details,
        },
        taskDetailStatusByOrderId: {
          ...stateRef.current.taskDetailStatusByOrderId,
          [orderId]: 'loaded',
        },
      }
      const snapshot: WarehousemanTasksSnapshot = {
        tasks: nextState.tasks,
        detailsByOrderId: nextState.detailsByOrderId,
        objectDetailsByKey: nextState.objectDetailsByKey,
        lastSuccessfulSyncAt,
        lastSeenRealtimeEventId: maxLastSeenRealtimeEventId(
          lastSeenRealtimeEventIdRef.current,
          nextState.lastSeenRealtimeEventId,
        ),
      }
      stateRef.current = {
        ...nextState,
        lastSeenRealtimeEventId: snapshot.lastSeenRealtimeEventId ?? null,
      }
      startTransition(() => {
        setState(stateRef.current)
      })

      try {
        await store.writeSnapshot(ownerKey, snapshot)
      } catch {
        return
      }
      if (generation !== runtimeGenerationRef.current || ownerKeyRef.current !== ownerKey) {
        return
      }
    } catch (error) {
      if (isSessionLossApiError(error)) {
        handleConfirmedSessionLoss('generic')
        return
      }

      const failedStatus = getFailedDetailStatus(error)
      stateRef.current = {
        ...stateRef.current,
        syncState: isOnline ? 'error' : 'offline',
        detailsByOrderId: failedStatus === 'not_found'
          ? omitRecordKey(stateRef.current.detailsByOrderId, orderId)
          : stateRef.current.detailsByOrderId,
        taskDetailStatusByOrderId: {
          ...stateRef.current.taskDetailStatusByOrderId,
          [orderId]: failedStatus,
        },
      }
      startTransition(() => {
        setState(stateRef.current)
      })
    }
  }, [handleConfirmedSessionLoss, isOnline, ownerKey, session, sessionTrust, status, store])

  const refreshObjectDetail = useCallback(async (orderId: string, objectId: string) => {
    const objectDetailKey = createWarehousemanObjectDetailKey(orderId, objectId)
    openedObjectDetailKeysRef.current.add(objectDetailKey)
    if (!ownerKey || !session || status !== 'authenticated' || sessionTrust !== 'verified' || !isOnline) {
      return
    }

    const generation = runtimeGenerationRef.current
    const loadingState: RuntimeState = {
      ...stateRef.current,
      objectDetailStatusByKey: {
        ...stateRef.current.objectDetailStatusByKey,
        [objectDetailKey]: 'loading',
      },
    }
    stateRef.current = loadingState
    startTransition(() => {
      setState(loadingState)
    })

    try {
      const detail = await getWarehousemanObjectDetail(orderId, objectId)
      if (generation !== runtimeGenerationRef.current || ownerKeyRef.current !== ownerKey) {
        return
      }

      const lastSuccessfulSyncAt = new Date().toISOString()
      const nextState: RuntimeState = {
        ...stateRef.current,
        hasOfflineSnapshot: true,
        syncState: 'synced',
        lastSuccessfulSyncAt,
        objectDetailsByKey: {
          ...stateRef.current.objectDetailsByKey,
          [objectDetailKey]: detail,
        },
        objectDetailStatusByKey: {
          ...stateRef.current.objectDetailStatusByKey,
          [objectDetailKey]: 'loaded',
        },
      }
      const snapshot: WarehousemanTasksSnapshot = {
        tasks: nextState.tasks,
        detailsByOrderId: nextState.detailsByOrderId,
        objectDetailsByKey: nextState.objectDetailsByKey,
        lastSuccessfulSyncAt,
        lastSeenRealtimeEventId: maxLastSeenRealtimeEventId(
          lastSeenRealtimeEventIdRef.current,
          nextState.lastSeenRealtimeEventId,
        ),
      }
      stateRef.current = {
        ...nextState,
        lastSeenRealtimeEventId: snapshot.lastSeenRealtimeEventId ?? null,
      }
      startTransition(() => {
        setState(stateRef.current)
      })

      try {
        await store.writeSnapshot(ownerKey, snapshot)
      } catch {
        return
      }
      if (generation !== runtimeGenerationRef.current || ownerKeyRef.current !== ownerKey) {
        return
      }
    } catch (error) {
      if (isSessionLossApiError(error)) {
        handleConfirmedSessionLoss('generic')
        return
      }

      const failedStatus = getFailedDetailStatus(error)
      stateRef.current = {
        ...stateRef.current,
        syncState: isOnline ? 'error' : 'offline',
        objectDetailsByKey: failedStatus === 'not_found'
          ? omitRecordKey(stateRef.current.objectDetailsByKey, objectDetailKey)
          : stateRef.current.objectDetailsByKey,
        objectDetailStatusByKey: {
          ...stateRef.current.objectDetailStatusByKey,
          [objectDetailKey]: failedStatus,
        },
      }
      startTransition(() => {
        setState(stateRef.current)
      })
    }
  }, [handleConfirmedSessionLoss, isOnline, ownerKey, session, sessionTrust, status, store])

  const handleRealtimeEvent = useCallback((event: OrdersRealtimeEvent) => {
    if (!event.orderId) {
      return
    }

    const currentLastSeen = lastSeenRealtimeEventIdRef.current
    if (isStaleOrdersRealtimeEvent(currentLastSeen, event)) {
      return
    }

    void runRefresh('realtime', nextLastSeenRealtimeEventId(currentLastSeen, event))
  }, [runRefresh])

  useEffect(() => {
    if (
      !ownerKey
      || !isOnline
      || status !== 'authenticated'
      || sessionTrust !== 'verified'
      || !state.isHydrated
    ) {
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

  const value = useMemo<WarehousemanTasksRuntimeValue>(() => ({
    isHydrated: state.isHydrated,
    hasOfflineSnapshot: state.hasOfflineSnapshot,
    canPersistOffline: state.canPersistOffline,
    tasks: state.tasks,
    detailsByOrderId: state.detailsByOrderId,
    objectDetailsByKey: state.objectDetailsByKey,
    taskDetailStatusByOrderId: state.taskDetailStatusByOrderId,
    objectDetailStatusByKey: state.objectDetailStatusByKey,
    syncState: state.syncState,
    lastSuccessfulSyncAt: state.lastSuccessfulSyncAt,
    refreshTasks,
    refreshTaskDetails,
    refreshObjectDetail,
  }), [
    refreshObjectDetail,
    refreshTasks,
    refreshTaskDetails,
    state.canPersistOffline,
    state.detailsByOrderId,
    state.hasOfflineSnapshot,
    state.isHydrated,
    state.lastSuccessfulSyncAt,
    state.objectDetailsByKey,
    state.objectDetailStatusByKey,
    state.syncState,
    state.taskDetailStatusByOrderId,
    state.tasks,
  ])

  return <WarehousemanTasksRuntimeContext.Provider value={value}>{children}</WarehousemanTasksRuntimeContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWarehousemanTasksRuntime(): WarehousemanTasksRuntimeValue {
  const value = useContext(WarehousemanTasksRuntimeContext)
  if (!value) {
    throw new Error('useWarehousemanTasksRuntime must be used within <WarehousemanTasksRuntimeProvider>')
  }

  return value
}
