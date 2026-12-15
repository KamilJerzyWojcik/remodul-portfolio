import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useSpecialistCreateForm } from './useSpecialistCreateForm'

const t = (key: string) => key
type SpecialistCreateFormArgs = Parameters<typeof useSpecialistCreateForm>[0]

function UseSpecialistCreateFormHarness({
  hasActiveContractExecutor = true,
  createOrderV2 = vi.fn<SpecialistCreateFormArgs['createOrderV2']>(),
  transitionOrderV2 = vi.fn<SpecialistCreateFormArgs['transitionOrderV2']>(),
  navigateToDetails = vi.fn<SpecialistCreateFormArgs['navigateToDetails']>(),
}: {
  hasActiveContractExecutor?: boolean
  createOrderV2?: SpecialistCreateFormArgs['createOrderV2']
  transitionOrderV2?: SpecialistCreateFormArgs['transitionOrderV2']
  navigateToDetails?: SpecialistCreateFormArgs['navigateToDetails']
}) {
  const form = useSpecialistCreateForm({
    t,    hasActiveContractExecutor,
    createOrderV2,
    transitionOrderV2,
    navigateToDetails,
  })

  return (
    <div>
      <div data-testid="calendar-open">{String(form.calendarOpen)}</div>
      <div data-testid="partner-error">{form.errors.partnerId ?? ''}</div>
      <button type="button" data-testid="submit-draft" onClick={() => void form.submit('draft')}>
        draft
      </button>
      <button
        type="button"
        data-testid="fill-valid-form"
        onClick={() => {
          form.setExecutorCompanyId('contractor-1')
          form.setPartnerId('partner-1')
          form.setLocation('Warszawa')
          form.setSapNumber('SAP-1')
          form.selectExecutionDate('2026-02-28')
        }}
      >
        fill
      </button>
      <button type="button" data-testid="submit-next" onClick={() => void form.submit('next')}>
        next
      </button>
    </div>
  )
}

test('opens calendar and exposes partner error when validation fails', async () => {
  render(<UseSpecialistCreateFormHarness />)

  fireEvent.click(screen.getByTestId('submit-draft'))

  await waitFor(() => expect(screen.getByTestId('calendar-open')).toHaveTextContent('true'))
  expect(screen.getByTestId('partner-error')).toHaveTextContent('Partner jest wymagany.')
})

test('submits valid form and navigates to created order after next action', async () => {
  const createOrderV2 = vi
    .fn<SpecialistCreateFormArgs['createOrderV2']>()
    .mockResolvedValue({ orderId: 'order-1' } as never)
  const transitionOrderV2 = vi
    .fn<SpecialistCreateFormArgs['transitionOrderV2']>()
    .mockResolvedValue({} as never)
  const navigateToDetails = vi.fn<SpecialistCreateFormArgs['navigateToDetails']>()

  render(
    <UseSpecialistCreateFormHarness
      createOrderV2={createOrderV2}
      transitionOrderV2={transitionOrderV2}
      navigateToDetails={navigateToDetails}
    />,
  )

  fireEvent.click(screen.getByTestId('fill-valid-form'))
  fireEvent.click(screen.getByTestId('submit-next'))

  await waitFor(() => expect(createOrderV2).toHaveBeenCalledTimes(1))
  expect(transitionOrderV2).toHaveBeenCalledWith('order-1', 'SubmitMinimumData')
  expect(navigateToDetails).toHaveBeenCalledWith('order-1')
})
