import { createContext, useContext } from 'react'
import type { PwaUpdatePrompt } from '../app-update/pwaLifecycleService'

export type PwaRuntimeContextValue = {
  updatePrompt: PwaUpdatePrompt | null
  isApplyingUpdate: boolean
  applyUpdateError: string | null
  applyUpdate: () => Promise<void>
  dismissUpdatePrompt: () => void
}

export const PwaRuntimeContext = createContext<PwaRuntimeContextValue | null>(null)

export function usePwaRuntime(): PwaRuntimeContextValue {
  const value = useContext(PwaRuntimeContext)
  if (!value) {
    throw new Error('usePwaRuntime must be used within <PwaRuntimeProvider>')
  }

  return value
}
