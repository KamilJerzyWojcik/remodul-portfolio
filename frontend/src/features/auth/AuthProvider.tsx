import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useAbortableEffect } from '../../shared/hooks/useAbortableEffect'
import { ApiError, clearCsrfTokenCache, isSessionLossApiError } from '../../shared/api/apiClient'
import { AUTH_INVALIDATED_EVENT } from '../../shared/auth/authInvalidation'
import * as authApi from './authApi'
import type { AccountKind, OrdersRole, Role } from './authApi'
import { clearBrowserSessionSeen, hasSeenBrowserSession, markBrowserSessionSeen } from './authSessionMarker'

export type AuthSession = {
  accountId: string
  accountKind: AccountKind
  role: Role
  ordersRole?: OrdersRole | null
  tenantAccountId?: string | null
  companyName: string
}

type AuthStatus = 'loading' | 'verification_failed' | 'anonymous' | 'authenticated'

type AuthContextValue = {
  status: AuthStatus
  session: AuthSession | null
  login: (login: string, password: string) => Promise<AuthSession>
  logout: () => void
  retrySessionCheck: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function isPublicAuthBootstrapPath(pathname: string): boolean {
  return pathname === '/' || pathname === '/login'
}

function shouldAttemptSessionRestore(): boolean {
  if (typeof window === 'undefined') {
    return true
  }

  return hasSeenBrowserSession() || !isPublicAuthBootstrapPath(window.location.pathname)
}

function isUnauthorizedApiError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [session, setSession] = useState<AuthSession | null>(null)
  const [restoreAttempt, setRestoreAttempt] = useState(0)

  const clearSession = useCallback(() => {
    clearCsrfTokenCache()
    clearBrowserSessionSeen()
    setSession(null)
    setStatus('anonymous')
  }, [])

  const applySession = useCallback((response: authApi.MeResponse | authApi.LoginResponse) => {
    const role = response.tenantRole ?? response.role
    setSession({
      accountId: response.accountId,
      accountKind: response.accountKind,
      role,
      ordersRole: response.ordersRole ?? null,
      tenantAccountId: response.tenantAccountId ?? response.accountId,
      companyName: response.companyName,
    })
    markBrowserSessionSeen()
    setStatus('authenticated')
  }, [])

  const restoreSession = useCallback(async (signal: AbortSignal) => {
    if (!shouldAttemptSessionRestore()) {
      clearSession()
      return
    }

    setStatus('loading')

    try {
      const response = await authApi.me()
      if (signal.aborted) return
      applySession(response)
    } catch (error) {
      if (signal.aborted) return

      if (isSessionLossApiError(error) || isUnauthorizedApiError(error)) {
        clearSession()
        return
      }

      setSession(null)
      setStatus('verification_failed')
    }
  }, [applySession, clearSession])

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined
    }

    const handleAuthInvalidated = () => {
      clearSession()
    }

    window.addEventListener(AUTH_INVALIDATED_EVENT, handleAuthInvalidated)
    return () => window.removeEventListener(AUTH_INVALIDATED_EVENT, handleAuthInvalidated)
  }, [clearSession])

  useAbortableEffect((signal) => {
    void restoreSession(signal)
  }, [restoreAttempt, restoreSession])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      login: async (loginValue, password) => {
        clearCsrfTokenCache()
        const r = await authApi.login(loginValue, password)
        const next: AuthSession = {
          accountId: r.accountId,
          accountKind: r.accountKind,
          role: r.tenantRole ?? r.role,
          ordersRole: r.ordersRole ?? null,
          tenantAccountId: r.tenantAccountId ?? r.accountId,
          companyName: r.companyName,
        }
        markBrowserSessionSeen()
        setSession(next)
        setStatus('authenticated')
        return next
      },
      logout: () => {
        clearCsrfTokenCache()
        void Promise.resolve(authApi.logout()).catch(() => undefined)
        clearSession()
      },
      retrySessionCheck: async () => {
        setRestoreAttempt((value) => value + 1)
      },
    }),
    [clearSession, session, status],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider.')
  return ctx
}
