import { useCallback } from 'react'
import { act, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { ApiError } from '../../shared/api/apiClient'
import type { AuthStatus } from '../auth/AuthContext'
import type { OrdersRealtimeEvent } from './ordersRealtime'
import type { OrdersRealtimeStatus } from './OrdersRealtimeProvider'
import { useOrdersRealtimeCatchUp } from './ordersRuntimeRealtimeCatchUp'

const listOrdersRealtimeEventsMock = vi.fn()

vi.mock('./realtimeEventsApi', () => ({
  listOrdersRealtimeEvents: (...args: unknown[]) => listOrdersRealtimeEventsMock(...args),
}))

function createEvent(eventId: number, orderId = 'order-1'): OrdersRealtimeEvent {
  return {
    eventId,
    orderId,
    changeKind: 'workflow',
    workflowVersion: eventId,
    workDocumentationFingerprint: null,
    occurredAtUtc: '2026-04-10T12:00:00.000Z',
  }
}

function CatchUpHarness({
  authStatus = 'authenticated',
  isHydrated = true,
  isOnline = true,
  onEvents,
  onSessionLoss,
  ownerKey = 'Pracownik::worker-1::tenant-1',
  reconnectVersion = 1,
  realtimeStatus = 'connected',
}: {
  authStatus?: AuthStatus
  isHydrated?: boolean
  isOnline?: boolean
  onEvents: (events: readonly OrdersRealtimeEvent[]) => void
  onSessionLoss: (mode?: 'generic' | 'reconnect') => void
  ownerKey?: string | null
  reconnectVersion?: number
  realtimeStatus?: OrdersRealtimeStatus
}) {
  const getAfterEventId = useCallback(() => 40, [])

  useOrdersRealtimeCatchUp({
    authStatus,
    getAfterEventId,
    isHydrated,
    isOnline,
    onEvents,
    onSessionLoss,
    ownerKey,
    reconnectVersion,
    realtimeStatus,
    sessionTrust: 'verified',
  })

  return null
}

describe('useOrdersRealtimeCatchUp', () => {
  afterEach(() => {
    listOrdersRealtimeEventsMock.mockReset()
  })

  test.each(['connected', 'error'] as const)('runs catch-up while realtime is %s', async (realtimeStatus) => {
    const events = [createEvent(41), createEvent(42, 'order-2')]
    const onEvents = vi.fn()
    listOrdersRealtimeEventsMock.mockResolvedValueOnce(events)

    render(<CatchUpHarness realtimeStatus={realtimeStatus} onEvents={onEvents} onSessionLoss={vi.fn()} />)

    await waitFor(() => expect(listOrdersRealtimeEventsMock).toHaveBeenCalledWith(40, expect.any(AbortSignal)))
    await waitFor(() => expect(onEvents).toHaveBeenCalledWith(events))
  })

  test.each(['idle', 'connecting', 'reconnecting'] as const)('does not run catch-up while realtime is %s', (realtimeStatus) => {
    render(<CatchUpHarness realtimeStatus={realtimeStatus} onEvents={vi.fn()} onSessionLoss={vi.fn()} />)

    expect(listOrdersRealtimeEventsMock).not.toHaveBeenCalled()
  })

  test('aborts the in-flight catch-up request on cleanup', async () => {
    let capturedSignal: AbortSignal | null = null
    listOrdersRealtimeEventsMock.mockImplementationOnce((_afterEventId: number, signal: AbortSignal) => {
      capturedSignal = signal
      return new Promise<OrdersRealtimeEvent[]>(() => undefined)
    })

    const view = render(<CatchUpHarness onEvents={vi.fn()} onSessionLoss={vi.fn()} />)
    await waitFor(() => expect(capturedSignal).not.toBeNull())

    const signal = capturedSignal as unknown as AbortSignal
    view.unmount()

    expect(signal.aborted).toBe(true)
  })

  test('routes confirmed session loss to the reconnect handler', async () => {
    const onSessionLoss = vi.fn()
    listOrdersRealtimeEventsMock.mockRejectedValueOnce(new ApiError('session expired', 401, 'AUTH_INVALID'))

    render(<CatchUpHarness onEvents={vi.fn()} onSessionLoss={onSessionLoss} />)

    await waitFor(() => expect(onSessionLoss).toHaveBeenCalledWith('reconnect'))
  })

  test('reruns catch-up when reconnectVersion changes', async () => {
    listOrdersRealtimeEventsMock
      .mockResolvedValueOnce([createEvent(41)])
      .mockResolvedValueOnce([createEvent(42)])
    const onEvents = vi.fn()

    const view = render(<CatchUpHarness reconnectVersion={1} onEvents={onEvents} onSessionLoss={vi.fn()} />)
    await waitFor(() => expect(onEvents).toHaveBeenCalledTimes(1))

    await act(async () => {
      view.rerender(<CatchUpHarness reconnectVersion={2} onEvents={onEvents} onSessionLoss={vi.fn()} />)
    })

    await waitFor(() => expect(onEvents).toHaveBeenCalledTimes(2))
    expect(listOrdersRealtimeEventsMock).toHaveBeenCalledTimes(2)
  })
})
