import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  getOrderV2,
  getOrderV2CoordinatorTimeline,
  listOrderV2CoordinatorBoard,
  listWorkers,
  type OrdersV2CoordinatorPlannerItem,
  type OrdersV2CoordinatorTimeline,
  type OrdersV2State,
  type OrdersV2Worker,
} from '../ordersV2Api'
import { addDaysIso, toIsoDate } from './dispatchBoardDate'
import {
  buildCoordinatorDispatchBoardVm,
  buildCoordinatorDispatchOrderAction,
  DISPATCH_BOARD_DAYS,
  type DispatchReactionId,
} from './dispatchBoardVm'
import { useActorInboxRealtimeRefresh } from '../realtime/useActorInboxRealtimeRefresh'

export type CoordinatorDispatchSelection = {
  item: OrdersV2CoordinatorPlannerItem
  details: OrdersV2State | null
  timeline: OrdersV2CoordinatorTimeline | null
  isLoading: boolean
  errorKey: string | null
}

export function useCoordinatorDispatchBoardPage(todayOverrideIso?: string) {
  const todayIso = todayOverrideIso ?? toIsoDate(new Date())
  const [anchorIso, setAnchorIso] = useState(todayIso)
  const [items, setItems] = useState<OrdersV2CoordinatorPlannerItem[]>([])
  const [workers, setWorkers] = useState<OrdersV2Worker[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [selection, setSelection] = useState<CoordinatorDispatchSelection | null>(null)
  const [activeReactionFilter, setActiveReactionFilter] = useState<DispatchReactionId | null>(null)
  const selectionRequestId = useRef(0)
  const selectionRef = useRef<CoordinatorDispatchSelection | null>(null)

  useEffect(() => {
    selectionRef.current = selection
  }, [selection])

  const fetchBoardData = useCallback(
    () => Promise.all([
        listOrderV2CoordinatorBoard({ from: anchorIso, days: DISPATCH_BOARD_DAYS }),
        listWorkers(),
    ]),
    [anchorIso],
  )

  const loadBoard = useCallback(async () => {
    setIsLoading(true)
    setErrorKey(null)
    try {
      const [nextItems, nextWorkers] = await fetchBoardData()
      setItems(nextItems)
      setWorkers(nextWorkers)
    } catch {
      setErrorKey('ordersV2.coordinatorDispatchBoard.errors.load')
    } finally {
      setIsLoading(false)
    }
  }, [fetchBoardData])

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setErrorKey(null)
    fetchBoardData()
      .then(([nextItems, nextWorkers]) => {
        if (cancelled) return
        setItems(nextItems)
        setWorkers(nextWorkers)
      })
      .catch(() => {
        if (!cancelled) setErrorKey('ordersV2.coordinatorDispatchBoard.errors.load')
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [fetchBoardData])

  const refreshSelectedOrder = useCallback(async (
    orderId: string,
    nextItems?: OrdersV2CoordinatorPlannerItem[],
    showLoading = false,
  ) => {
    const currentSelection = selectionRef.current
    if (!currentSelection || currentSelection.item.orderId !== orderId) return

    const requestId = selectionRequestId.current + 1
    selectionRequestId.current = requestId
    if (showLoading) {
      setSelection({
        ...currentSelection,
        isLoading: true,
        errorKey: null,
      })
    }

    try {
      const [details, timeline] = await Promise.all([
        getOrderV2(orderId),
        getOrderV2CoordinatorTimeline(orderId),
      ])
      if (selectionRequestId.current !== requestId) return

      const latestSelection = selectionRef.current
      if (!latestSelection || latestSelection.item.orderId !== orderId) return

      const nextItem = nextItems?.find((item) => item.orderId === orderId) ?? latestSelection.item
      setSelection({ item: nextItem, details, timeline, isLoading: false, errorKey: null })
    } catch {
      if (selectionRequestId.current !== requestId) return

      const latestSelection = selectionRef.current
      if (!latestSelection || latestSelection.item.orderId !== orderId) return

      setSelection({
        ...latestSelection,
        isLoading: false,
        errorKey: 'ordersV2.coordinatorDispatchBoard.errors.details',
      })
    }
  }, [])

  const refreshBoardFromRealtime = useCallback(async (orderIds: ReadonlySet<string>) => {
    const [nextItems, nextWorkers] = await fetchBoardData()
    setErrorKey(null)
    setItems(nextItems)
    setWorkers(nextWorkers)
    const selectedOrderId = selectionRef.current?.item.orderId
    if (selectedOrderId && orderIds.has(selectedOrderId)) {
      await refreshSelectedOrder(selectedOrderId, nextItems)
    }
  }, [fetchBoardData, refreshSelectedOrder])

  const handleRealtimeError = useCallback(() => {
    setErrorKey('ordersV2.coordinatorDispatchBoard.errors.realtime')
  }, [])

  useActorInboxRealtimeRefresh(refreshBoardFromRealtime, { onError: handleRealtimeError })

  const viewModel = useMemo(
    () => buildCoordinatorDispatchBoardVm({ todayIso, anchorIso, workers, items, activeReactionFilter }),
    [activeReactionFilter, anchorIso, items, todayIso, workers],
  )

  const selectOrder = useCallback((item: OrdersV2CoordinatorPlannerItem) => {
    setSelection({ item, details: null, timeline: null, isLoading: true, errorKey: null })
    selectionRef.current = { item, details: null, timeline: null, isLoading: true, errorKey: null }
    void refreshSelectedOrder(item.orderId, undefined, false)
  }, [refreshSelectedOrder])

  const selectedAction = useMemo(
    () => selection?.timeline ? buildCoordinatorDispatchOrderAction(selection.timeline) : null,
    [selection?.timeline],
  )

  const closeSelection = useCallback(() => {
    selectionRequestId.current += 1
    setSelection(null)
  }, [])

  const selectReactionFilter = useCallback((reactionId: DispatchReactionId) => {
    const nextFilter = activeReactionFilter === reactionId ? null : reactionId
    if (nextFilter === activeReactionFilter) return
    setActiveReactionFilter(nextFilter)
    closeSelection()
  }, [activeReactionFilter, closeSelection])

  return {
    anchorIso,
    todayIso,
    viewModel,
    activeReactionFilter,
    isLoading,
    errorKey,
    selection,
    selectedAction,
    reload: loadBoard,
    selectOrder,
    selectReactionFilter,
    closeSelection,
    showPrevious: () => setAnchorIso((current) => addDaysIso(current, -DISPATCH_BOARD_DAYS)),
    showNext: () => setAnchorIso((current) => addDaysIso(current, DISPATCH_BOARD_DAYS)),
    showToday: () => setAnchorIso(todayIso),
  }
}
