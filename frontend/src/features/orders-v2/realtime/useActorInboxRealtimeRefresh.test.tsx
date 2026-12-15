import { renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useActorInboxRealtimeRefresh } from './useActorInboxRealtimeRefresh'
import type { OrdersV2RealtimeConnection, OrdersV2RealtimeEvent } from './ordersV2Realtime'

function makeFakeConnection() {
  let onChange: ((event: OrdersV2RealtimeEvent) => void) | null = null
  const stop = vi.fn().mockResolvedValue(undefined)
  const connection: OrdersV2RealtimeConnection = {
    start: vi.fn().mockResolvedValue(undefined),
    startActorInbox: vi.fn((cb: (event: OrdersV2RealtimeEvent) => void) => {
      onChange = cb
      return Promise.resolve()
    }),
    stop,
  }
  return {
    create: () => connection,
    emit: (orderId: string) => onChange?.({ orderId, changeKind: 'workflow' }),
    startActorInbox: connection.startActorInbox as ReturnType<typeof vi.fn>,
    stop,
  }
}

describe('useActorInboxRealtimeRefresh', () => {
  it('subscribes to the actor inbox and refreshes with the changed order id', async () => {
    const fake = makeFakeConnection()
    const onRefresh = vi.fn()

    renderHook(() => useActorInboxRealtimeRefresh(onRefresh, { createConnection: fake.create }))

    await waitFor(() => expect(fake.startActorInbox).toHaveBeenCalledTimes(1))

    fake.emit('order-1')

    await waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(1))
    const ids = onRefresh.mock.calls[0][0] as ReadonlySet<string>
    expect([...ids]).toEqual(['order-1'])
  })

  it('coalesces a burst of events while a refresh is in flight into a single drain', async () => {
    const fake = makeFakeConnection()
    let releaseFirst: (() => void) | null = null
    const onRefresh = vi.fn().mockImplementation(() => {
      if (onRefresh.mock.calls.length === 1) {
        return new Promise<void>((resolve) => {
          releaseFirst = resolve
        })
      }
      return Promise.resolve()
    })

    renderHook(() => useActorInboxRealtimeRefresh(onRefresh, { createConnection: fake.create }))
    await waitFor(() => expect(fake.startActorInbox).toHaveBeenCalledTimes(1))

    // First event starts a refresh that stays pending.
    fake.emit('order-1')
    await waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(1))

    // Three more events arrive while the first refresh is still running.
    fake.emit('order-2')
    fake.emit('order-3')
    fake.emit('order-2')
    expect(onRefresh).toHaveBeenCalledTimes(1)

    // Releasing the first refresh drains all queued ids in exactly one more pass.
    const releasePendingRefresh = releaseFirst as (() => void) | null
    expect(releasePendingRefresh).toBeTypeOf('function')
    releasePendingRefresh?.()
    await waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(2))
    const secondIds = onRefresh.mock.calls[1][0] as ReadonlySet<string>
    expect([...secondIds].sort()).toEqual(['order-2', 'order-3'])
  })

  it('stops the connection on unmount and ignores later events', async () => {
    const fake = makeFakeConnection()
    const onRefresh = vi.fn()

    const { unmount } = renderHook(() => useActorInboxRealtimeRefresh(onRefresh, { createConnection: fake.create }))
    await waitFor(() => expect(fake.startActorInbox).toHaveBeenCalledTimes(1))

    unmount()
    expect(fake.stop).toHaveBeenCalledTimes(1)

    fake.emit('order-late')
    await Promise.resolve()
    expect(onRefresh).not.toHaveBeenCalled()
  })

  it('ignores events without an order id', async () => {
    const fake = makeFakeConnection()
    const onRefresh = vi.fn()

    renderHook(() => useActorInboxRealtimeRefresh(onRefresh, { createConnection: fake.create }))
    await waitFor(() => expect(fake.startActorInbox).toHaveBeenCalledTimes(1))

    fake.emit('')
    await Promise.resolve()
    expect(onRefresh).not.toHaveBeenCalled()
  })
})
