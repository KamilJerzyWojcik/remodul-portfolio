import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { OrdersV2PlanningCalendarItem } from '../ordersV2Api'
import { PlanningPriorityPanel } from './PlanningPriorityPanel'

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

describe('PlanningPriorityPanel', () => {
  test('renders priority queue with next-step hints', () => {
    render(
      <MemoryRouter>
        <PlanningPriorityPanel
          entries={[
            makeEntry({ orderId: 'order-a', orderNumber: 'ZLV2-A', calendarCompletenessStatus: 'MissingDetails' }),
            makeEntry({ orderId: 'order-b', orderNumber: 'ZLV2-B', calendarCompletenessStatus: 'MissingEstimate' }),
          ]}
          ordersRole="Koordynator"
          language="pl"
          t={(key) => key}
        />
      </MemoryRouter>,
    )

    expect(screen.getByTestId('orders-v2-planning-priority-list')).toBeInTheDocument()
    expect(screen.getAllByTestId('orders-v2-planning-priority-item')).toHaveLength(2)
    expect(screen.getByTestId('orders-v2-planning-priority-next-step-order-a')).toHaveTextContent(
      'ordersV2.planning.nextStep.fillDetails',
    )
    expect(screen.getByTestId('orders-v2-planning-priority-next-step-order-b')).toHaveTextContent(
      'ordersV2.planning.nextStep.addEstimate',
    )
  })

  test('shows empty state without priority entries', () => {
    render(
      <MemoryRouter>
        <PlanningPriorityPanel entries={[]} ordersRole="Koordynator" language="pl" t={(key) => key} />
      </MemoryRouter>,
    )

    expect(screen.getByText('ordersV2.planning.priority.empty')).toBeInTheDocument()
  })
})
