import { fireEvent, render, screen } from '@testing-library/react'
import { SpecialistExecutionDatePicker } from './SpecialistExecutionDatePicker'
import type { CalendarMonth } from './specialistCreateCalendar'

const t = (key: string) => key

const months: CalendarMonth[] = [
  {
    key: '2026-2',
    label: 'February 2026',
    leadingBlankDays: 0,
    cells: [
      { iso: '2026-02-20', dayOfMonth: 20 },
      { iso: '2026-02-21', dayOfMonth: 21 },
    ],
  },
]

test('renders trigger, selected date and forwards calendar actions', () => {
  const formVm = {
    executionDate: '2026-02-20',
    formattedExecutionDate: '20.02.2026',
    error: undefined,
    calendarOpen: true,
    calendarMonthOffset: 1,
    toggleCalendar: vi.fn(),
    showPreviousCalendarWindow: vi.fn(),
    showNextCalendarWindow: vi.fn(),
    selectExecutionDate: vi.fn(),
  }
  const calendarVm = {
    t,
    calendarMonths: months,
    disabledDates: new Set(['2026-02-21']),
    requiresCoordinatorExceptionApproval: true,
    isAvailabilityLoading: false,
    availabilityError: null,
  }

  render(
    <SpecialistExecutionDatePicker
      formVm={formVm}
      calendarVm={calendarVm}
    />,
  )

  expect(screen.getByTestId('orders-v2-create-execution-date')).toHaveTextContent('20.02.2026')
  expect(screen.getByTestId('orders-v2-create-exception-approval-banner')).toBeInTheDocument()
  fireEvent.click(screen.getByTestId('orders-v2-create-execution-date-trigger'))
  fireEvent.click(screen.getByTestId('orders-v2-create-calendar-prev-months'))
  fireEvent.click(screen.getByTestId('orders-v2-create-calendar-next-months'))
  fireEvent.click(screen.getByTestId('orders-v2-create-calendar-day-2026-02-20'))

  expect(formVm.toggleCalendar).toHaveBeenCalledTimes(1)
  expect(formVm.showPreviousCalendarWindow).toHaveBeenCalledTimes(1)
  expect(formVm.showNextCalendarWindow).toHaveBeenCalledTimes(1)
  expect(formVm.selectExecutionDate).toHaveBeenCalledWith('2026-02-20')
})
