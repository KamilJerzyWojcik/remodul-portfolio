import { describe, expect, it } from 'vitest'
import { formatHistoryFieldValue } from './contractHistoryFormatting'

describe('formatHistoryFieldValue', () => {
  const t = (key: string) => key

  it('maps template day values to translated day labels', () => {
    expect(formatHistoryFieldValue(t, 'TemplateDayOfWeek', '3')).toBe('days.wednesday')
  })

  it('returns fallback dash for missing values', () => {
    expect(formatHistoryFieldValue(t, 'LeadTimeDays', null)).toBe('-')
  })

  it('returns the original value for non-template fields', () => {
    expect(formatHistoryFieldValue(t, 'LeadTimeDays', '10')).toBe('10')
  })
})
