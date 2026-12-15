import { useEffect, useRef, type ReactNode } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { ApiError } from '../../shared/api/apiClient'
import { AuthContext, type AuthContextValue } from '../auth/AuthContext'
import { PwaTasksRuntimeProvider, usePwaTasksRuntime } from './PwaTasksRuntimeContext'
import type { OrdersRealtimeEvent } from './ordersRealtime'
import type { PwaTasksOfflineStore, PwaTasksSnapshot } from './tasksOfflineStore'

const {
  getForemanTaskDetailMock,
  listForemanTasksMock,
  listOrdersRealtimeEventsMock,
  realtimeSubscribers,
  realtimeState,
} = vi.hoisted(() => ({
  listForemanTasksMock: vi.fn(),
  getForemanTaskDetailMock: vi.fn(),
  listOrdersRealtimeEventsMock: vi.fn(),
  realtimeSubscribers: new Set<(event: OrdersRealtimeEvent) => void>(),
  realtimeState: {
    reconnectVersion: 0,
    status: 'connected',
  },
}))

vi.mock('./tasksApi', () => ({
  listForemanTasks: (...args: unknown[]) => listForemanTasksMock(...args),
  getForemanTaskDetail: (...args: unknown[]) => getForemanTaskDetailMock(...args),
}))

vi.mock('./realtimeEventsApi', () => ({
  listOrdersRealtimeEvents: (...args: unknown[]) => listOrdersRealtimeEventsMock(...args),
}))

vi.mock('./OrdersRealtimeProvider', () => ({
  useOrdersRealtime: () => ({
    reconnectVersion: realtimeState.reconnectVersion,
    status: realtimeState.status,
    subscribe: (handler: (event: OrdersRealtimeEvent) => void) => {
      realtimeSubscribers.add(handler)
      return () => {
        realtimeSubscribers.delete(handler)
      }
    },
    subscribeToOrder: (orderId: string, handler: (event: OrdersRealtimeEvent) => void) => {
      const wrapped = (event: OrdersRealtimeEvent) => {
        if (event.orderId === orderId) {
          handler(event)
        }
      }
      realtimeSubscribers.add(wrapped)
      return () => {
        realtimeSubscribers.delete(wrapped)
      }
    },
  }),
}))

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((nextResolve, nextReject) => {
    resolve = nextResolve
    reject = nextReject
  })

  return { promise, resolve, reject }
}

function createTask(orderId: string) {
  return {
    orderId,
    orderNumber: `ZL/${orderId}`,
    orderType: 'Demontaz',
    executionDate: '2026-04-10',
    location: `Miasto ${orderId}`,
  }
}

function createDetail(orderId: string) {
  return {
    orderId,
    orderNumber: `ZL/${orderId}`,
    orderType: 'Demontaz',
    executionDate: '2026-04-10',
    location: `Miasto ${orderId}`,
    partnerName: `Partner ${orderId}`,
    partnerPhone: '+48 700 123 456',
  }
}

function cloneSnapshot(snapshot: PwaTasksSnapshot | null): PwaTasksSnapshot | null {
  if (!snapshot) {
    return null
  }

  return {
    tasks: [...snapshot.tasks],
    details: { ...snapshot.details },
    lastSuccessfulSyncAt: snapshot.lastSuccessfulSyncAt,
    lastSeenRealtimeEventId: snapshot.lastSeenRealtimeEventId ?? null,
    outbox: [...snapshot.outbox],
    retainedCompletedOrderIds: [...(snapshot.retainedCompletedOrderIds ?? [])],
  }
}

function createSpyStore(initialSnapshot: PwaTasksSnapshot | null = null): PwaTasksOfflineStore & {
  readSnapshot: ReturnType<typeof vi.fn>
  writeSnapshot: ReturnType<typeof vi.fn>
  canPersistOffline: ReturnType<typeof vi.fn>
} {
  let snapshot = cloneSnapshot(initialSnapshot)

  return {
    readSnapshot: vi.fn(async () => cloneSnapshot(snapshot)),
    writeSnapshot: vi.fn(async (_ownerKey: string, nextSnapshot: PwaTasksSnapshot) => {
      snapshot = cloneSnapshot(nextSnapshot)
    }),
    canPersistOffline: vi.fn(async () => true),
  }
}

function expectedOwnerKey(accountId: string, tenantAccountId: string | null = accountId) {
  return `Pracownik::${encodeURIComponent(accountId)}::${encodeURIComponent(tenantAccountId ?? accountId)}`
}

function createAuthValue(options?: {
  status?: AuthContextValue['status']
  sessionTrust?: AuthContextValue['sessionTrust']
  accountId?: string
  tenantAccountId?: string | null}): AuthContextValue {
  const status = options?.status ?? 'authenticated'
  const sessionTrust = options?.sessionTrust ?? (status === 'authenticated' ? 'verified' : 'none')
  const accountId = options?.accountId ?? 'worker-1'
  const tenantAccountId = options?.tenantAccountId ?? 'tenant-1'

  return {
    status,
    sessionTrust,
    session:
      status === 'authenticated'
        ? {
            accountId,
            accountKind: 'OrdersActor',
            role: 'Contractor',
            ordersRole: 'Pracownik',
            tenantAccountId,
            companyName: 'Acme',
          }
        : null,
    login: vi.fn(),
    logout: vi.fn(),
    retrySessionCheck: vi.fn(),
    handleConfirmedSessionLoss: vi.fn(),
  }
}

function RuntimeHarness() {
  const {
    isHydrated,
    hasOfflineSnapshot,
    tasks,
    details,
    syncState,
    lastSuccessfulSyncAt,
    canPersistOffline,
    refreshTasks,
    retainCompletedTaskDetail,
  } = usePwaTasksRuntime()

  return (
    <div>
      <div data-testid="runtime-hydrated">{String(isHydrated)}</div>
      <div data-testid="runtime-has-offline-snapshot">{String(hasOfflineSnapshot)}</div>
      <div data-testid="runtime-sync-state">{syncState}</div>
      <div data-testid="runtime-task-ids">{tasks.map((task) => task.orderId).join(',')}</div>
      <div data-testid="runtime-detail-ids">{Object.keys(details).sort().join(',')}</div>
      <div data-testid="runtime-last-sync">{lastSuccessfulSyncAt ?? ''}</div>
      <div data-testid="runtime-can-persist-offline">{String(canPersistOffline)}</div>
      <button type="button" onClick={() => void refreshTasks()}>refresh tasks</button>
      <button type="button" onClick={() => retainCompletedTaskDetail('order-1')}>retain order-1</button>
    </div>
  )
}

function RefreshIdentityHarness({ onIdentityChange }: { onIdentityChange: () => void }) {
  const { refreshTasks, syncState, tasks } = usePwaTasksRuntime()
  const previousRefreshTasksRef = useRef(refreshTasks)

  useEffect(() => {
    if (previousRefreshTasksRef.current === refreshTasks) {
      return
    }

    previousRefreshTasksRef.current = refreshTasks
    onIdentityChange()
  }, [onIdentityChange, refreshTasks])

  return (
    <div>
      <div data-testid="runtime-sync-state">{syncState}</div>
      <div data-testid="runtime-task-ids">{tasks.map((task) => task.orderId).join(',')}</div>
      <button type="button" onClick={() => void refreshTasks()}>refresh tasks</button>
    </div>
  )
}

function renderRuntime(store: PwaTasksOfflineStore, authValue = createAuthValue()) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <AuthContext.Provider value={authValue}>
        <PwaTasksRuntimeProvider store={store}>{children}</PwaTasksRuntimeProvider>
      </AuthContext.Provider>
    )
  }

  return render(<RuntimeHarness />, { wrapper: Wrapper })
}

function renderRuntimeNode(node: ReactNode, store: PwaTasksOfflineStore, authValue = createAuthValue()) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <AuthContext.Provider value={authValue}>
        <PwaTasksRuntimeProvider store={store}>{children}</PwaTasksRuntimeProvider>
      </AuthContext.Provider>
    )
  }

  return render(node, { wrapper: Wrapper })
}

async function flushMicrotasks() {
  await Promise.resolve()
  await Promise.resolve()
}

async function emitRealtimeEvent(event: OrdersRealtimeEvent) {
  await act(async () => {
    for (const subscriber of realtimeSubscribers) {
      subscriber(event)
    }
    await flushMicrotasks()
  })
}

describe('PwaTasksRuntimeProvider', () => {
  beforeEach(() => {
    listForemanTasksMock.mockReset()
    getForemanTaskDetailMock.mockReset()
    listOrdersRealtimeEventsMock.mockReset()
    listOrdersRealtimeEventsMock.mockResolvedValue([])
    realtimeSubscribers.clear()
    realtimeState.reconnectVersion = 0
    realtimeState.status = 'connected'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('does not let a stale refresh repopulate tasks after logout', async () => {
    const pendingList = createDeferred<ReturnType<typeof createTask>[]>()
    listForemanTasksMock.mockReturnValueOnce(pendingList.promise)
    getForemanTaskDetailMock.mockResolvedValue(createDetail('order-1'))
    const store = createSpyStore()

    const view = render(
      <AuthContext.Provider value={createAuthValue({ accountId: 'worker-1' })}>
        <PwaTasksRuntimeProvider store={store}>
          <RuntimeHarness />
        </PwaTasksRuntimeProvider>
      </AuthContext.Provider>,
    )

    await waitFor(() => expect(listForemanTasksMock).toHaveBeenCalledTimes(1))

    view.rerender(
      <AuthContext.Provider value={createAuthValue({ status: 'anonymous', sessionTrust: 'none' })}>
        <PwaTasksRuntimeProvider store={store}>
          <RuntimeHarness />
        </PwaTasksRuntimeProvider>
      </AuthContext.Provider>,
    )

    await waitFor(() => expect(screen.getByTestId('runtime-hydrated')).toHaveTextContent('false'))

    pendingList.resolve([createTask('order-1')])
    await flushMicrotasks()
    await flushMicrotasks()

    expect(screen.getByTestId('runtime-task-ids')).toBeEmptyDOMElement()
    expect(screen.getByTestId('runtime-detail-ids')).toBeEmptyDOMElement()
    expect(store.writeSnapshot).not.toHaveBeenCalled()
  })

  test('keeps list refresh successful when one current task detail fails to refresh', async () => {
    listForemanTasksMock.mockResolvedValue([createTask('order-1'), createTask('order-2')])
    getForemanTaskDetailMock
      .mockResolvedValueOnce(createDetail('order-1'))
      .mockRejectedValueOnce(new ApiError('Boom', 500, 'SERVER_ERROR'))

    const store = createSpyStore({
      tasks: [createTask('order-cached')],
      details: { 'order-cached': createDetail('order-cached') },
      lastSuccessfulSyncAt: '2026-04-10T08:00:00.000Z',
      outbox: [],
    })

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-task-ids')).toHaveTextContent('order-1,order-2'))
    expect(screen.getByTestId('runtime-detail-ids')).toHaveTextContent('order-1')
    expect(store.writeSnapshot).toHaveBeenCalledWith(expectedOwnerKey('worker-1', 'tenant-1'), expect.objectContaining({
      tasks: [createTask('order-1'), createTask('order-2')],
      details: { 'order-1': createDetail('order-1') },
    }))
  })

  test('retains a completed task detail across a refresh that removes it from active tasks', async () => {
    listForemanTasksMock
      .mockResolvedValueOnce([createTask('order-1')])
      .mockResolvedValueOnce([])
    getForemanTaskDetailMock.mockResolvedValueOnce(createDetail('order-1'))
    const store = createSpyStore()

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-task-ids')).toHaveTextContent('order-1'))
    await waitFor(() => expect(screen.getByTestId('runtime-detail-ids')).toHaveTextContent('order-1'))

    fireEvent.click(screen.getByRole('button', { name: 'retain order-1' }))

    await waitFor(() => expect(store.writeSnapshot).toHaveBeenLastCalledWith(
      expectedOwnerKey('worker-1', 'tenant-1'),
      expect.objectContaining({
        retainedCompletedOrderIds: ['order-1'],
      }),
    ))

    getForemanTaskDetailMock.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'refresh tasks' }))

    await waitFor(() => expect(screen.getByTestId('runtime-task-ids')).toBeEmptyDOMElement())
    expect(screen.getByTestId('runtime-detail-ids')).toHaveTextContent('order-1')
    expect(getForemanTaskDetailMock).not.toHaveBeenCalled()
    expect(store.writeSnapshot).toHaveBeenLastCalledWith(expectedOwnerKey('worker-1', 'tenant-1'), expect.objectContaining({
      tasks: [],
      details: { 'order-1': createDetail('order-1') },
      retainedCompletedOrderIds: ['order-1'],
    }))
  })

  test('keeps refreshTasks identity stable across task list refresh state updates', async () => {
    listForemanTasksMock.mockResolvedValue([createTask('order-1')])
    getForemanTaskDetailMock.mockResolvedValue(createDetail('order-1'))
    const store = createSpyStore()
    const identityChangeSpy = vi.fn()

    renderRuntimeNode(<RefreshIdentityHarness onIdentityChange={identityChangeSpy} />, store)

    await waitFor(() => expect(screen.getByTestId('runtime-task-ids')).toHaveTextContent('order-1'))
    expect(identityChangeSpy).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'refresh tasks' }))

    await waitFor(() => expect(listForemanTasksMock).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.getByTestId('runtime-sync-state')).toHaveTextContent('synced'))
    expect(identityChangeSpy).not.toHaveBeenCalled()
  })

  test('prunes a removed task detail when it was not retained', async () => {
    listForemanTasksMock
      .mockResolvedValueOnce([createTask('order-1')])
      .mockResolvedValueOnce([])
    getForemanTaskDetailMock.mockResolvedValueOnce(createDetail('order-1'))
    const store = createSpyStore()

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-task-ids')).toHaveTextContent('order-1'))
    await waitFor(() => expect(screen.getByTestId('runtime-detail-ids')).toHaveTextContent('order-1'))

    fireEvent.click(screen.getByRole('button', { name: 'refresh tasks' }))

    await waitFor(() => expect(screen.getByTestId('runtime-task-ids')).toBeEmptyDOMElement())
    await waitFor(() => expect(screen.getByTestId('runtime-detail-ids')).toBeEmptyDOMElement())
    expect(store.writeSnapshot).toHaveBeenLastCalledWith(expectedOwnerKey('worker-1', 'tenant-1'), expect.objectContaining({
      tasks: [],
      details: {},
      retainedCompletedOrderIds: [],
    }))
  })

  test('refreshes only the known task detail when an order realtime event targets the current snapshot', async () => {
    listForemanTasksMock.mockResolvedValue([createTask('order-1')])
    getForemanTaskDetailMock.mockResolvedValueOnce(createDetail('order-1'))
    const store = createSpyStore()

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-detail-ids')).toHaveTextContent('order-1'))
    listForemanTasksMock.mockClear()
    getForemanTaskDetailMock.mockClear()
    getForemanTaskDetailMock.mockResolvedValueOnce({
      ...createDetail('order-1'),
      partnerName: 'Partner po realtime',
    })

    await emitRealtimeEvent({
      eventId: 11,
      orderId: 'order-1',
      changeKind: 'workflow',
      workflowVersion: 2,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T12:00:00.000Z',
    })

    await waitFor(() => expect(getForemanTaskDetailMock).toHaveBeenCalledTimes(1))
    expect(listForemanTasksMock).not.toHaveBeenCalled()
    expect(store.writeSnapshot).toHaveBeenLastCalledWith(expectedOwnerKey('worker-1', 'tenant-1'), expect.objectContaining({
      details: {
        'order-1': expect.objectContaining({ partnerName: 'Partner po realtime' }),
      },
      lastSeenRealtimeEventId: 11,
    }))
  })

  test('refreshes the task list instead of a retained completed detail when realtime arrives after finalize', async () => {
    listForemanTasksMock
      .mockResolvedValueOnce([createTask('order-1')])
      .mockResolvedValueOnce([])
    getForemanTaskDetailMock.mockResolvedValueOnce(createDetail('order-1'))
    const store = createSpyStore()

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-detail-ids')).toHaveTextContent('order-1'))
    fireEvent.click(screen.getByRole('button', { name: 'retain order-1' }))
    await waitFor(() => expect(store.writeSnapshot).toHaveBeenLastCalledWith(
      expectedOwnerKey('worker-1', 'tenant-1'),
      expect.objectContaining({
        retainedCompletedOrderIds: ['order-1'],
      }),
    ))

    getForemanTaskDetailMock.mockClear()
    await emitRealtimeEvent({
      eventId: 13,
      orderId: 'order-1',
      changeKind: 'workflow',
      workflowVersion: 3,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T12:02:00.000Z',
    })

    await waitFor(() => expect(screen.getByTestId('runtime-task-ids')).toBeEmptyDOMElement())
    expect(screen.getByTestId('runtime-detail-ids')).toHaveTextContent('order-1')
    expect(listForemanTasksMock).toHaveBeenCalledTimes(2)
    expect(getForemanTaskDetailMock).not.toHaveBeenCalled()
    expect(store.writeSnapshot).toHaveBeenLastCalledWith(expectedOwnerKey('worker-1', 'tenant-1'), expect.objectContaining({
      tasks: [],
      details: { 'order-1': createDetail('order-1') },
      retainedCompletedOrderIds: ['order-1'],
      lastSeenRealtimeEventId: 13,
    }))
  })

  test('refreshes the task list and details when an order realtime event targets an unknown order', async () => {
    listForemanTasksMock.mockResolvedValueOnce([])
    getForemanTaskDetailMock.mockResolvedValue(createDetail('order-new'))
    const store = createSpyStore()

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-sync-state')).toHaveTextContent('synced'))
    listForemanTasksMock.mockResolvedValue([createTask('order-new')])

    await emitRealtimeEvent({
      eventId: 12,
      orderId: 'order-new',
      changeKind: 'workflow',
      workflowVersion: 1,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T12:01:00.000Z',
    })

    await waitFor(() => expect(screen.getByTestId('runtime-task-ids')).toHaveTextContent('order-new'))
    await waitFor(() => expect(screen.getByTestId('runtime-detail-ids')).toHaveTextContent('order-new'))
    expect(getForemanTaskDetailMock).toHaveBeenCalledWith('order-new', expect.any(AbortSignal))
    expect(store.writeSnapshot).toHaveBeenLastCalledWith(expectedOwnerKey('worker-1', 'tenant-1'), expect.objectContaining({
      tasks: [createTask('order-new')],
      details: { 'order-new': createDetail('order-new') },
      lastSeenRealtimeEventId: 12,
    }))
  })

  test('persists the queued event id after a realtime event arrives during a full refresh', async () => {
    const pendingList = createDeferred<ReturnType<typeof createTask>[]>()
    listForemanTasksMock.mockReturnValueOnce(pendingList.promise)
    getForemanTaskDetailMock.mockResolvedValue(createDetail('order-new'))
    const store = createSpyStore()

    renderRuntime(store)
    await waitFor(() => expect(listForemanTasksMock).toHaveBeenCalledTimes(1))

    listForemanTasksMock.mockResolvedValueOnce([createTask('order-new')])
    await emitRealtimeEvent({
      eventId: 31,
      orderId: 'order-new',
      changeKind: 'workflow',
      workflowVersion: 1,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T12:01:30.000Z',
    })
    pendingList.resolve([])

    await waitFor(() => expect(listForemanTasksMock).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.getByTestId('runtime-task-ids')).toHaveTextContent('order-new'))
    expect(store.writeSnapshot).toHaveBeenLastCalledWith(expectedOwnerKey('worker-1', 'tenant-1'), expect.objectContaining({
      tasks: [createTask('order-new')],
      lastSeenRealtimeEventId: 31,
    }))
  })

  test('replays missed order events from the catch-up endpoint after reconnect', async () => {
    listForemanTasksMock.mockResolvedValue([createTask('order-1')])
    getForemanTaskDetailMock.mockResolvedValue(createDetail('order-1'))
    listOrdersRealtimeEventsMock
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        eventId: 21,
        orderId: 'order-1',
        changeKind: 'workflow',
        workflowVersion: 3,
        workDocumentationFingerprint: null,
        occurredAtUtc: '2026-04-10T12:02:00.000Z',
      }])
    const store = createSpyStore({
      tasks: [createTask('order-1')],
      details: { 'order-1': createDetail('order-1') },
      lastSuccessfulSyncAt: '2026-04-10T08:00:00.000Z',
      lastSeenRealtimeEventId: 20,
      outbox: [],
    })

    const view = renderRuntime(store)
    await waitFor(() => expect(screen.getByTestId('runtime-sync-state')).toHaveTextContent('synced'))

    realtimeState.reconnectVersion = 1
    view.rerender(
      <AuthContext.Provider value={createAuthValue()}>
        <PwaTasksRuntimeProvider store={store}>
          <RuntimeHarness />
        </PwaTasksRuntimeProvider>
      </AuthContext.Provider>,
    )

    await waitFor(() => expect(listOrdersRealtimeEventsMock).toHaveBeenCalledWith(20, expect.any(AbortSignal)))
    await waitFor(() => expect(store.writeSnapshot).toHaveBeenCalledWith(expectedOwnerKey('worker-1', 'tenant-1'), expect.objectContaining({
      lastSeenRealtimeEventId: 21,
    })))
  })

  test('waits with catch-up until the realtime acct group is connected', async () => {
    realtimeState.status = 'connecting'
    listForemanTasksMock.mockResolvedValueOnce([])
    getForemanTaskDetailMock.mockResolvedValue(createDetail('order-new'))
    listOrdersRealtimeEventsMock.mockResolvedValueOnce([{
      eventId: 41,
      orderId: 'order-new',
      changeKind: 'workflow',
      workflowVersion: 1,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T12:03:00.000Z',
    }])
    const store = createSpyStore()

    const view = renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-sync-state')).toHaveTextContent('synced'))
    expect(listOrdersRealtimeEventsMock).not.toHaveBeenCalled()

    listForemanTasksMock.mockResolvedValue([createTask('order-new')])
    realtimeState.status = 'connected'
    realtimeState.reconnectVersion = 1
    view.rerender(<RuntimeHarness />)

    await waitFor(() => expect(listOrdersRealtimeEventsMock).toHaveBeenCalledWith(0, expect.any(AbortSignal)))
    await waitFor(() => expect(screen.getByTestId('runtime-task-ids')).toHaveTextContent('order-new'))
  })

  test('runs catch-up when realtime ends in error so the task list can recover without reload', async () => {
    realtimeState.status = 'error'
    listForemanTasksMock
      .mockResolvedValueOnce([])
      .mockResolvedValue([createTask('order-error')])
    getForemanTaskDetailMock.mockResolvedValue(createDetail('order-error'))
    listOrdersRealtimeEventsMock.mockResolvedValueOnce([{
      eventId: 51,
      orderId: 'order-error',
      changeKind: 'workflow',
      workflowVersion: 1,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T12:04:00.000Z',
    }])
    const store = createSpyStore()

    renderRuntime(store)

    await waitFor(() => expect(listOrdersRealtimeEventsMock).toHaveBeenCalledWith(0, expect.any(AbortSignal)))
    await waitFor(() => expect(screen.getByTestId('runtime-task-ids')).toHaveTextContent('order-error'))
  })

  test('uses tenant-aware snapshot keys for reads and writes when the same worker switches tenant', async () => {
    listForemanTasksMock.mockResolvedValue([createTask('order-1')])
    getForemanTaskDetailMock.mockResolvedValue(createDetail('order-1'))

    const store = createSpyStore()
    const tenantOneKey = expectedOwnerKey('worker-1', 'tenant-1')
    const tenantTwoKey = expectedOwnerKey('worker-1', 'tenant-2')

    const view = render(
      <AuthContext.Provider value={createAuthValue({ accountId: 'worker-1', tenantAccountId: 'tenant-1' })}>
        <PwaTasksRuntimeProvider store={store}>
          <RuntimeHarness />
        </PwaTasksRuntimeProvider>
      </AuthContext.Provider>,
    )

    await waitFor(() => expect(store.readSnapshot).toHaveBeenCalledWith(tenantOneKey))
    await waitFor(() => expect(store.writeSnapshot).toHaveBeenCalledWith(tenantOneKey, expect.any(Object)))

    view.rerender(
      <AuthContext.Provider value={createAuthValue({ accountId: 'worker-1', tenantAccountId: 'tenant-2' })}>
        <PwaTasksRuntimeProvider store={store}>
          <RuntimeHarness />
        </PwaTasksRuntimeProvider>
      </AuthContext.Provider>,
    )

    await waitFor(() => expect(store.readSnapshot).toHaveBeenCalledWith(tenantTwoKey))
    await waitFor(() => expect(store.writeSnapshot).toHaveBeenCalledWith(tenantTwoKey, expect.any(Object)))
  })

  test('hydrates only the offline snapshot for the active tenant', async () => {
    vi.stubGlobal('navigator', {
      ...navigator,
      onLine: false,
    })

    const tenantOneKey = expectedOwnerKey('worker-1', 'tenant-1')
    const tenantTwoKey = expectedOwnerKey('worker-1', 'tenant-2')
    const snapshots = new Map<string, PwaTasksSnapshot>([
      [tenantOneKey, {
        tasks: [createTask('order-1')],
        details: { 'order-1': createDetail('order-1') },
        lastSuccessfulSyncAt: '2026-04-10T08:00:00.000Z',
        outbox: [],
      }],
      [tenantTwoKey, {
        tasks: [createTask('order-2')],
        details: { 'order-2': createDetail('order-2') },
        lastSuccessfulSyncAt: '2026-04-10T09:00:00.000Z',
        outbox: [],
      }],
    ])

    const store: PwaTasksOfflineStore = {
      canPersistOffline: vi.fn(async () => true),
      readSnapshot: vi.fn(async (ownerKey: string) => cloneSnapshot(snapshots.get(ownerKey) ?? null)),
      writeSnapshot: vi.fn(async () => undefined),
    }

    renderRuntime(store, createAuthValue({ accountId: 'worker-1', tenantAccountId: 'tenant-2' }))

    await waitFor(() => expect(screen.getByTestId('runtime-hydrated')).toHaveTextContent('true'))
    expect(screen.getByTestId('runtime-task-ids')).toHaveTextContent('order-2')
    expect(screen.getByTestId('runtime-detail-ids')).toHaveTextContent('order-2')
    expect(screen.getByTestId('runtime-task-ids')).not.toHaveTextContent('order-1')
    expect(store.readSnapshot).toHaveBeenCalledWith(tenantTwoKey)
    expect(listForemanTasksMock).not.toHaveBeenCalled()
  })

  test('finishes hydration even when the offline store bootstrap fails', async () => {
    vi.stubGlobal('navigator', {
      ...navigator,
      onLine: true,
    })

    const pendingList = createDeferred<ReturnType<typeof createTask>[]>()
    listForemanTasksMock.mockReturnValueOnce(pendingList.promise)

    const store: PwaTasksOfflineStore = {
      readSnapshot: vi.fn(async () => {
        throw new Error('IndexedDB blocked')
      }),
      writeSnapshot: vi.fn(async () => undefined),
      canPersistOffline: vi.fn(async () => false),
    }

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-hydrated')).toHaveTextContent('true'))
    expect(screen.getByTestId('runtime-sync-state')).toHaveTextContent('preparing')
    expect(screen.getByTestId('runtime-can-persist-offline')).toHaveTextContent('false')

    pendingList.resolve([])
  })
})
