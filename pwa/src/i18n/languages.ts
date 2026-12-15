export const SUPPORTED_LANGUAGE_CODES = ['pl', 'en', 'uk'] as const

export type Language = (typeof SUPPORTED_LANGUAGE_CODES)[number]

export const DEFAULT_LANGUAGE: Language = 'pl'

export const SUPPORTED_LANGUAGES = [
  { code: 'pl', labelKey: 'toggles.pl' },
  { code: 'en', labelKey: 'toggles.en' },
  { code: 'uk', labelKey: 'toggles.uk' },
] as const satisfies ReadonlyArray<{ code: Language; labelKey: string }>

const LANGUAGE_LOCALES: Record<Language, string> = {
  pl: 'pl-PL',
  en: 'en-US',
  uk: 'uk-UA',
}

export function isSupportedLanguage(value: unknown): value is Language {
  return typeof value === 'string' && SUPPORTED_LANGUAGE_CODES.includes(value as Language)
}

export function localeForLanguage(language: Language): string {
  return LANGUAGE_LOCALES[language]
}
