import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../i18n/I18nProvider'
import { ThemeProvider } from '../../theme/ThemeProvider'
import { AuthContext, type AuthContextValue } from '../../features/auth/AuthContext'
import type { PwaUpdatePrompt } from '../../features/app-update/pwaLifecycleService'
import { PwaAppShell } from './PwaAppShell'
import { usePwaBackGuard } from './PwaBackGuardContext'
import { usePwaHeaderRefreshAction } from './PwaHeaderRefreshContext'

const runtimeMock = vi.hoisted(() => ({
  value: {
    updatePrompt: null as PwaUpdatePrompt | null,
    isApplyingUpdate: false,
    applyUpdateError: null,
    applyUpdate: vi.fn(),
    dismissUpdatePrompt: vi.fn(),
  },
}))

vi.mock('../../features/runtime/PwaRuntimeContext', async () => ({
  usePwaRuntime: () => runtimeMock.value,
}))

function createAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: 'authenticated',
    sessionTrust: 'verified',
    session: {
      accountId: 'worker-1',
      accountKind: 'OrdersActor',
      role: 'Contractor',
      ordersRole: 'Pracownik',
      tenantAccountId: 'tenant-1',
      companyName: 'Acme',
    },
    login: vi.fn(),
    logout: vi.fn(),
    retrySessionCheck: vi.fn(),
    handleConfirmedSessionLoss: vi.fn(),
    ...overrides,
  }
}

function LocationProbe() {
  const location = useLocation()

  return (
    <output data-testid="shell-location">
      {location.pathname}
      {'|'}
      {JSON.stringify(location.state ?? null)}
    </output>
  )
}

const backGuardConfirm = vi.fn()
const headerRefresh = vi.fn<() => Promise<void>>()
let headerRefreshDisabled = false

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((nextResolve, nextReject) => {
    resolve = nextResolve
    reject = nextReject
  })

  return { promise, resolve, reject }
}

function RefreshRouteContent() {
  usePwaHeaderRefreshAction({
    label: 'Odśwież dane',
    disabled: headerRefreshDisabled,
    onRefresh: headerRefresh,
  })

  return (
    <>
      <LocationProbe />
      <div data-testid="tasks-content" />
    </>
  )
}

function GuardedRouteContent() {
  usePwaBackGuard({
    enabled: true,
    message: 'Masz niezapisane zdjęcie. Opuścić ekran?',
    onConfirm: backGuardConfirm,
  })

  return (
    <>
      <LocationProbe />
      <div data-testid="guarded-content" />
    </>
  )
}

function renderShell(initialEntry = '/tasks', authValue = createAuthValue()) {
  return render(
    <AuthContext.Provider value={authValue}>
      <I18nProvider>
        <ThemeProvider>
          <MemoryRouter initialEntries={[initialEntry]}>
            <Routes>
              <Route element={<PwaAppShell />}>
                <Route path="/login" element={<div data-testid="login-content" />} />
                <Route path="/options" element={<><LocationProbe /><div data-testid="options-content" /></>} />
                <Route path="/tasks" element={<RefreshRouteContent />} />
                <Route path="/tasks/:orderId" element={<><LocationProbe /><div data-testid="task-detail-content" /></>} />
                <Route path="/tasks/:orderId/workflow/start-work" element={<><LocationProbe /><div data-testid="workflow-content" /></>} />
                <Route path="/tasks/:orderId/workflow/after/finalize" element={<><LocationProbe /><div data-testid="after-finalize-content" /></>} />
                <Route path="/tasks/:orderId/workflow/after/completed" element={<><LocationProbe /><div data-testid="after-completed-content" /></>} />
                <Route path="/tasks/:orderId/warehouseman-completed" element={<><LocationProbe /><div data-testid="warehouse-completed-content" /></>} />
                <Route path="/guarded" element={<GuardedRouteContent />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </I18nProvider>
    </AuthContext.Provider>,
  )
}

describe('PwaAppShell', () => {
  beforeEach(() => {
    runtimeMock.value = {
      updatePrompt: null as PwaUpdatePrompt | null,
      isApplyingUpdate: false,
      applyUpdateError: null,
      applyUpdate: vi.fn(),
      dismissUpdatePrompt: vi.fn(),
    }
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    })
    backGuardConfirm.mockReset()
    headerRefresh.mockReset()
    headerRefresh.mockResolvedValue(undefined)
    headerRefreshDisabled = false
    vi.restoreAllMocks()
  })

  test('renders one mobile header with a live online/offline status', async () => {
    renderShell('/tasks')

    expect(screen.getByTestId('pwa-app-header')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-app-header-title')).toHaveTextContent('Zadania')
    expect(screen.getByTestId('pwa-connection-status')).toHaveTextContent('Online')

    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: false,
    })
    window.dispatchEvent(new Event('offline'))

    await waitFor(() => expect(screen.getByTestId('pwa-connection-status')).toHaveTextContent('Offline'))
  })

  test('opens options from the header and preserves the return target', async () => {
    renderShell('/tasks/order-1/workflow/start-work')

    expect(screen.getByTestId('pwa-app-header-title')).toHaveTextContent('Start prac')

    fireEvent.click(screen.getByTestId('pwa-options-open'))

    await waitFor(() => expect(screen.getByTestId('options-content')).toBeInTheDocument())
    expect(screen.getByTestId('pwa-app-header-title')).toHaveTextContent('Opcje')
    expect(screen.getByTestId('shell-location')).toHaveTextContent(
      '/options|{"returnTo":"/tasks/order-1/workflow/start-work"}',
    )
  })

  test('keeps header refresh hidden until a verified authenticated tasks route registers it', async () => {
    renderShell('/login', createAuthValue({ status: 'anonymous', sessionTrust: 'none', session: null }))
    expect(screen.queryByTestId('pwa-header-refresh')).not.toBeInTheDocument()

    renderShell('/tasks', createAuthValue({ sessionTrust: 'cached' }))
    expect(screen.queryByTestId('pwa-header-refresh')).not.toBeInTheDocument()
  })

  test('runs a registered header refresh once and shows a loader while it is pending', async () => {
    const deferred = createDeferred<void>()
    headerRefresh.mockReturnValueOnce(deferred.promise)
    renderShell('/tasks')

    const refreshButton = await screen.findByTestId('pwa-header-refresh')

    fireEvent.click(refreshButton)
    fireEvent.click(refreshButton)

    expect(headerRefresh).toHaveBeenCalledTimes(1)
    expect(refreshButton).toBeDisabled()

    deferred.resolve()

    await waitFor(() => expect(refreshButton).not.toBeDisabled())
  })

  test('clears the registered header refresh when navigating to a route without task data refresh', async () => {
    renderShell('/tasks')

    expect(await screen.findByTestId('pwa-header-refresh')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-options-open'))

    await waitFor(() => expect(screen.getByTestId('options-content')).toBeInTheDocument())
    await waitFor(() => expect(screen.queryByTestId('pwa-header-refresh')).not.toBeInTheDocument())
  })

  test('uses shell back navigation for nested task routes', async () => {
    renderShell('/tasks/order-1/workflow/start-work')

    fireEvent.click(screen.getByTestId('pwa-shell-back'))

    await waitFor(() => expect(screen.getByTestId('task-detail-content')).toBeInTheDocument())
    expect(screen.getByTestId('shell-location')).toHaveTextContent('/tasks/order-1|null')
  })

  test('does not show route-level back on blocking or completed workflow routes', () => {
    const rendered = renderShell('/tasks/order-1/workflow/after/finalize')

    expect(screen.getByTestId('after-finalize-content')).toBeInTheDocument()
    expect(screen.queryByTestId('pwa-shell-back')).not.toBeInTheDocument()

    rendered.unmount()
    renderShell('/tasks/order-1/workflow/after/completed')

    expect(screen.getByTestId('after-completed-content')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-app-header-title')).toHaveTextContent('Gotowe')
    expect(screen.queryByTestId('pwa-shell-back')).not.toBeInTheDocument()
  })

  test('asks before route-level back leaves a guarded local draft', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    renderShell('/guarded')

    fireEvent.click(screen.getByTestId('pwa-shell-back'))

    expect(confirmSpy).toHaveBeenCalledWith('Masz niezapisane zdjęcie. Opuścić ekran?')
    expect(screen.getByTestId('guarded-content')).toBeInTheDocument()
    expect(backGuardConfirm).not.toHaveBeenCalled()

    fireEvent.click(screen.getByTestId('pwa-shell-back'))

    await waitFor(() => expect(screen.getByTestId('tasks-content')).toBeInTheDocument())
    expect(backGuardConfirm).toHaveBeenCalledTimes(1)
  })

  test('shows the update banner as a route to options instead of a modal prompt', async () => {
    runtimeMock.value = {
      ...runtimeMock.value,
      updatePrompt: {
        reason: 'new-release',
        releaseId: 'release-2',
        apply: vi.fn(),
        dismiss: vi.fn(),
      },
    }

    renderShell('/tasks')

    expect(screen.getByTestId('pwa-update-banner')).toHaveTextContent('Dostępna nowa wersja')
    expect(screen.queryByTestId('pwa-update-dialog')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-update-banner-open-options'))

    await waitFor(() => expect(screen.getByTestId('options-content')).toBeInTheDocument())
    expect(screen.getByTestId('shell-location')).toHaveTextContent('/options|{"returnTo":"/tasks"}')
  })

  test('does not create a self-returning update banner target on options', async () => {
    runtimeMock.value = {
      ...runtimeMock.value,
      updatePrompt: {
        reason: 'new-release',
        releaseId: 'release-2',
        apply: vi.fn(),
        dismiss: vi.fn(),
      },
    }

    renderShell('/options')

    fireEvent.click(screen.getByTestId('pwa-update-banner-open-options'))

    await waitFor(() => expect(screen.getByTestId('shell-location')).toHaveTextContent('/options|{"returnTo":"/tasks"}'))
  })
})
