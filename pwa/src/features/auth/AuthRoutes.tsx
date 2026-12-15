import { Navigate, useLocation } from 'react-router-dom'
import { LoginPage } from '../login/LoginPage'
import { useAuth } from './AuthContext'
import { AuthLoadingPage, AuthRetryPage } from './AuthScreens'

type AuthRouteState = {
  returnTo?: string
}

function getSafeReturnTo(state: unknown): string {
  const returnTo = typeof (state as AuthRouteState | null)?.returnTo === 'string'
    ? (state as AuthRouteState).returnTo
    : null

  if (!returnTo || !returnTo.startsWith('/') || returnTo.startsWith('//')) {
    return '/tasks'
  }

  return returnTo
}

export function AuthIndexRedirect() {
  const { status } = useAuth()

  if (status === 'loading') {
    return <AuthLoadingPage />
  }

  if (status === 'verification_failed') {
    return <AuthRetryPage />
  }

  if (status === 'authenticated') {
    return <Navigate to="/tasks" replace />
  }

  return <Navigate to="/login" replace />
}

export function LoginRoute() {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return <AuthLoadingPage />
  }

  if (status === 'verification_failed') {
    return <AuthRetryPage />
  }

  if (status === 'authenticated') {
    return <Navigate to={getSafeReturnTo(location.state)} replace />
  }

  return <LoginPage />
}

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return <AuthLoadingPage />
  }

  if (status === 'verification_failed') {
    return <AuthRetryPage />
  }

  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ returnTo: `${location.pathname}${location.search}` }} />
  }

  return <>{children}</>
}
