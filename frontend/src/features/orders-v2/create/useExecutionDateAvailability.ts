import { useEffect, useMemo, useState } from 'react'
import { ApiError } from '../../../shared/api/apiClient'
import { useAbortableEffect } from '../../../shared/hooks/useAbortableEffect'
import {
  buildCalendarMonths,
  buildCalendarRange,
  mergeExceptionApprovalDates,
  parseIsoDate,
  toIsoDate,
} from './specialistCreateCalendar'
import type { OrdersV2DateAvailability } from '../ordersV2Api'

type GetOrderDateAvailabilityFn = (params: { executorCompanyId: string; from: string; to: string },
) => Promise<OrdersV2DateAvailability>

type UseExecutionDateAvailabilityArgs = {
  executorCompanyId: string
  executionDate: string
  calendarMonthOffset: number
  getOrderDateAvailability: GetOrderDateAvailabilityFn
  initialTodayIso?: string
}

export function useExecutionDateAvailability({
  executorCompanyId,
  executionDate,
  calendarMonthOffset,
  getOrderDateAvailability,
  initialTodayIso,
}: UseExecutionDateAvailabilityArgs) {
  const [calendarTodayIso, setCalendarTodayIso] = useState(initialTodayIso ?? toIsoDate(new Date()))
  const [availability, setAvailability] = useState<OrdersV2DateAvailability | null>(null)
  const [exceptionApprovalByDate, setExceptionApprovalByDate] = useState<Map<string, boolean>>(new Map())
  const [isAvailabilityLoading, setIsAvailabilityLoading] = useState(false)
  const [availabilityError, setAvailabilityError] = useState<string | null>(null)

  const calendarToday = useMemo(() => parseIsoDate(calendarTodayIso) ?? new Date(), [calendarTodayIso])
  const calendarRange = useMemo(
    () => buildCalendarRange(calendarToday, calendarMonthOffset),
    [calendarMonthOffset, calendarToday],
  )

  useAbortableEffect((signal) => {
    if (!executorCompanyId) {
      setAvailability(null)
      setAvailabilityError(null)
      return
    }

    const loadAvailability = async () => {
      setIsAvailabilityLoading(true)
      setAvailabilityError(null)
      try {
        const value = await getOrderDateAvailability({
          executorCompanyId,
          from: calendarRange.from,
          to: calendarRange.to,
        })
        if (signal.aborted) return
        if (value.currentDate !== calendarTodayIso) {
          setCalendarTodayIso(value.currentDate)
        }
        setAvailability(value)
        setExceptionApprovalByDate((previous) =>
          mergeExceptionApprovalDates(previous, calendarRange.from, calendarRange.to, value.reasons),
        )
      } catch (error: unknown) {
        if (signal.aborted) return
        const nextError = error instanceof ApiError ? error.code ?? 'UNKNOWN_ERROR' : 'UNKNOWN_ERROR'
        setAvailabilityError(nextError)
      } finally {
        if (!signal.aborted) {
          setIsAvailabilityLoading(false)
        }
      }
    }

    void loadAvailability()
  }, [calendarRange.from, calendarRange.to, calendarTodayIso, executorCompanyId, getOrderDateAvailability])

  useEffect(() => {
    setExceptionApprovalByDate(new Map())
  }, [executorCompanyId])

  const disabledDates = useMemo(() => new Set(availability?.disabledDates ?? []), [availability])
  const requiresCoordinatorExceptionApproval = useMemo(() => {
    if (!executionDate) return false
    return exceptionApprovalByDate.get(executionDate) === true
  }, [exceptionApprovalByDate, executionDate])
  const calendarMonths = useMemo(
    () => buildCalendarMonths(calendarRange.from, calendarRange.to),
    [calendarRange.from, calendarRange.to],
  )

  return {
    calendarRange,
    calendarMonths,
    disabledDates,
    requiresCoordinatorExceptionApproval,
    isAvailabilityLoading,
    availabilityError,
  }
}
