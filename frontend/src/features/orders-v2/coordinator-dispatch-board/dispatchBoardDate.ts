export function toIsoDate(date: Date): string {
  const local = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const utc = Date.UTC(local.getFullYear(), local.getMonth(), local.getDate())
  return new Date(utc).toISOString().slice(0, 10)
}

export function addDaysIso(iso: string, days: number): string {
  const date = parseIsoDate(iso)
  date.setDate(date.getDate() + days)
  return toIsoDate(date)
}

export function formatDispatchRange(startIso: string, days: number, locale: string): string {
  const start = parseIsoDate(startIso)
  const end = parseIsoDate(addDaysIso(startIso, days - 1))
  const formatter = new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short' })
  return `${formatter.format(start)} - ${formatter.format(end)}`
}

export function formatDispatchDay(iso: string, locale: string): { weekday: string; dayMonth: string } {
  const date = parseIsoDate(iso)
  return {
    weekday: new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date),
    dayMonth: new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short' }).format(date),
  }
}

function parseIsoDate(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year, month - 1, day)
}
