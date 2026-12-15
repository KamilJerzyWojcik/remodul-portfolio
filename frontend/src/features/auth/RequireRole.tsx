import React from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthProvider'
import { AuthSessionCheckErrorState } from './AuthSessionCheckErrorState'
import { LogoutToLogin } from './LogoutToLogin'
import type { OrdersRole, Role } from './authApi'
import { resolveSessionLanding } from './authRouting'

type RequireRoleProps = {
  role: Role
  blockedOrdersRoles?: OrdersRole[]
  children: React.ReactElement
}

export function RequireRole({ role, blockedOrdersRoles, children }: RequireRoleProps) {
  const { status, session, retrySessionCheck } = useAuth()
  const location = useLocation()
  const landing = session ? resolveSessionLanding(session) : null
  const hasInvalidRole = status === 'authenticated' && !!session && session.role !== role
  const hasBlockedOrdersRole =
    status === 'authenticated'
    && !!session?.ordersRole
    && !!blockedOrdersRoles?.length
    && blockedOrdersRoles.includes(session.ordersRole)

  if (status === 'loading') {
    return <div data-testid="auth-loading" />
  }

  if (status === 'verification_failed') {
    return <AuthSessionCheckErrorState onRetry={() => void retrySessionCheck()} />
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (hasInvalidRole || hasBlockedOrdersRole) {
    if (session.accountKind === 'OrdersActor') {
      return <LogoutToLogin />
    }

    return landing?.kind === 'route'
      ? <Navigate to={landing.path} replace />
      : <Navigate to="/login" replace />
  }

  return children
}

