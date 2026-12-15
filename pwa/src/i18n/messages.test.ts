import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'
import { DEFAULT_LANGUAGE, MESSAGES, SUPPORTED_LANGUAGES, type Language } from './messages'

function collectLeafKeys(value: unknown, prefix = ''): string[] {
  if (!value || typeof value !== 'object') {
    return prefix ? [prefix] : []
  }

  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => (
    collectLeafKeys(child, prefix ? `${prefix}.${key}` : key)
  ))
}

function readMessage(language: Language, key: string): unknown {
  return key.split('.').reduce<unknown>((current, part) => {
    if (!current || typeof current !== 'object') {
      return undefined
    }

    return (current as Record<string, unknown>)[part]
  }, MESSAGES[language])
}

const ALLOWED_UK_ENGLISH_TOKEN_KEYS = new Set([
  'app.name',
  'options.app.gitSha',
  'partnerTasks.detail.workDocumentationInfo.fallbackFile',
  'toggles.en',
  'toggles.pl',
  'toggles.uk',
  'workflow.during.page.blockers.objectSuffix',
])

describe('PWA i18n messages', () => {
  test('keeps language metadata outside the catalog export', async () => {
    const languages = await import('./languages')

    expect(languages.DEFAULT_LANGUAGE).toBe('pl')
    expect(languages.SUPPORTED_LANGUAGES.map((language) => language.code)).toEqual(['pl', 'en', 'uk'])
    expect(languages.isSupportedLanguage('uk')).toBe(true)
    expect(languages.localeForLanguage('uk')).toBe('uk-UA')
  })

  test('uses modular catalogs instead of runtime language fallback merges', () => {
    const messagesSource = readFileSync(resolve(process.cwd(), 'src/i18n/messages.ts'), 'utf8')

    expect(existsSync(resolve(process.cwd(), 'src/i18n/catalogs/pl/index.ts'))).toBe(true)
    expect(existsSync(resolve(process.cwd(), 'src/i18n/catalogs/en/index.ts'))).toBe(true)
    expect(existsSync(resolve(process.cwd(), 'src/i18n/catalogs/uk/index.ts'))).toBe(true)
    expect(messagesSource).not.toContain('mergeMessages(BASE_MESSAGES.en')
    expect(messagesSource).not.toContain('UK_MESSAGE_OVERRIDES')
  })

  test('supports Ukrainian as a selectable language', () => {
    expect(DEFAULT_LANGUAGE).toBe('pl')
    expect(SUPPORTED_LANGUAGES.map((language) => language.code)).toEqual(['pl', 'en', 'uk'])
    expect(MESSAGES.uk.options.title).toBe('Параметри')
  })

  test('keeps all supported languages on the same message key set', () => {
    const baselineKeys = collectLeafKeys(MESSAGES.pl).sort()

    for (const language of SUPPORTED_LANGUAGES) {
      expect(collectLeafKeys(MESSAGES[language.code]).sort()).toEqual(baselineKeys)
    }
  })

  test('does not leave untranslated Polish runtime strings in Ukrainian messages', () => {
    const polishOnlyFragments = [
      'Spróbuj',
      'Zdjęcie',
      'Zlecenie',
      'Nie udało',
      'Wróć',
      'Język',
    ]

    for (const key of collectLeafKeys(MESSAGES.uk)) {
      const value = readMessage('uk', key)

      if (typeof value !== 'string') {
        continue
      }

      for (const fragment of polishOnlyFragments) {
        expect(value, `${key} should be translated to Ukrainian`).not.toContain(fragment)
      }
    }
  })

  test('does not keep English fallback strings in Ukrainian messages except product tokens', () => {
    for (const key of collectLeafKeys(MESSAGES.uk)) {
      if (ALLOWED_UK_ENGLISH_TOKEN_KEYS.has(key)) {
        continue
      }

      const ukValue = readMessage('uk', key)
      const enValue = readMessage('en', key)

      if (typeof ukValue !== 'string' || typeof enValue !== 'string') {
        continue
      }

      expect(ukValue, `${key} should not fall back to English`).not.toBe(enValue)
    }
  })

  test('has explicit Ukrainian copy for PWA role surfaces without falling back to English headings', () => {
    expect(MESSAGES.uk.coordinatorTasks.title).toBe('Попередження замовлень')
    expect(MESSAGES.uk.partnerTasks.title).toBe('Призначені замовлення')
    expect(MESSAGES.uk.warehousemanTasks.title).toBe('Завдання комірника')
    expect(MESSAGES.uk.workflow.startWork.presentation.card.eyebrow).toBe('Хід робіт')
  })
})
