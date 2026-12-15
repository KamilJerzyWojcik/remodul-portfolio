import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { OrdersV2PlanningCalendarItem } from '../ordersV2Api'
import { parseIsoDate } from './planningCalendarDate'
import { PlanningFuturePanel } from './PlanningFuturePanel'

function makeEntry(overrides?: Partial<OrdersV2PlanningCalendarItem>): OrdersV2PlanningCalendarItem {
  return {
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    executionDate: '2026-03-20',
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

describe('PlanningFuturePanel', () => {
  test('renders future cards and delegates actions', () => {
    const onToggle = vi.fn()
    const onOpenDay = vi.fn()
    const firstDayEntries = [
      makeEntry({ orderId: 'future-order-1', orderNumber: 'ZLV2-F1' }),
      makeEntry({ orderId: 'future-order-2', orderNumber: 'ZLV2-F2', calendarCompletenessStatus: 'MissingEstimate' }),
      makeEntry({ orderId: 'future-order-3', orderNumber: 'ZLV2-F3', calendarCompletenessStatus: 'Complete' }),
      makeEntry({ orderId: 'future-order-4', orderNumber: 'ZLV2-F4', calendarCompletenessStatus: 'Invoiced' }),
    ]

    render(
      <MemoryRouter>
        <PlanningFuturePanel
          open
          days={[
            {
              iso: '2026-03-20',
              entries: firstDayEntries,
              preview: firstDayEntries.slice(0, 3),
              hiddenCount: 1,
              criticalCount: 2,
            },
          ]}
          summary={{ dates: 1, orders: 4, needsAction: 2 }}
          selectedDate="2026-03-20"
          todayRefDate={parseIsoDate('2026-03-01')}
          ordersRole="Koordynator"
          language="pl"
          t={(key) => key}
          onToggle={onToggle}
          onOpenDay={onOpenDay}
        />
      </MemoryRouter>,
    )

    expect(screen.getByTestId('orders-v2-planning-future-toggle')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-planning-future-summary')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-planning-future-preview-2026-03-20-future-order-1')).toHaveTextContent(
      'Warszawa, ul. Kwiatowa 2',
    )
    expect(screen.getByText('+1')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('orders-v2-planning-future-toggle'))
    fireEvent.click(screen.getByTestId('orders-v2-planning-future-show-day-2026-03-20'))

    expect(onToggle).toHaveBeenCalledTimes(1)
    expect(onOpenDay).toHaveBeenCalledWith('2026-03-20')
  })

  test('shows empty state when future list is open without entries', () => {
    render(
      <MemoryRouter>
        <PlanningFuturePanel
          open
          days={[]}
          summary={{ dates: 0, orders: 0, needsAction: 0 }}
          selectedDate="2026-03-20"
          todayRefDate={parseIsoDate('2026-03-01')}
          ordersRole="Koordynator"
          language="pl"
          t={(key) => key}
          onToggle={vi.fn()}
          onOpenDay={vi.fn()}
        />
      </MemoryRouter>,
    )

    expect(screen.getByTestId('orders-v2-planning-future-list')).toBeInTheDocument()
    expect(screen.getByText('ordersV2.planning.future.empty')).toBeInTheDocument()
  })
})
