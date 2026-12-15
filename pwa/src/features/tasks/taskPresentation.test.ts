import { describe, expect, test } from 'vitest'
import { buildMapHref, buildPhoneHref, formatExecutionDate, formatOrderTypeLabel } from './taskPresentation'

describe('taskPresentation', () => {
  test('formats execution date into a stable day-month-year label', () => {
    expect(formatExecutionDate('2026-04-09')).toBe('09.04.2026')
  })

  test('returns the raw value when the execution date does not match the API contract', () => {
    expect(formatExecutionDate('09/04/2026')).toBe('09/04/2026')
  })

  test('builds a sanitized tel link for partner phone numbers', () => {
    expect(buildPhoneHref(' +48 700-123-456 ')).toBe('tel:+48700123456')
  })

  test('does not build a tel link when the phone number is missing', () => {
    expect(buildPhoneHref('')).toBeNull()
    expect(buildPhoneHref(null)).toBeNull()
  })

  test('builds Apple Maps links for iOS user agents', () => {
    expect(buildMapHref('Warszawa, ul. Prosta 1', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe(
      'https://maps.apple.com/?q=Warszawa%2C%20ul.%20Prosta%201',
    )
  })

  test('builds Google Maps links for non-iOS user agents', () => {
    expect(buildMapHref('Warszawa, ul. Prosta 1', 'Mozilla/5.0 (Linux; Android 15)')).toBe(
      'https://www.google.com/maps/search/?api=1&query=Warszawa%2C%20ul.%20Prosta%201',
    )
  })

  test('does not build a map link when the address is missing', () => {
    expect(buildMapHref('', 'Mozilla/5.0')).toBeNull()
    expect(buildMapHref(null, 'Mozilla/5.0')).toBeNull()
  })

  test('maps known order types to a friendly label', () => {
    expect(formatOrderTypeLabel('Demontaz', 'pl')).toBe('Demontaż')
    expect(formatOrderTypeLabel('Demontaz', 'en')).toBe('Dismantling')
    expect(formatOrderTypeLabel('Demontaz', 'uk')).toBe('Демонтаж')
  })

  test('falls back to the raw order type when the code is unknown', () => {
    expect(formatOrderTypeLabel('FutureType', 'pl')).toBe('FutureType')
  })
})
