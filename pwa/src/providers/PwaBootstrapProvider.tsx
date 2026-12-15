import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { Theme } from '@remodul/ui-web'
import { DEFAULT_LANGUAGE, isSupportedLanguage, type Language } from '../i18n/messages'
import type { PwaAuthSession } from '../features/auth/authTypes'
import { readStoredAuthSession } from '../features/auth/authStorage'
import {
  PWA_STORAGE_KEYS,
  readPwaStateValue,
} from '../shared/pwaStorage'
import { PwaScreenScaffold } from '../shared/ui/PwaMobileLayout'

export type PwaBootstrapSnapshot = {
  language: Language
  theme: Theme | undefined
  authSession: PwaAuthSession | null
}

type PwaBootstrapContextValue = {
  isHydrated: boolean
  snapshot: PwaBootstrapSnapshot
}

const defaultSnapshot: PwaBootstrapSnapshot = {
  language: DEFAULT_LANGUAGE,
  theme: undefined,
  authSession: null,
}

const PwaBootstrapContext = createContext<PwaBootstrapContextValue | null>(null)

export function PwaBootstrapProvider({ children }: { children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState<PwaBootstrapSnapshot>(defaultSnapshot)
  const [isHydrated, setIsHydrated] = useState(false)

  useEffect(() => {
    let cancelled = false

    void (async () => {
      const nextSnapshot: PwaBootstrapSnapshot = { ...defaultSnapshot }

      try {
        const [storedLanguage, storedTheme, authSession] = await Promise.all([
          readPwaStateValue<Language>(PWA_STORAGE_KEYS.language),
          readPwaStateValue<Theme>(PWA_STORAGE_KEYS.theme),
          readStoredAuthSession(),
        ])

        nextSnapshot.language = isSupportedLanguage(storedLanguage)
          ? storedLanguage
          : DEFAULT_LANGUAGE
        nextSnapshot.theme = storedTheme === 'light' || storedTheme === 'dark'
          ? storedTheme
          : undefined
        nextSnapshot.authSession = authSession
      } catch {
        // Fall back to defaults when IndexedDB is unavailable or temporarily blocked.
      }

      if (cancelled) {
        return
      }

      setSnapshot(nextSnapshot)
      setIsHydrated(true)
    })()

    return () => {
      cancelled = true
    }
  }, [])

  const value = useMemo<PwaBootstrapContextValue>(() => ({
    isHydrated,
    snapshot,
  }), [isHydrated, snapshot])

  return (
    <PwaBootstrapContext.Provider value={value}>
      {isHydrated ? children : (
        <PwaScreenScaffold
          testId="pwa-bootstrap-loading"
          contentClassName="min-h-[calc(100vh-5rem)] items-center justify-center"
        >
          <div className="rounded-[1.5rem] border border-border bg-surface px-6 py-5 text-sm font-medium text-muted shadow-sm">
            Ładowanie PWA...
          </div>
        </PwaScreenScaffold>
      )}
    </PwaBootstrapContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useOptionalPwaBootstrap(): PwaBootstrapContextValue | null {
  return useContext(PwaBootstrapContext)
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePwaBootstrap(): PwaBootstrapContextValue {
  const value = useOptionalPwaBootstrap()
  if (!value) {
    throw new Error('usePwaBootstrap must be used within <PwaBootstrapProvider>')
  }

  return value
}
