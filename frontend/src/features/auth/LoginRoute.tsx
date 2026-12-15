import { Navigate } from 'react-router-dom'
import { useAuth } from './AuthProvider'
import { AuthSessionCheckErrorState } from './AuthSessionCheckErrorState'
import { LogoutToLogin } from './LogoutToLogin'
import { resolveSessionLanding } from './authRouting'
import { LoginPage } from './LoginPage'

export function LoginRoute() {
  const { status, session, retrySessionCheck } = useAuth()
  const landing = session ? resolveSessionLanding(session) : null

  if (status === 'loading') return <div data-testid="auth-loading" />
  if (status === 'verification_failed') return <AuthSessionCheckErrorState onRetry={() => void retrySessionCheck()} />
  if (session && landing?.kind === 'login') return <LogoutToLogin />
  if (session && landing?.kind === 'route') return <Navigate to={landing.path} replace />

  return <LoginPage />
}

