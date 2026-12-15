import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, test, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from './AuthContext'
import { RequireAuth } from './AuthRoutes'

function createAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: 'anonymous',
    sessionTrust: 'none',
    session: null,
    login: vi.fn(),
    logout: vi.fn(),
    retrySessionCheck: vi.fn(),
    handleConfirmedSessionLoss: vi.fn(),
    ...overrides,
  }
}

function LoginProbe() {
  const location = useLocation()
  const state = location.state as { returnTo?: string } | null

  return <div data-testid="login-route">{state?.returnTo ?? 'login'}</div>
}

function renderProtectedRoute(authValue: AuthContextValue, initialPath = '/tasks/order-1') {
  return render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/login" element={<LoginProbe />} />
          <Route
            path="/tasks/:orderId"
            element={(
              <RequireAuth>
                <div data-testid="protected-route">protected</div>
              </RequireAuth>
            )}
          />
          <Route
            path="/tasks/:orderId/modernization-protocol/photos"
            element={(
              <RequireAuth>
                <div data-testid="protected-route">protected protocol photos</div>
              </RequireAuth>
            )}
          />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('AuthRoutes', () => {
  test('sends protected PWA screens back to login after confirmed session loss clears auth state', () => {
    renderProtectedRoute(createAuthValue())

    expect(screen.getByTestId('login-route')).toBeInTheDocument()
    expect(screen.queryByTestId('protected-route')).not.toBeInTheDocument()
  })

  test('preserves the protected protocol photo URL while redirecting anonymous users to login', () => {
    renderProtectedRoute(createAuthValue(), '/tasks/order-1/modernization-protocol/photos')

    expect(screen.getByTestId('login-route')).toHaveTextContent('/tasks/order-1/modernization-protocol/photos')
    expect(screen.queryByTestId('protected-route')).not.toBeInTheDocument()
  })
})
