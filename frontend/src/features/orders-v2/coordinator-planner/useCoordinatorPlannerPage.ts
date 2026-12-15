import { useCallback, useEffect, useMemo, useState } from 'react'
import { buildDetailsVm } from './coordinatorPlannerDetailsVm'
import { toIsoDate } from './coordinatorPlannerDate'
import {
  buildCoordinatorPlannerVm,
  collectCoordinatorPlannerForemanOptions,
  type CoordinatorPlannerFilter,
} from '../model/coordinatorPlanner'
import type {
  OrdersV2CoordinatorPlannerItem,
  OrdersV2CoordinatorTimeline,
  OrdersV2State,
  OrdersV2Worker,
} from '../ordersV2Api'
import { useActorInboxRealtimeRefresh } from '../realtime/useActorInboxRealtimeRefresh'
import type { OrdersV2RealtimeConnection } from '../realtime/ordersV2Realtime'

const BOARD_DAYS = 14

type ListOrderV2CoordinatorBoardFn = (params: { from: string; days: number },
) => Promise<OrdersV2CoordinatorPlannerItem[]>

type GetOrderV2Fn = (orderId: string,
) => Promise<OrdersV2State>

type GetOrderV2CoordinatorTimelineFn = (orderId: string,
) => Promise<OrdersV2CoordinatorTimeline>

type ListWorkersFn = (options?: { includeInactive?: boolean },
) => Promise<OrdersV2Worker[]>

export function useCoordinatorPlannerPage({
  todayOverrideIso,
  listOrderV2CoordinatorBoard,
  listWorkers,
  getOrderV2,
  getOrderV2CoordinatorTimeline,
  createRealtimeConnection,
}: {  todayOverrideIso?: string
  listOrderV2CoordinatorBoard: ListOrderV2CoordinatorBoardFn
  listWorkers: ListWorkersFn
  getOrderV2: GetOrderV2Fn
  getOrderV2CoordinatorTimeline: GetOrderV2CoordinatorTimelineFn
  createRealtimeConnection?: () => OrdersV2RealtimeConnection
}) {
  const todayIso = todayOverrideIso ?? toIsoDate(new Date())
  const [anchorIso, setAnchorIso] = useState(todayIso)
  const [activeFilter, setActiveFilter] = useState<CoordinatorPlannerFilter>('all')
  const [activeForemanLaneId, setActiveForemanLaneId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [items, setItems] = useState<OrdersV2CoordinatorPlannerItem[]>([])
  const [workers, setWorkers] = useState<OrdersV2Worker[]>([])
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)
  const [selectedOrder, setSelectedOrder] = useState<OrdersV2State | null>(null)
  const [selectedTimeline, setSelectedTimeline] = useState<OrdersV2CoordinatorTimeline | null>(null)
  const [scrollRequest, setScrollRequest] = useState<{ iso: string; token: number } | null>(null)

  useEffect(() => {
    let cancelled = false

    Promise.all([
      listOrderV2CoordinatorBoard({ from: anchorIso, days: BOARD_DAYS }),
      listWorkers(),
    ])
      .then(([nextItems, nextWorkers]) => {
        if (cancelled) return
        setItems(nextItems)
        setWorkers(nextWorkers)
        setLoading(false)
      })
      .catch(() => {
        if (cancelled) return
        setItems([])
        setWorkers([])
        setLoading(false)
        setError('ordersV2.planning.error')
      })

    return () => {
      cancelled = true
    }
  }, [anchorIso, listOrderV2CoordinatorBoard, listWorkers])

  const refreshBoardFromRealtime = useCallback(async () => {
    const [nextItems, nextWorkers] = await Promise.all([
      listOrderV2CoordinatorBoard({ from: anchorIso, days: BOARD_DAYS }),
      listWorkers(),
    ])
    setItems(nextItems)
    setWorkers(nextWorkers)
  }, [anchorIso, listOrderV2CoordinatorBoard, listWorkers])

  useActorInboxRealtimeRefresh(refreshBoardFromRealtime, { createConnection: createRealtimeConnection })

  const plannerVm = useMemo(
    () => buildCoordinatorPlannerVm(items, {
      from: anchorIso,
      days: BOARD_DAYS,
      activeFilter,
      todayIso,
      activeForemanLaneId,
    }),
    [activeFilter, activeForemanLaneId, anchorIso, items, todayIso],
  )
  const foremanOptions = useMemo(() => collectCoordinatorPlannerForemanOptions(workers), [workers])

  const visibleOrderIds = useMemo(
    () =>
      [
        ...Object.values(plannerVm.unassignedByDay).flat().map((item) => item.orderId),
        ...plannerVm.foremanRows.flatMap((row) =>
          Object.values(row.slotByDay)
            .flat()
            .map((item) => item.orderId),
        ),
      ],
    [plannerVm.foremanRows, plannerVm.unassignedByDay],
  )

  const resolvedSelectedOrderId = selectedOrderId && visibleOrderIds.includes(selectedOrderId)
    ? selectedOrderId
    : visibleOrderIds[0] ?? ''
  const detailsLoading = resolvedSelectedOrderId.length > 0
    && (
      selectedOrder?.orderId !== resolvedSelectedOrderId
      || selectedTimeline?.orderId !== resolvedSelectedOrderId
    )

  useEffect(() => {
    if (!resolvedSelectedOrderId) return

    let cancelled = false

    Promise.all([
      getOrderV2(resolvedSelectedOrderId),
      getOrderV2CoordinatorTimeline(resolvedSelectedOrderId),
    ])
      .then(([details, timeline]) => {
        if (cancelled) return
        setSelectedOrder(details)
        setSelectedTimeline(timeline)
      })
      .catch(() => {
        if (cancelled) return
        setSelectedOrder(null)
        setSelectedTimeline(null)
      })

    return () => {
      cancelled = true
    }
  }, [getOrderV2, getOrderV2CoordinatorTimeline, resolvedSelectedOrderId])

  const detailsVm = useMemo(
    () => buildDetailsVm(selectedTimeline?.orderId === resolvedSelectedOrderId ? selectedTimeline : null),
    [resolvedSelectedOrderId, selectedTimeline],
  )
  const selectedPreviewItem = useMemo(
    () => items.find((item) => item.orderId === resolvedSelectedOrderId) ?? null,
    [items, resolvedSelectedOrderId],
  )
  const selectedOrderForPanel = selectedOrder?.orderId === resolvedSelectedOrderId ? selectedOrder : null
  const firstForemanLaneId = useMemo(
    () => plannerVm.foremanRows[0]?.laneId ?? null,
    [plannerVm.foremanRows],
  )

  function changeAnchor(nextAnchorIso: string) {
    setLoading(true)
    setError(null)
    setAnchorIso(nextAnchorIso)
  }

  function selectFilter(filter: CoordinatorPlannerFilter) {
    setActiveFilter((current) => (current === filter ? 'all' : filter))
  }

  function selectOrder(orderId: string) {
    setSelectedOrderId(orderId)
  }

  function requestScrollToDay(iso: string) {
    setScrollRequest({ iso, token: Date.now() })
  }

  return {
    todayIso,
    anchorIso,
    activeFilter,
    loading,
    error,
    plannerVm,
    detailsVm,
    selectedPreviewItem,
    selectedOrderForPanel,
    resolvedSelectedOrderId,
    detailsLoading,
    firstForemanLaneId,
    activeForemanLaneId,
    foremanOptions,
    scrollRequest,
    changeAnchor,
    selectFilter,
    selectForemanLane: setActiveForemanLaneId,
    selectOrder,
    requestScrollToDay,
  }
}
