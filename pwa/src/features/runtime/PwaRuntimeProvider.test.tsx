import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { usePwaRuntime } from './PwaRuntimeContext'
import { PwaRuntimeProvider } from './PwaRuntimeProvider'
import type { PwaUpdatePrompt } from '../app-update/pwaLifecycleService'
import { I18nProvider } from '../../i18n/I18nProvider'
import { ThemeProvider } from '../../theme/ThemeProvider'
import { AuthContext, type AuthContextValue, type AuthStatus } from '../auth/AuthContext'
import {
  PWA_STORAGE_KEYS,
  getUpdateDismissedStorageKey,
  removePwaStateValue,
  readPwaStateValue,
  writePwaStateValue,
} from '../../shared/pwaStorage'

const startPwaLifecycleMock = vi.fn()
const getPushPermissionPromptStateMock = vi.fn()
const checkWebPushAvailabilityMock = vi.fn()
const requestPushPermissionAndSubscribeMock = vi.fn()
const syncExistingPushSubscriptionSilentlyMock = vi.fn()
const loginMock = vi.fn()
const logoutMock = vi.fn()
const retrySessionCheckMock = vi.fn()

vi.mock('../app-update/pwaLifecycleService', () => ({
  startPwaLifecycle: (...args: unknown[]) => startPwaLifecycleMock(...args),
}))

vi.mock('../push-permission/pushPermissionPolicy', () => ({
  getPushPermissionPromptState: (...args: unknown[]) => getPushPermissionPromptStateMock(...args),
}))

vi.mock('../push-permission/pushPermissionService', () => ({
  APP_RELEASE_PUSH_CHANNEL: 'app_release',
  COORDINATOR_ORDER_ALERT_PUSH_CHANNEL: 'orders_coordinator_alerts',
  getPushChannelsForOrdersRole: (ordersRole: string | null | undefined) => {
    if (ordersRole === 'Partner') {
      return ['app_release', 'orders_partner_actions']
    }

    if (ordersRole === 'Magazynier') {
      return ['app_release', 'orders_warehouseman_actions']
    }

    if (ordersRole === 'Pracownik') {
      return ['app_release', 'orders_foreman_actions']
    }

    if (ordersRole === 'Koordynator') {
      return ['app_release', 'orders_coordinator_alerts']
    }

    return ['app_release']
  },
  checkWebPushAvailability: (...args: unknown[]) => checkWebPushAvailabilityMock(...args),
  isIosDevice: () => false,
  isStandalonePwa: () => true,
  isWebPushSupported: () => true,
  requestPushPermissionAndSubscribe: (...args: unknown[]) => requestPushPermissionAndSubscribeMock(...args),
  syncExistingPushSubscriptionSilently: (...args: unknown[]) => syncExistingPushSubscriptionSilentlyMock(...args),
}))

function emitPrompt(prompt: PwaUpdatePrompt) {
  startPwaLifecycleMock.mockImplementationOnce(async ({ onUpdateReady }: { onUpdateReady: (nextPrompt: PwaUpdatePrompt) => void }) => {
    onUpdateReady(prompt)
    return { dispose: () => undefined }
  })
}

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((nextResolve, nextReject) => {
    resolve = nextResolve
    reject = nextReject
  })

  return { promise, resolve, reject }
}

function createAuthValue(
  status: AuthStatus,
  options: { verified?: boolean } = {},
): AuthContextValue {
  const verified = options.verified ?? status === 'authenticated'

  return {
    status,
    sessionTrust: status === 'authenticated' && verified ? 'verified' : 'none',
    session: status === 'authenticated'
      ? {
          accountId: 'account-runtime',
          accountKind: 'OrdersActor',
          role: 'Contractor',
          ordersRole: 'Pracownik',
          tenantAccountId: 'tenant-runtime',
          companyName: 'Acme',
        }
      : null,
    login: loginMock,
    logout: logoutMock,
    retrySessionCheck: retrySessionCheckMock,
    handleConfirmedSessionLoss: vi.fn(),
  }
}

function RuntimeUpdateProbe() {
  const { updatePrompt, isApplyingUpdate, applyUpdateError, applyUpdate, dismissUpdatePrompt } = usePwaRuntime()

  return (
    <div>
      <div data-testid="runtime-update-reason">{updatePrompt?.reason ?? 'none'}</div>
      <div data-testid="runtime-update-release">{updatePrompt?.releaseId ?? 'none'}</div>
      <div data-testid="runtime-update-applying">{isApplyingUpdate ? 'true' : 'false'}</div>
      {applyUpdateError ? <div data-testid="runtime-update-error">{applyUpdateError}</div> : null}
      <button data-testid="runtime-update-apply" type="button" disabled={!updatePrompt || isApplyingUpdate} onClick={() => void applyUpdate()}>
        apply
      </button>
      <button data-testid="runtime-update-dismiss" type="button" disabled={!updatePrompt} onClick={dismissUpdatePrompt}>
        dismiss
      </button>
    </div>
  )
}

function renderProvider(authStatus: AuthStatus = 'authenticated') {
  return render(
    <AuthContext.Provider value={createAuthValue(authStatus)}>
      <I18nProvider>
        <ThemeProvider>
          <PwaRuntimeProvider>
            <div data-testid="runtime-child">runtime child</div>
            <RuntimeUpdateProbe />
          </PwaRuntimeProvider>
        </ThemeProvider>
      </I18nProvider>
    </AuthContext.Provider>,
  )
}

function expectRuntimeNoticeCard(testId: 'pwa-push-permission-dialog') {
  const notice = screen.getByTestId(testId)

  expect(notice).toBeVisible()
  expect(notice.className).toContain('fixed')
  expect(notice.className).toContain('bottom-4')
  expect(document.body.querySelector('.fixed.inset-0')).toBeNull()
}

beforeEach(() => {
  window.history.replaceState(null, '', '/')
  startPwaLifecycleMock.mockReset()
  getPushPermissionPromptStateMock.mockReset()
  checkWebPushAvailabilityMock.mockReset()
  requestPushPermissionAndSubscribeMock.mockReset()
  syncExistingPushSubscriptionSilentlyMock.mockReset()
  loginMock.mockReset()
  logoutMock.mockReset()
  retrySessionCheckMock.mockReset()
  startPwaLifecycleMock.mockResolvedValue({ dispose: () => undefined })
  getPushPermissionPromptStateMock.mockReturnValue({ kind: 'hidden', canRequestPermission: false })
  checkWebPushAvailabilityMock.mockResolvedValue({ kind: 'available' })
  syncExistingPushSubscriptionSilentlyMock.mockResolvedValue({ synced: true })
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {},
  })
})

afterEach(() => {
  window.history.replaceState(null, '', '/')
  vi.useRealTimers()
  startPwaLifecycleMock.mockReset()
  getPushPermissionPromptStateMock.mockReset()
  checkWebPushAvailabilityMock.mockReset()
  syncExistingPushSubscriptionSilentlyMock.mockReset()
})

describe('PwaRuntimeProvider update prompt dismissal', () => {
  test('keeps push prompt hidden before login and reveals it after authentication', async () => {
    getPushPermissionPromptStateMock.mockReturnValue({ kind: 'enable', canRequestPermission: true })

    const view = renderProvider('anonymous')

    await waitFor(() => expect(screen.queryByTestId('pwa-push-permission-dialog')).not.toBeInTheDocument())

    view.rerender(
      <AuthContext.Provider value={createAuthValue('authenticated')}>
        <I18nProvider>
          <ThemeProvider>
            <PwaRuntimeProvider>
              <div data-testid="runtime-child">runtime child</div>
              <RuntimeUpdateProbe />
            </PwaRuntimeProvider>
          </ThemeProvider>
        </I18nProvider>
      </AuthContext.Provider>,
    )

    await waitFor(() => expectRuntimeNoticeCard('pwa-push-permission-dialog'))
    expect(screen.getByText('Powiadomienia o aktualizacjach')).toBeInTheDocument()
    expect(screen.getByText('Możemy dać znać, gdy pojawi się nowa wersja aplikacji.')).toBeInTheDocument()
    expect(requestPushPermissionAndSubscribeMock).not.toHaveBeenCalled()
  })

  test('keeps the push prompt hidden when Web Push is not configured on the backend', async () => {
    getPushPermissionPromptStateMock.mockReturnValue({ kind: 'enable', canRequestPermission: true })
    checkWebPushAvailabilityMock.mockResolvedValue({ kind: 'not-configured' })

    renderProvider()

    await waitFor(() => expect(checkWebPushAvailabilityMock).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('pwa-push-permission-dialog')).not.toBeInTheDocument()
    expect(requestPushPermissionAndSubscribeMock).not.toHaveBeenCalled()
  })

  test('defers push prompt on critical task details routes without storing a dismissal', async () => {
    await removePwaStateValue(PWA_STORAGE_KEYS.pushDefaultDismissedAt)
    await removePwaStateValue(PWA_STORAGE_KEYS.pushDeniedDismissedAt)
    getPushPermissionPromptStateMock.mockReturnValue({ kind: 'enable', canRequestPermission: true })
    window.history.replaceState(null, '', '/tasks/order-1')

    renderProvider()

    await waitFor(() => expect(checkWebPushAvailabilityMock).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('pwa-push-permission-dialog')).not.toBeInTheDocument()
    await expect(readPwaStateValue(PWA_STORAGE_KEYS.pushDefaultDismissedAt)).resolves.toBeNull()
    await expect(readPwaStateValue(PWA_STORAGE_KEYS.pushDeniedDismissedAt)).resolves.toBeNull()

    act(() => {
      window.history.pushState(null, '', '/tasks')
    })

    await waitFor(() => expectRuntimeNoticeCard('pwa-push-permission-dialog'))
    await expect(readPwaStateValue(PWA_STORAGE_KEYS.pushDefaultDismissedAt)).resolves.toBeNull()
    await expect(readPwaStateValue(PWA_STORAGE_KEYS.pushDeniedDismissedAt)).resolves.toBeNull()
  })

  test('defers push prompt on modernization protocol photo route without storing a dismissal', async () => {
    await removePwaStateValue(PWA_STORAGE_KEYS.pushDefaultDismissedAt)
    await removePwaStateValue(PWA_STORAGE_KEYS.pushDeniedDismissedAt)
    getPushPermissionPromptStateMock.mockReturnValue({ kind: 'enable', canRequestPermission: true })
    window.history.replaceState(null, '', '/tasks/order-1/modernization-protocol/photos')

    renderProvider()

    await waitFor(() => expect(checkWebPushAvailabilityMock).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('pwa-push-permission-dialog')).not.toBeInTheDocument()
    await expect(readPwaStateValue(PWA_STORAGE_KEYS.pushDefaultDismissedAt)).resolves.toBeNull()
    await expect(readPwaStateValue(PWA_STORAGE_KEYS.pushDeniedDismissedAt)).resolves.toBeNull()

    act(() => {
      window.history.pushState(null, '', '/tasks')
    })

    await waitFor(() => expectRuntimeNoticeCard('pwa-push-permission-dialog'))
  })

  test('defers push prompt on critical foreman workflow routes without storing a dismissal', async () => {
    await removePwaStateValue(PWA_STORAGE_KEYS.pushDefaultDismissedAt)
    await removePwaStateValue(PWA_STORAGE_KEYS.pushDeniedDismissedAt)
    getPushPermissionPromptStateMock.mockReturnValue({ kind: 'enable', canRequestPermission: true })
    window.history.replaceState(null, '', '/tasks/order-1/workflow/during')

    renderProvider()

    await waitFor(() => expect(checkWebPushAvailabilityMock).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('pwa-push-permission-dialog')).not.toBeInTheDocument()
    await expect(readPwaStateValue(PWA_STORAGE_KEYS.pushDefaultDismissedAt)).resolves.toBeNull()
    await expect(readPwaStateValue(PWA_STORAGE_KEYS.pushDeniedDismissedAt)).resolves.toBeNull()

    act(() => {
      window.history.pushState(null, '', '/tasks')
    })

    await waitFor(() => expectRuntimeNoticeCard('pwa-push-permission-dialog'))
    await expect(readPwaStateValue(PWA_STORAGE_KEYS.pushDefaultDismissedAt)).resolves.toBeNull()
    await expect(readPwaStateValue(PWA_STORAGE_KEYS.pushDeniedDismissedAt)).resolves.toBeNull()
  })

  test('hides an already visible push prompt when the user enters a critical workflow route', async () => {
    await removePwaStateValue(PWA_STORAGE_KEYS.pushDefaultDismissedAt)
    await removePwaStateValue(PWA_STORAGE_KEYS.pushDeniedDismissedAt)
    getPushPermissionPromptStateMock.mockReturnValue({ kind: 'enable', canRequestPermission: true })
    window.history.replaceState(null, '', '/tasks')

    renderProvider()

    await waitFor(() => expectRuntimeNoticeCard('pwa-push-permission-dialog'))

    act(() => {
      window.history.pushState(null, '', '/tasks/order-1/workflow/start-work/slot/worksite')
    })

    await waitFor(() => expect(screen.queryByTestId('pwa-push-permission-dialog')).not.toBeInTheDocument())
    await expect(readPwaStateValue(PWA_STORAGE_KEYS.pushDefaultDismissedAt)).resolves.toBeNull()
    await expect(readPwaStateValue(PWA_STORAGE_KEYS.pushDeniedDismissedAt)).resolves.toBeNull()

    act(() => {
      window.history.pushState(null, '', '/tasks')
    })

    await waitFor(() => expectRuntimeNoticeCard('pwa-push-permission-dialog'))
  })

  test('keeps update prompt hidden before login and reveals it after authentication', async () => {
    emitPrompt({
      reason: 'new-release',
      releaseId: 'release-auth-gate',
      apply: vi.fn(),
      dismiss: vi.fn(),
    })

    const view = renderProvider('verification_failed')

    await waitFor(() => expect(startPwaLifecycleMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByTestId('runtime-update-reason')).toHaveTextContent('none'))

    view.rerender(
      <AuthContext.Provider value={createAuthValue('authenticated')}>
        <I18nProvider>
          <ThemeProvider>
            <PwaRuntimeProvider>
              <div data-testid="runtime-child">runtime child</div>
              <RuntimeUpdateProbe />
            </PwaRuntimeProvider>
          </ThemeProvider>
        </I18nProvider>
      </AuthContext.Provider>,
    )

    await waitFor(() => expect(screen.getByTestId('runtime-update-reason')).toHaveTextContent('new-release'))
    expect(screen.getByTestId('runtime-update-release')).toHaveTextContent('release-auth-gate')
  })

  test('keeps dismissal scoped to releaseId and reason', async () => {
    emitPrompt({
      reason: 'new-release',
      releaseId: 'release-1',
      apply: vi.fn(),
      dismiss: vi.fn(),
    })

    const view = renderProvider()

    await waitFor(() => expect(screen.getByTestId('runtime-update-reason')).toHaveTextContent('new-release'))
    fireEvent.click(screen.getByTestId('runtime-update-dismiss'))

    await waitFor(() => expect(screen.getByTestId('runtime-update-reason')).toHaveTextContent('none'))

    view.unmount()

    emitPrompt({
      reason: 'new-release',
      releaseId: 'release-1',
      apply: vi.fn(),
      dismiss: vi.fn(),
    })

    const secondView = renderProvider()

    await waitFor(() => expect(screen.getByTestId('runtime-update-reason')).toHaveTextContent('none'))

    secondView.unmount()

    emitPrompt({
      reason: 'waiting-worker',
      releaseId: 'release-1',
      apply: vi.fn(),
      dismiss: vi.fn(),
    })

    renderProvider()

    await waitFor(() => expect(screen.getByTestId('runtime-update-reason')).toHaveTextContent('waiting-worker'))
  })

  test('shows loading during async apply and keeps the update prompt available after failure', async () => {
    const deferredApply = createDeferred<void>()
    emitPrompt({
      reason: 'new-release',
      releaseId: 'release-apply-failure',
      apply: vi.fn(() => deferredApply.promise),
      dismiss: vi.fn(),
    })

    renderProvider()

    await waitFor(() => expect(screen.getByTestId('runtime-update-reason')).toHaveTextContent('new-release'))

    fireEvent.click(screen.getByTestId('runtime-update-apply'))

    await waitFor(() => expect(screen.getByTestId('runtime-update-apply')).toBeDisabled())
    expect(screen.getByTestId('runtime-update-applying')).toHaveTextContent('true')

    deferredApply.reject(new Error('refresh failed'))

    await waitFor(() => expect(screen.getByTestId('runtime-update-error')).toHaveTextContent('Nie udało się odświeżyć aplikacji. Spróbuj ponownie.'))
    expect(screen.getByTestId('runtime-update-reason')).toHaveTextContent('new-release')
    expect(screen.getByTestId('runtime-update-apply')).not.toBeDisabled()
  })

  test('clears the retry error after a later successful apply', async () => {
    const applyMock = vi.fn()
      .mockRejectedValueOnce(new Error('refresh failed'))
      .mockResolvedValueOnce(undefined)

    emitPrompt({
      reason: 'new-release',
      releaseId: 'release-apply-retry',
      apply: applyMock,
      dismiss: vi.fn(),
    })

    renderProvider()

    await waitFor(() => expect(screen.getByTestId('runtime-update-reason')).toHaveTextContent('new-release'))

    fireEvent.click(screen.getByTestId('runtime-update-apply'))
    await waitFor(() => expect(screen.getByTestId('runtime-update-error')).toHaveTextContent('Nie udało się odświeżyć aplikacji. Spróbuj ponownie.'))

    fireEvent.click(screen.getByTestId('runtime-update-apply'))

    await waitFor(() => expect(applyMock).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByTestId('runtime-update-error')).not.toBeInTheDocument())
  })

  test('does not store dismissal when update apply fails', async () => {
    const deferredApply = createDeferred<void>()
    const dismissMock = vi.fn()
    const releaseId = 'release-dismiss-disabled'

    emitPrompt({
      reason: 'new-release',
      releaseId,
      apply: vi.fn(() => deferredApply.promise),
      dismiss: dismissMock,
    })

    renderProvider()

    await waitFor(() => expect(screen.getByTestId('runtime-update-reason')).toHaveTextContent('new-release'))

    fireEvent.click(screen.getByTestId('runtime-update-apply'))

    await waitFor(() => expect(screen.getByTestId('runtime-update-apply')).toBeDisabled())
    expect(screen.getByTestId('runtime-update-reason')).toHaveTextContent('new-release')
    expect(dismissMock).not.toHaveBeenCalled()
    await expect(readPwaStateValue(getUpdateDismissedStorageKey(releaseId, 'new-release'))).resolves.toBeNull()

    deferredApply.reject(new Error('refresh failed'))

    await waitFor(() => expect(screen.getByTestId('runtime-update-error')).toHaveTextContent('Nie udało się odświeżyć aplikacji. Spróbuj ponownie.'))
    expect(dismissMock).not.toHaveBeenCalled()
  })

  test('claims push subscription with the verified session token after explicit opt-in', async () => {
    getPushPermissionPromptStateMock.mockReturnValue({ kind: 'enable', canRequestPermission: true })
    requestPushPermissionAndSubscribeMock.mockResolvedValue('granted')
    await writePwaStateValue(PWA_STORAGE_KEYS.pushDefaultDismissedAt, '123')
    await writePwaStateValue(PWA_STORAGE_KEYS.pushDeniedDismissedAt, '456')

    renderProvider()

    await waitFor(() => expectRuntimeNoticeCard('pwa-push-permission-dialog'))
    fireEvent.click(screen.getByTestId('pwa-push-enable'))

    await waitFor(() => {
      expect(requestPushPermissionAndSubscribeMock).toHaveBeenCalledWith({
        channels: ['app_release', 'orders_foreman_actions'],
      })
    })
    await waitFor(() => expect(screen.queryByTestId('pwa-push-permission-dialog')).not.toBeInTheDocument())
    await expect(readPwaStateValue(PWA_STORAGE_KEYS.pushDefaultDismissedAt)).resolves.toBeNull()
    await expect(readPwaStateValue(PWA_STORAGE_KEYS.pushDeniedDismissedAt)).resolves.toBeNull()
  })

  test('shows browser permission guidance while explicit opt-in is waiting', async () => {
    const deferredPermission = createDeferred<NotificationPermission>()
    getPushPermissionPromptStateMock.mockReturnValue({ kind: 'enable', canRequestPermission: true })
    requestPushPermissionAndSubscribeMock.mockReturnValue(deferredPermission.promise)

    renderProvider()

    await waitFor(() => expectRuntimeNoticeCard('pwa-push-permission-dialog'))
    fireEvent.click(screen.getByTestId('pwa-push-enable'))

    expect(screen.getByText('Edge pokaże pytanie o zgodę. Jeśli go nie widzisz, sprawdź ikonę powiadomień przy pasku adresu.')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-push-enable')).toBeDisabled()
    expect(screen.getByTestId('pwa-push-dismiss')).not.toBeDisabled()
  })

  test('turns a stuck browser permission request into a retryable slow state', async () => {
    const deferredPermission = createDeferred<NotificationPermission>()
    getPushPermissionPromptStateMock.mockReturnValue({ kind: 'enable', canRequestPermission: true })
    requestPushPermissionAndSubscribeMock.mockReturnValue(deferredPermission.promise)

    renderProvider()

    await waitFor(() => expectRuntimeNoticeCard('pwa-push-permission-dialog'))
    vi.useFakeTimers()
    fireEvent.click(screen.getByTestId('pwa-push-enable'))

    await act(async () => {
      vi.advanceTimersByTime(15_000)
    })

    expect(screen.getByText('To trwa za długo. Edge prawdopodobnie ukrył pytanie o zgodę przy pasku adresu.')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-push-enable')).not.toBeDisabled()
    expect(screen.getByTestId('pwa-push-enable')).toHaveTextContent('Spróbuj ponownie')

    vi.useRealTimers()
  })

  test('shows browser settings guidance when notifications are denied', async () => {
    getPushPermissionPromptStateMock.mockReturnValue({ kind: 'settings', canRequestPermission: false })

    renderProvider()

    await waitFor(() => expectRuntimeNoticeCard('pwa-push-permission-dialog'))
    expect(screen.getByText('Powiadomienia są zablokowane. Włącz je w ustawieniach przeglądarki.')).toBeInTheDocument()
    expect(screen.queryByTestId('pwa-push-enable')).not.toBeInTheDocument()
    expect(screen.getByTestId('pwa-push-dismiss')).toHaveTextContent('Zamknij')
  })

  test('runs silent push subscription sync only for a verified authenticated session', async () => {
    renderProvider()

    await waitFor(() => {
      expect(syncExistingPushSubscriptionSilentlyMock).toHaveBeenCalledWith({
        channels: ['app_release', 'orders_foreman_actions'],
        force: true,
      })
    })

    syncExistingPushSubscriptionSilentlyMock.mockClear()

    render(
      <AuthContext.Provider value={createAuthValue('authenticated', { verified: false })}>
        <I18nProvider>
          <ThemeProvider>
            <PwaRuntimeProvider>
              <div data-testid="runtime-child">runtime child</div>
              <RuntimeUpdateProbe />
            </PwaRuntimeProvider>
          </ThemeProvider>
        </I18nProvider>
      </AuthContext.Provider>,
    )

    await waitFor(() => expect(screen.getAllByTestId('runtime-child').length).toBeGreaterThan(0))
    expect(syncExistingPushSubscriptionSilentlyMock).not.toHaveBeenCalled()
  })
})
