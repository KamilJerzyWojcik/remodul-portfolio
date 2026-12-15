export type UiLanguage = 'pl' | 'en'

function localeFor(language: UiLanguage): string {
  if (language === 'pl') return 'pl-PL'
  return 'en-US'
}

export function formatDateYmd(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseDateYmd(value: string): Date {
  return new Date(`${value}T00:00:00`)
}

export function listDateRangeYmd(fromYmd: string, toYmd: string): string[] {
  const start = parseDateYmd(fromYmd)
  const end = parseDateYmd(toYmd)
  const values: string[] = []
  const current = new Date(start)

  while (current <= end) {
    values.push(formatDateYmd(current))
    current.setDate(current.getDate() + 1)
  }

  return values
}

export function formatLocalDateTime(iso: string, language: UiLanguage): string {
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime())) return ''
  return date.toLocaleString(localeFor(language))
}

export function formatLocalDateTimeToMinute(iso: string, language: UiLanguage): string {
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime())) return ''

  return new Intl.DateTimeFormat(localeFor(language), {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}
