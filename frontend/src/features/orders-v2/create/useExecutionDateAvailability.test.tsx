import { render, screen, waitFor } from '@testing-library/react'
import { useExecutionDateAvailability } from './useExecutionDateAvailability'

type ExecutionDateAvailabilityArgs = Parameters<typeof useExecutionDateAvailability>[0]

function UseExecutionDateAvailabilityHarness({
  getOrderDateAvailability,
  initialTodayIso,
}: {
  getOrderDateAvailability: ExecutionDateAvailabilityArgs['getOrderDateAvailability']
  initialTodayIso?: string
}) {
  const state = useExecutionDateAvailability({    executorCompanyId: 'contractor-1',
    executionDate: '2026-02-22',
    calendarMonthOffset: 0,
    getOrderDateAvailability,
    initialTodayIso,
  })

  return (
    <div>
      <div data-testid="requires-exception">{String(state.requiresCoordinatorExceptionApproval)}</div>
      <div data-testid="calendar-range-from">{state.calendarRange.from}</div>
      <div data-testid="months-count">{String(state.calendarMonths.length)}</div>
      <div data-testid="disabled-count">{String(state.disabledDates.size)}</div>
    </div>
  )
}

test('loads availability and exposes derived calendar state', async () => {
  const getOrderDateAvailability = vi.fn<ExecutionDateAvailabilityArgs['getOrderDateAvailability']>().mockResolvedValue({
    currentDate: '2026-02-20',
    suggestedDate: '2026-03-03',
    disabledDates: ['2026-02-22'],
    reasons: [{ date: '2026-02-22', codes: ['leadTime'] }],
  })

  render(
    <UseExecutionDateAvailabilityHarness
      getOrderDateAvailability={getOrderDateAvailability}
      initialTodayIso="2026-02-20"
    />,
  )

  await waitFor(() => expect(getOrderDateAvailability).toHaveBeenCalled())
  await waitFor(() => expect(screen.getByTestId('requires-exception')).toHaveTextContent('true'))
  expect(screen.getByTestId('calendar-range-from')).toHaveTextContent('2026-02-20')
  expect(screen.getByTestId('months-count')).not.toHaveTextContent('0')
  expect(screen.getByTestId('disabled-count')).toHaveTextContent('1')
})
