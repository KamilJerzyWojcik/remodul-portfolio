import { useCallback, useEffect, useMemo, useState } from 'react'
import type { OrdersV2PlanningCalendarItem } from '../ordersV2Api'
import { buildDays, parseIsoDate, stripTime, toIsoDate } from './planningCalendarDate'
import { useActorInboxRealtimeRefresh } from '../realtime/useActorInboxRealtimeRefresh'
import type { OrdersV2RealtimeConnection } from '../realtime/ordersV2Realtime'

const DAY_MS = 24 * 60 * 60 * 1000
const CALENDAR_DAYS = 14
const FUTURE_LIMIT = 400
const MIDNIGHT_POLL_MS = 60_000

type ListPlanningCalendarFn = (params: { from: string; to: string },
) => Promise<OrdersV2PlanningCalendarItem[]>

type ListPlanningCalendarFutureFn = (params: { from: string; limit: number },
) => Promise<OrdersV2PlanningCalendarItem[]>

type UsePlanningCalendarPageArgs = {
  todayOverrideIso?: string
  listPlanningCalendar: ListPlanningCalendarFn
  listPlanningCalendarFuture: ListPlanningCalendarFutureFn
  createRealtimeConnection?: () => OrdersV2RealtimeConnection
}

export function usePlanningCalendarPage({
  todayOverrideIso,
  listPlanningCalendar,
  listPlanningCalendarFuture,
  createRealtimeConnection,
}: UsePlanningCalendarPageArgs) {
  const initialTodayIso = todayOverrideIso ?? toIsoDate(stripTime(new Date()))
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [entries, setEntries] = useState<OrdersV2PlanningCalendarItem[]>([])
  const [futureEntries, setFutureEntries] = useState<OrdersV2PlanningCalendarItem[]>([])
  const [futureOpen, setFutureOpen] = useState(false)
  const [anchorTodayIso, setAnchorTodayIso] = useState(initialTodayIso)
  const [windowOffsetDays, setWindowOffsetDays] = useState(0)
  const [selectedDate, setSelectedDate] = useState(initialTodayIso)
  const [pendingTodayIso, setPendingTodayIso] = useState<string | null>(null)
  const [dayModalIso, setDayModalIso] = useState<string | null>(null)

  const range = useMemo(() => {
    const anchor = parseIsoDate(anchorTodayIso)
    const start = stripTime(new Date(anchor.getTime() + windowOffsetDays * DAY_MS))
    const end = stripTime(new Date(start.getTime() + (CALENDAR_DAYS - 1) * DAY_MS))
    const futureFrom = stripTime(new Date(start.getTime() + CALENDAR_DAYS * DAY_MS))
    return {
      start,
      from: toIsoDate(start),
      to: toIsoDate(end),
      futureFrom: toIsoDate(futureFrom),
      days: buildDays(start, CALENDAR_DAYS),
    }
  }, [anchorTodayIso, windowOffsetDays])

  const todayRefDate = useMemo(() => parseIsoDate(anchorTodayIso), [anchorTodayIso])

  useEffect(() => {
    let cancelled = false

    Promise.all([
      listPlanningCalendar({ from: range.from, to: range.to }),
      listPlanningCalendarFuture({ from: range.futureFrom, limit: FUTURE_LIMIT }),
    ])
      .then(([calendarRows, futureRows]) => {
        if (cancelled) return
        setEntries(calendarRows)
        setFutureEntries(futureRows)
        setLoading(false)
      })
      .catch(() => {
        if (cancelled) return
        setLoading(false)
        setError('ordersV2.planning.error')
      })

    return () => {
      cancelled = true
    }
  }, [listPlanningCalendar, listPlanningCalendarFuture, range.from, range.futureFrom, range.to])

  const refreshCalendarFromRealtime = useCallback(async () => {
    const [calendarRows, futureRows] = await Promise.all([
      listPlanningCalendar({ from: range.from, to: range.to }),
      listPlanningCalendarFuture({ from: range.futureFrom, limit: FUTURE_LIMIT }),
    ])
    setEntries(calendarRows)
    setFutureEntries(futureRows)
  }, [listPlanningCalendar, listPlanningCalendarFuture, range.from, range.futureFrom, range.to])

  useActorInboxRealtimeRefresh(refreshCalendarFromRealtime, { createConnection: createRealtimeConnection })

  useEffect(() => {
    if (todayOverrideIso) return

    const interval = window.setInterval(() => {
      const nowIso = toIsoDate(stripTime(new Date()))
      if (nowIso !== anchorTodayIso) {
        setPendingTodayIso(nowIso)
      }
    }, MIDNIGHT_POLL_MS)

    return () => window.clearInterval(interval)
  }, [anchorTodayIso, todayOverrideIso])

  function goToToday() {
    setLoading(true)
    setError(null)
    setWindowOffsetDays(0)
    setSelectedDate(anchorTodayIso)
  }

  function shiftWeek(direction: -1 | 1) {
    const nextOffset = windowOffsetDays + direction * 7
    const nextStart = toIsoDate(stripTime(new Date(parseIsoDate(anchorTodayIso).getTime() + nextOffset * DAY_MS)))
    setLoading(true)
    setError(null)
    setWindowOffsetDays(nextOffset)
    setSelectedDate(nextStart)
  }

  function applyNewDay() {
    if (!pendingTodayIso) return
    setLoading(true)
    setError(null)
    setAnchorTodayIso(pendingTodayIso)
    setWindowOffsetDays(0)
    setSelectedDate(pendingTodayIso)
    setPendingTodayIso(null)
  }

  function toggleFutureOpen() {
    setFutureOpen((value) => !value)
  }

  function selectDate(isoDate: string) {
    setSelectedDate(isoDate)
  }

  function openDayModal(isoDate: string) {
    setSelectedDate(isoDate)
    setDayModalIso(isoDate)
  }

  function closeDayModal() {
    setDayModalIso(null)
  }

  return {
    loading,
    error,
    entries,
    futureEntries,
    futureOpen,
    anchorTodayIso,
    selectedDate,
    pendingTodayIso,
    dayModalIso,
    range,
    todayRefDate,
    goToToday,
    shiftWeek,
    applyNewDay,
    toggleFutureOpen,
    selectDate,
    openDayModal,
    closeDayModal,
  }
}
