import { useEffect } from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../auth/AuthContext'
import { OrdersRealtimeProvider, useOrdersRealtime } from './OrdersRealtimeProvider'
import type { OrdersRealtimeEvent } from './ordersRealtime'

const { realtimeSubscribeOrderMock, realtimeStartMock, realtimeStopMock } = vi.hoisted(() => ({
  realtimeSubscribeOrderMock: vi.fn(),
  realtimeStartMock: vi.fn(),
  realtimeStopMock: vi.fn(),
}))

vi.mock('./ordersRealtime', () => ({
  createOrdersRealtimeConnection: () => ({
    subscribeOrder: (...args: unknown[]) => realtimeSubscribeOrderMock(...args),
    start: (...args: unknown[]) => realtimeStartMock(...args),
    stop: (...args: unknown[]) => realtimeStopMock(...args),
  }),
}))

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

function RealtimeHarness({ onEvent }: { onEvent: (event: OrdersRealtimeEvent) => void }) {
  const realtime = useOrdersRealtime()
  const { subscribe } = realtime

  useEffect(() => subscribe(onEvent), [onEvent, subscribe])

  return (
    <>
      <div data-testid="realtime-status">{realtime.status}</div>
      <div data-testid="realtime-reconnect-version">{realtime.reconnectVersion}</div>
    </>
  )
}

function OrderRealtimeHarness({
  onEvent,
  orderId,
}: {
  onEvent: (event: OrdersRealtimeEvent) => void
  orderId: string
}) {
  const realtime = useOrdersRealtime()
  const { subscribeToOrder } = realtime

  useEffect(() => subscribeToOrder(orderId, onEvent), [onEvent, orderId, subscribeToOrder])

  return (
    <>
      <div data-testid="realtime-status">{realtime.status}</div>
      <div data-testid="realtime-reconnect-version">{realtime.reconnectVersion}</div>
    </>
  )
}

function renderProvider(onEvent: (event: OrdersRealtimeEvent) => void) {
  return render(
    <AuthContext.Provider value={createAuthValue()}>
      <OrdersRealtimeProvider>
        <RealtimeHarness onEvent={onEvent} />
      </OrdersRealtimeProvider>
    </AuthContext.Provider>,
  )
}

describe('OrdersRealtimeProvider', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  beforeEach(() => {
    realtimeSubscribeOrderMock.mockReset()
    realtimeStartMock.mockReset()
    realtimeStopMock.mockReset()
    realtimeSubscribeOrderMock.mockResolvedValue(undefined)
    realtimeStartMock.mockResolvedValue(undefined)
    realtimeStopMock.mockResolvedValue(undefined)
  })

  test('owns the SignalR connection and deduplicates repeated event ids before dispatching', async () => {
    const received: OrdersRealtimeEvent[] = []
    renderProvider((event) => received.push(event))

    await waitFor(() => expect(realtimeStartMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByTestId('realtime-status')).toHaveTextContent('connected'))

    const startOptions = realtimeStartMock.mock.calls[0][0] as {
      onOrderChanged: (event: OrdersRealtimeEvent) => void
    }
    const event = {
      eventId: 42,
      orderId: 'order-1',
      changeKind: 'workflow',
      workflowVersion: 3,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T12:00:00.000Z',
    } satisfies OrdersRealtimeEvent

    await act(async () => {
      startOptions.onOrderChanged(event)
      startOptions.onOrderChanged(event)
    })

    expect(received).toEqual([event])
  })

  test('treats non-positive event ids as volatile SignalR events instead of global duplicates', async () => {
    const received: OrdersRealtimeEvent[] = []
    renderProvider((event) => received.push(event))

    await waitFor(() => expect(realtimeStartMock).toHaveBeenCalledTimes(1))

    const startOptions = realtimeStartMock.mock.calls[0][0] as {
      onOrderChanged: (event: OrdersRealtimeEvent) => void
    }
    const uploaded = {
      eventId: 0,
      orderId: 'order-1',
      changeKind: 'modernization_protocol',
      workflowVersion: null,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T12:00:00.000Z',
    } satisfies OrdersRealtimeEvent
    const approved = {
      ...uploaded,
      occurredAtUtc: '2026-04-10T12:01:00.000Z',
    } satisfies OrdersRealtimeEvent

    await act(async () => {
      startOptions.onOrderChanged(uploaded)
      startOptions.onOrderChanged(approved)
    })

    expect(received).toEqual([uploaded, approved])
  })

  test('subscribes active order handlers on the SignalR order group', async () => {
    const received: OrdersRealtimeEvent[] = []
    render(
      <AuthContext.Provider value={createAuthValue()}>
        <OrdersRealtimeProvider>
          <OrderRealtimeHarness orderId="order-1" onEvent={(event) => received.push(event)} />
        </OrdersRealtimeProvider>
      </AuthContext.Provider>,
    )

    await waitFor(() => expect(realtimeStartMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(realtimeSubscribeOrderMock).toHaveBeenCalledWith('order-1'))

    const startOptions = realtimeStartMock.mock.calls[0][0] as {
      onOrderChanged: (event: OrdersRealtimeEvent) => void
    }
    const event = {
      eventId: 51,
      orderId: 'ORDER-1',
      changeKind: 'workflow',
      workflowVersion: 3,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-04-10T12:00:00.000Z',
    } satisfies OrdersRealtimeEvent

    await act(async () => {
      startOptions.onOrderChanged(event)
    })

    expect(received).toEqual([event])
  })

  test('triggers catch-up after an order group subscription is acknowledged', async () => {
    let resolveSubscription: (() => void) | null = null
    realtimeSubscribeOrderMock.mockImplementation(() => new Promise<void>((resolve) => {
      resolveSubscription = resolve
    }))

    render(
      <AuthContext.Provider value={createAuthValue()}>
        <OrdersRealtimeProvider>
          <OrderRealtimeHarness orderId="order-1" onEvent={vi.fn()} />
        </OrdersRealtimeProvider>
      </AuthContext.Provider>,
    )

    await waitFor(() => expect(realtimeSubscribeOrderMock).toHaveBeenCalledWith('order-1'))
    expect(screen.getByTestId('realtime-reconnect-version')).toHaveTextContent('0')

    await act(async () => {
      resolveSubscription?.()
    })

    await waitFor(() => expect(screen.getByTestId('realtime-reconnect-version')).toHaveTextContent('1'))
  })

  test('bumps catch-up and retries the SignalR connection after final close', async () => {
    renderProvider(vi.fn())

    await waitFor(() => expect(realtimeStartMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByTestId('realtime-status')).toHaveTextContent('connected'))

    const startOptions = realtimeStartMock.mock.calls[0][0] as {
      onClosed: () => void
    }

    vi.useFakeTimers()

    await act(async () => {
      startOptions.onClosed()
    })

    expect(screen.getByTestId('realtime-status')).toHaveTextContent('error')
    expect(screen.getByTestId('realtime-reconnect-version')).toHaveTextContent('1')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000)
    })

    expect(realtimeStartMock).toHaveBeenCalledTimes(2)
  })
})
