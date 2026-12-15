import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../i18n/I18nProvider'
import type { Language } from '../../i18n/messages'
import { ThemeProvider } from '../../theme/ThemeProvider'
import { AuthContext, type AuthContextValue } from '../auth/AuthContext'
import { WarehousemanTasksPage } from './WarehousemanTasksPage'
import type { WarehousemanTaskListItem } from './warehousemanTaskTypes'

const useWarehousemanTasksRuntimeMock = vi.fn()

vi.mock('./WarehousemanTasksRuntimeContext', () => ({
  useWarehousemanTasksRuntime: () => useWarehousemanTasksRuntimeMock(),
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

function createTask(overrides: Partial<WarehousemanTaskListItem> = {}): WarehousemanTaskListItem {
  return {
    orderId: 'order-ready',
    orderNumber: 'ZL/2026/MAG/001',
    executionDate: '2026-03-12',
    location: 'Warszawa, ul. PWA 10',
    warehousemanTask: {
      status: 'open',
      canComplete: false,
      completedAt: null,
      completedObjects: 0,
      totalObjects: 3,
    },
    warehouseReceiptReadiness: {
      readyObjects: 2,
      inProgressObjects: 0,
      blockedObjects: 1,
      blockers: ['foreman_required_photos'],
    },
    ...overrides,
  }
}

function createRuntimeValue(overrides: Record<string, unknown> = {}) {
  return {
    isHydrated: true,
    hasOfflineSnapshot: true,
    canPersistOffline: true,
    tasks: [],
    detailsByOrderId: {},
    objectDetailsByKey: {},
    taskDetailStatusByOrderId: {},
    objectDetailStatusByKey: {},
    syncState: 'synced',
    lastSuccessfulSyncAt: '2026-04-10T12:32:00.000Z',
    refreshTasks: vi.fn(),
    refreshTaskDetails: vi.fn(),
    refreshObjectDetail: vi.fn(),
    ...overrides,
  }
}

function renderWithProviders(node: ReactNode, initialEntries = ['/tasks'], language: Language = 'pl') {
  return render(
    <AuthContext.Provider value={createAuthValue()}>
      <I18nProvider initialLanguage={language}>
        <ThemeProvider>
          <MemoryRouter initialEntries={initialEntries}>{node}</MemoryRouter>
        </ThemeProvider>
      </I18nProvider>
    </AuthContext.Provider>,
  )
}

describe('WarehousemanTasksPage', () => {
  afterEach(() => {
    useWarehousemanTasksRuntimeMock.mockReset()
    document.documentElement.classList.remove('dark')
  })

  test('defaults to ready tasks and keeps waiting orders in a separate tab', () => {
    useWarehousemanTasksRuntimeMock.mockReturnValue(
      createRuntimeValue({
        tasks: [
          createTask(),
          createTask({
            orderId: 'order-waiting',
            orderNumber: 'ZL/2026/MAG/002',
            warehouseReceiptReadiness: {
              readyObjects: 0,
              inProgressObjects: 0,
              blockedObjects: 2,
              blockers: ['foreman_required_photos', 'k3_approval'],
            },
          }),
          createTask({
            orderId: 'order-legacy',
            orderNumber: 'ZL/2026/MAG/LEG',
            warehouseReceiptReadiness: undefined,
          }),
        ],
      }),
    )

    renderWithProviders(<WarehousemanTasksPage />)

    expect(screen.getByRole('group', { name: 'Filtr zleceń magazyniera' })).toBeInTheDocument()
    expect(screen.getByTestId('pwa-warehouseman-tasks-tab-ready')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('pwa-warehouseman-tasks-tab-waiting')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByTestId('pwa-warehouseman-tasks-tab-ready')).toHaveTextContent('2')
    expect(screen.getByTestId('pwa-warehouseman-tasks-tab-waiting')).toHaveTextContent('1')
    expect(screen.getByText('ZL/2026/MAG/001')).toBeInTheDocument()
    expect(screen.getByText('ZL/2026/MAG/LEG')).toBeInTheDocument()
    expect(screen.queryByText('ZL/2026/MAG/002')).not.toBeInTheDocument()
    expect(screen.getAllByTestId('pwa-warehouseman-task-ready-badge')[0]).toHaveTextContent('Gotowe teraz: 2')
    expect(screen.getByRole('link', { name: /ZL\/2026\/MAG\/001/i })).toHaveAttribute('href', '/tasks/order-ready?fromTab=ready')
  })

  test('opens waiting tab from URL with blocker reason on the card', () => {
    useWarehousemanTasksRuntimeMock.mockReturnValue(
      createRuntimeValue({
        tasks: [
          createTask(),
          createTask({
            orderId: 'order-waiting',
            orderNumber: 'ZL/2026/MAG/002',
            warehouseReceiptReadiness: {
              readyObjects: 0,
              inProgressObjects: 0,
              blockedObjects: 2,
              blockers: ['foreman_required_photos', 'k3_approval'],
            },
          }),
        ],
      }),
    )

    renderWithProviders(<WarehousemanTasksPage />, ['/tasks?tab=waiting'])

    expect(screen.getByTestId('pwa-warehouseman-tasks-tab-ready')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByTestId('pwa-warehouseman-tasks-tab-waiting')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText('ZL/2026/MAG/001')).not.toBeInTheDocument()
    expect(screen.getByText('ZL/2026/MAG/002')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-warehouseman-task-waiting-badge')).toHaveTextContent('Czeka na zdjęcia brygadzisty')
    expect(screen.getByRole('link', { name: /ZL\/2026\/MAG\/002/i })).toHaveAttribute('href', '/tasks/order-waiting?fromTab=waiting')
  })

  test('shows empty waiting state and preserves selected tab', () => {
    useWarehousemanTasksRuntimeMock.mockReturnValue(
      createRuntimeValue({
        tasks: [createTask()],
      }),
    )

    renderWithProviders(<WarehousemanTasksPage />, ['/tasks?tab=waiting'])

    expect(screen.getByTestId('pwa-warehouseman-tasks-tab-waiting')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('pwa-warehouseman-tasks-empty')).toHaveTextContent('Brak zleceń czekających na odblokowanie')

    expect(screen.getByTestId('pwa-warehouseman-tasks-tab-waiting')).toHaveAttribute('aria-pressed', 'true')
  })

  test('renders English blocker labels for k3 and unknown waiting reasons', () => {
    useWarehousemanTasksRuntimeMock.mockReturnValue(
      createRuntimeValue({
        tasks: [
          createTask({
            orderId: 'order-k3',
            orderNumber: 'ZL/2026/MAG/K3',
            warehouseReceiptReadiness: {
              readyObjects: 0,
              inProgressObjects: 0,
              blockedObjects: 1,
              blockers: ['k3_approval'],
            },
          }),
          createTask({
            orderId: 'order-unknown',
            orderNumber: 'ZL/2026/MAG/UNK',
            warehouseReceiptReadiness: {
              readyObjects: 0,
              inProgressObjects: 0,
              blockedObjects: 1,
              blockers: ['unknown_blocker'],
            },
          }),
        ],
      }),
    )

    renderWithProviders(<WarehousemanTasksPage />, ['/tasks?tab=waiting'], 'en')

    const badges = screen.getAllByTestId('pwa-warehouseman-task-waiting-badge')
    expect(badges.map((badge) => badge.textContent)).toEqual([
      'Waiting for K3 approval',
      'Waiting for unlock',
    ])
  })
})
