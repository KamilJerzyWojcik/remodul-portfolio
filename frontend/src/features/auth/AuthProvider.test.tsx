import { act, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AppShell } from '../../app/layout/AppShell'
import { I18nProvider } from '../../i18n/I18nProvider'
import { ApiError } from '../../shared/api/apiClient'
import { AUTH_INVALIDATED_EVENT } from '../../shared/auth/authInvalidation'
import { ThemeProvider } from '../../theme/ThemeProvider'
import { AuthProvider, useAuth } from './AuthProvider'
import { AuthIndexRedirect } from './AuthIndexRedirect'
import { LoginRoute } from './LoginRoute'
import { RequireRole } from './RequireRole'
import * as authApi from './authApi'

const WEB_SESSION_SEEN_KEY = 'remodul.auth.session-seen'

vi.mock('./authApi', () => ({
  login: vi.fn(),
  me: vi.fn(),
  logout: vi.fn(),
}))

function AuthStatusProbe() {
  const { status, session, retrySessionCheck } = useAuth()

  return (
    <div>
      <div data-testid="auth-status">{status}</div>
      <div data-testid="auth-company">{session?.companyName ?? 'none'}</div>
      <button type="button" data-testid="retry-session-check" onClick={() => void retrySessionCheck()}>
        retry
      </button>
    </div>
  )
}

function AuthLoginProbe() {
  const { login } = useAuth()

  return (
    <button
      type="button"
      data-testid="auth-login"
      onClick={() => void login('klient_abc', 'HASLO1')}
    >
      login
    </button>
  )
}

function renderProtectedClientRoute() {
  window.history.pushState(null, '', '/client')
  render(
    <I18nProvider>
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/client']}>
            <Routes>
              <Route path="/login" element={<div data-testid="login-route" />} />
              <Route
                path="/client"
                element={
                  <RequireRole role="Client">
                    <div data-testid="client-route" />
                  </RequireRole>
                }
              />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    </I18nProvider>,
  )
}

function renderCoordinatorShellRoute() {
  window.history.pushState(null, '', '/orders-v2/coordinator')
  render(
    <I18nProvider>
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/orders-v2/coordinator']}>
            <Routes>
              <Route path="/" element={<AppShell />}>
                <Route path="login" element={<div data-testid="login-route" />} />
                <Route path="orders-v2/coordinator" element={<div data-testid="coordinator-route" />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    </I18nProvider>,
  )
}

function renderAuthProbe() {
  window.history.pushState(null, '', '/probe')
  render(
    <I18nProvider>
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/probe']}>
            <Routes>
              <Route path="/probe" element={<AuthStatusProbe />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    </I18nProvider>,
  )
}

function renderLoginRoute() {
  window.history.pushState(null, '', '/login')
  render(
    <I18nProvider>
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/login']}>
            <Routes>
              <Route path="/login" element={<LoginRoute />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    </I18nProvider>,
  )
}

function renderLoginProbe() {
  window.history.pushState(null, '', '/login')
  render(
    <I18nProvider>
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/login']}>
            <Routes>
              <Route path="/login" element={<AuthLoginProbe />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    </I18nProvider>,
  )
}

function renderAuthIndexRedirect() {
  window.history.pushState(null, '', '/')
  render(
    <I18nProvider>
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route path="/" element={<AuthIndexRedirect />} />
              <Route path="/login" element={<div data-testid="login-route" />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    </I18nProvider>,
  )
}

describe('AuthProvider', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
  })

  test('login route renders without probing /api/auth/me when no session marker exists', async () => {
    renderLoginRoute()

    await waitFor(() => expect(screen.getByTestId('login-page')).toBeInTheDocument())
    expect(authApi.me).not.toHaveBeenCalled()
  })

  test('auth index redirects to login without probing /api/auth/me when no session marker exists', async () => {
    renderAuthIndexRedirect()

    await waitFor(() => expect(screen.getByTestId('login-route')).toBeInTheDocument())
    expect(authApi.me).not.toHaveBeenCalled()
  })

  test('login route verifies an existing session marker before redirecting an authenticated user', async () => {
    localStorage.setItem(WEB_SESSION_SEEN_KEY, '1')
    vi.mocked(authApi.me).mockResolvedValue({
      accountId: 'account-1',
      accountKind: 'TenantOwner',
      role: 'Client',
      ordersRole: 'Klient',
      companyName: 'Klient ABC',
      tenantAccountId: 'tenant-1',
    })

    renderLoginRoute()

    await waitFor(() => expect(authApi.me).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('login-page')).not.toBeInTheDocument()
  })

  test('stale session marker with plain unauthorized /api/auth/me returns to login without retry state', async () => {
    localStorage.setItem(WEB_SESSION_SEEN_KEY, '1')
    vi.mocked(authApi.me).mockRejectedValue(new ApiError('Unauthorized', 401))

    renderLoginRoute()

    await waitFor(() => expect(screen.getByTestId('login-page')).toBeInTheDocument())
    expect(screen.queryByTestId('auth-session-check-error')).not.toBeInTheDocument()
    expect(localStorage.getItem(WEB_SESSION_SEEN_KEY)).toBeNull()
  })

  test('successful login writes only the non-secret session marker', async () => {
    vi.mocked(authApi.login).mockResolvedValue({
      accountId: 'account-1',
      accountKind: 'TenantOwner',
      role: 'Client',
      ordersRole: 'Klient',
      companyName: 'Klient ABC',
      tenantAccountId: 'tenant-1',
    })

    renderLoginProbe()

    await waitFor(() => expect(screen.getByTestId('auth-login')).toBeInTheDocument())
    act(() => {
      screen.getByTestId('auth-login').click()
    })

    await waitFor(() => expect(localStorage.getItem(WEB_SESSION_SEEN_KEY)).toBe('1'))
    expect(localStorage.getItem(WEB_SESSION_SEEN_KEY)).not.toContain('account-1')
  })

  test('redirects protected route to login after auth invalidation event', async () => {
    vi.mocked(authApi.me).mockResolvedValue({
      accountId: 'account-1',
      accountKind: 'TenantOwner',
      role: 'Client',
      ordersRole: 'Klient',
      companyName: 'Klient ABC',
      tenantAccountId: 'tenant-1',
    })

    renderProtectedClientRoute()

    expect(await screen.findByTestId('client-route')).toBeInTheDocument()

    act(() => {
      window.dispatchEvent(new CustomEvent(AUTH_INVALIDATED_EVENT))
    })

    await waitFor(() => expect(screen.getByTestId('login-route')).toBeInTheDocument())
  })

  test('redirects shell route to login immediately after auth invalidation event', async () => {
    vi.mocked(authApi.me).mockResolvedValue({
      accountId: 'account-1',
      accountKind: 'OrdersActor',
      role: 'Contractor',
      ordersRole: 'Koordynator',
      companyName: 'Koordynator ABC',
      tenantAccountId: 'tenant-1',
    })

    renderCoordinatorShellRoute()

    expect(await screen.findByTestId('coordinator-route')).toBeInTheDocument()

    act(() => {
      window.dispatchEvent(new CustomEvent(AUTH_INVALIDATED_EVENT))
    })

    await waitFor(() => expect(screen.getByTestId('login-route')).toBeInTheDocument())
  })

  test('enters verification_failed when session restore fails without expiry proof', async () => {
    vi.mocked(authApi.me).mockRejectedValue(new ApiError('Temporary outage', 503, 'SERVER_ERROR'))

    renderAuthProbe()

    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('verification_failed'))
    expect(screen.getByTestId('auth-company')).toHaveTextContent('none')
  })

  test('returns to anonymous when session restore reports token expiry', async () => {
    vi.mocked(authApi.me).mockRejectedValue(new ApiError('Session expired', 401, 'TOKEN_EXPIRED'))

    renderAuthProbe()

    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('anonymous'))
  })

  test('returns to anonymous when session restore reports invalid orders actor profile', async () => {
    vi.mocked(authApi.me).mockRejectedValue(new ApiError('Actor profile invalid', 401, 'ORDERS_ACTOR_PROFILE_INVALID'))

    renderAuthProbe()

    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('anonymous'))
  })

  test('retrySessionCheck restores authenticated session after transient restore failure', async () => {
    vi.mocked(authApi.me)
      .mockRejectedValueOnce(new ApiError('Temporary outage', 503, 'SERVER_ERROR'))
      .mockResolvedValueOnce({
        accountId: 'account-1',
        accountKind: 'TenantOwner',
        role: 'Client',
        ordersRole: 'Klient',
        companyName: 'Klient ABC',
        tenantAccountId: 'tenant-1',
      })

    renderAuthProbe()

    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('verification_failed'))

    act(() => {
      screen.getByTestId('retry-session-check').click()
    })

    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated'))
    expect(screen.getByTestId('auth-company')).toHaveTextContent('Klient ABC')
  })

  test('login route clears unsupported orders actor landing instead of bouncing to tenant dashboard', async () => {
    vi.mocked(authApi.me).mockResolvedValue({
      accountId: 'account-1',
      accountKind: 'OrdersActor',
      role: 'Contractor',
      ordersRole: 'Partner',
      companyName: 'Partner Actor',
      tenantAccountId: 'tenant-1',
    })

    renderLoginRoute()

    await waitFor(() => expect(screen.getByTestId('login-page')).toBeInTheDocument())
  })

  test('auth index redirect clears unsupported orders actor landing instead of redirecting upward', async () => {
    vi.mocked(authApi.me).mockResolvedValue({
      accountId: 'account-1',
      accountKind: 'OrdersActor',
      role: 'Contractor',
      ordersRole: 'Pracownik',
      companyName: 'Worker Actor',
      tenantAccountId: 'tenant-1',
    })

    renderAuthIndexRedirect()

    await waitFor(() => expect(screen.getByTestId('login-route')).toBeInTheDocument())
  })
})
