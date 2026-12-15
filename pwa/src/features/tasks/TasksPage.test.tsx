import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../i18n/I18nProvider'
import { ThemeProvider } from '../../theme/ThemeProvider'
import { AuthContext, type AuthContextValue } from '../auth/AuthContext'
import { TasksPage } from './TasksPage'

const usePwaTasksRuntimeMock = vi.fn()
const consumePwaStateValueMock = vi.fn()
const writePwaStateValueMock = vi.fn()

vi.mock('./PwaTasksRuntimeContext', () => ({
  usePwaTasksRuntime: () => usePwaTasksRuntimeMock(),
}))

vi.mock('../../shared/pwaStorage', async () => {
  const actual = await vi.importActual<typeof import('../../shared/pwaStorage')>('../../shared/pwaStorage')
  return {
    ...actual,
    consumePwaStateValue: (...args: unknown[]) => consumePwaStateValueMock(...args),
    writePwaStateValue: (...args: unknown[]) => writePwaStateValueMock(...args),
  }
})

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

function createRuntimeValue(overrides: Record<string, unknown> = {}) {
  return {
    isHydrated: true,
    hasOfflineSnapshot: true,
    canPersistOffline: true,
    tasks: [],
    details: {},
    syncState: 'synced',
    lastSuccessfulSyncAt: '2026-04-10T12:32:00.000Z',
    refreshTasks: vi.fn(),
    ...overrides,
  }
}

function renderWithProviders(node: ReactNode, authValue = createAuthValue()) {
  return render(
    <AuthContext.Provider value={authValue}>
      <I18nProvider>
        <ThemeProvider>
          <MemoryRouter>{node}</MemoryRouter>
        </ThemeProvider>
      </I18nProvider>
    </AuthContext.Provider>,
  )
}

describe('TasksPage', () => {
  afterEach(() => {
    usePwaTasksRuntimeMock.mockReset()
    consumePwaStateValueMock.mockReset()
    writePwaStateValueMock.mockReset()
    vi.restoreAllMocks()
  })

  test('renders cached tasks with a clear offline work notice and still avoids a generic error', () => {
    usePwaTasksRuntimeMock.mockReturnValue(
      createRuntimeValue({
        syncState: 'offline',
        tasks: [
          {
            orderId: 'order-1',
            orderNumber: 'ZL/2026/0001',
            orderType: 'Demontaz',
            executionDate: '2026-04-09',
            location: 'Warszawa, ul. Prosta 1',
          },
        ],
      }),
    )

    renderWithProviders(<TasksPage />)

    expect(screen.getByText('ZL/2026/0001')).toBeInTheDocument()
    expect(screen.getByText('Demontaż')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-sync-status-banner')).toHaveTextContent('Jesteś offline')
    expect(screen.getByTestId('pwa-sync-status-banner')).toHaveTextContent(
      'Możesz kontynuować pracę. Wyślemy dane po odzyskaniu połączenia.',
    )
    expect(screen.queryByTestId('pwa-tasks-error')).not.toBeInTheDocument()
  })

  test('renders a dedicated offline empty-state when there are no stored tasks on this device', () => {
    usePwaTasksRuntimeMock.mockReturnValue(
      createRuntimeValue({
        hasOfflineSnapshot: false,
        syncState: 'offline',
        lastSuccessfulSyncAt: null,
      }),
    )

    renderWithProviders(<TasksPage />)

    expect(screen.getByText('Brak zapisanych danych na tym urządzeniu')).toBeInTheDocument()
    expect(screen.getByText('Aby otworzyć aplikację pierwszy raz, połącz się z internetem i zaloguj.')).toBeInTheDocument()
    expect(screen.queryByTestId('pwa-sync-status-banner')).not.toBeInTheDocument()
    expect(screen.queryByText('Brak zleceń w realizacji')).not.toBeInTheDocument()
  })

  test('shows session retry instead of a dead-end loader when auth is only cached and there is no snapshot', () => {
    const retrySessionCheck = vi.fn()
    const refreshTasks = vi.fn()

    usePwaTasksRuntimeMock.mockReturnValue(
      createRuntimeValue({
        hasOfflineSnapshot: false,
        tasks: [],
        syncState: 'preparing',
        refreshTasks,
      }),
    )

    renderWithProviders(
      <TasksPage />,
      createAuthValue({
        sessionTrust: 'cached',
        retrySessionCheck,
      }),
    )

    expect(screen.getByText('Nie udało się odnowić sesji')).toBeInTheDocument()
    expect(screen.getByText('Spróbuj ponownie albo zaloguj się jeszcze raz.')).toBeInTheDocument()
    expect(screen.queryByTestId('pwa-tasks-error')).not.toBeInTheDocument()
    expect(screen.queryByTestId('pwa-tasks-empty')).not.toBeInTheDocument()
    expect(screen.queryByText('Brak zleceń w realizacji')).not.toBeInTheDocument()
    expect(document.querySelector('.animate-pulse')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))

    expect(retrySessionCheck).toHaveBeenCalledTimes(1)
    expect(refreshTasks).not.toHaveBeenCalled()
  })

  test('shows a clear warning when this device cannot save tasks for offline use', () => {
    usePwaTasksRuntimeMock.mockReturnValue(
      createRuntimeValue({
        canPersistOffline: false,
      }),
    )

    renderWithProviders(<TasksPage />)

    expect(screen.getByTestId('pwa-offline-storage-warning')).toBeInTheDocument()
    expect(screen.getByText('To urządzenie nie pozwala zapisać danych offline. Aplikacja działa teraz tylko online.')).toBeInTheDocument()
  })

  test('does not crash when reading the remembered scroll position throws', async () => {
    consumePwaStateValueMock.mockRejectedValueOnce(new DOMException('blocked', 'SecurityError'))

    usePwaTasksRuntimeMock.mockReturnValue(
      createRuntimeValue({
        tasks: [
          {
            orderId: 'order-1',
            orderNumber: 'ZL/2026/0001',
            orderType: 'Demontaz',
            executionDate: '2026-04-09',
            location: 'Warszawa, ul. Prosta 1',
          },
        ],
      }),
    )

    expect(() => renderWithProviders(<TasksPage />)).not.toThrow()
    await waitFor(() => expect(consumePwaStateValueMock).toHaveBeenCalled())
    expect(screen.getByText('ZL/2026/0001')).toBeInTheDocument()
  })

  test('restores the remembered scroll position from async app state', async () => {
    consumePwaStateValueMock.mockResolvedValueOnce('120')
    const scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)

    usePwaTasksRuntimeMock.mockReturnValue(
      createRuntimeValue({
        tasks: [
          {
            orderId: 'order-1',
            orderNumber: 'ZL/2026/0001',
            orderType: 'Demontaz',
            executionDate: '2026-04-09',
            location: 'Warszawa, ul. Prosta 1',
          },
        ],
      }),
    )

    expect(() => renderWithProviders(<TasksPage />)).not.toThrow()
    await waitFor(() => expect(scrollToSpy).toHaveBeenCalledWith({ top: 120, behavior: 'auto' }))
  })

  test('does not crash when saving the list scroll position throws during navigation', async () => {
    writePwaStateValueMock.mockRejectedValueOnce(new DOMException('blocked', 'SecurityError'))

    usePwaTasksRuntimeMock.mockReturnValue(
      createRuntimeValue({
        tasks: [
          {
            orderId: 'order-1',
            orderNumber: 'ZL/2026/0001',
            orderType: 'Demontaz',
            executionDate: '2026-04-09',
            location: 'Warszawa, ul. Prosta 1',
          },
        ],
      }),
    )

    renderWithProviders(<TasksPage />)

    expect(() => fireEvent.click(screen.getByTestId('pwa-task-card-order-1'))).not.toThrow()
    await waitFor(() => expect(writePwaStateValueMock).toHaveBeenCalled())
  })
})
