import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  PwaHeaderRefreshContext,
  type PwaHeaderRefreshAction,
  type PwaHeaderRefreshContextValue,
} from './PwaHeaderRefreshContext'

export function PwaHeaderRefreshProvider({ children }: { children: ReactNode }) {
  const [action, setAction] = useState<PwaHeaderRefreshAction | null>(null)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const isRefreshingRef = useRef(false)

  const registerRefreshAction = useCallback((nextAction: PwaHeaderRefreshAction) => setAction(nextAction), [])
  const clearRefreshAction = useCallback((id: string) => {
    setAction((current) => (current?.id === id ? null : current))
  }, [])

  const runRefresh = useCallback(async () => {
    if (!action || action.disabled || isRefreshingRef.current) {
      return
    }

    isRefreshingRef.current = true
    setIsRefreshing(true)
    try {
      await action.onRefresh()
    } finally {
      isRefreshingRef.current = false
      setIsRefreshing(false)
    }
  }, [action])

  const value = useMemo<PwaHeaderRefreshContextValue>(() => ({
    action,
    clearRefreshAction,
    isRefreshing,
    registerRefreshAction,
    runRefresh,
  }), [action, clearRefreshAction, isRefreshing, registerRefreshAction, runRefresh])

  return (
    <PwaHeaderRefreshContext.Provider value={value}>
      {children}
    </PwaHeaderRefreshContext.Provider>
  )
}
