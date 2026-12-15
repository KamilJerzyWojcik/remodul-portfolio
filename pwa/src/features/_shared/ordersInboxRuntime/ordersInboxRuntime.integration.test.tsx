import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../../auth/AuthContext'
import { OrdersRealtimeProvider } from '../../tasks/OrdersRealtimeProvider'
import { PwaTasksRuntimeProvider, usePwaTasksRuntime } from '../../tasks/PwaTasksRuntimeContext'
import { PartnerTasksRuntimeProvider, usePartnerTasksRuntime } from '../../partner-tasks/PartnerTasksRuntimeContext'
import type { OrdersRealtimeEvent } from '../../tasks/ordersRealtime'
import type { PwaTasksOfflineStore, PwaTasksSnapshot } from '../../tasks/tasksOfflineStore'
import type { PartnerTasksOfflineStore, PartnerTasksSnapshot } from '../../partner-tasks/partnerTasksOfflineStore'
import type { PartnerTaskBuckets } from '../../partner-tasks/partnerTaskTypes'

/**
 * Cross-role integration: the REAL OrdersRealtimeProvider (the live channel) feeding a REAL
 * role runtime. Every per-context test mocks the provider, so this end-to-end wire — an event
 * caused by another role arriving over one shared connection, deduped across the order/worker/
 * coordinator fan-out, and driving the centralized refresh policy — was never exercised.
 */
const {
  realtimeStartMock,
  realtimeStopMock,
  realtimeSubscribeOrderMock,
  listForemanTasksMock,
  getForemanTaskDetailMock,
  listOrdersRealtimeEventsMock,
} = vi.hoisted(() => ({
  realtimeStartMock: vi.fn(),
  realtimeStopMock: vi.fn(),
  realtimeSubscribeOrderMock: vi.fn(),
  listForemanTasksMock: vi.fn(),
  getForemanTaskDetailMock: vi.fn(),
  listOrdersRealtimeEventsMock: vi.fn(),
}))

// Replace only the low-level connection so the REAL provider (dispatch + dedup) still runs.
vi.mock('../../tasks/ordersRealtime', () => ({
  createOrdersRealtimeConnection: () => ({
    subscribeOrder: (...args: unknown[]) => realtimeSubscribeOrderMock(...args),
    start: (...args: unknown[]) => realtimeStartMock(...args),
    stop: (...args: unknown[]) => realtimeStopMock(...args),
  }),
}))

vi.mock('../../tasks/tasksApi', () => ({
  listForemanTasks: (...args: unknown[]) => listForemanTasksMock(...args),
  getForemanTaskDetail: (...args: unknown[]) => getForemanTaskDetailMock(...args),
}))

vi.mock('../../tasks/realtimeEventsApi', () => ({
  listOrdersRealtimeEvents: (...args: unknown[]) => listOrdersRealtimeEventsMock(...args),
}))

const {
  listPartnerTasksMock,
  getPartnerTaskDetailsMock,
  decidePartnerBeforeReviewMock,
  decidePartnerAfterReviewMock,
  uploadPartnerSignedModernizationProtocolMock,
} = vi.hoisted(() => ({
  listPartnerTasksMock: vi.fn(),
  getPartnerTaskDetailsMock: vi.fn(),
  decidePartnerBeforeReviewMock: vi.fn(),
  decidePartnerAfterReviewMock: vi.fn(),
  uploadPartnerSignedModernizationProtocolMock: vi.fn(),
}))

vi.mock('../../partner-tasks/partnerTasksApi', () => ({
  listPartnerTasks: (...args: unknown[]) => listPartnerTasksMock(...args),
  getPartnerTaskDetails: (...args: unknown[]) => getPartnerTaskDetailsMock(...args),
  decidePartnerBeforeReview: (...args: unknown[]) => decidePartnerBeforeReviewMock(...args),
  decidePartnerAfterReview: (...args: unknown[]) => decidePartnerAfterReviewMock(...args),
  uploadPartnerSignedModernizationProtocol: (...args: unknown[]) => uploadPartnerSignedModernizationProtocolMock(...args),
}))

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

function createEvent(eventId: number, orderId: string): OrdersRealtimeEvent {
  return {
    eventId,
    orderId,
    changeKind: 'workflow',
    workflowVersion: eventId,
    workDocumentationFingerprint: null,
    occurredAtUtc: '2026-04-10T12:00:00.000Z',
  }
}

function createSpyStore(): PwaTasksOfflineStore {
  let snapshot: PwaTasksSnapshot | null = null
  return {
    readSnapshot: vi.fn(async () => snapshot),
    writeSnapshot: vi.fn(async (_ownerKey: string, next: PwaTasksSnapshot) => {
      snapshot = next
    }),
    canPersistOffline: vi.fn(async () => true),
  }
}

function createAuthValue(): AuthContextValue {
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
  }
}

function Reader() {
  const { tasks, details, syncState } = usePwaTasksRuntime()
  return (
    <>
      <div data-testid="task-ids">{tasks.map((task) => task.orderId).join(',')}</div>
      <div data-testid="detail-ids">{Object.keys(details).sort().join(',')}</div>
      <div data-testid="sync-state">{syncState}</div>
    </>
  )
}

function renderWorkerUnderRealProvider() {
  const store = createSpyStore()
  render(
    <AuthContext.Provider value={createAuthValue()}>
      <OrdersRealtimeProvider>
        <PwaTasksRuntimeProvider store={store}>
          <Reader />
        </PwaTasksRuntimeProvider>
      </OrdersRealtimeProvider>
    </AuthContext.Provider>,
  )
  return store
}

async function getOnOrderChanged(): Promise<(event: OrdersRealtimeEvent) => void> {
  await waitFor(() => expect(realtimeStartMock).toHaveBeenCalledTimes(1))
  const startOptions = realtimeStartMock.mock.calls[0][0] as {
    onOrderChanged: (event: OrdersRealtimeEvent) => void
  }
  return startOptions.onOrderChanged
}

describe('ordersInboxRuntime cross-role integration (real provider + real worker runtime)', () => {
  beforeEach(() => {
    realtimeStartMock.mockReset().mockResolvedValue(undefined)
    realtimeStopMock.mockReset().mockResolvedValue(undefined)
    realtimeSubscribeOrderMock.mockReset().mockResolvedValue(undefined)
    listForemanTasksMock.mockReset()
    getForemanTaskDetailMock.mockReset()
    listOrdersRealtimeEventsMock.mockReset().mockResolvedValue([])
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test('a live event for a known order refetches that order detail through the real provider', async () => {
    listForemanTasksMock.mockResolvedValue([createTask('order-1')])
    getForemanTaskDetailMock.mockResolvedValue(createDetail('order-1'))

    renderWorkerUnderRealProvider()
    const onOrderChanged = await getOnOrderChanged()

    await waitFor(() => expect(screen.getByTestId('detail-ids')).toHaveTextContent('order-1'))
    getForemanTaskDetailMock.mockClear()

    await act(async () => {
      onOrderChanged(createEvent(50, 'order-1'))
    })

    await waitFor(() => expect(getForemanTaskDetailMock).toHaveBeenCalledWith('order-1'))
    expect(getForemanTaskDetailMock).toHaveBeenCalledTimes(1)
  })

  test('a live event for an order not yet on the list refetches the list (new order / StartExecution)', async () => {
    listForemanTasksMock
      .mockResolvedValueOnce([createTask('order-1')])
      .mockResolvedValue([createTask('order-1'), createTask('order-2')])
    getForemanTaskDetailMock.mockImplementation(async (orderId: string) => createDetail(orderId))

    renderWorkerUnderRealProvider()
    const onOrderChanged = await getOnOrderChanged()

    await waitFor(() => expect(screen.getByTestId('task-ids')).toHaveTextContent('order-1'))
    expect(listForemanTasksMock).toHaveBeenCalledTimes(1)

    await act(async () => {
      onOrderChanged(createEvent(60, 'order-2'))
    })

    await waitFor(() => expect(screen.getByTestId('task-ids')).toHaveTextContent('order-1,order-2'))
    expect(listForemanTasksMock).toHaveBeenCalledTimes(2)
  })

  test('the same event delivered three times (order+worker+coordinator fan-out) refetches once', async () => {
    listForemanTasksMock.mockResolvedValue([createTask('order-1')])
    getForemanTaskDetailMock.mockResolvedValue(createDetail('order-1'))

    renderWorkerUnderRealProvider()
    const onOrderChanged = await getOnOrderChanged()

    await waitFor(() => expect(screen.getByTestId('detail-ids')).toHaveTextContent('order-1'))
    getForemanTaskDetailMock.mockClear()

    const duplicated = createEvent(70, 'order-1')
    await act(async () => {
      onOrderChanged(duplicated)
      onOrderChanged(duplicated)
      onOrderChanged(duplicated)
    })

    await waitFor(() => expect(getForemanTaskDetailMock).toHaveBeenCalledWith('order-1'))
    expect(getForemanTaskDetailMock).toHaveBeenCalledTimes(1)
  })
})

function createPartnerBuckets(activeOrderIds: string[]): PartnerTaskBuckets {
  return {
    active: activeOrderIds.map((orderId) => ({
      orderId,
      orderNumber: `ZL/${orderId}`,
      address: `Warszawa ${orderId}`,
      listStatus: 'active' as const,
      completedAt: null,
    })),
    completed: [],
  }
}

function createPartnerSpyStore(): PartnerTasksOfflineStore {
  let snapshot: PartnerTasksSnapshot | null = null
  return {
    readSnapshot: vi.fn(async () => snapshot),
    writeSnapshot: vi.fn(async (_ownerKey: string, next: PartnerTasksSnapshot) => {
      snapshot = next
    }),
    canPersistOffline: vi.fn(async () => true),
  }
}

function createPartnerAuthValue(): AuthContextValue {
  return {
    status: 'authenticated',
    sessionTrust: 'verified',
    session: {
      accountId: 'partner-1',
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

function PartnerReader() {
  const { taskBuckets, syncState } = usePartnerTasksRuntime()
  return (
    <>
      <div data-testid="partner-active">{taskBuckets.active.map((task) => task.orderId).join(',')}</div>
      <div data-testid="partner-sync">{syncState}</div>
    </>
  )
}

describe('ordersInboxRuntime cross-role integration (real provider + real partner runtime)', () => {
  beforeEach(() => {
    realtimeStartMock.mockReset().mockResolvedValue(undefined)
    realtimeStopMock.mockReset().mockResolvedValue(undefined)
    realtimeSubscribeOrderMock.mockReset().mockResolvedValue(undefined)
    listOrdersRealtimeEventsMock.mockReset().mockResolvedValue([])
    listPartnerTasksMock.mockReset()
    getPartnerTaskDetailsMock.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test('a live event refetches the partner list over the same real channel (reaches a second role)', async () => {
    listPartnerTasksMock.mockResolvedValue(createPartnerBuckets(['order-1']))

    render(
      <AuthContext.Provider value={createPartnerAuthValue()}>
        <OrdersRealtimeProvider>
          <PartnerTasksRuntimeProvider store={createPartnerSpyStore()}>
            <PartnerReader />
          </PartnerTasksRuntimeProvider>
        </OrdersRealtimeProvider>
      </AuthContext.Provider>,
    )

    const onOrderChanged = await getOnOrderChanged()
    await waitFor(() => expect(screen.getByTestId('partner-active')).toHaveTextContent('order-1'))
    expect(listPartnerTasksMock).toHaveBeenCalledTimes(1)

    await act(async () => {
      onOrderChanged(createEvent(80, 'order-1'))
    })

    await waitFor(() => expect(listPartnerTasksMock).toHaveBeenCalledTimes(2))
  })
})
