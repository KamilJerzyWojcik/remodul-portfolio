import type { ReactNode } from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../auth/AuthContext'
import type { OrdersRealtimeEvent } from '../tasks/ordersRealtime'
import { PartnerTasksRuntimeProvider, usePartnerTasksRuntime } from './PartnerTasksRuntimeContext'
import type { PartnerTasksOfflineStore, PartnerTasksSnapshot } from './partnerTasksOfflineStore'
import type {
  PartnerModernizationProtocol,
  PartnerTaskBuckets,
  PartnerTaskDetails,
  PartnerTaskListItem,
} from './partnerTaskTypes'

const {
  listPartnerTasksMock,
  getPartnerTaskDetailsMock,
  decidePartnerBeforeReviewMock,
  decidePartnerAfterReviewMock,
  uploadPartnerSignedModernizationProtocolMock,
  listOrdersRealtimeEventsMock,
  realtimeSubscribers,
  realtimeState,
} = vi.hoisted(() => ({
  listPartnerTasksMock: vi.fn(),
  getPartnerTaskDetailsMock: vi.fn(),
  decidePartnerBeforeReviewMock: vi.fn(),
  decidePartnerAfterReviewMock: vi.fn(),
  uploadPartnerSignedModernizationProtocolMock: vi.fn(),
  listOrdersRealtimeEventsMock: vi.fn(),
  realtimeSubscribers: new Set<(event: OrdersRealtimeEvent) => void>(),
  realtimeState: {
    reconnectVersion: 0,
    status: 'connected',
  },
}))

vi.mock('./partnerTasksApi', () => ({
  listPartnerTasks: (...args: unknown[]) => listPartnerTasksMock(...args),
  getPartnerTaskDetails: (...args: unknown[]) => getPartnerTaskDetailsMock(...args),
  decidePartnerBeforeReview: (...args: unknown[]) => decidePartnerBeforeReviewMock(...args),
  decidePartnerAfterReview: (...args: unknown[]) => decidePartnerAfterReviewMock(...args),
  uploadPartnerSignedModernizationProtocol: (...args: unknown[]) => uploadPartnerSignedModernizationProtocolMock(...args),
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

function createTask(orderId: string, overrides: Partial<PartnerTaskListItem> = {}): PartnerTaskListItem {
  return {
    orderId,
    orderNumber: `ZL/${orderId}`,
    address: `Warszawa ${orderId}`,
    listStatus: 'active',
    completedAt: null,
    ...overrides,
  }
}

function createTaskBuckets(
  active: PartnerTaskListItem[] = [],
  completed: PartnerTaskListItem[] = [],
): PartnerTaskBuckets {
  return {
    active,
    completed,
  }
}

function createModernizationProtocol(
  overrides: Partial<PartnerModernizationProtocol> = {},
): PartnerModernizationProtocol {
  return {
    state: 'not-generated',
    canUploadSigned: false,
    canDownloadGenerated: false,
    generatedAtUtc: null,
    signedFileName: null,
    signedPackageKind: null,
    signedFilesCount: 0,
    signedSubmittedAtUtc: null,
    approvedAtUtc: null,
    lastUpdatedAtUtc: null,
    coordinatorComment: null,
    revisionRequestedAtUtc: null,
    ...overrides,
  }
}

function createPartnerDetails(overrides: Partial<PartnerTaskDetails> = {}): PartnerTaskDetails {
  return {
    orderId: 'order-1',
    orderNumber: 'ZL/ORDER-1',
    executionDate: '2026-04-10',
    location: 'Warszawa',
    businessStatus: 'WRealizacji',
    foremanWorkflowStatus: 'W_REALIZACJI',
    foremanContact: null,
    beforePartnerConfirmation: {
      status: 'confirmed',
      sentAt: '2026-04-10T10:00:00.000Z',
      confirmedAt: '2026-04-10T10:15:00.000Z',
      approvedByRole: 'Partner',
      note: null,
    },
    afterPartnerConfirmation: {
      status: 'confirmed',
      sentAt: '2026-04-10T12:00:00.000Z',
      confirmedAt: '2026-04-10T12:15:00.000Z',
      approvedByRole: 'Partner',
      note: null,
    },
    workDocumentation: null,
    modernizationProtocol: createModernizationProtocol(),
    beforePhotos: [],
    afterPhotos: [],
    beforeAttempts: [],
    afterAttempts: [],
    availableActions: [],
    ...overrides,
  }
}

function cloneSnapshot(snapshot: PartnerTasksSnapshot | null): PartnerTasksSnapshot | null {
  if (!snapshot) {
    return null
  }

  return {
    taskBuckets: {
      active: [...snapshot.taskBuckets.active],
      completed: [...snapshot.taskBuckets.completed],
    },
    detailsByOrderId: { ...(snapshot.detailsByOrderId ?? {}) },
    lastSuccessfulSyncAt: snapshot.lastSuccessfulSyncAt,
    lastSeenRealtimeEventId: snapshot.lastSeenRealtimeEventId ?? null,
  }
}

function createSpyStore(initialSnapshot: PartnerTasksSnapshot | null = null): PartnerTasksOfflineStore & {
  readSnapshot: ReturnType<typeof vi.fn>
  writeSnapshot: ReturnType<typeof vi.fn>
  canPersistOffline: ReturnType<typeof vi.fn>
} {
  let snapshot = cloneSnapshot(initialSnapshot)

  return {
    readSnapshot: vi.fn(async () => cloneSnapshot(snapshot)),
    writeSnapshot: vi.fn(async (_ownerKey: string, nextSnapshot: PartnerTasksSnapshot) => {
      snapshot = cloneSnapshot(nextSnapshot)
    }),
    canPersistOffline: vi.fn(async () => true),
  }
}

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

function RuntimeHarness() {
  const {
    isHydrated,
    hasOfflineSnapshot,
    taskBuckets,
    detailsByOrderId,
    syncState,
    lastSuccessfulSyncAt,
    refreshTaskDetails,
    decidePartnerReview,
    uploadSignedModernizationProtocol,
  } = usePartnerTasksRuntime()

  return (
    <div>
      <div data-testid="runtime-hydrated">{String(isHydrated)}</div>
      <div data-testid="runtime-has-offline-snapshot">{String(hasOfflineSnapshot)}</div>
      <div data-testid="runtime-sync-state">{syncState}</div>
      <div data-testid="runtime-active-task-ids">{taskBuckets.active.map((task) => task.orderId).join(',')}</div>
      <div data-testid="runtime-completed-task-ids">{taskBuckets.completed.map((task) => task.orderId).join(',')}</div>
      <div data-testid="runtime-detail-order">{detailsByOrderId['order-1']?.orderNumber ?? ''}</div>
      <div data-testid="runtime-protocol-state">{detailsByOrderId['order-1']?.modernizationProtocol?.state ?? ''}</div>
      <div data-testid="runtime-protocol-can-upload">{String(detailsByOrderId['order-1']?.modernizationProtocol?.canUploadSigned ?? '')}</div>
      <div data-testid="runtime-work-documentation-approval">{detailsByOrderId['order-1']?.workDocumentation?.approvalStatus ?? ''}</div>
      <div data-testid="runtime-last-sync">{lastSuccessfulSyncAt ?? ''}</div>
      <button type="button" onClick={() => void refreshTaskDetails('order-1')}>load detail</button>
      <button
        type="button"
        onClick={() => void decidePartnerReview('order-1', 'before', {
          decision: 'approved',
          note: undefined,
        })}
      >
        approve before review
      </button>
      <button
        type="button"
        onClick={() => void uploadSignedModernizationProtocol('order-1', [
          new File(['%PDF-1.7'], 'podpisany-protokol.pdf', { type: 'application/pdf' }),
        ])}
      >
        upload signed protocol
      </button>
    </div>
  )
}

function renderRuntime(store: PartnerTasksOfflineStore, authValue = createAuthValue()) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <AuthContext.Provider value={authValue}>
        <PartnerTasksRuntimeProvider store={store}>{children}</PartnerTasksRuntimeProvider>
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

function createDeferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((nextResolve) => {
    resolve = nextResolve
  })

  return { promise, resolve }
}

describe('PartnerTasksRuntimeProvider', () => {
  beforeEach(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    listPartnerTasksMock.mockReset()
    getPartnerTaskDetailsMock.mockReset()
    decidePartnerBeforeReviewMock.mockReset()
    decidePartnerAfterReviewMock.mockReset()
    uploadPartnerSignedModernizationProtocolMock.mockReset()
    listOrdersRealtimeEventsMock.mockReset()
    listOrdersRealtimeEventsMock.mockResolvedValue([])
    realtimeSubscribers.clear()
    realtimeState.reconnectVersion = 0
    realtimeState.status = 'connected'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('bootstraps partner tasks under a role-scoped snapshot key', async () => {
    listPartnerTasksMock.mockResolvedValue(createTaskBuckets([createTask('order-1')]))
    const store = createSpyStore()

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-active-task-ids')).toHaveTextContent('order-1'))

    expect(store.readSnapshot).toHaveBeenCalledWith('Partner::partner-1::tenant-1')
    expect(store.writeSnapshot).toHaveBeenCalledWith(
      'Partner::partner-1::tenant-1',
      expect.objectContaining({
        taskBuckets: createTaskBuckets([createTask('order-1')]),
      }),
    )
    expect(screen.getByTestId('runtime-sync-state')).toHaveTextContent('synced')
    expect(screen.getByTestId('runtime-has-offline-snapshot')).toHaveTextContent('true')
  })

  test('hydrates legacy offline snapshots as active task buckets', async () => {
    const legacySnapshot = {
      tasks: [createTask('order-legacy')],
      detailsByOrderId: {},
      lastSuccessfulSyncAt: '2026-04-10T12:00:00.000Z',
      lastSeenRealtimeEventId: null,
    }
    const store: PartnerTasksOfflineStore & {
      readSnapshot: ReturnType<typeof vi.fn>
      writeSnapshot: ReturnType<typeof vi.fn>
      canPersistOffline: ReturnType<typeof vi.fn>
    } = {
      readSnapshot: vi.fn(async () => legacySnapshot as unknown as PartnerTasksSnapshot),
      writeSnapshot: vi.fn(async () => undefined),
      canPersistOffline: vi.fn(async () => true),
    }

    renderRuntime(store, {
      ...createAuthValue(),
      sessionTrust: 'cached',
    })

    await waitFor(() => expect(screen.getByTestId('runtime-active-task-ids')).toHaveTextContent('order-legacy'))
    expect(screen.getByTestId('runtime-completed-task-ids')).toHaveTextContent('')
    expect(screen.getByTestId('runtime-has-offline-snapshot')).toHaveTextContent('true')
    expect(store.writeSnapshot).not.toHaveBeenCalled()
  })

  test('refetches the partner list after realtime events and remembers the event id', async () => {
    listPartnerTasksMock
      .mockResolvedValueOnce(createTaskBuckets([createTask('order-1')]))
      .mockResolvedValueOnce(createTaskBuckets([], [
        createTask('order-2', {
          listStatus: 'completed',
          completedAt: '2026-04-10T12:32:00.000Z',
        }),
      ]))
    const store = createSpyStore()

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-active-task-ids')).toHaveTextContent('order-1'))

    await emitRealtimeEvent({
      eventId: 42,
      orderId: 'order-2',
      changeKind: 'OrderChanged',
      workflowVersion: null,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T10:00:00.000Z',
    })

    await waitFor(() => expect(screen.getByTestId('runtime-completed-task-ids')).toHaveTextContent('order-2'))
    expect(store.writeSnapshot).toHaveBeenLastCalledWith(
      'Partner::partner-1::tenant-1',
      expect.objectContaining({
        taskBuckets: createTaskBuckets([], [
          createTask('order-2', {
            listStatus: 'completed',
            completedAt: '2026-04-10T12:32:00.000Z',
          }),
        ]),
        lastSeenRealtimeEventId: 42,
      }),
    )
  })

  test('refetches the opened partner detail after realtime events for that order', async () => {
    listPartnerTasksMock.mockResolvedValue(createTaskBuckets([createTask('order-1')]))
    getPartnerTaskDetailsMock
      .mockResolvedValueOnce({ orderId: 'order-1', orderNumber: 'ZL/OLD' })
      .mockResolvedValueOnce({ orderId: 'order-1', orderNumber: 'ZL/NEW' })
    const store = createSpyStore()

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-active-task-ids')).toHaveTextContent('order-1'))
    await act(async () => {
      screen.getByRole('button', { name: 'load detail' }).click()
      await flushMicrotasks()
    })
    await waitFor(() => expect(screen.getByTestId('runtime-detail-order')).toHaveTextContent('ZL/OLD'))

    await emitRealtimeEvent({
      eventId: 43,
      orderId: 'order-1',
      changeKind: 'OrderChanged',
      workflowVersion: null,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T10:01:00.000Z',
    })

    await waitFor(() => expect(screen.getByTestId('runtime-detail-order')).toHaveTextContent('ZL/NEW'))
  })

  test('refreshes a snapshot-restored protocol detail after coordinator approval realtime', async () => {
    const taskBuckets = createTaskBuckets([createTask('order-1')])
    const store = createSpyStore({
      taskBuckets,
      detailsByOrderId: {
        'order-1': createPartnerDetails({
          modernizationProtocol: createModernizationProtocol({
            state: 'awaiting-signature',
            canUploadSigned: true,
            canDownloadGenerated: true,
          }),
        }),
      },
      lastSuccessfulSyncAt: '2026-04-10T12:16:00.000Z',
      lastSeenRealtimeEventId: 40,
    })
    listPartnerTasksMock.mockResolvedValue(taskBuckets)
    getPartnerTaskDetailsMock.mockResolvedValue(createPartnerDetails({
      orderNumber: 'ZL/APPROVED',
      modernizationProtocol: createModernizationProtocol({
        state: 'approved',
        canUploadSigned: false,
        canDownloadGenerated: true,
        signedFileName: 'protokol-podpisany.pdf',
        approvedAtUtc: '2026-04-10T13:00:00.000Z',
      }),
    }))

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-protocol-state')).toHaveTextContent('awaiting-signature'))

    await emitRealtimeEvent({
      eventId: 41,
      orderId: 'order-1',
      changeKind: 'modernization_protocol',
      workflowVersion: null,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T13:00:00.000Z',
    })

    await waitFor(() => expect(screen.getByTestId('runtime-protocol-state')).toHaveTextContent('approved'))
    expect(screen.getByTestId('runtime-protocol-can-upload')).toHaveTextContent('false')
    expect(getPartnerTaskDetailsMock).toHaveBeenCalledWith('order-1')
  })

  test('runs catch-up when realtime ends in error and refreshes the restored protocol detail', async () => {
    realtimeState.status = 'error'
    const taskBuckets = createTaskBuckets([createTask('order-1')])
    const store = createSpyStore({
      taskBuckets,
      detailsByOrderId: {
        'order-1': createPartnerDetails({
          modernizationProtocol: createModernizationProtocol({
            state: 'awaiting-signature',
            canUploadSigned: true,
            canDownloadGenerated: true,
          }),
        }),
      },
      lastSuccessfulSyncAt: '2026-04-10T12:16:00.000Z',
      lastSeenRealtimeEventId: 40,
    })
    listPartnerTasksMock.mockResolvedValue(taskBuckets)
    getPartnerTaskDetailsMock.mockResolvedValue(createPartnerDetails({
      orderNumber: 'ZL/APPROVED',
      modernizationProtocol: createModernizationProtocol({
        state: 'approved',
        canUploadSigned: false,
        canDownloadGenerated: true,
        signedFileName: 'protokol-podpisany.pdf',
        approvedAtUtc: '2026-04-10T13:00:00.000Z',
      }),
    }))
    listOrdersRealtimeEventsMock.mockResolvedValueOnce([{
      eventId: 41,
      orderId: 'order-1',
      changeKind: 'modernization_protocol',
      workflowVersion: null,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T13:00:00.000Z',
    }])

    renderRuntime(store)

    await waitFor(() => expect(listOrdersRealtimeEventsMock).toHaveBeenCalledWith(40, expect.any(AbortSignal)))
    await waitFor(() => expect(screen.getByTestId('runtime-protocol-state')).toHaveTextContent('approved'))
    expect(screen.getByTestId('runtime-protocol-can-upload')).toHaveTextContent('false')
  })

  test('serializes rapid modernization protocol realtime events so the latest detail wins', async () => {
    const taskBuckets = createTaskBuckets([createTask('order-1')])
    const store = createSpyStore({
      taskBuckets,
      detailsByOrderId: {
        'order-1': createPartnerDetails({
          modernizationProtocol: createModernizationProtocol({
            state: 'awaiting-signature',
            canUploadSigned: true,
            canDownloadGenerated: true,
          }),
        }),
      },
      lastSuccessfulSyncAt: '2026-04-10T12:16:00.000Z',
      lastSeenRealtimeEventId: 70,
    })
    const firstDetail = createDeferred<PartnerTaskDetails>()
    const secondDetail = createDeferred<PartnerTaskDetails>()
    listPartnerTasksMock.mockResolvedValue(taskBuckets)
    getPartnerTaskDetailsMock
      .mockReturnValueOnce(firstDetail.promise)
      .mockReturnValueOnce(secondDetail.promise)

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-protocol-state')).toHaveTextContent('awaiting-signature'))

    await emitRealtimeEvent({
      eventId: 71,
      orderId: 'order-1',
      changeKind: 'modernization_protocol',
      workflowVersion: null,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T13:00:00.000Z',
    })
    await waitFor(() => expect(getPartnerTaskDetailsMock).toHaveBeenCalledTimes(1))

    await emitRealtimeEvent({
      eventId: 72,
      orderId: 'order-1',
      changeKind: 'modernization_protocol',
      workflowVersion: null,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T13:01:00.000Z',
    })
    expect(getPartnerTaskDetailsMock).toHaveBeenCalledTimes(1)

    await act(async () => {
      firstDetail.resolve(createPartnerDetails({
        modernizationProtocol: createModernizationProtocol({
          state: 'signed-pending-review',
          canUploadSigned: false,
          canDownloadGenerated: true,
          signedFileName: 'podpisany-protokol.pdf',
          signedSubmittedAtUtc: '2026-04-10T13:00:00.000Z',
        }),
      }))
      await flushMicrotasks()
    })

    await waitFor(() => expect(getPartnerTaskDetailsMock).toHaveBeenCalledTimes(2))
    await act(async () => {
      secondDetail.resolve(createPartnerDetails({
        orderNumber: 'ZL/APPROVED',
        modernizationProtocol: createModernizationProtocol({
          state: 'approved',
          canUploadSigned: false,
          canDownloadGenerated: true,
          signedFileName: 'podpisany-protokol.pdf',
          signedSubmittedAtUtc: '2026-04-10T13:00:00.000Z',
          approvedAtUtc: '2026-04-10T13:01:00.000Z',
        }),
      }))
      await flushMicrotasks()
    })

    await waitFor(() => expect(screen.getByTestId('runtime-protocol-state')).toHaveTextContent('approved'))
    expect(store.writeSnapshot).toHaveBeenLastCalledWith(
      'Partner::partner-1::tenant-1',
      expect.objectContaining({
        lastSeenRealtimeEventId: 72,
      }),
    )
  })

  test('refreshes a snapshot-restored work documentation detail after coordinator approval realtime', async () => {
    const taskBuckets = createTaskBuckets([createTask('order-1')])
    const store = createSpyStore({
      taskBuckets,
      detailsByOrderId: {
        'order-1': createPartnerDetails({
          workDocumentation: {
            isAvailable: true,
            fileName: 'dokumentacja-prac.pdf',
            downloadUrl: '/api/orders-v2/orders/order-1/work-documentation/generated-pdf/download',
            fingerprint: 'fingerprint-1',
            status: 'ready',
            generatedAt: '2026-04-10T12:16:00.000Z',
            approvalStatus: 'pending_approval',
          },
        }),
      },
      lastSuccessfulSyncAt: '2026-04-10T12:16:00.000Z',
      lastSeenRealtimeEventId: 50,
    })
    listPartnerTasksMock.mockResolvedValue(taskBuckets)
    getPartnerTaskDetailsMock.mockResolvedValue(createPartnerDetails({
      workDocumentation: {
        isAvailable: true,
        fileName: 'dokumentacja-prac.pdf',
        downloadUrl: '/api/orders-v2/orders/order-1/work-documentation/generated-pdf/download',
        fingerprint: 'fingerprint-2',
        status: 'ready',
        generatedAt: '2026-04-10T12:30:00.000Z',
        approvalStatus: 'approved',
      },
    }))

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-work-documentation-approval')).toHaveTextContent('pending_approval'))

    await emitRealtimeEvent({
      eventId: 51,
      orderId: 'order-1',
      changeKind: 'work_documentation_approval',
      workflowVersion: null,
      workDocumentationFingerprint: 'fingerprint-2',
      occurredAtUtc: '2026-04-10T12:30:00.000Z',
    })

    await waitFor(() => expect(screen.getByTestId('runtime-work-documentation-approval')).toHaveTextContent('approved'))
    expect(getPartnerTaskDetailsMock).toHaveBeenCalledWith('order-1')
  })

  test('uploads signed modernization protocol files and refreshes the opened detail and task list', async () => {
    listPartnerTasksMock.mockResolvedValue(createTaskBuckets([createTask('order-1')]))
    uploadPartnerSignedModernizationProtocolMock.mockResolvedValue(undefined)
    getPartnerTaskDetailsMock.mockResolvedValue({ orderId: 'order-1', orderNumber: 'ZL/UPDATED' })
    const store = createSpyStore()

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-active-task-ids')).toHaveTextContent('order-1'))

    await act(async () => {
      screen.getByRole('button', { name: 'upload signed protocol' }).click()
      await flushMicrotasks()
    })

    await waitFor(() => expect(screen.getByTestId('runtime-detail-order')).toHaveTextContent('ZL/UPDATED'))
    expect(uploadPartnerSignedModernizationProtocolMock).toHaveBeenCalledWith('order-1', [
      expect.objectContaining({
        name: 'podpisany-protokol.pdf',
        type: 'application/pdf',
      }),
    ])
    expect(getPartnerTaskDetailsMock).toHaveBeenCalledWith('order-1')
    expect(listPartnerTasksMock).toHaveBeenCalledTimes(2)
  })

  test('blocks partner decisions and signed protocol uploads while offline', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    const taskBuckets = createTaskBuckets([createTask('order-1')])
    const store = createSpyStore({
      taskBuckets,
      detailsByOrderId: {
        'order-1': createPartnerDetails({
          modernizationProtocol: createModernizationProtocol({
            state: 'awaiting-signature',
            canUploadSigned: true,
            canDownloadGenerated: true,
          }),
        }),
      },
      lastSuccessfulSyncAt: '2026-04-10T12:16:00.000Z',
      lastSeenRealtimeEventId: 40,
    })

    renderRuntime(store)

    await waitFor(() => expect(screen.getByTestId('runtime-sync-state')).toHaveTextContent('offline'))

    await act(async () => {
      screen.getByRole('button', { name: 'approve before review' }).click()
      screen.getByRole('button', { name: 'upload signed protocol' }).click()
      await flushMicrotasks()
    })

    expect(decidePartnerBeforeReviewMock).not.toHaveBeenCalled()
    expect(decidePartnerAfterReviewMock).not.toHaveBeenCalled()
    expect(uploadPartnerSignedModernizationProtocolMock).not.toHaveBeenCalled()
    expect(store.writeSnapshot).not.toHaveBeenCalled()
  })
})
