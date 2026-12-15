import type { OrdersV2PlanningCalendarItem } from '../ordersV2Api'
import {
  buildFutureDayModels,
  buildFutureSummary,
  buildGridStatusChips,
  buildPriorityEntries,
  entriesForDate,
  groupByDate,
  statusCountsForDay,
} from './planningCalendarVm'

function makeEntry(overrides?: Partial<OrdersV2PlanningCalendarItem>): OrdersV2PlanningCalendarItem {
  return {
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    executionDate: '2026-03-01',
    locationLabel: 'Warszawa',
    specialistLabel: 'Specjalista 1',
    partnerLabel: 'Partner 1',
    businessStatus: 'DoUzupelnienia',
    calendarCompletenessStatus: 'MissingDetails',
    estimateProvided: false,
    subcontractorAssigned: false,
    crewReady: false,
    ...overrides,
  }
}

test('groups entries by execution date', () => {
  const grouped = groupByDate([
    makeEntry({ orderId: 'order-a', executionDate: '2026-03-01' }),
    makeEntry({ orderId: 'order-b', executionDate: '2026-03-01' }),
    makeEntry({ orderId: 'order-c', executionDate: '2026-03-02' }),
  ])

  expect(grouped.get('2026-03-01')).toHaveLength(2)
  expect(grouped.get('2026-03-02')).toHaveLength(1)
})

test('builds priority entries sorted by criticality and order number', () => {
  const entries = buildPriorityEntries([
    makeEntry({ orderId: 'order-complete', orderNumber: 'ZLV2-C', calendarCompletenessStatus: 'Complete' }),
    makeEntry({ orderId: 'order-b', orderNumber: 'ZLV2-B', calendarCompletenessStatus: 'MissingEstimate' }),
    makeEntry({ orderId: 'order-a', orderNumber: 'ZLV2-A', calendarCompletenessStatus: 'MissingDetails' }),
  ])

  expect(entries.map((entry) => entry.orderNumber)).toEqual(['ZLV2-A', 'ZLV2-B'])
})

test('selects and sorts entries for a single date', () => {
  const grouped = groupByDate([
    makeEntry({ orderId: 'order-c', orderNumber: 'ZLV2-C', executionDate: '2026-03-03', calendarCompletenessStatus: 'Complete' }),
    makeEntry({ orderId: 'order-a', orderNumber: 'ZLV2-A', executionDate: '2026-03-03', calendarCompletenessStatus: 'MissingDetails' }),
  ])

  expect(entriesForDate(grouped, '2026-03-03').map((entry) => entry.orderNumber)).toEqual(['ZLV2-A', 'ZLV2-C'])
})

test('builds non-zero grid chips from status counts', () => {
  const chips = buildGridStatusChips(
    statusCountsForDay([
      makeEntry({ calendarCompletenessStatus: 'MissingDetails' }),
      makeEntry({ orderId: 'order-2', calendarCompletenessStatus: 'Complete' }),
      makeEntry({ orderId: 'order-3', calendarCompletenessStatus: 'Complete' }),
    ]),
  )

  expect(chips.map((chip) => chip.key)).toEqual(['missing-details', 'complete'])
  expect(chips[0]?.value).toBe(1)
  expect(chips[1]?.value).toBe(2)
})

test('builds future day models with preview, hidden count and summary', () => {
  const futureByDate = groupByDate([
    makeEntry({ orderId: 'future-2', orderNumber: 'ZLV2-B', executionDate: '2026-03-20', calendarCompletenessStatus: 'Complete' }),
    makeEntry({ orderId: 'future-1', orderNumber: 'ZLV2-A', executionDate: '2026-03-20', calendarCompletenessStatus: 'MissingDetails' }),
    makeEntry({ orderId: 'future-3', orderNumber: 'ZLV2-C', executionDate: '2026-03-20', calendarCompletenessStatus: 'MissingEstimate' }),
    makeEntry({ orderId: 'future-4', orderNumber: 'ZLV2-D', executionDate: '2026-03-21', calendarCompletenessStatus: 'Invoiced' }),
  ])

  const futureDays = buildFutureDayModels(futureByDate, 2)

  expect(futureDays[0]?.iso).toBe('2026-03-20')
  expect(futureDays[0]?.preview.map((entry) => entry.orderNumber)).toEqual(['ZLV2-A', 'ZLV2-C'])
  expect(futureDays[0]?.hiddenCount).toBe(1)
  expect(futureDays[0]?.criticalCount).toBe(2)
  expect(buildFutureSummary(futureDays)).toEqual({
    dates: 2,
    orders: 4,
    needsAction: 2,
  })
})
