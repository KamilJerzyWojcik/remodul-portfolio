import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../i18n/I18nProvider'
import { ThemeProvider } from '../../theme/ThemeProvider'
import { AuthContext, type AuthContextValue } from '../auth/AuthContext'
import { PartnerTasksPage } from './PartnerTasksPage'
import type { PartnerTaskListItem } from './partnerTaskTypes'

const usePartnerTasksRuntimeMock = vi.fn()

vi.mock('./PartnerTasksRuntimeContext', () => ({
  usePartnerTasksRuntime: () => usePartnerTasksRuntimeMock(),
}))

function createAuthValue(): AuthContextValue {
  return {
    status: 'authenticated',
    sessionTrust: 'verified',
    session: {      accountId: 'partner-1',
      accountKind: 'OrdersActor',
      role: 'Client',
      ordersRole: 'Partner',
      tenantAccountId: 'tenant-1',
      companyName: 'Acme',
    },
    login: vi.fn(),
    logout: vi.fn(),
    retrySessionCheck: vi.fn(),
    handleConfirmedSessionLoss: vi.fn(),
  }
}

function createTask(overrides: Partial<PartnerTaskListItem> = {}): PartnerTaskListItem {
  return {
    orderId: 'order-1',
    orderNumber: 'ZL/2026/0001',
    address: 'Warszawa, ul. Prosta 10',
    listStatus: 'active',
    completedAt: null,
    ...overrides,
  }
}

function createRuntimeValue(overrides: Record<string, unknown> = {}) {
  return {
    isHydrated: true,
    hasOfflineSnapshot: true,
    canPersistOffline: true,
    taskBuckets: {
      active: [],
      completed: [],
    },
    detailsByOrderId: {},
    syncState: 'synced',
    lastSuccessfulSyncAt: '2026-04-10T12:32:00.000Z',
    refreshTasks: vi.fn(),
    refreshTaskDetails: vi.fn(),
    decidePartnerReview: vi.fn(),
    ...overrides,
  }
}

function renderWithProviders(node: ReactNode, initialEntries = ['/tasks']) {
  return render(
    <AuthContext.Provider value={createAuthValue()}>
      <I18nProvider>
        <ThemeProvider>
          <MemoryRouter initialEntries={initialEntries}>{node}</MemoryRouter>
        </ThemeProvider>
      </I18nProvider>
    </AuthContext.Provider>,
  )
}

describe('PartnerTasksPage', () => {
  afterEach(() => {
    usePartnerTasksRuntimeMock.mockReset()
  })

  test('defaults to active tasks and keeps completed orders out of the active list', () => {
    usePartnerTasksRuntimeMock.mockReturnValue(
      createRuntimeValue({
        taskBuckets: {
          active: [createTask()],
          completed: [createTask({
            orderId: 'order-2',
            orderNumber: 'ZL/2026/0002',
            listStatus: 'completed',
            completedAt: '2026-04-10T12:32:00.000Z',
          })],
        },
      }),
    )

    renderWithProviders(<PartnerTasksPage />)

    expect(screen.getByTestId('pwa-partner-tasks-page')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Filtr zleceń partnera' })).toBeInTheDocument()
    expect(screen.getByTestId('pwa-partner-tasks-tab-active')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('pwa-partner-tasks-tab-completed')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByTestId('pwa-partner-task-card')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-partner-task-order-number')).toHaveTextContent('ZL/2026/0001')
    expect(screen.getByTestId('pwa-partner-task-address')).toHaveTextContent('Warszawa, ul. Prosta 10')
    expect(screen.queryByText('ZL/2026/0002')).not.toBeInTheDocument()
    expect(screen.queryByText('Demontaż')).not.toBeInTheDocument()
    expect(screen.queryByText('2026-04-09')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /ZL\/2026\/0001/i })).toHaveAttribute('href', '/tasks/order-1?fromTab=active')
  })

  test('opens completed tab from URL with highlighted completed task', () => {
    usePartnerTasksRuntimeMock.mockReturnValue(
      createRuntimeValue({
        taskBuckets: {
          active: [createTask()],
          completed: [createTask({
            orderId: 'order-2',
            orderNumber: 'ZL/2026/0002',
            address: 'Kraków, ul. Gotowa 12',
            listStatus: 'completed',
            completedAt: '2026-04-10T12:32:00.000Z',
          })],
        },
      }),
    )

    renderWithProviders(<PartnerTasksPage />, ['/tasks?tab=completed&highlight=order-2'])

    expect(screen.getByTestId('pwa-partner-tasks-tab-active')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByTestId('pwa-partner-tasks-tab-completed')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('pwa-partner-task-completed-highlight')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-partner-task-order-number')).toHaveTextContent('ZL/2026/0002')
    expect(screen.getByTestId('pwa-partner-task-address')).toHaveTextContent('Kraków, ul. Gotowa 12')
    expect(screen.getByTestId('pwa-partner-task-completed-label')).toHaveTextContent('Zakończono')
    expect(screen.getByRole('link', { name: /ZL\/2026\/0002/i })).toHaveAttribute('href', '/tasks/order-2?fromTab=completed')
  })

  test('shows empty states per tab and preserves the selected tab', () => {
    usePartnerTasksRuntimeMock.mockReturnValue(createRuntimeValue())

    renderWithProviders(<PartnerTasksPage />, ['/tasks?tab=completed'])

    expect(screen.getByTestId('pwa-partner-tasks-tab-completed')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('pwa-partner-tasks-empty')).toHaveTextContent('Brak zakończonych zleceń')

    expect(screen.getByTestId('pwa-partner-tasks-tab-completed')).toHaveAttribute('aria-pressed', 'true')
  })

  test('keeps the filter visible before the active empty state when completed orders exist', () => {
    usePartnerTasksRuntimeMock.mockReturnValue(
      createRuntimeValue({
        taskBuckets: {
          active: [],
          completed: [createTask({
            orderId: 'order-2',
            orderNumber: 'ZL/2026/0002',
            listStatus: 'completed',
            completedAt: '2026-04-10T12:32:00.000Z',
          })],
        },
      }),
    )

    renderWithProviders(<PartnerTasksPage />)

    const filterGroup = screen.getByRole('group', { name: 'Filtr zleceń partnera' })
    const emptyState = screen.getByTestId('pwa-partner-tasks-empty')

    expect(screen.getByTestId('pwa-partner-tasks-tab-active')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('pwa-partner-tasks-tab-completed')).toHaveTextContent('1')
    expect(emptyState).toHaveTextContent('Brak zleceń w toku')
    expect(filterGroup.compareDocumentPosition(emptyState) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
