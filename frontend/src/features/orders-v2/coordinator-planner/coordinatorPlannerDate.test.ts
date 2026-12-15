import {
  addDays,
  formatDayNumber,
  formatWeekday,
  parseIsoDate,
  toIsoDate,
} from './coordinatorPlannerDate'

describe('coordinatorPlannerDate', () => {
  test('parses iso dates and formats back to iso without timezone drift', () => {
    const date = parseIsoDate('2026-03-09')

    expect(date.getUTCFullYear()).toBe(2026)
    expect(date.getUTCMonth()).toBe(2)
    expect(date.getUTCDate()).toBe(9)
    expect(toIsoDate(date)).toBe('2026-03-09')
  })

  test('adds days and formats weekday/day labels in polish', () => {
    expect(addDays('2026-03-09', 5)).toBe('2026-03-14')
    expect(formatDayNumber('2026-03-09', 'pl')).toBe('09.03')
    expect(formatWeekday('2026-03-09', 'pl')).toBe('pon.')
  })
})
