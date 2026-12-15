const DAY_MS = 24 * 60 * 60 * 1000

export function formatWeekday(iso: string, language: string): string {
  return new Intl.DateTimeFormat(language === 'pl' ? 'pl-PL' : 'en-US', { weekday: 'short' })
    .format(parseIsoDate(iso))
}

export function formatDayNumber(iso: string, language: string): string {
  return new Intl.DateTimeFormat(language === 'pl' ? 'pl-PL' : 'en-US', {
    day: '2-digit',
    month: '2-digit',
  }).format(parseIsoDate(iso))
}

export function addDays(iso: string, days: number): string {
  return toIsoDate(new Date(parseIsoDate(iso).getTime() + days * DAY_MS))
}

export function toIsoDate(value: Date): string {
  return [
    value.getUTCFullYear(),
    String(value.getUTCMonth() + 1).padStart(2, '0'),
    String(value.getUTCDate()).padStart(2, '0'),
  ].join('-')
}

export function parseIsoDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1))
}
