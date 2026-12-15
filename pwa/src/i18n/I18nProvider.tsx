import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react'
import { PWA_STORAGE_KEYS, writePwaStateValue } from '../shared/pwaStorage'
import { useOptionalPwaBootstrap } from '../providers/PwaBootstrapProvider'
import { DEFAULT_LANGUAGE, type Language } from './messages'
import { createCatalogTranslator, type CatalogTranslator } from './catalogTranslator'

export type { CatalogTranslator, MessageKey, TFunction, TxFunction } from './catalogTranslator'

type I18nApi = CatalogTranslator & {
  setLanguage: (language: Language) => void
}

const I18nContext = createContext<I18nApi | null>(null)

export function I18nProvider({
  children,
  initialLanguage,
}: {
  children: React.ReactNode
  initialLanguage?: Language
}) {
  const bootstrap = useOptionalPwaBootstrap()
  const bootstrappedLanguage = bootstrap?.snapshot.language
  const [language, setLanguageState] = useState<Language>(() => (
    initialLanguage ?? bootstrappedLanguage ?? DEFAULT_LANGUAGE
  ))

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  const setLanguage = useCallback((nextLanguage: Language) => {
    setLanguageState(nextLanguage)
    void writePwaStateValue(PWA_STORAGE_KEYS.language, nextLanguage)
    document.documentElement.lang = nextLanguage
  }, [])

  const translator = useMemo(() => createCatalogTranslator(language), [language])
  const api = useMemo<I18nApi>(() => ({
    ...translator,
    setLanguage,
  }), [setLanguage, translator])

  return <I18nContext.Provider value={api}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nApi {
  const api = React.useContext(I18nContext)
  if (!api) {
    throw new Error('useI18n must be used within <I18nProvider>')
  }

  return api
}
