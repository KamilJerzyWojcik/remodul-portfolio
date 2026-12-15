import { createContext, useContext, useEffect, useId, useRef } from 'react'

export type PwaBackGuard = {
  id: string
  message: string
  onConfirm?: () => void
}

type PwaBackGuardRegistration = {
  enabled: boolean
  message: string
  onConfirm?: () => void
}

export type PwaBackGuardContextValue = {
  guard: PwaBackGuard | null
  registerGuard: (guard: PwaBackGuard) => void
  clearGuard: (id: string) => void
}

export const PwaBackGuardContext = createContext<PwaBackGuardContextValue | null>(null)

export function usePwaBackGuardContext() {
  return useContext(PwaBackGuardContext)
}

export function usePwaBackGuard({ enabled, message, onConfirm }: PwaBackGuardRegistration) {
  const context = usePwaBackGuardContext()
  const id = useId()
  const registerGuard = context?.registerGuard
  const clearGuard = context?.clearGuard
  const onConfirmRef = useRef(onConfirm)

  useEffect(() => {
    onConfirmRef.current = onConfirm
  }, [onConfirm])

  useEffect(() => {
    if (!registerGuard || !clearGuard || !enabled) {
      clearGuard?.(id)
      return undefined
    }

    registerGuard({
      id,
      message,
      onConfirm: () => onConfirmRef.current?.(),
    })
    return () => clearGuard(id)
  }, [clearGuard, enabled, id, message, registerGuard])
}
