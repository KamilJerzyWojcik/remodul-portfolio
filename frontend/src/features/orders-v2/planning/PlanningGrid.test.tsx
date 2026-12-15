import { fireEvent, render, screen, within } from '@testing-library/react'
import type { OrdersV2PlanningCalendarItem } from '../ordersV2Api'
import { parseIsoDate } from './planningCalendarDate'
import { PlanningGrid } from './PlanningGrid'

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

describe('PlanningGrid', () => {
  test('renders calendar controls, status chips and compact preview', () => {
    const onGoToToday = vi.fn()
    const onShiftWeek = vi.fn()
    const onSelectDate = vi.fn()
    const entriesByDate = new Map<string, OrdersV2PlanningCalendarItem[]>([
      [
        '2026-03-01',
        [
          makeEntry({ orderId: 'order-a', orderNumber: 'ZLV2-A', calendarCompletenessStatus: 'MissingDetails' }),
          makeEntry({ orderId: 'order-b', orderNumber: 'ZLV2-B', calendarCompletenessStatus: 'Complete' }),
          makeEntry({ orderId: 'order-c', orderNumber: 'ZLV2-C', calendarCompletenessStatus: 'Complete' }),
        ],
      ],
    ])

    render(
      <PlanningGrid
        range={{ from: '2026-03-01', to: '2026-03-14', days: ['2026-03-01', '2026-03-02'] }}
        selectedDate="2026-03-01"
        entriesByDate={entriesByDate}
        todayRefDate={parseIsoDate('2026-03-01')}
        language="pl"
        t={(key) => key}
        onGoToToday={onGoToToday}
        onShiftWeek={onShiftWeek}
        onSelectDate={onSelectDate}
      />,
    )

    expect(screen.getByTestId('orders-v2-planning-calendar')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-planning-range-label')).toHaveTextContent('01 marca - 14 marca')

    const dayWithOrders = screen.getByTestId('orders-v2-planning-grid-day-2026-03-01')
    expect(within(dayWithOrders).getByTestId('orders-v2-planning-grid-status-2026-03-01-missing-details')).toBeInTheDocument()
    expect(within(dayWithOrders).getByTestId('orders-v2-planning-grid-status-2026-03-01-complete')).toBeInTheDocument()
    expect(within(dayWithOrders).queryByTestId('orders-v2-planning-grid-status-2026-03-01-missing-estimate')).not.toBeInTheDocument()
    expect(within(dayWithOrders).getAllByTestId('orders-v2-planning-grid-preview-item')).toHaveLength(1)
    expect(within(dayWithOrders).getByTestId('orders-v2-planning-grid-preview-location-order-a')).toHaveTextContent(
      'Warszawa, ul. Kwiatowa 2',
    )
    expect(within(dayWithOrders).getByTestId('orders-v2-planning-grid-preview-more-2026-03-01')).toHaveTextContent('+2')

    fireEvent.click(screen.getByTestId('orders-v2-planning-nav-prev-week'))
    fireEvent.click(screen.getByTestId('orders-v2-planning-nav-today'))
    fireEvent.click(screen.getByTestId('orders-v2-planning-nav-next-week'))
    fireEvent.click(dayWithOrders)

    expect(onShiftWeek).toHaveBeenNthCalledWith(1, -1)
    expect(onGoToToday).toHaveBeenCalledTimes(1)
    expect(onShiftWeek).toHaveBeenNthCalledWith(2, 1)
    expect(onSelectDate).toHaveBeenCalledWith('2026-03-01')
  })
})
