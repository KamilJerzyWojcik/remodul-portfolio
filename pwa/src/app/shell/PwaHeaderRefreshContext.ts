import { createContext, useContext, useEffect, useId, useRef } from 'react'

export type PwaHeaderRefreshActionRegistration = {
  label: string
  disabled?: boolean
  onRefresh: () => Promise<void> | void
}

export type PwaHeaderRefreshAction = PwaHeaderRefreshActionRegistration & {
  id: string
}

export type PwaHeaderRefreshContextValue = {
  action: PwaHeaderRefreshAction | null
  isRefreshing: boolean
  registerRefreshAction: (action: PwaHeaderRefreshAction) => void
  clearRefreshAction: (id: string) => void
  runRefresh: () => Promise<void>
}

export const PwaHeaderRefreshContext = createContext<PwaHeaderRefreshContextValue | null>(null)

export function usePwaHeaderRefreshState(): Pick<PwaHeaderRefreshContextValue, 'action' | 'isRefreshing' | 'runRefresh'> {
  const value = useContext(PwaHeaderRefreshContext)
  if (!value) {
    throw new Error('usePwaHeaderRefreshState must be used within <PwaHeaderRefreshProvider>')
  }

  return {
    action: value.action,
    isRefreshing: value.isRefreshing,
    runRefresh: value.runRefresh,
  }
}

export function usePwaHeaderRefreshAction(action: PwaHeaderRefreshActionRegistration | null) {
  const value = useContext(PwaHeaderRefreshContext)
  if (!value) {
    throw new Error('usePwaHeaderRefreshAction must be used within <PwaHeaderRefreshProvider>')
  }
  const id = useId()
  const registerRefreshAction = value.registerRefreshAction
  const clearRefreshAction = value.clearRefreshAction
  const enabled = action !== null
  const label = action?.label ?? ''
  const disabled = action?.disabled
  const onRefreshRef = useRef(action?.onRefresh)

  useEffect(() => {
    onRefreshRef.current = action?.onRefresh
  }, [action?.onRefresh])

  useEffect(() => {
    if (!enabled) {
      clearRefreshAction(id)
      return undefined
    }

    registerRefreshAction({
      id,
      label,
      disabled,
      onRefresh: () => onRefreshRef.current?.(),
    })
    return () => clearRefreshAction(id)
  }, [clearRefreshAction, disabled, enabled, id, label, registerRefreshAction])
}
