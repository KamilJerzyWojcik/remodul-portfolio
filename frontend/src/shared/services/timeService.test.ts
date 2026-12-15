import { formatDateYmd, formatLocalDateTime, listDateRangeYmd, parseDateYmd } from './timeService'

test('formatDateYmd zwraca YYYY-MM-DD', () => {
  const date = new Date(Date.UTC(2026, 1, 9, 12, 0, 0))
  expect(formatDateYmd(date)).toBe('2026-02-09')
})

test('parseDateYmd + formatDateYmd zachowuja wartosc dnia', () => {
  const parsed = parseDateYmd('2026-02-16')
  expect(formatDateYmd(parsed)).toBe('2026-02-16')
})

test('listDateRangeYmd zwraca zakres inkluzywny', () => {
  expect(listDateRangeYmd('2026-02-09', '2026-02-11')).toEqual(['2026-02-09', '2026-02-10', '2026-02-11'])
})

test('formatLocalDateTime zwraca czytelny tekst lokalny', () => {
  const formatted = formatLocalDateTime('2026-02-09T10:15:00Z', 'pl')
  expect(formatted.length).toBeGreaterThan(0)
})
