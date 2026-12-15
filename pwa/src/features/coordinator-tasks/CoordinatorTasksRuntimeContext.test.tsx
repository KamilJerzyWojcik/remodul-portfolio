import type { ReactNode } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../auth/AuthContext'
import type { OrdersRealtimeEvent } from '../tasks/ordersRealtime'
import { CoordinatorTasksRuntimeProvider, useCoordinatorTasksRuntime } from './CoordinatorTasksRuntimeContext'
import type { CoordinatorTaskDetails, CoordinatorTaskListItem, CoordinatorTasksResponse } from './coordinatorTaskTypes'

const {
  getCoordinatorTaskDetailsMock,
  listCoordinatorTasksMock,
  listOrdersRealtimeEventsMock,
  realtimeSubscribers,
  realtimeState,
} = vi.hoisted(() => ({
  listCoordinatorTasksMock: vi.fn(),
  getCoordinatorTaskDetailsMock: vi.fn(),
  listOrdersRealtimeEventsMock: vi.fn(),
  realtimeSubscribers: new Set<(event: OrdersRealtimeEvent) => void>(),
  realtimeState: {
    reconnectVersion: 0,
    status: 'connected',
  },
}))

vi.mock('./coordinatorTasksApi', () => ({
  listCoordinatorTasks: (...args: unknown[]) => listCoordinatorTasksMock(...args),
  getCoordinatorTaskDetails: (...args: unknown[]) => getCoordinatorTaskDetailsMock(...args),
}))

vi.mock('../tasks/realtimeEventsApi', () => ({
  listOrdersRealtimeEvents: (...args: unknown[]) => listOrdersRealtimeEventsMock(...args),
}))

vi.mock('../tasks/OrdersRealtimeProvider', () => ({
  useOrdersRealtime: () => ({
    reconnectVersion: realtimeState.reconnectVersion,
    status: realtimeState.status,
    subscribe: (handler: (event: OrdersRealtimeEvent) => void) => {
      realtimeSubscribers.add(handler)
      return () => {
        realtimeSubscribers.delete(handler)
      }
    },
    subscribeToOrder: () => () => undefined,
  }),
}))

function createTask(orderId: string, overrides: Partial<CoordinatorTaskListItem> = {}): CoordinatorTaskListItem {
  return {
    orderId,
    orderNumber: `ZL/${orderId}`,
    location: `Warszawa ${orderId}`,
    executionDate: '2026-04-10',
    businessStatus: 'WRealizacji',
    ...overrides,
  }
}

function createTasks(active: CoordinatorTaskListItem[] = []): CoordinatorTasksResponse {
  return {
    alerts: [],
    active,
  }
}

function createDetails(orderId: string, overrides: Partial<CoordinatorTaskDetails> = {}): CoordinatorTaskDetails {
  return {
    ...createTask(orderId),
    latestAlert: null,
    ...overrides,
  }
}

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

function RuntimeHarness() {
  const { detailsByOrderId, refreshTaskDetails, syncState, tasks } = useCoordinatorTasksRuntime()

  return (
    <div>
      <div data-testid="runtime-sync-state">{syncState}</div>
      <div data-testid="runtime-active-task-ids">{tasks.active.map((task) => task.orderId).join(',')}</div>
      <div data-testid="runtime-detail-location">{detailsByOrderId['order-1']?.location ?? ''}</div>
      <div data-testid="runtime-detail-location-order-2">{detailsByOrderId['order-2']?.location ?? ''}</div>
      <button type="button" onClick={() => void refreshTaskDetails('order-1')}>load detail order-1</button>
      <button type="button" onClick={() => void refreshTaskDetails('order-2')}>load detail order-2</button>
    </div>
  )
}

function renderRuntime(authValue = createAuthValue()) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <AuthContext.Provider value={authValue}>
        <CoordinatorTasksRuntimeProvider>{children}</CoordinatorTasksRuntimeProvider>
      </AuthContext.Provider>
    )
  }

  return render(<RuntimeHarness />, { wrapper: Wrapper })
}

async function flushMicrotasks() {
  await Promise.resolve()
  await Promise.resolve()
}

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  const promise = new Promise<T>((nextResolve) => {
    resolve = nextResolve
  })

  return { promise, resolve }
}

async function emitRealtimeEvent(event: OrdersRealtimeEvent) {
  await act(async () => {
    for (const subscriber of realtimeSubscribers) {
      subscriber(event)
    }
    await flushMicrotasks()
  })
}

describe('CoordinatorTasksRuntimeProvider', () => {
  beforeEach(() => {
    listCoordinatorTasksMock.mockReset()
    getCoordinatorTaskDetailsMock.mockReset()
    listOrdersRealtimeEventsMock.mockReset()
    listOrdersRealtimeEventsMock.mockResolvedValue([])
    realtimeSubscribers.clear()
    realtimeState.reconnectVersion = 0
    realtimeState.status = 'connected'
  })

  test('refreshes the list and loaded detail after an order realtime event', async () => {
    listCoordinatorTasksMock
      .mockResolvedValueOnce(createTasks([createTask('order-1')]))
      .mockResolvedValueOnce(createTasks([createTask('order-1', { businessStatus: 'PoAkceptacji' })]))
    getCoordinatorTaskDetailsMock
      .mockResolvedValueOnce(createDetails('order-1', { location: 'Stara lokalizacja' }))
      .mockResolvedValueOnce(createDetails('order-1', { location: 'Nowa lokalizacja' }))

    renderRuntime()

    await waitFor(() => expect(screen.getByTestId('runtime-active-task-ids')).toHaveTextContent('order-1'))
    fireEvent.click(screen.getByRole('button', { name: 'load detail order-1' }))
    await waitFor(() => expect(screen.getByTestId('runtime-detail-location')).toHaveTextContent('Stara lokalizacja'))

    await emitRealtimeEvent({
      eventId: 71,
      orderId: 'order-1',
      changeKind: 'workflow',
      workflowVersion: 4,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T13:00:00.000Z',
    })

    await waitFor(() => expect(screen.getByTestId('runtime-detail-location')).toHaveTextContent('Nowa lokalizacja'))
    expect(listCoordinatorTasksMock).toHaveBeenCalledTimes(2)
    expect(getCoordinatorTaskDetailsMock).toHaveBeenCalledTimes(2)
  })

  test('queues rapid live realtime events so every loaded detail refreshes', async () => {
    const firstRealtimeList = createDeferred<CoordinatorTasksResponse>()
    listCoordinatorTasksMock
      .mockResolvedValueOnce(createTasks([createTask('order-1'), createTask('order-2')]))
      .mockReturnValueOnce(firstRealtimeList.promise)
      .mockResolvedValueOnce(createTasks([
        createTask('order-1', { businessStatus: 'PoAkceptacji' }),
        createTask('order-2', { businessStatus: 'PoAkceptacji' }),
      ]))
    getCoordinatorTaskDetailsMock
      .mockResolvedValueOnce(createDetails('order-1', { location: 'Stara lokalizacja 1' }))
      .mockResolvedValueOnce(createDetails('order-2', { location: 'Stara lokalizacja 2' }))
      .mockResolvedValueOnce(createDetails('order-1', { location: 'Nowa lokalizacja 1' }))
      .mockResolvedValueOnce(createDetails('order-2', { location: 'Nowa lokalizacja 2' }))

    renderRuntime()

    await waitFor(() => expect(screen.getByTestId('runtime-active-task-ids')).toHaveTextContent('order-1,order-2'))
    fireEvent.click(screen.getByRole('button', { name: 'load detail order-1' }))
    fireEvent.click(screen.getByRole('button', { name: 'load detail order-2' }))
    await waitFor(() => expect(screen.getByTestId('runtime-detail-location')).toHaveTextContent('Stara lokalizacja 1'))
    await waitFor(() => expect(screen.getByTestId('runtime-detail-location-order-2')).toHaveTextContent('Stara lokalizacja 2'))

    await emitRealtimeEvent({
      eventId: 72,
      orderId: 'order-1',
      changeKind: 'workflow',
      workflowVersion: 5,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T13:01:00.000Z',
    })
    await waitFor(() => expect(listCoordinatorTasksMock).toHaveBeenCalledTimes(2))

    await emitRealtimeEvent({
      eventId: 73,
      orderId: 'order-2',
      changeKind: 'modernization_protocol',
      workflowVersion: null,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T13:02:00.000Z',
    })
    expect(listCoordinatorTasksMock).toHaveBeenCalledTimes(2)

    await act(async () => {
      firstRealtimeList.resolve(createTasks([
        createTask('order-1', { businessStatus: 'PoAkceptacji' }),
        createTask('order-2', { businessStatus: 'WRealizacji' }),
      ]))
      await flushMicrotasks()
    })

    await waitFor(() => expect(screen.getByTestId('runtime-detail-location')).toHaveTextContent('Nowa lokalizacja 1'))
    await waitFor(() => expect(screen.getByTestId('runtime-detail-location-order-2')).toHaveTextContent('Nowa lokalizacja 2'))
    expect(listCoordinatorTasksMock).toHaveBeenCalledTimes(3)
    expect(getCoordinatorTaskDetailsMock).toHaveBeenCalledTimes(4)
  })

  test('replays missed order events from catch-up after realtime connects', async () => {
    realtimeState.status = 'connecting'
    listCoordinatorTasksMock
      .mockResolvedValueOnce(createTasks())
      .mockResolvedValueOnce(createTasks([createTask('order-2')]))
    listOrdersRealtimeEventsMock.mockResolvedValueOnce([{
      eventId: 81,
      orderId: 'order-2',
      changeKind: 'workflow',
      workflowVersion: 1,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T13:10:00.000Z',
    }])

    const view = renderRuntime()

    await waitFor(() => expect(screen.getByTestId('runtime-sync-state')).toHaveTextContent('synced'))
    expect(listOrdersRealtimeEventsMock).not.toHaveBeenCalled()

    realtimeState.status = 'connected'
    realtimeState.reconnectVersion = 1
    view.rerender(<RuntimeHarness />)

    await waitFor(() => expect(listOrdersRealtimeEventsMock).toHaveBeenCalledWith(0, expect.any(AbortSignal)))
    await waitFor(() => expect(screen.getByTestId('runtime-active-task-ids')).toHaveTextContent('order-2'))
  })

  test('replays a catch-up batch while realtime is in error and refreshes every loaded detail once', async () => {
    realtimeState.status = 'connecting'
    listCoordinatorTasksMock
      .mockResolvedValueOnce(createTasks([createTask('order-1'), createTask('order-2')]))
      .mockResolvedValueOnce(createTasks([
        createTask('order-1', { businessStatus: 'PoAkceptacji' }),
        createTask('order-2', { businessStatus: 'PoAkceptacji' }),
      ]))
    getCoordinatorTaskDetailsMock
      .mockResolvedValueOnce(createDetails('order-1', { location: 'Stara lokalizacja 1' }))
      .mockResolvedValueOnce(createDetails('order-2', { location: 'Stara lokalizacja 2' }))
      .mockResolvedValueOnce(createDetails('order-1', { location: 'Nowa lokalizacja 1' }))
      .mockResolvedValueOnce(createDetails('order-2', { location: 'Nowa lokalizacja 2' }))
    listOrdersRealtimeEventsMock.mockResolvedValueOnce([
      {
        eventId: 91,
        orderId: 'order-1',
        changeKind: 'workflow',
        workflowVersion: 4,
        workDocumentationFingerprint: null,
        occurredAtUtc: '2026-04-10T14:00:00.000Z',
      },
      {
        eventId: 92,
        orderId: 'order-2',
        changeKind: 'modernization_protocol',
        workflowVersion: null,
        workDocumentationFingerprint: null,
        occurredAtUtc: '2026-04-10T14:01:00.000Z',
      },
    ])

    const view = renderRuntime()

    await waitFor(() => expect(screen.getByTestId('runtime-active-task-ids')).toHaveTextContent('order-1,order-2'))
    fireEvent.click(screen.getByRole('button', { name: 'load detail order-1' }))
    fireEvent.click(screen.getByRole('button', { name: 'load detail order-2' }))
    await waitFor(() => expect(screen.getByTestId('runtime-detail-location')).toHaveTextContent('Stara lokalizacja 1'))
    await waitFor(() => expect(screen.getByTestId('runtime-detail-location-order-2')).toHaveTextContent('Stara lokalizacja 2'))

    realtimeState.status = 'error'
    realtimeState.reconnectVersion = 1
    view.rerender(<RuntimeHarness />)

    await waitFor(() => expect(listOrdersRealtimeEventsMock).toHaveBeenCalledWith(0, expect.any(AbortSignal)))
    await waitFor(() => expect(screen.getByTestId('runtime-detail-location')).toHaveTextContent('Nowa lokalizacja 1'))
    await waitFor(() => expect(screen.getByTestId('runtime-detail-location-order-2')).toHaveTextContent('Nowa lokalizacja 2'))
    expect(listCoordinatorTasksMock).toHaveBeenCalledTimes(2)
    expect(getCoordinatorTaskDetailsMock).toHaveBeenCalledTimes(4)
  })

  test('keeps the catch-up cursor unchanged when an active detail refresh fails transiently', async () => {
    realtimeState.status = 'connecting'
    listCoordinatorTasksMock
      .mockResolvedValueOnce(createTasks([createTask('order-1')]))
      .mockResolvedValueOnce(createTasks([createTask('order-1', { businessStatus: 'PoAkceptacji' })]))
      .mockResolvedValueOnce(createTasks([createTask('order-1', { businessStatus: 'PoAkceptacji' })]))
    getCoordinatorTaskDetailsMock
      .mockResolvedValueOnce(createDetails('order-1', { location: 'Stara lokalizacja' }))
      .mockRejectedValueOnce(new Error('Transient detail failure'))
      .mockResolvedValueOnce(createDetails('order-1', { location: 'Nowa lokalizacja' }))
    const event = {
      eventId: 101,
      orderId: 'order-1',
      changeKind: 'workflow',
      workflowVersion: 8,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T15:00:00.000Z',
    } satisfies OrdersRealtimeEvent
    listOrdersRealtimeEventsMock
      .mockResolvedValueOnce([event])
      .mockResolvedValueOnce([event])

    const view = renderRuntime()

    await waitFor(() => expect(screen.getByTestId('runtime-active-task-ids')).toHaveTextContent('order-1'))
    fireEvent.click(screen.getByRole('button', { name: 'load detail order-1' }))
    await waitFor(() => expect(screen.getByTestId('runtime-detail-location')).toHaveTextContent('Stara lokalizacja'))

    realtimeState.status = 'error'
    realtimeState.reconnectVersion = 1
    view.rerender(<RuntimeHarness />)

    await waitFor(() => expect(getCoordinatorTaskDetailsMock).toHaveBeenCalledTimes(2))
    expect(screen.getByTestId('runtime-detail-location')).toHaveTextContent('Stara lokalizacja')

    realtimeState.reconnectVersion = 2
    view.rerender(<RuntimeHarness />)

    await waitFor(() => expect(listOrdersRealtimeEventsMock).toHaveBeenCalledTimes(2))
    expect(listOrdersRealtimeEventsMock.mock.calls[1][0]).toBe(0)
    await waitFor(() => expect(screen.getByTestId('runtime-detail-location')).toHaveTextContent('Nowa lokalizacja'))
    expect(getCoordinatorTaskDetailsMock).toHaveBeenCalledTimes(3)
  })
})
