import {
  buildDays,
  formatLongDate,
  formatRangeLabel,
  getRelativeDayLabel,
  parseIsoDate,
  stripTime,
  toIsoDate,
} from './planningCalendarDate'

const t = (key: string) => key

test('builds ISO day range from start date', () => {
  expect(buildDays(new Date(2026, 2, 1, 14, 30), 3)).toEqual(['2026-03-01', '2026-03-02', '2026-03-03'])
})

test('strips time and round-trips ISO date', () => {
  const value = parseIsoDate('2026-03-05')
  expect(toIsoDate(value)).toBe('2026-03-05')
  expect(stripTime(new Date(2026, 2, 5, 17, 45)).getHours()).toBe(0)
})

test('formats long date and range label in Polish locale', () => {
  expect(formatLongDate('2026-03-01', 'pl')).toContain('2026')
  expect(formatRangeLabel('2026-03-01', '2026-03-14', 'pl')).toContain('01')
})

test('builds relative labels for today, tomorrow and past days', () => {
  const today = parseIsoDate('2026-03-01')

  expect(getRelativeDayLabel(parseIsoDate('2026-03-01'), today, t)).toBe('ordersV2.planning.relative.today')
  expect(getRelativeDayLabel(parseIsoDate('2026-03-02'), today, t)).toBe('ordersV2.planning.relative.tomorrow')
  expect(getRelativeDayLabel(parseIsoDate('2026-02-27'), today, t)).toBe('ordersV2.planning.relative.pastDays')
})
