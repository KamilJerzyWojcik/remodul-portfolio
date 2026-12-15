import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { OrdersV2PlanningCalendarItem } from '../ordersV2Api'
import { usePlanningCalendarPage } from './usePlanningCalendarPage'
import type { OrdersV2RealtimeConnection, OrdersV2RealtimeEvent } from '../realtime/ordersV2Realtime'

type PlanningCalendarPageArgs = Parameters<typeof usePlanningCalendarPage>[0]

function makeFakeRealtime() {
  let onChange: ((event: OrdersV2RealtimeEvent) => void) | null = null
  const create = (): OrdersV2RealtimeConnection => ({
    start: vi.fn().mockResolvedValue(undefined),
    startActorInbox: vi.fn((cb: (event: OrdersV2RealtimeEvent) => void) => {
      onChange = cb
      return Promise.resolve()
    }),
    stop: vi.fn().mockResolvedValue(undefined),
  })
  return { create, emit: (orderId: string) => onChange?.({ orderId, changeKind: 'workflow' }) }
}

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

function UsePlanningCalendarPageHarness({
  todayOverrideIso,
  listPlanningCalendar = vi.fn().mockResolvedValue([]) as PlanningCalendarPageArgs['listPlanningCalendar'],
  listPlanningCalendarFuture = vi.fn().mockResolvedValue([]) as PlanningCalendarPageArgs['listPlanningCalendarFuture'],
  createRealtimeConnection = makeFakeRealtime().create,
}: {
  todayOverrideIso?: string
  listPlanningCalendar?: PlanningCalendarPageArgs['listPlanningCalendar']
  listPlanningCalendarFuture?: PlanningCalendarPageArgs['listPlanningCalendarFuture']
  createRealtimeConnection?: PlanningCalendarPageArgs['createRealtimeConnection']
}) {
  const state = usePlanningCalendarPage({
    todayOverrideIso,
    listPlanningCalendar,
    listPlanningCalendarFuture,
    createRealtimeConnection,
  })

  return (
    <div>
      <div data-testid="range-from">{state.range.from}</div>
      <div data-testid="selected-date">{state.selectedDate}</div>
      <div data-testid="anchor-today">{state.anchorTodayIso}</div>
      <div data-testid="pending-today">{state.pendingTodayIso ?? ''}</div>
      <div data-testid="future-open">{String(state.futureOpen)}</div>
      <div data-testid="day-modal-iso">{state.dayModalIso ?? ''}</div>
      <div data-testid="entries-count">{String(state.entries.length)}</div>
      <div data-testid="future-entries-count">{String(state.futureEntries.length)}</div>
      <button type="button" data-testid="next-week" onClick={() => state.shiftWeek(1)}>
        next
      </button>
      <button type="button" data-testid="today" onClick={state.goToToday}>
        today
      </button>
      <button type="button" data-testid="toggle-future" onClick={state.toggleFutureOpen}>
        toggle future
      </button>
      <button type="button" data-testid="select-date" onClick={() => state.selectDate('2026-03-20')}>
        select date
      </button>
      <button type="button" data-testid="open-day-modal" onClick={() => state.openDayModal('2026-03-20')}>
        open modal
      </button>
      <button type="button" data-testid="apply-new-day" onClick={state.applyNewDay}>
        apply new day
      </button>
      <button type="button" data-testid="close-day-modal" onClick={state.closeDayModal}>
        close modal
      </button>
    </div>
  )
}

test('loads planning data and handles window navigation plus modal state', async () => {
  const listPlanningCalendar = vi
    .fn<PlanningCalendarPageArgs['listPlanningCalendar']>()
    .mockResolvedValue([makeEntry({ orderId: 'order-a' })])
  const listPlanningCalendarFuture = vi
    .fn<PlanningCalendarPageArgs['listPlanningCalendarFuture']>()
    .mockResolvedValue([makeEntry({ orderId: 'future-a', executionDate: '2026-03-20' })])

  render(
    <UsePlanningCalendarPageHarness
      todayOverrideIso="2026-03-01"
      listPlanningCalendar={listPlanningCalendar}
      listPlanningCalendarFuture={listPlanningCalendarFuture}
    />,
  )

  await waitFor(() => expect(listPlanningCalendar).toHaveBeenCalledTimes(1))
  expect(screen.getByTestId('range-from')).toHaveTextContent('2026-03-01')
  expect(screen.getByTestId('selected-date')).toHaveTextContent('2026-03-01')
  await waitFor(() => expect(screen.getByTestId('entries-count')).toHaveTextContent('1'))
  expect(screen.getByTestId('future-entries-count')).toHaveTextContent('1')

  fireEvent.click(screen.getByTestId('next-week'))

  await waitFor(() => expect(listPlanningCalendar).toHaveBeenCalledTimes(2))
  expect(screen.getByTestId('range-from')).toHaveTextContent('2026-03-08')
  expect(screen.getByTestId('selected-date')).toHaveTextContent('2026-03-08')

  fireEvent.click(screen.getByTestId('toggle-future'))
  expect(screen.getByTestId('future-open')).toHaveTextContent('true')

  fireEvent.click(screen.getByTestId('open-day-modal'))
  expect(screen.getByTestId('day-modal-iso')).toHaveTextContent('2026-03-20')
  expect(screen.getByTestId('selected-date')).toHaveTextContent('2026-03-20')

  fireEvent.click(screen.getByTestId('close-day-modal'))
  expect(screen.getByTestId('day-modal-iso')).toHaveTextContent('')

  fireEvent.click(screen.getByTestId('today'))
  await waitFor(() => expect(screen.getByTestId('selected-date')).toHaveTextContent('2026-03-01'))
})

test('refreshes calendar entries live when an OrderChanged event arrives', async () => {
  const realtime = makeFakeRealtime()
  const listPlanningCalendar = vi
    .fn<PlanningCalendarPageArgs['listPlanningCalendar']>()
    .mockResolvedValue([makeEntry()])
  const listPlanningCalendarFuture = vi
    .fn<PlanningCalendarPageArgs['listPlanningCalendarFuture']>()
    .mockResolvedValue([])

  render(
    <UsePlanningCalendarPageHarness
      todayOverrideIso="2026-03-01"
      listPlanningCalendar={listPlanningCalendar}
      listPlanningCalendarFuture={listPlanningCalendarFuture}
      createRealtimeConnection={realtime.create}
    />,
  )

  await waitFor(() => expect(listPlanningCalendar).toHaveBeenCalledTimes(1))

  realtime.emit('order-1')

  await waitFor(() => expect(listPlanningCalendar).toHaveBeenCalledTimes(2))
})

test('detects midnight rollover and applies new day state', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(new Date(2026, 2, 1, 23, 58, 0))

  const listPlanningCalendar = vi.fn<PlanningCalendarPageArgs['listPlanningCalendar']>().mockResolvedValue([])
  const listPlanningCalendarFuture = vi.fn<PlanningCalendarPageArgs['listPlanningCalendarFuture']>().mockResolvedValue([])

  render(
    <UsePlanningCalendarPageHarness
      listPlanningCalendar={listPlanningCalendar}
      listPlanningCalendarFuture={listPlanningCalendarFuture}
    />,
  )

  await waitFor(() => expect(listPlanningCalendar).toHaveBeenCalledTimes(1))
  expect(screen.getByTestId('anchor-today')).toHaveTextContent('2026-03-01')

  vi.setSystemTime(new Date(2026, 2, 2, 0, 1, 0))
  act(() => {
    vi.advanceTimersByTime(60_000)
  })

  await waitFor(() => expect(screen.getByTestId('pending-today')).toHaveTextContent('2026-03-02'))

  fireEvent.click(screen.getByTestId('apply-new-day'))

  await waitFor(() => expect(listPlanningCalendar).toHaveBeenCalledTimes(2))
  expect(screen.getByTestId('anchor-today')).toHaveTextContent('2026-03-02')
  expect(screen.getByTestId('selected-date')).toHaveTextContent('2026-03-02')
  expect(screen.getByTestId('pending-today')).toHaveTextContent('')

  vi.useRealTimers()
})
