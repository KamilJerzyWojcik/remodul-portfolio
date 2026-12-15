import React from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthProvider'
import { AuthSessionCheckErrorState } from './AuthSessionCheckErrorState'
import { LogoutToLogin } from './LogoutToLogin'
import type { OrdersRole } from './authApi'
import { resolveSessionLanding } from './authRouting'

export function RequireOrdersRole({ roles, children }: { roles: OrdersRole[]; children: React.ReactElement }) {
  const { status, session, retrySessionCheck } = useAuth()
  const location = useLocation()
  const landing = session ? resolveSessionLanding(session) : null
  const hasInvalidOrdersRole =
    status === 'authenticated'
    && !!session
    && (!session.ordersRole || !roles.includes(session.ordersRole))

  if (status === 'loading') {
    return <div data-testid="auth-loading" />
  }

  if (status === 'verification_failed') {
    return <AuthSessionCheckErrorState onRetry={() => void retrySessionCheck()} />
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (hasInvalidOrdersRole) {
    if (session.accountKind === 'OrdersActor') {
      return <LogoutToLogin />
    }

    return landing?.kind === 'route'
      ? <Navigate to={landing.path} replace />
      : <Navigate to="/login" replace />
  }

  return children
}

