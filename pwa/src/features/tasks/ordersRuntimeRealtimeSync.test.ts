import { describe, expect, test } from 'vitest'
import type { OrdersRealtimeEvent } from './ordersRealtime'
import {
  ORDERS_REALTIME_CHANGE_KIND,
  isDetailInvalidatingChangeKind,
  isStaleOrdersRealtimeEvent,
  maxLastSeenRealtimeEventId,
  nextLastSeenRealtimeEventId,
  normalizeOrdersRuntimeOrderId,
  shouldRefreshOrderDetailFromRealtime,
  shouldRunOrdersRealtimeCatchUp,
} from './ordersRuntimeRealtimeSync'

function createEvent(overrides: Partial<OrdersRealtimeEvent> = {}): OrdersRealtimeEvent {
  return {
    eventId: 5,
    orderId: 'order-1',
    changeKind: ORDERS_REALTIME_CHANGE_KIND.Workflow,
    workflowVersion: 1,
    workDocumentationFingerprint: null,
    occurredAtUtc: '2026-04-10T12:00:00.000Z',
    ...overrides,
  }
}

describe('normalizeOrdersRuntimeOrderId', () => {
  test('trims and lowercases', () => {
    expect(normalizeOrdersRuntimeOrderId('  Order-ABC  ')).toBe('order-abc')
  })
})

describe('nextLastSeenRealtimeEventId', () => {
  test('keeps current when event id is missing or non-positive', () => {
    expect(nextLastSeenRealtimeEventId(7, createEvent({ eventId: null }))).toBe(7)
    expect(nextLastSeenRealtimeEventId(7, createEvent({ eventId: 0 }))).toBe(7)
    expect(nextLastSeenRealtimeEventId(null, createEvent({ eventId: 0 }))).toBeNull()
  })

  test('advances to the larger of current and event id', () => {
    expect(nextLastSeenRealtimeEventId(7, createEvent({ eventId: 9 }))).toBe(9)
    expect(nextLastSeenRealtimeEventId(9, createEvent({ eventId: 7 }))).toBe(9)
    expect(nextLastSeenRealtimeEventId(null, createEvent({ eventId: 9 }))).toBe(9)
  })
})

describe('maxLastSeenRealtimeEventId', () => {
  test('returns the defined value when one side is null', () => {
    expect(maxLastSeenRealtimeEventId(null, 4)).toBe(4)
    expect(maxLastSeenRealtimeEventId(4, null)).toBe(4)
    expect(maxLastSeenRealtimeEventId(null, null)).toBeNull()
  })

  test('returns the maximum when both are defined', () => {
    expect(maxLastSeenRealtimeEventId(3, 8)).toBe(8)
    expect(maxLastSeenRealtimeEventId(8, 3)).toBe(8)
  })
})

describe('isStaleOrdersRealtimeEvent', () => {
  test('treats events at or below the cursor as stale', () => {
    expect(isStaleOrdersRealtimeEvent(7, createEvent({ eventId: 7 }))).toBe(true)
    expect(isStaleOrdersRealtimeEvent(7, createEvent({ eventId: 6 }))).toBe(true)
  })

  test('treats newer events as fresh', () => {
    expect(isStaleOrdersRealtimeEvent(7, createEvent({ eventId: 8 }))).toBe(false)
  })

  test('never marks volatile events (missing or non-positive id) as stale', () => {
    expect(isStaleOrdersRealtimeEvent(7, createEvent({ eventId: null }))).toBe(false)
    expect(isStaleOrdersRealtimeEvent(7, createEvent({ eventId: 0 }))).toBe(false)
  })

  test('never stale when no cursor exists yet', () => {
    expect(isStaleOrdersRealtimeEvent(null, createEvent({ eventId: 1 }))).toBe(false)
  })
})

describe('isDetailInvalidatingChangeKind', () => {
  test('accepts the four known change kinds', () => {
    expect(isDetailInvalidatingChangeKind(ORDERS_REALTIME_CHANGE_KIND.Workflow)).toBe(true)
    expect(isDetailInvalidatingChangeKind(ORDERS_REALTIME_CHANGE_KIND.WorkDocumentationPdf)).toBe(true)
    expect(isDetailInvalidatingChangeKind(ORDERS_REALTIME_CHANGE_KIND.WorkDocumentationApproval)).toBe(true)
    expect(isDetailInvalidatingChangeKind(ORDERS_REALTIME_CHANGE_KIND.ModernizationProtocol)).toBe(true)
  })

  test('rejects unknown change kinds', () => {
    expect(isDetailInvalidatingChangeKind('something-else')).toBe(false)
    expect(isDetailInvalidatingChangeKind('')).toBe(false)
  })
})

describe('shouldRunOrdersRealtimeCatchUp', () => {
  test('runs only while connected or in error', () => {
    expect(shouldRunOrdersRealtimeCatchUp('connected')).toBe(true)
    expect(shouldRunOrdersRealtimeCatchUp('error')).toBe(true)
    expect(shouldRunOrdersRealtimeCatchUp('idle')).toBe(false)
    expect(shouldRunOrdersRealtimeCatchUp('connecting')).toBe(false)
    expect(shouldRunOrdersRealtimeCatchUp('reconnecting')).toBe(false)
  })
})

describe('shouldRefreshOrderDetailFromRealtime', () => {
  test('refreshes when the order has a currently held detail', () => {
    expect(
      shouldRefreshOrderDetailFromRealtime({
        event: createEvent({ orderId: 'order-1' }),
        currentDetailOrderIds: ['order-1'],
      }),
    ).toBe(true)
  })

  test('refreshes when the order detail is opened even if not listed', () => {
    expect(
      shouldRefreshOrderDetailFromRealtime({
        event: createEvent({ orderId: 'order-9' }),
        currentDetailOrderIds: [],
        openedOrderIds: ['order-9'],
      }),
    ).toBe(true)
  })

  test('refreshes a listed order for a detail-invalidating change kind', () => {
    expect(
      shouldRefreshOrderDetailFromRealtime({
        event: createEvent({ orderId: 'order-2', changeKind: ORDERS_REALTIME_CHANGE_KIND.WorkDocumentationApproval }),
        currentDetailOrderIds: [],
        listedOrderIds: ['order-2'],
      }),
    ).toBe(true)
  })

  test('does not refresh an unknown order that is neither listed, opened nor detailed', () => {
    expect(
      shouldRefreshOrderDetailFromRealtime({
        event: createEvent({ orderId: 'order-new' }),
        currentDetailOrderIds: ['order-1'],
        listedOrderIds: ['order-1'],
        openedOrderIds: [],
      }),
    ).toBe(false)
  })

  test('ignores events without an order id', () => {
    expect(
      shouldRefreshOrderDetailFromRealtime({
        event: createEvent({ orderId: '' }),
        currentDetailOrderIds: ['order-1'],
      }),
    ).toBe(false)
  })
})
