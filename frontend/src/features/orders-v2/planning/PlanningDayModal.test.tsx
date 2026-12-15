import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { OrdersV2PlanningCalendarItem } from '../ordersV2Api'
import { PlanningDayModal } from './PlanningDayModal'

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

describe('PlanningDayModal', () => {
  test('does not render when closed', () => {
    render(
      <MemoryRouter>
        <PlanningDayModal
          openIso={null}
          entries={[]}
          ordersRole="Koordynator"
          language="pl"
          t={(key) => key}
          onClose={vi.fn()}
        />
      </MemoryRouter>,
    )

    expect(screen.queryByTestId('orders-v2-planning-day-modal')).not.toBeInTheDocument()
  })

  test('renders full day list and closes on entry click or close button', () => {
    const onClose = vi.fn()

    render(
      <MemoryRouter>
        <PlanningDayModal
          openIso="2026-03-20"
          entries={[
            makeEntry(),
            makeEntry({
              orderId: 'order-2',
              orderNumber: 'ZLV2-2',
              calendarCompletenessStatus: 'MissingEstimate',
            }),
          ]}
          ordersRole="Koordynator"
          language="pl"
          t={(key) => key}
          onClose={onClose}
        />
      </MemoryRouter>,
    )

    expect(screen.getByTestId('orders-v2-planning-day-modal')).toBeInTheDocument()
    expect(screen.getAllByTestId('orders-v2-planning-day-modal-entry')).toHaveLength(2)
    expect(screen.getByText('ZLV2-1')).toBeInTheDocument()
    expect(screen.getByText('ZLV2-2')).toBeInTheDocument()

    fireEvent.click(screen.getByText('ZLV2-1'))
    expect(onClose).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByTestId('orders-v2-planning-day-modal-close'))
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
