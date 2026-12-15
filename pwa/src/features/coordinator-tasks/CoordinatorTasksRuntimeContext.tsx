import React, { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, isAbortError, isSessionLossApiError } from '../../shared/api/apiClient'
import { useAuth } from '../auth/AuthContext'
import { useOrdersRealtime } from '../tasks/OrdersRealtimeProvider'
import type { OrdersRealtimeEvent } from '../tasks/ordersRealtime'
import { useOrdersRealtimeCatchUp } from '../tasks/ordersRuntimeRealtimeCatchUp'
import {
  isStaleOrdersRealtimeEvent,
  maxLastSeenRealtimeEventId,
  nextLastSeenRealtimeEventId,
} from '../tasks/ordersRuntimeRealtimeSync'
import { decideOrdersInboxEvent } from '../_shared/ordersInboxRuntime/ordersInboxRefreshPolicy'
import { getCoordinatorTaskDetails, listCoordinatorTasks } from './coordinatorTasksApi'
import type { CoordinatorTaskDetails, CoordinatorTasksResponse } from './coordinatorTaskTypes'

export type CoordinatorTasksSyncState = 'preparing' | 'synced' | 'error'
export type CoordinatorTaskDetailStatus = 'idle' | 'loading' | 'loaded' | 'not_found' | 'error'

export type CoordinatorTasksRuntimeValue = {
  isHydrated: boolean
  tasks: CoordinatorTasksResponse
  detailsByOrderId: Record<string, CoordinatorTaskDetails>
  detailStatusByOrderId: Record<string, CoordinatorTaskDetailStatus>
  syncState: CoordinatorTasksSyncState
  refreshTasks: () => Promise<void>
  refreshTaskDetails: (orderId: string) => Promise<void>
}

type RuntimeState = {
  isHydrated: boolean
  tasks: CoordinatorTasksResponse
  detailsByOrderId: Record<string, CoordinatorTaskDetails>
  detailStatusByOrderId: Record<string, CoordinatorTaskDetailStatus>
  syncState: CoordinatorTasksSyncState
}

const emptyTasks: CoordinatorTasksResponse = {
  alerts: [],
  active: [],
}

const CoordinatorTasksRuntimeContext = createContext<CoordinatorTasksRuntimeValue | null>(null)

function createInitialState(): RuntimeState {
  return {
    isHydrated: false,
    tasks: emptyTasks,
    detailsByOrderId: {},
    detailStatusByOrderId: {},
    syncState: 'preparing',
  }
}

function getFailedDetailStatus(error: unknown): CoordinatorTaskDetailStatus {
  return error instanceof ApiError && error.status === 404 ? 'not_found' : 'error'
}

export function CoordinatorTasksRuntimeProvider({ children }: { children: React.ReactNode }) {
  const { session, sessionTrust, status, handleConfirmedSessionLoss } = useAuth()
  const {
    reconnectVersion: realtimeReconnectVersion,
    status: realtimeStatus,
    subscribe: subscribeRealtime,
  } = useOrdersRealtime()
  const ownerKey = session?.ordersRole === 'Koordynator' ? `${session.tenantAccountId}:${session.accountId}` : null
  const [state, setState] = useState<RuntimeState>(createInitialState)
  const stateRef = useRef(state)
  const ownerKeyRef = useRef(ownerKey)
  const refreshControllerRef = useRef<AbortController | null>(null)
  const refreshTasksPromiseRef = useRef<Promise<void> | null>(null)
  const lastSeenRealtimeEventIdRef = useRef<number | null>(null)
  const pendingRealtimeEventsRef = useRef<OrdersRealtimeEvent[]>([])
  const isDrainingRealtimeEventsRef = useRef(false)

  useEffect(() => {
    stateRef.current = state
  }, [state])

  useEffect(() => {
    ownerKeyRef.current = ownerKey
  }, [ownerKey])

  const runRefreshTasksInternal = useCallback(async (events: readonly OrdersRealtimeEvent[] = []) => {
    if (!ownerKey || status !== 'authenticated' || sessionTrust !== 'verified') {
      return
    }

    const freshEvents = events.filter((event) => (
      event.orderId
      && !isStaleOrdersRealtimeEvent(lastSeenRealtimeEventIdRef.current, event)
    ))
    if (events.length > 0 && freshEvents.length === 0) {
      return
    }

    refreshControllerRef.current?.abort()
    const controller = new AbortController()
    refreshControllerRef.current = controller

    startTransition(() => {
      setState((current) => ({
        ...current,
        syncState: 'preparing',
      }))
    })

    try {
      const tasks = await listCoordinatorTasks(controller.signal)
      if (ownerKeyRef.current !== ownerKey || controller.signal.aborted) {
        return
      }

      const currentState = stateRef.current
      const detailOrderIds = new Set<string>()
      const detailUpdatesByOrderId: Record<string, CoordinatorTaskDetails> = {}
      const detailStatusUpdatesByOrderId: Record<string, CoordinatorTaskDetailStatus> = {}
      const detailOrderIdsToRemove = new Set<string>()
      let hasTransientDetailFailure = false

      for (const event of freshEvents) {
        const decision = decideOrdersInboxEvent({
          event,
          lastSeenEventId: lastSeenRealtimeEventIdRef.current,
          listedOrderIds: [],
          detailOrderIds: Object.keys(currentState.detailsByOrderId),
        })
        if (decision.refreshDetailOrderId) {
          detailOrderIds.add(decision.refreshDetailOrderId)
        }
      }

      for (const orderId of detailOrderIds) {
        try {
          const details = await getCoordinatorTaskDetails(orderId, controller.signal)
          if (ownerKeyRef.current !== ownerKey || controller.signal.aborted) {
            return
          }

          detailUpdatesByOrderId[orderId] = details
          detailStatusUpdatesByOrderId[orderId] = 'loaded'
          detailOrderIdsToRemove.delete(orderId)
        } catch (error) {
          if (isAbortError(error)) {
            return
          }

          if (isSessionLossApiError(error)) {
            handleConfirmedSessionLoss('generic')
            return
          }

          const failedStatus = getFailedDetailStatus(error)
          if (failedStatus === 'not_found') {
            detailOrderIdsToRemove.add(orderId)
          } else {
            hasTransientDetailFailure = true
          }
          detailStatusUpdatesByOrderId[orderId] = failedStatus
        }
      }

      if (!hasTransientDetailFailure) {
        const nextLastSeenEventId = freshEvents.reduce(
          (current, event) => nextLastSeenRealtimeEventId(current, event),
          lastSeenRealtimeEventIdRef.current,
        )
        lastSeenRealtimeEventIdRef.current = maxLastSeenRealtimeEventId(
          lastSeenRealtimeEventIdRef.current,
          nextLastSeenEventId,
        )
      }

      const latestState = stateRef.current
      const nextDetailsByOrderId = {
        ...latestState.detailsByOrderId,
        ...detailUpdatesByOrderId,
      }
      for (const orderId of detailOrderIdsToRemove) {
        delete nextDetailsByOrderId[orderId]
      }

      const nextState: RuntimeState = {
        ...latestState,
        isHydrated: true,
        tasks,
        detailsByOrderId: nextDetailsByOrderId,
        detailStatusByOrderId: {
          ...latestState.detailStatusByOrderId,
          ...detailStatusUpdatesByOrderId,
        },
        syncState: hasTransientDetailFailure ? 'error' : 'synced',
      }
      stateRef.current = nextState
      startTransition(() => {
        setState(nextState)
      })
    } catch (error) {
      if (isAbortError(error)) {
        return
      }

      if (isSessionLossApiError(error)) {
        handleConfirmedSessionLoss('generic')
        return
      }

      startTransition(() => {
        setState((current) => ({
          ...current,
          isHydrated: true,
          syncState: 'error',
        }))
      })
    } finally {
      if (refreshControllerRef.current === controller) {
        refreshControllerRef.current = null
      }
    }
  }, [handleConfirmedSessionLoss, ownerKey, sessionTrust, status])

  const refreshTasksInternal = useCallback((events: readonly OrdersRealtimeEvent[] = []) => {
    const refreshPromise = runRefreshTasksInternal(events)
    refreshTasksPromiseRef.current = refreshPromise

    return refreshPromise.finally(() => {
      if (refreshTasksPromiseRef.current === refreshPromise) {
        refreshTasksPromiseRef.current = null
      }
    })
  }, [runRefreshTasksInternal])

  const refreshTasks = useCallback(async () => {
    await refreshTasksInternal()
  }, [refreshTasksInternal])

  const refreshTaskDetails = useCallback(async (orderId: string) => {
    if (!ownerKey || status !== 'authenticated' || sessionTrust !== 'verified') {
      return
    }

    const detailOwnerKey = ownerKey
    startTransition(() => {
      setState((current) => ({
        ...current,
        detailStatusByOrderId: {
          ...current.detailStatusByOrderId,
          [orderId]: 'loading',
        },
      }))
    })

    try {
      const details = await getCoordinatorTaskDetails(orderId)
      if (ownerKeyRef.current !== detailOwnerKey) {
        return
      }

      const nextState: RuntimeState = {
        ...stateRef.current,
        detailsByOrderId: {
          ...stateRef.current.detailsByOrderId,
          [orderId]: details,
        },
        detailStatusByOrderId: {
          ...stateRef.current.detailStatusByOrderId,
          [orderId]: 'loaded',
        },
      }
      stateRef.current = nextState
      startTransition(() => {
        setState(nextState)
      })
    } catch (error) {
      if (isSessionLossApiError(error)) {
        handleConfirmedSessionLoss('generic')
        return
      }

      const failedStatus = getFailedDetailStatus(error)
      startTransition(() => {
        setState((current) => {
          const nextDetails = { ...current.detailsByOrderId }
          if (failedStatus === 'not_found') {
            delete nextDetails[orderId]
          }

          return {
            ...current,
            syncState: 'error',
            detailsByOrderId: nextDetails,
            detailStatusByOrderId: {
              ...current.detailStatusByOrderId,
              [orderId]: failedStatus,
            },
          }
        })
      })
    }
  }, [handleConfirmedSessionLoss, ownerKey, sessionTrust, status])

  useEffect(() => {
    if (!ownerKey || status !== 'authenticated') {
      refreshControllerRef.current?.abort()
      pendingRealtimeEventsRef.current = []
      isDrainingRealtimeEventsRef.current = false
      lastSeenRealtimeEventIdRef.current = null
      setState(createInitialState())
      return
    }

    void refreshTasksInternal()
  }, [ownerKey, refreshTasksInternal, status])

  const drainRealtimeEvents = useCallback(() => {
    if (isDrainingRealtimeEventsRef.current) {
      return
    }

    isDrainingRealtimeEventsRef.current = true
    void (async () => {
      try {
        while (pendingRealtimeEventsRef.current.length > 0) {
          const activeRefreshPromise = refreshTasksPromiseRef.current
          if (activeRefreshPromise) {
            await activeRefreshPromise.catch(() => undefined)
            continue
          }

          const events = pendingRealtimeEventsRef.current
          pendingRealtimeEventsRef.current = []
          const freshEvents = events.filter((event) => (
            event.orderId
            && !isStaleOrdersRealtimeEvent(lastSeenRealtimeEventIdRef.current, event)
          ))
          if (freshEvents.length === 0) {
            continue
          }

          await refreshTasksInternal(freshEvents)
        }
      } finally {
        isDrainingRealtimeEventsRef.current = false
        if (pendingRealtimeEventsRef.current.length > 0) {
          drainRealtimeEvents()
        }
      }
    })()
  }, [refreshTasksInternal])

  const handleRealtimeEvents = useCallback((events: readonly OrdersRealtimeEvent[]) => {
    if (events.length === 0) {
      return
    }

    pendingRealtimeEventsRef.current.push(...events)
    drainRealtimeEvents()
  }, [drainRealtimeEvents])

  const handleRealtimeEvent = useCallback((event: OrdersRealtimeEvent) => {
    handleRealtimeEvents([event])
  }, [handleRealtimeEvents])

  useEffect(() => subscribeRealtime(handleRealtimeEvent), [handleRealtimeEvent, subscribeRealtime])

  const getRealtimeCatchUpAfterEventId = useCallback(() => lastSeenRealtimeEventIdRef.current ?? 0, [])

  useOrdersRealtimeCatchUp({
    authStatus: status,
    getAfterEventId: getRealtimeCatchUpAfterEventId,
    isHydrated: state.isHydrated,
    isOnline: true,
    onEvents: handleRealtimeEvents,
    onSessionLoss: handleConfirmedSessionLoss,
    ownerKey,
    reconnectVersion: realtimeReconnectVersion,
    realtimeStatus,
    sessionTrust,
  })

  const value = useMemo<CoordinatorTasksRuntimeValue>(() => ({
    isHydrated: state.isHydrated,
    tasks: state.tasks,
    detailsByOrderId: state.detailsByOrderId,
    detailStatusByOrderId: state.detailStatusByOrderId,
    syncState: state.syncState,
    refreshTasks,
    refreshTaskDetails,
  }), [
    refreshTaskDetails,
    refreshTasks,
    state.detailStatusByOrderId,
    state.detailsByOrderId,
    state.isHydrated,
    state.syncState,
    state.tasks,
  ])

  return <CoordinatorTasksRuntimeContext.Provider value={value}>{children}</CoordinatorTasksRuntimeContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCoordinatorTasksRuntime(): CoordinatorTasksRuntimeValue {
  const value = useContext(CoordinatorTasksRuntimeContext)
  if (!value) {
    throw new Error('useCoordinatorTasksRuntime must be used within <CoordinatorTasksRuntimeProvider>')
  }

  return value
}
