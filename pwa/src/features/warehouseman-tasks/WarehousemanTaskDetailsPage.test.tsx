import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../i18n/I18nProvider'
import { ThemeProvider } from '../../theme/ThemeProvider'
import { AuthContext, type AuthContextValue } from '../auth/AuthContext'
import { WarehousemanTaskDetailsPage } from './WarehousemanTaskDetailsPage'
import { completeWarehousemanTask } from './warehousemanTasksApi'
import type { WarehousemanTaskDetails } from './warehousemanTaskTypes'

const useWarehousemanTasksRuntimeMock = vi.fn()

vi.mock('./WarehousemanTasksRuntimeContext', () => ({
  useWarehousemanTasksRuntime: () => useWarehousemanTasksRuntimeMock(),
}))

vi.mock('./warehousemanTasksApi', () => ({
  completeWarehousemanTask: vi.fn(),
}))

function createAuthValue(): AuthContextValue {
  return {
    status: 'authenticated',
    sessionTrust: 'verified',
    session: {
      accountId: 'warehouseman-1',
      accountKind: 'OrdersActor',
      role: 'Contractor',
      ordersRole: 'Magazynier',
      tenantAccountId: 'tenant-1',
      companyName: 'Acme',
    },
    login: vi.fn(),
    logout: vi.fn(),
    retrySessionCheck: vi.fn(),
    handleConfirmedSessionLoss: vi.fn(),
  }
}

function createDetails(overrides: Partial<WarehousemanTaskDetails> = {}): WarehousemanTaskDetails {
  return {
    orderId: 'order-1',
    orderNumber: 'ZL/2026/MAG/001',
    executionDate: '2026-04-10',
    location: 'Warszawa, ul. Prosta 10',
    warehousemanTask: {
      status: 'open',
      canComplete: false,
      completedAt: null,
      completedObjects: 0,
      totalObjects: 1,
    },
    warehouseReceiptReadiness: {
      readyObjects: 1,
      inProgressObjects: 0,
      blockedObjects: 0,
      blockers: [],
    },
    objects: [
      {
        objectId: 'object-1',
        name: 'Obiekt 1',
        tag: 'window',
        status: 'active',
        receiptSeriesStatus: 'empty',
        warehouseReceiptGateStatus: 'ready',
      },
    ],
    ...overrides,
  }
}

function createRuntime(details: WarehousemanTaskDetails, overrides: Record<string, unknown> = {}) {
  return {
    isHydrated: true,
    hasOfflineSnapshot: true,
    canPersistOffline: true,
    tasks: [details],
    detailsByOrderId: {
      [details.orderId]: details,
    },
    objectDetailsByKey: {},
    taskDetailStatusByOrderId: {
      [details.orderId]: 'loaded',
    },
    objectDetailStatusByKey: {},
    syncState: 'synced',
    lastSuccessfulSyncAt: '2026-04-10T12:32:00.000Z',
    refreshTasks: vi.fn(),
    refreshTaskDetails: vi.fn(),
    refreshObjectDetail: vi.fn(),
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

describe('WarehousemanTaskDetailsPage', () => {
  afterEach(() => {
    useWarehousemanTasksRuntimeMock.mockReset()
    vi.mocked(completeWarehousemanTask).mockReset()
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
  })

  test('blocks completing the warehouseman task while offline', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    useWarehousemanTasksRuntimeMock.mockReturnValue(
      createRuntime(createDetails({
        warehousemanTask: {
          status: 'open',
          canComplete: true,
          completedAt: null,
          completedObjects: 1,
          totalObjects: 1,
        },
      })),
    )

    renderDetails(<WarehousemanTaskDetailsPage />)

    const cta = await screen.findByTestId('pwa-warehouseman-task-complete-cta')
    expect(cta).toBeDisabled()
    expect(screen.getByTestId('pwa-warehouseman-task-complete-offline-hint')).toBeInTheDocument()

    fireEvent.click(cta)

    expect(vi.mocked(completeWarehousemanTask)).not.toHaveBeenCalled()
  })

  test('shows stale realtime data notice on a saved detail and refreshes only that detail', async () => {
    const refreshTaskDetails = vi.fn()
    useWarehousemanTasksRuntimeMock.mockReturnValue(
      createRuntime(createDetails(), {
        syncState: 'error',
        refreshTaskDetails,
      }),
    )

    renderDetails(<WarehousemanTaskDetailsPage />)

    await waitFor(() => expect(refreshTaskDetails).toHaveBeenCalledWith('order-1'))
    refreshTaskDetails.mockClear()

    expect(screen.getByText('ZL/2026/MAG/001')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-realtime-stale-data-notice')).toHaveTextContent('Nie udało się pobrać nowych danych')

    fireEvent.click(screen.getByTestId('pwa-realtime-stale-data-refresh'))

    expect(refreshTaskDetails).toHaveBeenCalledWith('order-1')
  })
})
