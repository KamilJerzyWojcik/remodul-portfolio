import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { OrdersV2PlanningCalendarItem } from '../ordersV2Api'
import { PlanningSelectedDayPanel } from './PlanningSelectedDayPanel'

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

describe('PlanningSelectedDayPanel', () => {
  test('renders selected day entries with status and next-step hints', () => {
    const onToggleCritical = vi.fn()

    render(
      <MemoryRouter>
        <PlanningSelectedDayPanel
          selectedDate="2026-03-01"
          entries={[
            makeEntry({ orderId: 'order-a', orderNumber: 'ZLV2-A', calendarCompletenessStatus: 'MissingDetails' }),
            makeEntry({
              orderId: 'order-b',
              orderNumber: 'ZLV2-B',
              calendarCompletenessStatus: 'AwaitingModernizationProtocol',
            }),
          ]}
          criticalOnly
          ordersRole="Koordynator"
          language="pl"
          t={(key) => key}
          onToggleCritical={onToggleCritical}
        />
      </MemoryRouter>,
    )

    expect(screen.getByTestId('orders-v2-planning-day-panel')).toBeInTheDocument()
    expect(screen.getAllByTestId('orders-v2-planning-day-panel-entry')).toHaveLength(2)
    expect(screen.getByTestId('orders-v2-planning-day-filter-critical')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('orders-v2-planning-entry-status-order-b')).toHaveTextContent(
      'ordersV2.planning.status.awaitingModernizationProtocol',
    )
    expect(screen.getByTestId('orders-v2-planning-day-panel-next-step-order-b')).toHaveTextContent(
      'ordersV2.planning.nextStep.awaitModernizationProtocol',
    )

    fireEvent.click(screen.getByTestId('orders-v2-planning-day-filter-critical'))
    expect(onToggleCritical).toHaveBeenCalledTimes(1)
  })

  test('shows empty state for selected day without visible entries', () => {
    render(
      <MemoryRouter>
        <PlanningSelectedDayPanel
          selectedDate="2026-03-01"
          entries={[]}
          criticalOnly={false}
          ordersRole="Koordynator"
          language="pl"
          t={(key) => key}
          onToggleCritical={vi.fn()}
        />
      </MemoryRouter>,
    )

    expect(screen.getByText('ordersV2.planning.emptyDay')).toBeInTheDocument()
  })
})
