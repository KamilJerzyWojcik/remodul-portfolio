import { useEffect, useRef, useState } from 'react'
import { useAbortableEffect } from '../../../../shared/hooks/useAbortableEffect'
import { isApiError } from '../../../auth/authErrors'
import * as ordersV2Api from '../../ordersV2Api'
import {
  createOrdersV2RealtimeConnection,
  type OrdersV2RealtimeConnection,
  type OrdersV2RealtimeEvent,
} from '../../realtime/ordersV2Realtime'

type OrdersV2DetailsControllerApi = Pick<
  typeof ordersV2Api,
  'getOrderV2' | 'listOrderV2History' | 'getOrderV2ForemanWorkflow'
>

type CreateRealtimeConnection = () => OrdersV2RealtimeConnection

export function useOrdersV2DetailsController({
  orderId,
  isCoordinator,
  api = ordersV2Api,
  createRealtimeConnection = createOrdersV2RealtimeConnection,
}: {  orderId: string
  isCoordinator: boolean
  api?: OrdersV2DetailsControllerApi
  createRealtimeConnection?: CreateRealtimeConnection
}) {
  const [details, setDetails] = useState<ordersV2Api.OrdersV2State | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [history, setHistory] = useState<ordersV2Api.OrdersV2HistoryItem[]>([])
  const [foremanWorkflow, setForemanWorkflow] = useState<ordersV2Api.OrdersV2ForemanWorkflow | null>(null)
  const { getOrderV2, listOrderV2History, getOrderV2ForemanWorkflow } = api
  const refreshDetailsAndHistoryRef = useRef<() => Promise<void>>(async () => {})
  const refreshForemanWorkflowRef = useRef<() => Promise<ordersV2Api.OrdersV2ForemanWorkflow | null>>(async () => null)
  const realtimeRefreshPendingRef = useRef(false)
  const realtimeRefreshInFlightRef = useRef(false)
  const realtimeRefreshScheduledRef = useRef(false)
  const executeRealtimeRefreshRef = useRef<() => Promise<void>>(async () => {})
  const scheduleRealtimeRefreshRef = useRef<() => void>(() => {})

  async function refreshDetailsAndHistory() {
    if (!orderId) return
    const [nextDetails, nextHistory] = await Promise.all([
      getOrderV2(orderId),
      listOrderV2History(orderId),
    ])
    setDetails(nextDetails)
    setHistory(nextHistory)
  }

  async function refreshForemanWorkflow() {
    if (!orderId || !isCoordinator) {
      setForemanWorkflow(null)
      return null
    }

    const nextWorkflow = await getOrderV2ForemanWorkflow(orderId)
    setForemanWorkflow(nextWorkflow)
    return nextWorkflow
  }

  refreshDetailsAndHistoryRef.current = refreshDetailsAndHistory
  refreshForemanWorkflowRef.current = refreshForemanWorkflow

  executeRealtimeRefreshRef.current = async () => {
    if (realtimeRefreshInFlightRef.current) {
      return
    }

    realtimeRefreshInFlightRef.current = true
    try {
      realtimeRefreshPendingRef.current = false
      await Promise.allSettled([
        refreshDetailsAndHistoryRef.current(),
        refreshForemanWorkflowRef.current(),
      ])
    } finally {
      realtimeRefreshInFlightRef.current = false
      if (realtimeRefreshPendingRef.current) {
        scheduleRealtimeRefreshRef.current()
      }
    }
  }

  scheduleRealtimeRefreshRef.current = () => {
    if (realtimeRefreshScheduledRef.current || realtimeRefreshInFlightRef.current) {
      return
    }

    realtimeRefreshScheduledRef.current = true
    queueMicrotask(() => {
      realtimeRefreshScheduledRef.current = false
      void executeRealtimeRefreshRef.current()
    })
  }

  useEffect(() => {
    if (!orderId || !isCoordinator) {
      return
    }

    let isDisposed = false
    const realtimeConnection = createRealtimeConnection()
    const handleOrderChanged = (event: OrdersV2RealtimeEvent) => {
      if (isDisposed || !event?.orderId || event.orderId !== orderId) {
        return
      }

      realtimeRefreshPendingRef.current = true
      scheduleRealtimeRefreshRef.current()
    }

    void realtimeConnection.start(orderId, handleOrderChanged).catch(() => {})

    return () => {
      isDisposed = true
      realtimeRefreshPendingRef.current = false
      realtimeRefreshScheduledRef.current = false
      void realtimeConnection.stop()
    }
  }, [createRealtimeConnection, isCoordinator, orderId])

  useAbortableEffect((signal) => {
    if (!orderId) return

    getOrderV2(orderId)
      .then((value) => {
        if (signal.aborted) return
        setDetails(value)
        setError(null)
      })
      .catch((err: unknown) => {
        if (signal.aborted) return
        if (isApiError(err)) {
          setError(err.code ?? 'UNKNOWN_ERROR')
        } else {
          setError('UNKNOWN_ERROR')
        }
        setDetails(null)
      })
  }, [getOrderV2, orderId])

  useAbortableEffect((signal) => {
    if (!orderId || !isCoordinator) {
      setForemanWorkflow(null)
      return
    }

    getOrderV2ForemanWorkflow(orderId)
      .then((value) => {
        if (signal.aborted) return
        setForemanWorkflow(value)
      })
      .catch(() => {
        if (signal.aborted) return
        setForemanWorkflow(null)
      })
  }, [getOrderV2ForemanWorkflow, isCoordinator, orderId])

  useAbortableEffect((signal) => {
    if (!orderId) return

    listOrderV2History(orderId)
      .then((items) => {
        if (signal.aborted) return
        setHistory(items)
      })
      .catch(() => {
        if (signal.aborted) return
        setHistory([])
      })
  }, [listOrderV2History, orderId])

  return {
    details,
    setDetails,
    error,
    history,
    foremanWorkflow,
    setForemanWorkflow,
    refreshDetailsAndHistory,
    refreshForemanWorkflow,
  }
}
