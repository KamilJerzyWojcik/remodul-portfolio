import type { OrdersV2DateAvailabilityReason } from '../ordersV2Api'

export type CalendarDayCell = {
  iso: string
  dayOfMonth: number
}

export type CalendarMonth = {
  key: string
  label: string
  leadingBlankDays: number
  cells: CalendarDayCell[]
}

export function buildCalendarRange(today: Date, monthOffset = 0, monthsToShow = 2): { from: string; to: string } {
  const baseMonthStart = new Date(today.getFullYear(), today.getMonth() + monthOffset, 1)
  const from =
    monthOffset === 0
      ? new Date(today.getFullYear(), today.getMonth(), today.getDate())
      : new Date(baseMonthStart.getFullYear(), baseMonthStart.getMonth(), 1)
  const to = new Date(baseMonthStart.getFullYear(), baseMonthStart.getMonth() + monthsToShow, 0)
  return { from: toIsoDate(from), to: toIsoDate(to) }
}

export function buildCalendarMonths(fromIso: string, toIso: string): CalendarMonth[] {
  const from = parseIsoDate(fromIso)
  const to = parseIsoDate(toIso)
  if (!from || !to || to < from) return []

  const months: CalendarMonth[] = []
  let monthCursor = new Date(from.getFullYear(), from.getMonth(), 1)

  while (monthCursor <= to) {
    const monthStart = new Date(monthCursor.getFullYear(), monthCursor.getMonth(), 1)
    const monthEnd = new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 0)
    const visibleStart = monthStart < from ? from : monthStart
    const visibleEnd = monthEnd > to ? to : monthEnd

    if (visibleStart <= visibleEnd) {
      const cells: CalendarDayCell[] = []
      let dayCursor = visibleStart
      while (dayCursor <= visibleEnd) {
        cells.push({
          iso: toIsoDate(dayCursor),
          dayOfMonth: dayCursor.getDate(),
        })
        dayCursor = addDays(dayCursor, 1)
      }

      const leadingBlankDays = (visibleStart.getDay() + 6) % 7
      const label = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(monthStart)
      months.push({
        key: `${monthStart.getFullYear()}-${monthStart.getMonth() + 1}`,
        label,
        leadingBlankDays,
        cells,
      })
    }

    monthCursor = new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 1)
  }

  return months
}

export function parseIsoDate(value: string): Date | null {
  const [yearRaw, monthRaw, dayRaw] = value.split('-')
  const year = Number(yearRaw)
  const month = Number(monthRaw)
  const day = Number(dayRaw)
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null
  const parsed = new Date(year, month - 1, day)
  if (Number.isNaN(parsed.getTime())) return null
  return parsed
}

export function toIsoDate(value: Date): string {
  const year = value.getFullYear()
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function addDays(value: Date, days: number): Date {
  const next = new Date(value)
  next.setDate(next.getDate() + days)
  return next
}

export function formatDisplayDate(value: string): string {
  if (!value) return ''
  const [year, month, day] = value.split('-')
  if (!year || !month || !day) return value
  return `${day}.${month}.${year}`
}

export function mergeExceptionApprovalDates(
  previous: Map<string, boolean>,
  fromIso: string,
  toIso: string,
  reasons: OrdersV2DateAvailabilityReason[],
): Map<string, boolean> {
  const next = new Map(previous)
  const from = parseIsoDate(fromIso)
  const to = parseIsoDate(toIso)
  if (!from || !to || to < from) return next

  for (let date = from; date <= to; date = addDays(date, 1)) {
    next.set(toIsoDate(date), false)
  }

  for (const reason of reasons) {
    if (reason.codes.includes('leadTime')) {
      next.set(reason.date, true)
    }
  }

  return next
}
