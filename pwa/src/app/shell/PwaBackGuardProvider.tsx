import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { PwaBackGuardContext, type PwaBackGuard, type PwaBackGuardContextValue } from './PwaBackGuardContext'

export function PwaBackGuardProvider({ children }: { children: ReactNode }) {
  const [guard, setGuard] = useState<PwaBackGuard | null>(null)
  const registerGuard = useCallback((nextGuard: PwaBackGuard) => setGuard(nextGuard), [])
  const clearGuard = useCallback((id: string) => setGuard((current) => current?.id === id ? null : current), [])
  const value = useMemo<PwaBackGuardContextValue>(() => ({
    guard,
    registerGuard,
    clearGuard,
  }), [clearGuard, guard, registerGuard])

  return (
    <PwaBackGuardContext.Provider value={value}>
      {children}
    </PwaBackGuardContext.Provider>
  )
}
