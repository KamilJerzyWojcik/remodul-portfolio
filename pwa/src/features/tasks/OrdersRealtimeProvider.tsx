import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { createOrdersRealtimeConnection, type OrdersRealtimeConnection, type OrdersRealtimeEvent } from './ordersRealtime'

export type OrdersRealtimeStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error'
export type OrdersRealtimeHandler = (event: OrdersRealtimeEvent) => void

export type OrdersRealtimeContextValue = {
  reconnectVersion: number
  status: OrdersRealtimeStatus
  subscribe: (handler: OrdersRealtimeHandler) => () => void
  subscribeToOrder: (orderId: string, handler: OrdersRealtimeHandler) => () => void
}

const OrdersRealtimeContext = createContext<OrdersRealtimeContextValue | null>(null)
const maxSeenEventKeys = 500
const ordersRealtimeRetryDelayMs = 2000
type OrdersRealtimeRetryTimer = ReturnType<typeof setTimeout>

function normalizeOrderId(orderId: string) {
  return orderId.trim().toLowerCase()
}

function createEventKey(event: OrdersRealtimeEvent): string {
  if (event.eventId != null && event.eventId > 0) {
    return `event:${event.eventId}`
  }

  return [
    normalizeOrderId(event.orderId),
    event.changeKind,
    event.workflowVersion ?? '',
    event.workDocumentationFingerprint ?? '',
    event.occurredAtUtc ?? '',
  ].join('|')
}

function rememberEventKey(key: string, seenKeys: Set<string>, keyOrder: string[]): boolean {
  if (seenKeys.has(key)) {
    return false
  }

  seenKeys.add(key)
  keyOrder.push(key)

  while (keyOrder.length > maxSeenEventKeys) {
    const staleKey = keyOrder.shift()
    if (staleKey) {
      seenKeys.delete(staleKey)
    }
  }

  return true
}

export function OrdersRealtimeProvider({
  children,
  connectionFactory = createOrdersRealtimeConnection,
}: {
  children: React.ReactNode
  connectionFactory?: () => OrdersRealtimeConnection
}) {
  const { session, sessionTrust, status: authStatus } = useAuth()
  const [status, setStatus] = useState<OrdersRealtimeStatus>('idle')
  const [reconnectVersion, setReconnectVersion] = useState(0)
  const [connectionAttempt, setConnectionAttempt] = useState(0)
  const handlersRef = useRef(new Set<OrdersRealtimeHandler>())
  const orderHandlersRef = useRef(new Map<string, Set<OrdersRealtimeHandler>>())
  const orderSubscriptionIdsRef = useRef(new Map<string, string>())
  const seenKeysRef = useRef(new Set<string>())
  const seenKeyOrderRef = useRef<string[]>([])
  const connectionRef = useRef<OrdersRealtimeConnection | null>(null)
  const retryTimerRef = useRef<OrdersRealtimeRetryTimer | null>(null)
  const verifiedSession = authStatus === 'authenticated' && sessionTrust === 'verified'
    ? session ?? null
    : null

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current == null) {
      return
    }

    clearTimeout(retryTimerRef.current)
    retryTimerRef.current = null
  }, [])

  const scheduleConnectionRetry = useCallback(() => {
    clearRetryTimer()
    retryTimerRef.current = setTimeout(() => {
      retryTimerRef.current = null
      setConnectionAttempt((current) => current + 1)
    }, ordersRealtimeRetryDelayMs)
  }, [clearRetryTimer])

  const subscribeOrderGroup = useCallback((connection: OrdersRealtimeConnection, normalizedOrderId: string, orderId: string) => {
    void connection.subscribeOrder(orderId)
      .then(() => {
        if (
          connectionRef.current === connection
          && orderSubscriptionIdsRef.current.get(normalizedOrderId) === orderId
        ) {
          setReconnectVersion((current) => current + 1)
        }
      })
      .catch(() => undefined)
  }, [])

  const dispatchEvent = useCallback((event: OrdersRealtimeEvent) => {
    if (!event.orderId || !event.changeKind) {
      return
    }

    const eventKey = createEventKey(event)
    if (!rememberEventKey(eventKey, seenKeysRef.current, seenKeyOrderRef.current)) {
      return
    }

    const normalizedOrderId = normalizeOrderId(event.orderId)
    for (const handler of handlersRef.current) {
      handler(event)
    }

    const orderHandlers = orderHandlersRef.current.get(normalizedOrderId)
    if (!orderHandlers) {
      return
    }

    for (const handler of orderHandlers) {
      handler(event)
    }
  }, [])

  useEffect(() => {
    if (!verifiedSession) {
      clearRetryTimer()
      const currentConnection = connectionRef.current
      connectionRef.current = null
      if (currentConnection) {
        void currentConnection.stop()
      }
      return
    }

    let disposed = false
    const connection = connectionFactory()
    connectionRef.current = connection
    const subscribeActiveOrderGroups = () => {
      for (const [normalizedOrderId, orderId] of orderSubscriptionIdsRef.current.entries()) {
        subscribeOrderGroup(connection, normalizedOrderId, orderId)
      }
    }
    queueMicrotask(() => {
      if (!disposed && connectionRef.current === connection) {
        setStatus('connecting')
      }
    })

    void connection.start({
      onClosed: () => {
        if (!disposed && connectionRef.current === connection) {
          setStatus('error')
          setReconnectVersion((current) => current + 1)
          scheduleConnectionRetry()
        }
      },
      onOrderChanged: dispatchEvent,
      onReconnected: () => {
        if (!disposed && connectionRef.current === connection) {
          setStatus('connected')
          setReconnectVersion((current) => current + 1)
          subscribeActiveOrderGroups()
        }
      },
      onReconnecting: () => {
        if (!disposed && connectionRef.current === connection) {
          setStatus('reconnecting')
        }
      },
    }).then(
      () => {
        if (!disposed && connectionRef.current === connection) {
          setStatus('connected')
          subscribeActiveOrderGroups()
        }
      },
      () => {
        if (!disposed && connectionRef.current === connection) {
          connectionRef.current = null
          setStatus('error')
          setReconnectVersion((current) => current + 1)
          scheduleConnectionRetry()
        }
      },
    )

    return () => {
      disposed = true
      clearRetryTimer()
      if (connectionRef.current === connection) {
        connectionRef.current = null
      }
      void connection.stop()
    }
  }, [
    clearRetryTimer,
    connectionAttempt,
    connectionFactory,
    dispatchEvent,
    scheduleConnectionRetry,
    subscribeOrderGroup,
    verifiedSession,
  ])

  // Field-worker recovery: when the PWA tab regains visibility / focus after being
  // backgrounded (typical mobile UX: phone in pocket, screen off), browsers can throttle
  // or drop SignalR transport and Orders backend events that happened in between are
  // missed. The realtime catch-up endpoint (`GET /api/orders-v2/realtime/events`)
  // and consumer-side refetch effects already key on `reconnectVersion`, so we bump it
  // whenever the tab becomes visible or focused. Consumers debounce their own refetch.
  useEffect(() => {
    if (!verifiedSession || typeof document === 'undefined') {
      return
    }

    const handleResume = () => {
      if (document.visibilityState === 'visible') {
        setReconnectVersion((current) => current + 1)
      }
    }

    const handleFocus = () => {
      setReconnectVersion((current) => current + 1)
    }

    document.addEventListener('visibilitychange', handleResume)
    window.addEventListener('focus', handleFocus)

    return () => {
      document.removeEventListener('visibilitychange', handleResume)
      window.removeEventListener('focus', handleFocus)
    }
  }, [verifiedSession])

  const subscribe = useCallback((handler: OrdersRealtimeHandler) => {
    handlersRef.current.add(handler)
    return () => {
      handlersRef.current.delete(handler)
    }
  }, [])

  const subscribeToOrder = useCallback((orderId: string, handler: OrdersRealtimeHandler) => {
    const normalizedOrderId = normalizeOrderId(orderId)
    const existingHandlers = orderHandlersRef.current.get(normalizedOrderId)
    const handlers = existingHandlers ?? new Set<OrdersRealtimeHandler>()
    handlers.add(handler)
    if (!existingHandlers) {
      orderHandlersRef.current.set(normalizedOrderId, handlers)
      orderSubscriptionIdsRef.current.set(normalizedOrderId, orderId)
      const connection = connectionRef.current
      if (connection) {
        subscribeOrderGroup(connection, normalizedOrderId, orderId)
      }
    }

    return () => {
      handlers.delete(handler)
      if (handlers.size === 0) {
        orderHandlersRef.current.delete(normalizedOrderId)
        orderSubscriptionIdsRef.current.delete(normalizedOrderId)
      }
    }
  }, [subscribeOrderGroup])

  const effectiveStatus = verifiedSession ? status : 'idle'
  const value = useMemo<OrdersRealtimeContextValue>(() => ({
    reconnectVersion,
    status: effectiveStatus,
    subscribe,
    subscribeToOrder,
  }), [effectiveStatus, reconnectVersion, subscribe, subscribeToOrder])

  return <OrdersRealtimeContext.Provider value={value}>{children}</OrdersRealtimeContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useOrdersRealtime(): OrdersRealtimeContextValue {
  const value = useContext(OrdersRealtimeContext)
  if (!value) {
    throw new Error('useOrdersRealtime must be used within <OrdersRealtimeProvider>')
  }

  return value
}
