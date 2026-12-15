import type { ReactNode } from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { ApiError } from '../../shared/api/apiClient'
import { AuthContext, type AuthContextValue } from '../auth/AuthContext'
import type { OrdersRealtimeEvent } from '../tasks/ordersRealtime'
import { WarehousemanTasksRuntimeProvider, useWarehousemanTasksRuntime } from './WarehousemanTasksRuntimeContext'
import type { WarehousemanTasksOfflineStore, WarehousemanTasksSnapshot } from './warehousemanTasksOfflineStore'
import type { WarehousemanObjectDetail, WarehousemanTaskDetails, WarehousemanTaskListItem } from './warehousemanTaskTypes'

const {
  listWarehousemanTasksMock,
  getWarehousemanTaskDetailsMock,
  getWarehousemanObjectDetailMock,
  listOrdersRealtimeEventsMock,
  realtimeSubscribers,
  realtimeState,
} = vi.hoisted(() => ({
  listWarehousemanTasksMock: vi.fn(),
  getWarehousemanTaskDetailsMock: vi.fn(),
  getWarehousemanObjectDetailMock: vi.fn(),
  listOrdersRealtimeEventsMock: vi.fn(),
  realtimeSubscribers: new Set<(event: OrdersRealtimeEvent) => void>(),
  realtimeState: {
    reconnectVersion: 0,
    status: 'connected',
  },
}))

vi.mock('./warehousemanTasksApi', () => ({
  listWarehousemanTasks: (...args: unknown[]) => listWarehousemanTasksMock(...args),
  getWarehousemanTaskDetails: (...args: unknown[]) => getWarehousemanTaskDetailsMock(...args),
  getWarehousemanObjectDetail: (...args: unknown[]) => getWarehousemanObjectDetailMock(...args),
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

function createTask(orderId: string, completedObjects = 0, totalObjects = 1): WarehousemanTaskListItem {
  return {
    orderId,
    orderNumber: `ZL/${orderId}`,
    executionDate: '2026-04-12',
    location: `Warszawa ${orderId}`,
    warehousemanTask: {
      status: 'open',
      canComplete: false,
      completedAt: null,
      completedObjects,
      totalObjects,
    },
  }
}

function createDetail(orderId: string, objectNames: string[]): WarehousemanTaskDetails {
  return {
    ...createTask(orderId, 0, objectNames.length),
    objects: objectNames.map((name, index) => ({
      objectId: `object-${index + 1}`,
      name,
      tag: `OBJ-${index + 1}`,
      status: 'active',
      receiptSeriesStatus: 'empty',
    })),
  }
}

function createNotRequiredDetail(orderId: string): WarehousemanTaskDetails {
  return {
    ...createTask(orderId, 0, 0),
    warehousemanTask: {
      status: 'not_required',
      canComplete: false,
      completedAt: null,
      completedObjects: 0,
      totalObjects: 0,
    },
    objects: [],
  }
}

function createObjectDetail(photoShotKeys: string[], gateStatus: 'blocked' | 'ready' = 'blocked'): WarehousemanObjectDetail {
  return {
    orderId: 'order-1',
    objectId: 'object-1',
    name: 'Agregat 1',
    tag: 'OBJ-1',
    status: 'active',
    warehousemanTask: createTask('order-1').warehousemanTask,
    foremanDemolitionPhotos: photoShotKeys.map((shotKey, index) => ({
      mediaId: `media-${index + 1}`,
      previewUrl: `/api/orders-v2/orders/order-1/foreman-media/media-${index + 1}/preview`,
      shotKey,
      completedAt: '2026-04-10T12:00:00.000Z',
    })),
    warehouseReceiptGate: {
      status: gateStatus,
      blockers: gateStatus === 'ready' ? [] : ['foreman_required_photos', 'k3_approval'],
      foremanRequiredPhotos: {
        completed: photoShotKeys.length,
        total: 4,
        missingShotKeys: ['front', 'left', 'right', 'back'].filter((shotKey) => !photoShotKeys.includes(shotKey)),
      },
      k3Approval: {
        status: gateStatus === 'ready' ? 'confirmed' : 'not_submitted',
        confirmedAt: gateStatus === 'ready' ? '2026-04-10T12:30:00.000Z' : null,
        approvedByRole: gateStatus === 'ready' ? 'Partner' : null,
      },
    },
    warehouseReceiptSeries: {
      status: 'empty',
      completedSlots: 0,
      totalSlots: 5,
    },
    warehouseReceiptSlots: ['front', 'left', 'right', 'back', 'nameplate'].map((slotKey) => ({
      slotKey,
      mediaId: null,
      previewUrl: null,
      status: 'empty',
      completedAt: null,
    })),
  }
}

function cloneSnapshot(snapshot: WarehousemanTasksSnapshot | null): WarehousemanTasksSnapshot | null {
  if (!snapshot) {
    return null
  }

  return {
    tasks: [...snapshot.tasks],
    detailsByOrderId: { ...(snapshot.detailsByOrderId ?? {}) },
    objectDetailsByKey: { ...(snapshot.objectDetailsByKey ?? {}) },
    lastSuccessfulSyncAt: snapshot.lastSuccessfulSyncAt,
    lastSeenRealtimeEventId: snapshot.lastSeenRealtimeEventId ?? null,
  }
}

function createSpyStore(initialSnapshot: WarehousemanTasksSnapshot | null = null): WarehousemanTasksOfflineStore & {
  readSnapshot: ReturnType<typeof vi.fn>
  writeSnapshot: ReturnType<typeof vi.fn>
  canPersistOffline: ReturnType<typeof vi.fn>
} {
  let snapshot = cloneSnapshot(initialSnapshot)

  return {
    readSnapshot: vi.fn(async () => cloneSnapshot(snapshot)),
    writeSnapshot: vi.fn(async (_ownerKey: string, nextSnapshot: WarehousemanTasksSnapshot) => {
      snapshot = cloneSnapshot(nextSnapshot)
    }),
    canPersistOffline: vi.fn(async () => true),
  }
}

function createAuthValue(): AuthContextValue {
  return {
    status: 'authenticated',
    sessionTrust: 'verified',
    session: {      accountId: 'warehouseman-1',
      accountKind: 'OrdersActor',
      role: 'Client',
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

function RuntimeHarness() {
  const {
    tasks,
    detailsByOrderId,
    objectDetailsByKey,
    taskDetailStatusByOrderId,
    objectDetailStatusByKey,
    refreshTaskDetails,
    refreshObjectDetail,
    syncState,
  } = useWarehousemanTasksRuntime()

  return (
    <div>
      <div data-testid="runtime-sync-state">{syncState}</div>
      <div data-testid="runtime-task-ids">{tasks.map((task) => task.orderId).join(',')}</div>
      <div data-testid="runtime-object-names">
        {detailsByOrderId['order-1']?.objects.map((object) => object.name).join(',') ?? ''}
      </div>
      <div data-testid="runtime-object-photo-count">
        {objectDetailsByKey['order-1::object-1']?.foremanDemolitionPhotos.length ?? 0}
      </div>
      <div data-testid="runtime-object-gate">
        {objectDetailsByKey['order-1::object-1']?.warehouseReceiptGate.status ?? ''}
      </div>
      <div data-testid="runtime-task-detail-status">
        {taskDetailStatusByOrderId['order-1'] ?? ''}
      </div>
      <div data-testid="runtime-task-detail-task-status">
        {detailsByOrderId['order-1']?.warehousemanTask.status ?? ''}
      </div>
      <div data-testid="runtime-object-detail-status">
        {objectDetailStatusByKey['order-1::object-1'] ?? ''}
      </div>
      <button type="button" onClick={() => void refreshTaskDetails('order-1')}>load detail</button>
      <button type="button" onClick={() => void refreshObjectDetail('order-1', 'object-1')}>load object</button>
    </div>
  )
}

function renderRuntime(store: WarehousemanTasksOfflineStore) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <AuthContext.Provider value={createAuthValue()}>
        <WarehousemanTasksRuntimeProvider store={store}>{children}</WarehousemanTasksRuntimeProvider>
      </AuthContext.Provider>
    )
  }

  return render(<RuntimeHarness />, { wrapper: Wrapper })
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

describe('WarehousemanTasksRuntimeProvider', () => {
  beforeEach(() => {
    listWarehousemanTasksMock.mockReset()
    getWarehousemanTaskDetailsMock.mockReset()
    getWarehousemanObjectDetailMock.mockReset()
    listOrdersRealtimeEventsMock.mockReset()
    listOrdersRealtimeEventsMock.mockResolvedValue([])
    realtimeSubscribers.clear()
    realtimeState.reconnectVersion = 0
    realtimeState.status = 'connected'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('refetches the opened task detail after an order realtime event and shows newly added objects without reload', async () => {
    listWarehousemanTasksMock
      .mockResolvedValueOnce([createTask('order-1', 0, 1)])
      .mockResolvedValueOnce([createTask('order-1', 0, 2)])
    getWarehousemanTaskDetailsMock
      .mockResolvedValueOnce(createDetail('order-1', ['Agregat 1']))
      .mockResolvedValueOnce(createDetail('order-1', ['Agregat 1', 'Regał 2']))
    const store = createSpyStore()

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-task-ids')).toHaveTextContent('order-1'))
    await act(async () => {
      screen.getByRole('button', { name: 'load detail' }).click()
      await flushMicrotasks()
    })
    await waitFor(() => expect(screen.getByTestId('runtime-object-names')).toHaveTextContent('Agregat 1'))

    await emitRealtimeEvent({
      eventId: 51,
      orderId: 'order-1',
      changeKind: 'workflow',
      workflowVersion: 2,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T12:00:00.000Z',
    })

    await waitFor(() => expect(screen.getByTestId('runtime-object-names')).toHaveTextContent('Agregat 1,Regał 2'))
    expect(listWarehousemanTasksMock).toHaveBeenCalledTimes(2)
    expect(getWarehousemanTaskDetailsMock).toHaveBeenCalledTimes(2)
    expect(store.writeSnapshot).toHaveBeenLastCalledWith(
      'Magazynier::warehouseman-1::tenant-1',
      expect.objectContaining({
        lastSeenRealtimeEventId: 51,
      }),
    )
  })

  test('runs catch-up while realtime is in error and refreshes opened task details', async () => {
    realtimeState.status = 'connecting'
    listWarehousemanTasksMock
      .mockResolvedValueOnce([createTask('order-1', 0, 1)])
      .mockResolvedValueOnce([createTask('order-1', 0, 2)])
    getWarehousemanTaskDetailsMock
      .mockResolvedValueOnce(createDetail('order-1', ['Agregat 1']))
      .mockResolvedValueOnce(createDetail('order-1', ['Agregat 1', 'Regał 2']))
    listOrdersRealtimeEventsMock.mockResolvedValueOnce([{
      eventId: 71,
      orderId: 'order-1',
      changeKind: 'workflow',
      workflowVersion: 7,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-12T09:10:00.000Z',
    }])
    const store = createSpyStore()

    const view = renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-task-ids')).toHaveTextContent('order-1'))
    await act(async () => {
      screen.getByRole('button', { name: 'load detail' }).click()
      await flushMicrotasks()
    })
    await waitFor(() => expect(screen.getByTestId('runtime-object-names')).toHaveTextContent('Agregat 1'))

    realtimeState.status = 'error'
    realtimeState.reconnectVersion = 1
    view.rerender(<RuntimeHarness />)

    await waitFor(() => expect(listOrdersRealtimeEventsMock).toHaveBeenCalledWith(0, expect.any(AbortSignal)))
    await waitFor(() => expect(screen.getByTestId('runtime-object-names')).toHaveTextContent('Agregat 1,Regał 2'))
    expect(listWarehousemanTasksMock).toHaveBeenCalledTimes(2)
    expect(getWarehousemanTaskDetailsMock).toHaveBeenCalledTimes(2)
    expect(store.writeSnapshot).toHaveBeenLastCalledWith(
      'Magazynier::warehouseman-1::tenant-1',
      expect.objectContaining({
        lastSeenRealtimeEventId: 71,
      }),
    )
  })

  test('keeps backend-visible closed tasks and prunes opened details when the refreshed list removes a cancelled task', async () => {
    listWarehousemanTasksMock
      .mockResolvedValueOnce([createTask('order-1', 0, 1)])
      .mockResolvedValueOnce([])
    getWarehousemanTaskDetailsMock.mockResolvedValueOnce(createDetail('order-1', ['Agregat 1']))
    getWarehousemanObjectDetailMock.mockResolvedValueOnce(createObjectDetail([], 'blocked'))
    const store = createSpyStore()

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-task-ids')).toHaveTextContent('order-1'))
    await act(async () => {
      screen.getByRole('button', { name: 'load detail' }).click()
      await flushMicrotasks()
    })
    await waitFor(() => expect(screen.getByTestId('runtime-object-names')).toHaveTextContent('Agregat 1'))
    await act(async () => {
      screen.getByRole('button', { name: 'load object' }).click()
      await flushMicrotasks()
    })
    await waitFor(() => expect(screen.getByTestId('runtime-object-gate')).toHaveTextContent('blocked'))

    await emitRealtimeEvent({
      eventId: 61,
      orderId: 'order-1',
      changeKind: 'workflow',
      workflowVersion: 4,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T13:00:00.000Z',
    })

    await waitFor(() => expect(screen.getByTestId('runtime-task-ids')).toHaveTextContent(''))
    expect(screen.getByTestId('runtime-object-names')).toBeEmptyDOMElement()
    expect(screen.getByTestId('runtime-object-gate')).toBeEmptyDOMElement()
    expect(getWarehousemanTaskDetailsMock).toHaveBeenCalledTimes(1)
    expect(getWarehousemanObjectDetailMock).toHaveBeenCalledTimes(1)
    expect(store.writeSnapshot).toHaveBeenLastCalledWith(
      'Magazynier::warehouseman-1::tenant-1',
      expect.objectContaining({
        tasks: [],
        detailsByOrderId: {},
        objectDetailsByKey: {},
        lastSeenRealtimeEventId: 61,
      }),
    )
  })

  test('keeps a not-required direct task detail even when the active list omits it', async () => {
    listWarehousemanTasksMock
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
    getWarehousemanTaskDetailsMock.mockResolvedValueOnce(createNotRequiredDetail('order-1'))
    const store = createSpyStore()

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-sync-state')).toHaveTextContent('synced'))
    expect(screen.getByTestId('runtime-task-ids')).toBeEmptyDOMElement()

    await act(async () => {
      screen.getByRole('button', { name: 'load detail' }).click()
      await flushMicrotasks()
    })

    await waitFor(() => expect(screen.getByTestId('runtime-task-detail-task-status')).toHaveTextContent('not_required'))
    expect(screen.getByTestId('runtime-object-names')).toBeEmptyDOMElement()

    await emitRealtimeEvent({
      eventId: 63,
      orderId: 'order-1',
      changeKind: 'workflow',
      workflowVersion: 6,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T13:10:00.000Z',
    })

    await waitFor(() => expect(screen.getByTestId('runtime-task-detail-task-status')).toHaveTextContent('not_required'))
    expect(store.writeSnapshot).toHaveBeenLastCalledWith(
      'Magazynier::warehouseman-1::tenant-1',
      expect.objectContaining({
        tasks: [],
        detailsByOrderId: {
          'order-1': expect.objectContaining({
            warehousemanTask: expect.objectContaining({ status: 'not_required' }),
          }),
        },
        lastSeenRealtimeEventId: 63,
      }),
    )
  })

  test('refetches the opened object detail after an order realtime event and shows foreman photos live', async () => {
    listWarehousemanTasksMock
      .mockResolvedValueOnce([createTask('order-1', 0, 1)])
      .mockResolvedValueOnce([createTask('order-1', 0, 1)])
    getWarehousemanObjectDetailMock
      .mockResolvedValueOnce(createObjectDetail([]))
      .mockResolvedValueOnce(createObjectDetail(['front', 'left', 'right', 'back'], 'ready'))
    const store = createSpyStore()

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-task-ids')).toHaveTextContent('order-1'))
    await act(async () => {
      screen.getByRole('button', { name: 'load object' }).click()
      await flushMicrotasks()
    })
    await waitFor(() => expect(screen.getByTestId('runtime-object-photo-count')).toHaveTextContent('0'))
    expect(screen.getByTestId('runtime-object-gate')).toHaveTextContent('blocked')

    await emitRealtimeEvent({
      eventId: 52,
      orderId: 'order-1',
      changeKind: 'workflow',
      workflowVersion: 3,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T12:00:00.000Z',
    })

    await waitFor(() => expect(screen.getByTestId('runtime-object-photo-count')).toHaveTextContent('4'))
    expect(screen.getByTestId('runtime-object-gate')).toHaveTextContent('ready')
    expect(getWarehousemanObjectDetailMock).toHaveBeenCalledTimes(2)
    expect(store.writeSnapshot).toHaveBeenLastCalledWith(
      'Magazynier::warehouseman-1::tenant-1',
      expect.objectContaining({
        lastSeenRealtimeEventId: 52,
        objectDetailsByKey: expect.objectContaining({
          'order-1::object-1': expect.objectContaining({
            warehouseReceiptGate: expect.objectContaining({ status: 'ready' }),
          }),
        }),
      }),
    )
  })

  test('clears opened task and object details when realtime refresh confirms they are not found', async () => {
    listWarehousemanTasksMock
      .mockResolvedValueOnce([createTask('order-1', 0, 1)])
      .mockResolvedValueOnce([createTask('order-1', 0, 1)])
    getWarehousemanTaskDetailsMock
      .mockResolvedValueOnce(createDetail('order-1', ['Agregat 1']))
      .mockRejectedValueOnce(new ApiError('Not found', 404))
    getWarehousemanObjectDetailMock
      .mockResolvedValueOnce(createObjectDetail([], 'blocked'))
      .mockRejectedValueOnce(new ApiError('Not found', 404))
    const store = createSpyStore()

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-task-ids')).toHaveTextContent('order-1'))
    await act(async () => {
      screen.getByRole('button', { name: 'load detail' }).click()
      await flushMicrotasks()
    })
    await waitFor(() => expect(screen.getByTestId('runtime-object-names')).toHaveTextContent('Agregat 1'))

    await act(async () => {
      screen.getByRole('button', { name: 'load object' }).click()
      await flushMicrotasks()
    })
    await waitFor(() => expect(screen.getByTestId('runtime-object-gate')).toHaveTextContent('blocked'))

    await emitRealtimeEvent({
      eventId: 62,
      orderId: 'order-1',
      changeKind: 'workflow',
      workflowVersion: 5,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T13:05:00.000Z',
    })

    await waitFor(() => expect(screen.getByTestId('runtime-object-names')).toBeEmptyDOMElement())
    expect(screen.getByTestId('runtime-object-gate')).toBeEmptyDOMElement()
    expect(screen.getByTestId('runtime-sync-state')).toHaveTextContent('synced')
    expect(getWarehousemanTaskDetailsMock).toHaveBeenCalledTimes(2)
    expect(getWarehousemanObjectDetailMock).toHaveBeenCalledTimes(2)
    expect(store.writeSnapshot).toHaveBeenLastCalledWith(
      'Magazynier::warehouseman-1::tenant-1',
      expect.objectContaining({
        tasks: [expect.objectContaining({ orderId: 'order-1' })],
        detailsByOrderId: {},
        objectDetailsByKey: {},
        lastSeenRealtimeEventId: 62,
      }),
    )
  })

  test('keeps fetched task and object details visible even when offline snapshot write fails', async () => {
    listWarehousemanTasksMock.mockResolvedValueOnce([createTask('order-1', 0, 1)])
    getWarehousemanTaskDetailsMock.mockResolvedValueOnce(createDetail('order-1', ['Agregat 1']))
    getWarehousemanObjectDetailMock.mockResolvedValueOnce(createObjectDetail([], 'blocked'))
    const store = createSpyStore()
    store.writeSnapshot
      .mockResolvedValueOnce(undefined)
      .mockRejectedValue(new Error('IndexedDB write failed'))

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-task-ids')).toHaveTextContent('order-1'))

    await act(async () => {
      screen.getByRole('button', { name: 'load detail' }).click()
      await flushMicrotasks()
    })

    await waitFor(() => expect(screen.getByTestId('runtime-object-names')).toHaveTextContent('Agregat 1'))
    expect(screen.getByTestId('runtime-task-detail-status')).toHaveTextContent('loaded')

    await act(async () => {
      screen.getByRole('button', { name: 'load object' }).click()
      await flushMicrotasks()
    })

    await waitFor(() => expect(screen.getByTestId('runtime-object-gate')).toHaveTextContent('blocked'))
    expect(screen.getByTestId('runtime-object-detail-status')).toHaveTextContent('loaded')
    expect(screen.getByTestId('runtime-sync-state')).toHaveTextContent('synced')
  })

  test('clears stale cached details only when the API confirms they are not found', async () => {
    listWarehousemanTasksMock.mockResolvedValueOnce([createTask('order-1', 0, 1)])
    getWarehousemanTaskDetailsMock
      .mockResolvedValueOnce(createDetail('order-1', ['Agregat 1']))
      .mockRejectedValueOnce(new ApiError('Not found', 404))
    getWarehousemanObjectDetailMock
      .mockResolvedValueOnce(createObjectDetail([], 'blocked'))
      .mockRejectedValueOnce(new ApiError('Not found', 404))
    const store = createSpyStore()

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-task-ids')).toHaveTextContent('order-1'))

    await act(async () => {
      screen.getByRole('button', { name: 'load detail' }).click()
      await flushMicrotasks()
    })
    await waitFor(() => expect(screen.getByTestId('runtime-object-names')).toHaveTextContent('Agregat 1'))

    await act(async () => {
      screen.getByRole('button', { name: 'load object' }).click()
      await flushMicrotasks()
    })
    await waitFor(() => expect(screen.getByTestId('runtime-object-gate')).toHaveTextContent('blocked'))

    await act(async () => {
      screen.getByRole('button', { name: 'load detail' }).click()
      await flushMicrotasks()
    })
    await waitFor(() => expect(screen.getByTestId('runtime-object-names')).toHaveTextContent(''))
    expect(screen.getByTestId('runtime-task-detail-status')).toHaveTextContent('not_found')

    await act(async () => {
      screen.getByRole('button', { name: 'load object' }).click()
      await flushMicrotasks()
    })
    await waitFor(() => expect(screen.getByTestId('runtime-object-gate')).toHaveTextContent(''))
    expect(screen.getByTestId('runtime-object-detail-status')).toHaveTextContent('not_found')
  })
})
