import { describe, expect, test } from 'vitest'
import { localeForLanguage } from './locale'

describe('localeForLanguage', () => {
  test('maps supported PWA languages to browser locales', () => {
    expect(localeForLanguage('pl')).toBe('pl-PL')
    expect(localeForLanguage('en')).toBe('en-US')
    expect(localeForLanguage('uk')).toBe('uk-UA')
  })
})
