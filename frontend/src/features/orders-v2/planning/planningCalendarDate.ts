export type PlanningCalendarLanguage = 'pl' | 'en'

const DAY_MS = 24 * 60 * 60 * 1000

export function parseIsoDate(value: string): Date {
  const [yearRaw, monthRaw, dayRaw] = value.split('-')
  const year = Number(yearRaw)
  const month = Number(monthRaw)
  const day = Number(dayRaw)
  return stripTime(new Date(year, month - 1, day))
}

export function stripTime(date: Date): Date {
  const value = new Date(date)
  value.setHours(0, 0, 0, 0)
  return value
}

export function toIsoDate(date: Date): string {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function buildDays(start: Date, length: number): string[] {
  const days: string[] = []
  for (let index = 0; index < length; index += 1) {
    days.push(toIsoDate(new Date(start.getTime() + index * DAY_MS)))
  }
  return days
}

export function formatDayHeading(isoDate: string, language: PlanningCalendarLanguage): string {
  const date = parseIsoDate(isoDate)
  const locale = language === 'pl' ? 'pl-PL' : 'en-US'
  return new Intl.DateTimeFormat(locale, { weekday: 'short', day: '2-digit', month: 'long' }).format(date)
}

export function formatLongDate(isoDate: string, language: PlanningCalendarLanguage): string {
  const date = parseIsoDate(isoDate)
  const locale = language === 'pl' ? 'pl-PL' : 'en-US'
  return new Intl.DateTimeFormat(locale, { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }).format(date)
}

export function formatRangeLabel(fromIso: string, toIso: string, language: PlanningCalendarLanguage): string {
  const locale = language === 'pl' ? 'pl-PL' : 'en-US'
  const formatter = new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'long' })
  return `${formatter.format(parseIsoDate(fromIso))} - ${formatter.format(parseIsoDate(toIso))}`
}

export function getRelativeDayLabel(date: Date, today: Date, t: (key: string) => string): string {
  const diffDays = Math.floor((stripTime(date).getTime() - stripTime(today).getTime()) / DAY_MS)
  if (diffDays === 0) return t('ordersV2.planning.relative.today')
  if (diffDays === 1) return t('ordersV2.planning.relative.tomorrow')
  if (diffDays < 0) return t('ordersV2.planning.relative.pastDays').replace('{count}', String(Math.abs(diffDays)))
  return t('ordersV2.planning.relative.inDays').replace('{count}', String(diffDays))
}
