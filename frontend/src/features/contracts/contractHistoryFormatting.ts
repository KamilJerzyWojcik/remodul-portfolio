import { dayNameKey } from './contractsMappings'

export function formatHistoryFieldValue(
  t: (key: string) => string,
  field: string | null | undefined,
  value: string | null | undefined,
): string {
  if (field === 'TemplateDayOfWeek' && value) {
    const day = Number.parseInt(value, 10)
    if (Number.isFinite(day)) return t(dayNameKey(day))
  }

  return value ?? '-'
}
