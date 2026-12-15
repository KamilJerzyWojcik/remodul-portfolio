import { describe, expect, test } from 'vitest'
import { ORDERS_REALTIME_CHANGE_KIND } from '../../tasks/ordersRuntimeRealtimeSync'
import type { OrdersRealtimeEvent } from '../../tasks/ordersRealtime'
import { decideOrdersInboxEvent } from './ordersInboxRefreshPolicy'

function createEvent(overrides: Partial<OrdersRealtimeEvent> = {}): OrdersRealtimeEvent {
  return {
    eventId: 10,
    orderId: 'order-1',
    changeKind: ORDERS_REALTIME_CHANGE_KIND.Workflow,
    workflowVersion: 1,
    workDocumentationFingerprint: null,
    occurredAtUtc: '2026-04-10T12:00:00.000Z',
    ...overrides,
  }
}

describe('decideOrdersInboxEvent', () => {
  test('forces a list refresh for a fresh event on an order that is not yet listed (StartExecution)', () => {
    const decision = decideOrdersInboxEvent({
      event: createEvent({ orderId: 'order-new', eventId: 11 }),
      lastSeenEventId: 7,
      listedOrderIds: ['order-1'],
      detailOrderIds: ['order-1'],
      openedOrderIds: [],
    })

    expect(decision.stale).toBe(false)
    expect(decision.refreshList).toBe(true)
    expect(decision.refreshDetailOrderId).toBeNull()
    expect(decision.nextLastSeenEventId).toBe(11)
  })

  test('refreshes the targeted detail and the list when the order is listed and held', () => {
    const decision = decideOrdersInboxEvent({
      event: createEvent({ orderId: 'order-1', eventId: 12 }),
      lastSeenEventId: 7,
      listedOrderIds: ['order-1'],
      detailOrderIds: ['order-1'],
      openedOrderIds: [],
    })

    expect(decision.refreshList).toBe(true)
    expect(decision.refreshDetailOrderId).toBe('order-1')
  })

  test('refreshes an opened detail even when the order is not listed', () => {
    const decision = decideOrdersInboxEvent({
      event: createEvent({ orderId: 'order-9', eventId: 12 }),
      lastSeenEventId: 7,
      listedOrderIds: [],
      detailOrderIds: [],
      openedOrderIds: ['order-9'],
    })

    expect(decision.refreshDetailOrderId).toBe('order-9')
  })

  test('marks events at or below the cursor as stale and changes nothing', () => {
    const decision = decideOrdersInboxEvent({
      event: createEvent({ orderId: 'order-1', eventId: 7 }),
      lastSeenEventId: 7,
      listedOrderIds: ['order-1'],
      detailOrderIds: ['order-1'],
      openedOrderIds: [],
    })

    expect(decision.stale).toBe(true)
    expect(decision.refreshList).toBe(false)
    expect(decision.refreshDetailOrderId).toBeNull()
    expect(decision.nextLastSeenEventId).toBe(7)
  })

  test('keeps the catch-up gap recoverable: advances candidate cursor but reports the new id only', () => {
    const decision = decideOrdersInboxEvent({
      event: createEvent({ orderId: 'order-1', eventId: 9 }),
      lastSeenEventId: 7,
      listedOrderIds: ['order-1'],
      detailOrderIds: ['order-1'],
      openedOrderIds: [],
    })

    expect(decision.stale).toBe(false)
    expect(decision.nextLastSeenEventId).toBe(9)
  })

  test('worker mode (alwaysRefreshList=false): known listed order refreshes only the detail, not the list', () => {
    const decision = decideOrdersInboxEvent({
      event: createEvent({ orderId: 'order-1', eventId: 12 }),
      lastSeenEventId: 7,
      listedOrderIds: ['order-1'],
      detailOrderIds: ['order-1'],
      openedOrderIds: [],
      alwaysRefreshList: false,
    })

    expect(decision.refreshList).toBe(false)
    expect(decision.refreshDetailOrderId).toBe('order-1')
  })

  test('worker mode (alwaysRefreshList=false): unlisted order still forces a list refresh', () => {
    const decision = decideOrdersInboxEvent({
      event: createEvent({ orderId: 'order-new', eventId: 12 }),
      lastSeenEventId: 7,
      listedOrderIds: ['order-1'],
      detailOrderIds: ['order-1'],
      openedOrderIds: [],
      alwaysRefreshList: false,
    })

    expect(decision.refreshList).toBe(true)
    expect(decision.refreshDetailOrderId).toBeNull()
  })

  test('does not act on an event without an order id', () => {
    const decision = decideOrdersInboxEvent({
      event: createEvent({ orderId: '', eventId: 12 }),
      lastSeenEventId: 7,
      listedOrderIds: ['order-1'],
      detailOrderIds: ['order-1'],
      openedOrderIds: [],
    })

    expect(decision.refreshList).toBe(false)
    expect(decision.refreshDetailOrderId).toBeNull()
    expect(decision.nextLastSeenEventId).toBe(7)
  })

  test('ignores unknown change kinds for unlisted orders', () => {
    const decision = decideOrdersInboxEvent({
      event: createEvent({ orderId: 'order-new', eventId: 12, changeKind: 'unknown-kind' }),
      lastSeenEventId: 7,
      listedOrderIds: ['order-1'],
      detailOrderIds: ['order-1'],
      openedOrderIds: [],
    })

    expect(decision.refreshList).toBe(false)
    expect(decision.refreshDetailOrderId).toBeNull()
  })

  test('normalizes order ids when matching listed/detail/opened sets', () => {
    const decision = decideOrdersInboxEvent({
      event: createEvent({ orderId: 'ORDER-1', eventId: 12 }),
      lastSeenEventId: 7,
      listedOrderIds: ['order-1'],
      detailOrderIds: ['order-1'],
      openedOrderIds: [],
    })

    expect(decision.refreshDetailOrderId).toBe('ORDER-1')
  })
})
