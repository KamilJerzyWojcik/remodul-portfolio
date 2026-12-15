import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { ApiError } from '../../shared/api/apiClient'
import { useAuth } from './AuthContext'
import { createAuthBroadcastChannel } from './authBroadcast'
import { AuthProvider, type AuthProviderInitialState } from './AuthProvider'
import * as authStorage from './authStorage'
import type { MeResponse, PwaAuthSession } from './authTypes'

const { loginMock, meMock, logoutMock } = vi.hoisted(() => ({
  loginMock: vi.fn(),
  meMock: vi.fn(),
  logoutMock: vi.fn(),
}))

vi.mock('./authApi', () => ({
  login: (...args: unknown[]) => loginMock(...args),
  me: (...args: unknown[]) => meMock(...args),
  logout: (...args: unknown[]) => logoutMock(...args),
}))

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((nextResolve, nextReject) => {
    resolve = nextResolve
    reject = nextReject
  })

  return {
    promise,
    resolve,
    reject,
  }
}

function createAllowedSession(accountId: string): MeResponse {
  return {
    accountId,
    role: 'Contractor',
    accountKind: 'OrdersActor',
    ordersRole: 'Pracownik',
    tenantAccountId: 'tenant-1',
    companyName: 'Acme',
    displayName: 'Jan Brygadzista',
  }
}

function createStoredSession(accountId: string): PwaAuthSession {
  return {
    accountId,
    role: 'Contractor',
    accountKind: 'OrdersActor',
    ordersRole: 'Pracownik',
    tenantAccountId: 'tenant-1',
    companyName: 'Acme',
    displayName: 'Jan Brygadzista',
  }
}

function AuthHarness() {
  const { login, logout, retrySessionCheck, session, status, sessionTrust } = useAuth()

  return (
    <div>
      <div data-testid="auth-status">{status}</div>
      <div data-testid="auth-session-trust">{sessionTrust}</div>
      <div data-testid="auth-session">{session?.accountId ?? ''}</div>
      <div data-testid="auth-session-tenant">{session?.tenantAccountId ?? ''}</div>
      <div data-testid="auth-session-display-name">{session?.displayName ?? ''}</div>
      <button type="button" data-testid="auth-login" onClick={() => void login('worker@example.com', 'secret').catch(() => undefined)}>
        login
      </button>
      <button type="button" data-testid="auth-retry" onClick={() => void retrySessionCheck()}>
        retry
      </button>
      <button type="button" data-testid="auth-logout" onClick={logout}>
        logout
      </button>
    </div>
  )
}

function renderAuthHarness(initialState?: Partial<AuthProviderInitialState>) {
  return render(
    <AuthProvider initialState={initialState}>
      <AuthHarness />
    </AuthProvider>,
  )
}

function broadcastAuthMessage(
  message:
    | { type: 'logout' }
    | { type: 'session-replaced'; session: PwaAuthSession; trust: 'cached' | 'verified' },
) {
  const channel = createAuthBroadcastChannel()
  channel.post(message)
  channel.close()
}

describe('AuthProvider', () => {
  beforeEach(() => {
    loginMock.mockReset()
    meMock.mockReset()
    logoutMock.mockReset()
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    })
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  test('does not trust a cached session whose cached session still needs server verification', async () => {
    meMock.mockResolvedValueOnce(createAllowedSession('account-new'))

    renderAuthHarness({
      session: createStoredSession('account-old'),
    })

    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated'))
    expect(screen.getByTestId('auth-session')).toHaveTextContent('account-new')
    expect(screen.getByTestId('auth-session-trust')).toHaveTextContent('verified')
  })

  test('clears a cached session when server verification returns plain unauthorized', async () => {
    meMock.mockRejectedValueOnce(new ApiError('Unauthorized', 401))
    const clearStoredAuthSessionSpy = vi.spyOn(authStorage, 'clearStoredAuthSession').mockResolvedValue(undefined)

    try {
      renderAuthHarness({
        session: createStoredSession('account-stale'),
      })

      await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('anonymous'))
      expect(screen.getByTestId('auth-session')).toBeEmptyDOMElement()
      expect(screen.getByTestId('auth-session-trust')).toHaveTextContent('none')
      await waitFor(() => expect(clearStoredAuthSessionSpy).toHaveBeenCalledTimes(1))
    } finally {
      clearStoredAuthSessionSpy.mockRestore()
    }
  })

  test('ignores a stale restore success that resolves after logout', async () => {
    const pendingRestore = createDeferred<MeResponse>()
    meMock.mockReturnValueOnce(pendingRestore.promise)

    renderAuthHarness({
      session: createStoredSession('account-current'),
    })

    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated'))
    expect(screen.getByTestId('auth-session')).toHaveTextContent('account-current')
    expect(screen.getByTestId('auth-session-trust')).toHaveTextContent('cached')

    fireEvent.click(screen.getByTestId('auth-logout'))

    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('anonymous'))

    pendingRestore.resolve(createAllowedSession('account-stale'))

    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('anonymous'))
    expect(screen.getByTestId('auth-session')).toBeEmptyDOMElement()
  })

  test('keeps the newest retry result when restore requests resolve out of order', async () => {
    meMock.mockRejectedValueOnce(new ApiError('Boom', 500, 'SERVER_ERROR'))

    renderAuthHarness({
      session: createStoredSession('account-current'),
    })

    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated'))
    expect(screen.getByTestId('auth-session')).toHaveTextContent('account-current')
    expect(screen.getByTestId('auth-session-trust')).toHaveTextContent('cached')

    const firstRetry = createDeferred<MeResponse>()
    const secondRetry = createDeferred<MeResponse>()
    meMock.mockReturnValueOnce(firstRetry.promise)
    meMock.mockReturnValueOnce(secondRetry.promise)

    fireEvent.click(screen.getByTestId('auth-retry'))
    await waitFor(() => expect(meMock).toHaveBeenCalledTimes(2))

    fireEvent.click(screen.getByTestId('auth-retry'))
    await waitFor(() => expect(meMock).toHaveBeenCalledTimes(3))

    secondRetry.resolve(createAllowedSession('account-newest'))
    await waitFor(() => expect(screen.getByTestId('auth-session')).toHaveTextContent('account-newest'))
    expect(screen.getByTestId('auth-session-trust')).toHaveTextContent('verified')

    firstRetry.resolve(createAllowedSession('account-stale'))
    await waitFor(() => expect(screen.getByTestId('auth-session')).toHaveTextContent('account-newest'))
  })

  test('transitions to anonymous when another tab broadcasts logout', async () => {
    meMock.mockResolvedValueOnce(createAllowedSession('account-authenticated'))

    renderAuthHarness({
      session: createStoredSession('account-authenticated'),
    })

    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated'))

    broadcastAuthMessage({ type: 'logout' })

    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('anonymous'))
    expect(screen.getByTestId('auth-session')).toBeEmptyDOMElement()
  })

  test('restores a verified session when another tab broadcasts a login replacement', async () => {
    renderAuthHarness()

    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('anonymous'))

    broadcastAuthMessage({
      type: 'session-replaced',
      session: createStoredSession('account-restored'),
      trust: 'verified',
    })

    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated'))
    expect(screen.getByTestId('auth-session')).toHaveTextContent('account-restored')
    expect(screen.getByTestId('auth-session-trust')).toHaveTextContent('verified')
    expect(meMock).not.toHaveBeenCalled()
  })

  test('ignores a repeated broadcast for the same verified session', async () => {
    meMock.mockResolvedValueOnce(createAllowedSession('account-current'))

    renderAuthHarness({
      session: createStoredSession('account-current'),
    })

    await waitFor(() => expect(screen.getByTestId('auth-session-trust')).toHaveTextContent('verified'))
    expect(meMock).toHaveBeenCalledTimes(1)

    broadcastAuthMessage({
      type: 'session-replaced',
      session: createStoredSession('account-current'),
      trust: 'verified',
    })

    await waitFor(() => expect(screen.getByTestId('auth-session')).toHaveTextContent('account-current'))
    expect(meMock).toHaveBeenCalledTimes(1)
  })

  test('boots from cached session when auth verification fails because the network is unavailable', async () => {
    meMock.mockRejectedValueOnce(new ApiError('Network error', 0, 'NETWORK_ERROR'))

    renderAuthHarness({
      session: createStoredSession('account-offline'),
    })

    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated'))
    expect(screen.getByTestId('auth-session')).toHaveTextContent('account-offline')
    expect(screen.getByTestId('auth-session-trust')).toHaveTextContent('cached')
  })

  test('keeps the session verification retry available after verification fails without a cached session', async () => {
    meMock
      .mockRejectedValueOnce(new ApiError('Boom', 500, 'SERVER_ERROR'))
      .mockResolvedValueOnce(createAllowedSession('account-restored'))

    renderAuthHarness({
      session: null,
      verifySession: true,
    })

    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('verification_failed'))
    expect(screen.getByTestId('auth-session')).toBeEmptyDOMElement()

    fireEvent.click(screen.getByTestId('auth-retry'))

    await waitFor(() => expect(meMock).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated'))
    expect(screen.getByTestId('auth-session')).toHaveTextContent('account-restored')
    expect(screen.getByTestId('auth-session-trust')).toHaveTextContent('verified')
  })

  test('serializes auth persistence so logout cannot be overwritten by an older login session write', async () => {
    const loginSessionWrite = createDeferred<void>()

    loginMock.mockResolvedValueOnce({
      accountId: 'account-login',
      role: 'Contractor',
      accountKind: 'OrdersActor',
      ordersRole: 'Pracownik',
      tenantAccountId: 'tenant-1',
      companyName: 'Acme',
    })

    const writeStoredAuthSessionSpy = vi.spyOn(authStorage, 'writeStoredAuthSession').mockImplementationOnce(() => loginSessionWrite.promise)
    const clearStoredAuthSessionSpy = vi.spyOn(authStorage, 'clearStoredAuthSession').mockResolvedValue(undefined)

    try {
      renderAuthHarness()

      await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('anonymous'))

      fireEvent.click(screen.getByTestId('auth-login'))
      await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated'))

      fireEvent.click(screen.getByTestId('auth-logout'))
      await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('anonymous'))
      expect(clearStoredAuthSessionSpy).not.toHaveBeenCalled()

      await waitFor(() => expect(writeStoredAuthSessionSpy).toHaveBeenCalled())

      loginSessionWrite.resolve()
      await waitFor(() => expect(clearStoredAuthSessionSpy).toHaveBeenCalledTimes(1))
    } finally {
      writeStoredAuthSessionSpy.mockRestore()
      clearStoredAuthSessionSpy.mockRestore()
    }
  })

  test('maps login display name into the verified session and stored snapshot', async () => {
    loginMock.mockResolvedValueOnce({
      accountId: 'account-login',
      role: 'Contractor',
      accountKind: 'OrdersActor',
      ordersRole: 'Pracownik',
      tenantAccountId: 'tenant-1',
      companyName: 'Wykonawca Seed Local',
      displayName: 'Jan Brygadzista',
    })
    const writeStoredAuthSessionSpy = vi.spyOn(authStorage, 'writeStoredAuthSession').mockResolvedValue(undefined)

    try {
      renderAuthHarness()

      fireEvent.click(screen.getByTestId('auth-login'))

      await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated'))
      expect(screen.getByTestId('auth-session-display-name')).toHaveTextContent('Jan Brygadzista')
      await waitFor(() => expect(writeStoredAuthSessionSpy).toHaveBeenCalledWith(expect.objectContaining({
        companyName: 'Wykonawca Seed Local',
        displayName: 'Jan Brygadzista',
      })))
    } finally {
      writeStoredAuthSessionSpy.mockRestore()
    }
  })

  test('does not clear the session for a plain forbidden response without a session-loss code', async () => {
    meMock.mockResolvedValueOnce(createAllowedSession('account-current'))

    renderAuthHarness({
      session: createStoredSession('account-current'),
    })

    await waitFor(() => expect(screen.getByTestId('auth-session-trust')).toHaveTextContent('verified'))

    meMock.mockRejectedValueOnce(new ApiError('Forbidden', 403, 'NOT_AUTHORIZED'))
    fireEvent.click(screen.getByTestId('auth-retry'))

    await waitFor(() => expect(meMock).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated'))
    expect(screen.getByTestId('auth-session')).toHaveTextContent('account-current')
  })

  test('silently verifies the session when the visible PWA regains focus after the minimum check interval', async () => {
    loginMock.mockResolvedValueOnce(createAllowedSession('account-current'))
    meMock.mockResolvedValueOnce(createAllowedSession('account-current'))
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(0)

    renderAuthHarness()

    fireEvent.click(screen.getByTestId('auth-login'))
    await waitFor(() => expect(screen.getByTestId('auth-session-trust')).toHaveTextContent('verified'))

    nowSpy.mockReturnValue(61_000)
    window.dispatchEvent(new Event('focus'))

    await waitFor(() => expect(meMock).toHaveBeenCalledTimes(1))
    expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated')
    expect(screen.getByTestId('auth-session')).toHaveTextContent('account-current')

    nowSpy.mockReturnValue(61_500)
    window.dispatchEvent(new Event('focus'))
    await Promise.resolve()

    expect(meMock).toHaveBeenCalledTimes(1)
  })

  test('does not verify on focus while the PWA is offline or hidden', async () => {
    loginMock.mockResolvedValueOnce(createAllowedSession('account-current'))
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(0)

    renderAuthHarness()

    fireEvent.click(screen.getByTestId('auth-login'))
    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated'))

    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: false,
    })
    nowSpy.mockReturnValue(61_000)
    window.dispatchEvent(new Event('focus'))
    await Promise.resolve()

    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    })
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    })
    nowSpy.mockReturnValue(122_000)
    window.dispatchEvent(new Event('focus'))
    await Promise.resolve()

    expect(meMock).not.toHaveBeenCalled()
    expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated')
  })

  test('does not verify on online events while the PWA is hidden', async () => {
    loginMock.mockResolvedValueOnce(createAllowedSession('account-current'))

    renderAuthHarness()

    fireEvent.click(screen.getByTestId('auth-login'))
    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated'))

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    })

    window.dispatchEvent(new Event('offline'))
    window.dispatchEvent(new Event('online'))
    await Promise.resolve()

    expect(meMock).not.toHaveBeenCalled()
    expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated')
  })

  test('heartbeat verifies the session only after the 30 minute visible online interval', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(0))
    loginMock.mockResolvedValueOnce(createAllowedSession('account-current'))
    meMock.mockResolvedValueOnce(createAllowedSession('account-current'))

    renderAuthHarness()

    await act(async () => {
      fireEvent.click(screen.getByTestId('auth-login'))
      await Promise.resolve()
    })

    expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated')

    await act(async () => {
      vi.advanceTimersByTime((30 * 60 * 1000) - 1)
      await Promise.resolve()
    })

    expect(meMock).not.toHaveBeenCalled()

    await act(async () => {
      vi.advanceTimersByTime(1)
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(meMock).toHaveBeenCalledTimes(1)
  })

  test('clears the session when backend confirms AUTH_INVALID during liveness verification', async () => {
    loginMock.mockResolvedValueOnce(createAllowedSession('account-current'))
    meMock.mockRejectedValueOnce(new ApiError('Session invalid', 401, 'AUTH_INVALID'))
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(0)

    renderAuthHarness()

    fireEvent.click(screen.getByTestId('auth-login'))
    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated'))

    nowSpy.mockReturnValue(61_000)
    window.dispatchEvent(new Event('focus'))

    await waitFor(() => expect(meMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('anonymous'))
    expect(screen.getByTestId('auth-session')).toBeEmptyDOMElement()
  })
})
