import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../i18n/I18nProvider'
import { ThemeProvider } from '../../theme/ThemeProvider'
import { AuthContext, type AuthContextValue } from '../auth/AuthContext'
import { CoordinatorTaskDetailsPage } from './CoordinatorTaskDetailsPage'
import type { CoordinatorTaskDetails } from './coordinatorTaskTypes'

const useCoordinatorTasksRuntimeMock = vi.fn()

vi.mock('./CoordinatorTasksRuntimeContext', () => ({
  useCoordinatorTasksRuntime: () => useCoordinatorTasksRuntimeMock(),
}))

function createAuthValue(): AuthContextValue {
  return {
    status: 'authenticated',
    sessionTrust: 'verified',
    session: {
      accountId: 'coordinator-1',
      accountKind: 'OrdersActor',
      role: 'Contractor',
      ordersRole: 'Koordynator',
      tenantAccountId: 'tenant-1',
      companyName: 'Acme',
    },
    login: vi.fn(),
    logout: vi.fn(),
    retrySessionCheck: vi.fn(),
    handleConfirmedSessionLoss: vi.fn(),
  }
}

function createDetails(overrides: Partial<CoordinatorTaskDetails> = {}): CoordinatorTaskDetails {
  return {
    orderId: 'order-1',
    orderNumber: 'ZL/2026/KO/001',
    location: 'Warszawa, ul. Prosta 10',
    executionDate: '2026-04-10',
    businessStatus: 'W realizacji',
    latestAlert: null,
    ...overrides,
  }
}

function createRuntime(details: CoordinatorTaskDetails, overrides: Record<string, unknown> = {}) {
  return {
    isHydrated: true,
    tasks: {
      alerts: [],
      active: [details],
    },
    detailsByOrderId: {
      [details.orderId]: details,
    },
    detailStatusByOrderId: {
      [details.orderId]: 'loaded',
    },
    syncState: 'synced',
    refreshTasks: vi.fn(),
    refreshTaskDetails: vi.fn(),
    ...overrides,
  }
}

function renderDetails(node: ReactNode) {
  return render(
    <AuthContext.Provider value={createAuthValue()}>
      <I18nProvider>
        <ThemeProvider>
          <MemoryRouter initialEntries={['/tasks/order-1']}>
            <Routes>
              <Route path="/tasks/:orderId" element={node} />
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </I18nProvider>
    </AuthContext.Provider>,
  )
}

describe('CoordinatorTaskDetailsPage', () => {
  afterEach(() => {
    useCoordinatorTasksRuntimeMock.mockReset()
  })

  test('shows stale realtime data notice on a saved detail and refreshes only that detail', async () => {
    const refreshTaskDetails = vi.fn()
    useCoordinatorTasksRuntimeMock.mockReturnValue(
      createRuntime(createDetails(), {
        syncState: 'error',
        refreshTaskDetails,
      }),
    )

    renderDetails(<CoordinatorTaskDetailsPage />)

    await waitFor(() => expect(refreshTaskDetails).toHaveBeenCalledWith('order-1'))
    refreshTaskDetails.mockClear()

    expect(screen.getByText('ZL/2026/KO/001')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-realtime-stale-data-notice')).toHaveTextContent('Nie udało się pobrać nowych danych')

    fireEvent.click(screen.getByTestId('pwa-realtime-stale-data-refresh'))

    expect(refreshTaskDetails).toHaveBeenCalledWith('order-1')
  })
})
