import { createContext, useContext } from 'react'
import type { PwaAuthSession } from './authTypes'

export type AuthStatus = 'loading' | 'verification_failed' | 'anonymous' | 'authenticated'
export type SessionTrust = 'none' | 'cached' | 'verified'

export type AuthContextValue = {
  status: AuthStatus
  sessionTrust: SessionTrust
  session: PwaAuthSession | null
  login: (loginValue: string, password: string) => Promise<PwaAuthSession>
  logout: () => void
  retrySessionCheck: () => Promise<void>
  handleConfirmedSessionLoss: (mode?: 'generic' | 'reconnect') => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) {
    throw new Error('useAuth must be used within <AuthProvider>')
  }

  return value
}
