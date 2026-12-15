import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { PwaHeaderRefreshProvider } from '../../app/shell/PwaHeaderRefreshProvider'
import { usePwaHeaderRefreshState } from '../../app/shell/PwaHeaderRefreshContext'
import { I18nProvider } from '../../i18n/I18nProvider'
import { AuthContext, type AuthContextValue, type SessionTrust } from '../auth/AuthContext'
import type { OrdersRole } from '../auth/authTypes'
import { AssignedTasksRuntimeBoundary } from './AssignedTasksRoutes'

const mocks = vi.hoisted(() => ({
  coordinatorRefreshTaskDetails: vi.fn(),
  coordinatorRefreshTasks: vi.fn(),
  partnerRefreshTaskDetails: vi.fn(),
  partnerRefreshTasks: vi.fn(),
  refreshTaskDetails: vi.fn(),
  refreshTasks: vi.fn(),
  refreshWorkflow: vi.fn(),
  useCoordinatorTasksRuntime: vi.fn(),
  usePartnerTasksRuntime: vi.fn(),
  usePwaTasksRuntime: vi.fn(),
  useTaskWorkflow: vi.fn(),
  useWarehousemanTasksRuntime: vi.fn(),
  warehousemanRefreshObjectDetail: vi.fn(),
  warehousemanRefreshTaskDetails: vi.fn(),
  warehousemanRefreshTasks: vi.fn(),
}))

vi.mock('./PwaTasksRuntimeContext', () => ({
  PwaTasksRuntimeProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  usePwaTasksRuntime: () => mocks.usePwaTasksRuntime(),
}))

vi.mock('../partner-tasks/PartnerTasksRuntimeContext', () => ({
  PartnerTasksRuntimeProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  usePartnerTasksRuntime: () => mocks.usePartnerTasksRuntime(),
}))

vi.mock('../warehouseman-tasks/WarehousemanTasksRuntimeContext', () => ({
  WarehousemanTasksRuntimeProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  useWarehousemanTasksRuntime: () => mocks.useWarehousemanTasksRuntime(),
}))

vi.mock('../coordinator-tasks/CoordinatorTasksRuntimeContext', () => ({
  CoordinatorTasksRuntimeProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  useCoordinatorTasksRuntime: () => mocks.useCoordinatorTasksRuntime(),
}))

vi.mock('./workflow/useTaskWorkflow', () => ({
  useTaskWorkflow: (orderId: string | null | undefined) => mocks.useTaskWorkflow(orderId),
}))

function createAuthValue({
  ordersRole = 'Pracownik',
  sessionTrust = 'verified',
}: {
  ordersRole?: OrdersRole
  sessionTrust?: SessionTrust
} = {}): AuthContextValue {
  return {
    handleConfirmedSessionLoss: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    retrySessionCheck: vi.fn(),
    session: {
      accountId: 'worker-account-1',
      accountKind: 'OrdersActor',
      companyName: 'Acme',
      ordersRole,
      role: 'Contractor',
      tenantAccountId: 'tenant-1',
    },
    sessionTrust,
    status: 'authenticated',
  }
}

function HeaderRefreshProbe() {
  const { action, isRefreshing, runRefresh } = usePwaHeaderRefreshState()

  if (!action) {
    return null
  }

  return (
    <button
      type="button"
      data-testid="header-refresh-probe"
      disabled={isRefreshing}
      onClick={() => void runRefresh()}
    >
      {action.label}
    </button>
  )
}

function renderAssignedTasks(
  path: string,
  options: {
    ordersRole?: OrdersRole
    sessionTrust?: SessionTrust
  } = {},
) {
  return render(
    <AuthContext.Provider value={createAuthValue(options)}>
      <I18nProvider>
        <PwaHeaderRefreshProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/tasks" element={<AssignedTasksRuntimeBoundary />}>
                <Route index element={<div data-testid="tasks-index-route" />} />
                <Route path=":orderId" element={<div data-testid="task-details-route" />} />
                <Route path=":orderId/workflow/start-work" element={<div data-testid="start-work-route" />} />
                <Route path=":orderId/objects/:objectId" element={<div data-testid="object-route" />} />
                <Route
                  path=":orderId/objects/:objectId/receipt/:slotKey"
                  element={<div data-testid="receipt-route" />}
                />
              </Route>
            </Routes>
          </MemoryRouter>
          <HeaderRefreshProbe />
        </PwaHeaderRefreshProvider>
      </I18nProvider>
    </AuthContext.Provider>,
  )
}

describe('AssignedTasksRuntimeBoundary', () => {
  beforeEach(() => {
    mocks.coordinatorRefreshTaskDetails.mockReset()
    mocks.coordinatorRefreshTasks.mockReset()
    mocks.partnerRefreshTaskDetails.mockReset()
    mocks.partnerRefreshTasks.mockReset()
    mocks.refreshTaskDetails.mockReset()
    mocks.refreshTasks.mockReset()
    mocks.refreshWorkflow.mockReset()
    mocks.useCoordinatorTasksRuntime.mockReset()
    mocks.usePartnerTasksRuntime.mockReset()
    mocks.usePwaTasksRuntime.mockReset()
    mocks.useTaskWorkflow.mockReset()
    mocks.useWarehousemanTasksRuntime.mockReset()
    mocks.warehousemanRefreshObjectDetail.mockReset()
    mocks.warehousemanRefreshTaskDetails.mockReset()
    mocks.warehousemanRefreshTasks.mockReset()

    mocks.coordinatorRefreshTaskDetails.mockResolvedValue(undefined)
    mocks.coordinatorRefreshTasks.mockResolvedValue(undefined)
    mocks.partnerRefreshTaskDetails.mockResolvedValue(undefined)
    mocks.partnerRefreshTasks.mockResolvedValue(undefined)
    mocks.refreshTaskDetails.mockResolvedValue(undefined)
    mocks.refreshTasks.mockResolvedValue(undefined)
    mocks.refreshWorkflow.mockResolvedValue(undefined)
    mocks.warehousemanRefreshObjectDetail.mockResolvedValue(undefined)
    mocks.warehousemanRefreshTaskDetails.mockResolvedValue(undefined)
    mocks.warehousemanRefreshTasks.mockResolvedValue(undefined)
    mocks.usePwaTasksRuntime.mockReturnValue({
      refreshTaskDetails: mocks.refreshTaskDetails,
      refreshTasks: mocks.refreshTasks,
      syncState: 'synced',
    })
    mocks.usePartnerTasksRuntime.mockReturnValue({
      refreshTaskDetails: mocks.partnerRefreshTaskDetails,
      refreshTasks: mocks.partnerRefreshTasks,
      syncState: 'synced',
    })
    mocks.useWarehousemanTasksRuntime.mockReturnValue({
      refreshObjectDetail: mocks.warehousemanRefreshObjectDetail,
      refreshTaskDetails: mocks.warehousemanRefreshTaskDetails,
      refreshTasks: mocks.warehousemanRefreshTasks,
      syncState: 'synced',
    })
    mocks.useCoordinatorTasksRuntime.mockReturnValue({
      refreshTaskDetails: mocks.coordinatorRefreshTaskDetails,
      refreshTasks: mocks.coordinatorRefreshTasks,
    })
    mocks.useTaskWorkflow.mockReturnValue({
      refreshWorkflow: mocks.refreshWorkflow,
    })
  })

  test('refreshes the foreman task list on screen entry', async () => {
    renderAssignedTasks('/tasks')

    await waitFor(() => {
      expect(mocks.refreshTasks).toHaveBeenCalledTimes(1)
    })
    expect(mocks.refreshTaskDetails).not.toHaveBeenCalled()
    expect(mocks.refreshWorkflow).not.toHaveBeenCalled()
  })

  test('refreshes the foreman task list, details, and workflow on workflow screen entry', async () => {
    renderAssignedTasks('/tasks/order-1/workflow/start-work')

    await waitFor(() => {
      expect(mocks.refreshTasks).toHaveBeenCalledTimes(1)
      expect(mocks.refreshTaskDetails).toHaveBeenCalledTimes(1)
      expect(mocks.refreshWorkflow).toHaveBeenCalledTimes(1)
    })
    expect(mocks.refreshTaskDetails).toHaveBeenCalledWith('order-1')
    expect(mocks.refreshWorkflow).toHaveBeenCalledWith({ force: true })
    expect(mocks.useTaskWorkflow).toHaveBeenCalledWith('order-1')
  })

  test('refreshes warehouseman object data on object screen entry', async () => {
    renderAssignedTasks('/tasks/order-1/objects/object-1', { ordersRole: 'Magazynier' })

    await waitFor(() => {
      expect(mocks.warehousemanRefreshTasks).toHaveBeenCalledTimes(1)
      expect(mocks.warehousemanRefreshTaskDetails).toHaveBeenCalledTimes(1)
      expect(mocks.warehousemanRefreshObjectDetail).toHaveBeenCalledTimes(1)
    })
    expect(mocks.warehousemanRefreshTaskDetails).toHaveBeenCalledWith('order-1')
    expect(mocks.warehousemanRefreshObjectDetail).toHaveBeenCalledWith('order-1', 'object-1')
  })

  test('refreshes partner task list and details on detail screen entry', async () => {
    renderAssignedTasks('/tasks/order-1', { ordersRole: 'Partner' })

    await waitFor(() => {
      expect(mocks.partnerRefreshTasks).toHaveBeenCalledTimes(1)
      expect(mocks.partnerRefreshTaskDetails).toHaveBeenCalledTimes(1)
    })
    expect(mocks.partnerRefreshTaskDetails).toHaveBeenCalledWith('order-1')
  })

  test('refreshes coordinator task list and details on detail screen entry', async () => {
    renderAssignedTasks('/tasks/order-1', { ordersRole: 'Koordynator' })

    await waitFor(() => {
      expect(mocks.coordinatorRefreshTasks).toHaveBeenCalledTimes(1)
      expect(mocks.coordinatorRefreshTaskDetails).toHaveBeenCalledTimes(1)
    })
    expect(mocks.coordinatorRefreshTaskDetails).toHaveBeenCalledWith('order-1')
  })

  test('skips the screen-enter refresh when the runtime is offline', async () => {
    mocks.usePwaTasksRuntime.mockReturnValue({
      refreshTaskDetails: mocks.refreshTaskDetails,
      refreshTasks: mocks.refreshTasks,
      syncState: 'offline',
    })

    renderAssignedTasks('/tasks/order-1/workflow/start-work')

    await screen.findByTestId('start-work-route')
    expect(mocks.refreshTasks).not.toHaveBeenCalled()
    expect(mocks.refreshTaskDetails).not.toHaveBeenCalled()
    expect(mocks.refreshWorkflow).not.toHaveBeenCalled()
  })

  test('skips the screen-enter refresh until the session is verified', async () => {
    renderAssignedTasks('/tasks/order-1/workflow/start-work', { sessionTrust: 'cached' })

    await screen.findByTestId('start-work-route')
    expect(mocks.refreshTasks).not.toHaveBeenCalled()
    expect(mocks.refreshTaskDetails).not.toHaveBeenCalled()
    expect(mocks.refreshWorkflow).not.toHaveBeenCalled()
  })

  test('refreshes the foreman task list and open Start prac workflow from the header refresh action', async () => {
    renderAssignedTasks('/tasks/order-1/workflow/start-work')

    await waitFor(() => {
      expect(mocks.refreshTasks).toHaveBeenCalledTimes(1)
      expect(mocks.refreshWorkflow).toHaveBeenCalledTimes(1)
    })
    mocks.refreshTaskDetails.mockClear()
    mocks.refreshTasks.mockClear()
    mocks.refreshWorkflow.mockClear()

    fireEvent.click(await screen.findByTestId('header-refresh-probe'))

    await waitFor(() => {
      expect(mocks.refreshTasks).toHaveBeenCalledTimes(1)
      expect(mocks.refreshWorkflow).toHaveBeenCalledTimes(1)
    })
    expect(mocks.refreshTaskDetails).toHaveBeenCalledWith('order-1')
    expect(mocks.refreshWorkflow).toHaveBeenCalledWith({ force: true })
    expect(mocks.useTaskWorkflow).toHaveBeenCalledWith('order-1')
  })
})
