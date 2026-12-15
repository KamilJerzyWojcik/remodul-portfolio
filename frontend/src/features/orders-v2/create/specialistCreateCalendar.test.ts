import { describe, expect, it } from 'vitest'
import {
  buildCalendarMonths,
  buildCalendarRange,
  formatDisplayDate,
  mergeExceptionApprovalDates,
  toIsoDate,
} from './specialistCreateCalendar'

describe('specialistCreateCalendar', () => {
  it('builds calendar range from current day for the first visible window', () => {
    expect(buildCalendarRange(new Date(2026, 1, 20), 0)).toEqual({
      from: '2026-02-20',
      to: '2026-03-31',
    })
  })

  it('builds visible months without dates from the past', () => {
    const months = buildCalendarMonths('2026-02-20', '2026-03-31')

    expect(months).toHaveLength(2)
    expect(months[0].cells[0]).toEqual({ iso: '2026-02-20', dayOfMonth: 20 })
    expect(months[1].cells.at(-1)).toEqual({ iso: '2026-03-31', dayOfMonth: 31 })
  })

  it('formats ISO date for display', () => {
    expect(formatDisplayDate('2026-02-20')).toBe('20.02.2026')
  })

  it('marks lead time dates while resetting range to false first', () => {
    const previous = new Map<string, boolean>([
      ['2026-02-20', true],
      ['2026-02-21', true],
    ])

    const result = mergeExceptionApprovalDates(previous, '2026-02-20', '2026-02-22', [
      { date: '2026-02-21', codes: ['leadTime'] },
      { date: '2026-02-22', codes: ['other'] },
    ])

    expect(result.get('2026-02-20')).toBe(false)
    expect(result.get('2026-02-21')).toBe(true)
    expect(result.get('2026-02-22')).toBe(false)
  })

  it('formats Date objects to ISO', () => {
    expect(toIsoDate(new Date(2026, 1, 7))).toBe('2026-02-07')
  })
})
