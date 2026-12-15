import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react'
import { readStorage, writeStorage } from '../shared/services/localStorageService'
import { DEFAULT_LANGUAGE, type Language, MESSAGES } from './messages'

type I18nApi = {
  language: Language
  setLanguage: (language: Language) => void
  t: (key: string) => string
}

const I18nContext = createContext<I18nApi | null>(null)

function getString(lang: Language, key: string): string {
  if (typeof key !== 'string' || key.trim().length === 0) {
    return ''
  }

  // Minimal dot-path lookup, e.g. "login.title".
  const parts = key.split('.')
  let value: unknown = MESSAGES[lang]
  for (const part of parts) {
    if (value && typeof value === 'object' && part in (value as Record<string, unknown>)) {
      value = (value as Record<string, unknown>)[part]
      continue
    }
    return key
  }
  return typeof value === 'string' ? value : key
}

function readInitialLanguage(): Language {
  const raw = readStorage('language')
  return raw === 'en' || raw === 'pl' ? raw : DEFAULT_LANGUAGE
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => readInitialLanguage())

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next)
    writeStorage('language', next)
    document.documentElement.lang = next
  }, [])

  const t = useCallback((key: string) => getString(language, key), [language])

  const api = useMemo<I18nApi>(() => ({ language, setLanguage, t }), [language, setLanguage, t])

  return <I18nContext.Provider value={api}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nApi {
  const api = React.useContext(I18nContext)
  if (!api) {
    throw new Error('useI18n must be used within <I18nProvider>')
  }
  return api
}
