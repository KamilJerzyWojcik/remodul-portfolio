import { describe, expect, test } from 'vitest'
import { buildCoordinatorTodayBoard } from './coordinatorTodayBoard'
import type { OrdersV2PlanningCalendarItem } from '../ordersV2Api'

function makeEntry(overrides?: Partial<OrdersV2PlanningCalendarItem>): OrdersV2PlanningCalendarItem {
  return {
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    executionDate: '2026-03-01',
    locationLabel: 'Warszawa, ul. Kwiatowa 2',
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

describe('buildCoordinatorTodayBoard', () => {
  test('bucketuje dzien koordynatora pod realny workflow', () => {
    const board = buildCoordinatorTodayBoard([
      makeEntry({
        orderId: 'order-t72',
        orderNumber: 'ZLV2-T72',
        businessStatus: 'Kara72h',
        calendarCompletenessStatus: 'MissingDetails',
      }),
      makeEntry({
        orderId: 'order-estimate',
        orderNumber: 'ZLV2-EST',
        businessStatus: 'Gotowe72h',
        calendarCompletenessStatus: 'MissingEstimate',
      }),
      makeEntry({
        orderId: 'order-delegate',
        orderNumber: 'ZLV2-DEL',
        businessStatus: 'Gotowe72h',
        calendarCompletenessStatus: 'MissingEstimate',
        executionDate: '2026-03-02',
      }),
      makeEntry({
        orderId: 'order-crew',
        orderNumber: 'ZLV2-CREW',
        businessStatus: 'Gotowe72h',
        calendarCompletenessStatus: 'MissingEstimate',
        estimateProvided: true,
        subcontractorAssigned: false,
        crewReady: false,
      }),
      makeEntry({
        orderId: 'order-awaiting-subcontractor-crew',
        orderNumber: 'ZLV2-SUB',
        businessStatus: 'Gotowe72h',
        calendarCompletenessStatus: 'MissingEstimate',
        estimateProvided: true,
        subcontractorAssigned: true,
        crewReady: false,
      }),
      makeEntry({
        orderId: 'order-ready',
        orderNumber: 'ZLV2-READY',
        businessStatus: 'Gotowe72h',
        calendarCompletenessStatus: 'Complete',
        estimateProvided: true,
        crewReady: true,
      }),
      makeEntry({
        orderId: 'order-work-documentation',
        orderNumber: 'ZLV2-PROT',
        businessStatus: 'WystawianieFaktury',
        calendarCompletenessStatus: 'AwaitingModernizationProtocol',
      }),
      makeEntry({
        orderId: 'order-invoice',
        orderNumber: 'ZLV2-INV',
        businessStatus: 'WystawianieFaktury',
        calendarCompletenessStatus: 'Complete',
      }),
      makeEntry({
        orderId: 'order-payment',
        orderNumber: 'ZLV2-PAY',
        businessStatus: 'FakturaWystawiona',
        calendarCompletenessStatus: 'Invoiced',
      }),
    ])

    expect(board.summaryBuckets).toEqual([
      expect.objectContaining({
        id: 'waiting-specialist',
        count: 1,
        actionLabelKey: 'ordersV2.planning.todayBoard.action.fillDetails',
      }),
      expect.objectContaining({
        id: 'estimate-and-crew',
        count: 2,
        actionLabelKey: 'ordersV2.planning.todayBoard.action.addEstimate',
      }),
      expect.objectContaining({
        id: 'missing-crew',
        count: 2,
        actionLabelKey: 'ordersV2.planning.todayBoard.action.assignCrew',
      }),
      expect.objectContaining({
        id: 'missing-work-documentations',
        count: 1,
        actionLabelKey: 'ordersV2.planning.nextStep.awaitModernizationProtocol',
      }),
      expect.objectContaining({
        id: 'ready-to-invoice',
        count: 1,
        actionLabelKey: 'ordersV2.planning.todayBoard.action.issueInvoice',
      }),
    ])

    expect(board.focusSections).toEqual([
      expect.objectContaining({
        id: 't72-risk',
        count: 1,
        entries: [expect.objectContaining({ orderId: 'order-t72' })],
      }),
      expect.objectContaining({
        id: 'missing-crew',
        count: 2,
        entries: [
          expect.objectContaining({ orderId: 'order-crew' }),
          expect.objectContaining({ orderId: 'order-awaiting-subcontractor-crew' }),
        ],
      }),
      expect.objectContaining({
        id: 'awaiting-payment',
        count: 1,
        entries: [expect.objectContaining({ orderId: 'order-payment' })],
      }),
    ])

    expect(board.quickPaths).toEqual([
      expect.objectContaining({
        id: 'fill-details',
        count: 1,
        actionLabelKey: 'ordersV2.planning.todayBoard.action.fillDetails',
        firstEntry: expect.objectContaining({ orderId: 'order-t72' }),
      }),
      expect.objectContaining({
        id: 'add-estimate',
        count: 2,
        actionLabelKey: 'ordersV2.planning.todayBoard.action.addEstimate',
        firstEntry: expect.objectContaining({ orderId: 'order-estimate' }),
      }),
      expect.objectContaining({
        id: 'assign-crew',
        count: 1,
        actionLabelKey: 'ordersV2.planning.todayBoard.action.assignCrew',
        firstEntry: expect.objectContaining({ orderId: 'order-crew' }),
      }),
      expect.objectContaining({
        id: 'delegate',
        count: 2,
        actionLabelKey: 'ordersV2.planning.todayBoard.action.delegate',
        firstEntry: expect.objectContaining({ orderId: 'order-estimate' }),
      }),
      expect.objectContaining({
        id: 'start-execution',
        count: 1,
        actionLabelKey: 'ordersV2.planning.todayBoard.action.startExecution',
        firstEntry: expect.objectContaining({ orderId: 'order-ready' }),
      }),
      expect.objectContaining({
        id: 'upload-work-documentations',
        count: 1,
        actionLabelKey: 'ordersV2.planning.todayBoard.action.uploadWorkDocumentations',
        firstEntry: expect.objectContaining({ orderId: 'order-work-documentation' }),
      }),
      expect.objectContaining({
        id: 'issue-invoice',
        count: 1,
        actionLabelKey: 'ordersV2.planning.todayBoard.action.issueInvoice',
        firstEntry: expect.objectContaining({ orderId: 'order-invoice' }),
      }),
      expect.objectContaining({
        id: 'close-after-payment',
        count: 1,
        actionLabelKey: 'ordersV2.planning.todayBoard.action.closeAfterPayment',
        firstEntry: expect.objectContaining({ orderId: 'order-payment' }),
      }),
    ])
  })

  test('promuje karte do startu realizacji, gdy backend zwrocil kompletne dane dla Gotowe72h', () => {
    const board = buildCoordinatorTodayBoard([
      makeEntry({
        orderId: 'order-not-ready',
        orderNumber: 'ZLV2-NOT-READY',
        businessStatus: 'Gotowe72h',
        calendarCompletenessStatus: 'Complete',
        estimateProvided: true,
        crewReady: true,
      }),
    ])

    expect(board.quickPaths.find((item) => item.id === 'start-execution')?.count).toBe(1)
    expect(board.summaryBuckets.find((item) => item.id === 'ready-to-invoice')?.count).toBe(0)
    expect(board.quickPaths.find((item) => item.id === 'issue-invoice')?.count).toBe(0)
  })

  test('rozroznia statusy review i poprawki partnera dla podpisanej dokumentacji prac', () => {
    const board = buildCoordinatorTodayBoard([
      makeEntry({
        orderId: 'order-review',
        orderNumber: 'ZLV2-REVIEW',
        businessStatus: 'WystawianieFaktury',
        calendarCompletenessStatus: 'AwaitingModernizationProtocol',
      }),
      makeEntry({
        orderId: 'order-revision',
        orderNumber: 'ZLV2-REVISION',
        businessStatus: 'WystawianieFaktury',
        calendarCompletenessStatus: 'AwaitingModernizationProtocol',
      }),
    ])

    const reviewEntry = board.summaryBuckets.find((item) => item.id === 'missing-work-documentations')?.firstEntry
    expect(board.summaryBuckets.find((item) => item.id === 'missing-work-documentations')).toEqual(
      expect.objectContaining({
        count: 2,
      }),
    )
    expect(board.quickPaths.find((item) => item.id === 'upload-work-documentations')?.count).toBe(2)
    expect(reviewEntry?.statusLabelKey).toBe('ordersV2.planning.status.awaitingModernizationProtocol')
    expect(reviewEntry?.actionLabelKey).toBe('ordersV2.planning.nextStep.awaitModernizationProtocol')
    expect(board.quickPaths.find((item) => item.id === 'upload-work-documentations')?.firstEntry?.statusLabelKey).toBe(
      'ordersV2.planning.status.awaitingModernizationProtocol',
    )
  })
})
