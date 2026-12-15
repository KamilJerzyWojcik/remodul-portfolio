import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useDetailsConfirmationFlow } from './useDetailsConfirmationFlow'

type ConfirmationFlowArgs = Parameters<typeof useDetailsConfirmationFlow>[0]

function UseDetailsConfirmationFlowHarness({
  isCancelAfterSla = false,
  approveException = vi.fn<ConfirmationFlowArgs['actions']['approveException']>().mockResolvedValue(undefined),
  rejectException = vi.fn<ConfirmationFlowArgs['actions']['rejectException']>().mockResolvedValue(undefined),
  startExecution = vi.fn<ConfirmationFlowArgs['actions']['startExecution']>().mockResolvedValue(undefined),
  markExecutionDone = vi.fn<ConfirmationFlowArgs['actions']['markExecutionDone']>().mockResolvedValue(undefined),
  cancelOrder = vi.fn<ConfirmationFlowArgs['actions']['cancelOrder']>().mockResolvedValue(undefined),
}: {
  isCancelAfterSla?: boolean
  approveException?: ConfirmationFlowArgs['actions']['approveException']
  rejectException?: ConfirmationFlowArgs['actions']['rejectException']
  startExecution?: ConfirmationFlowArgs['actions']['startExecution']
  markExecutionDone?: ConfirmationFlowArgs['actions']['markExecutionDone']
  cancelOrder?: ConfirmationFlowArgs['actions']['cancelOrder']
}) {
  const state = useDetailsConfirmationFlow({
    isCancelAfterSla,
    actions: {
      approveException,
      rejectException,
      startExecution,
      markExecutionDone,
      cancelOrder,
    },
  })

  return (
    <div>
      <div data-testid="is-open">{String(state.confirmationCopy !== null)}</div>
      <div data-testid="action-id">{state.confirmationCopy?.actionId ?? ''}</div>
      <div data-testid="title">{state.confirmationCopy?.title ?? ''}</div>
      <div data-testid="description">{state.confirmationCopy?.description ?? ''}</div>
      <button
        type="button"
        data-testid="open-approve-exception"
        onClick={() => {
          state.openConfirmation('approveException')
        }}
      >
        open approve
      </button>
      <button
        type="button"
        data-testid="open-cancel-order"
        onClick={() => {
          state.openConfirmation('cancelOrder')
        }}
      >
        open cancel
      </button>
      <button
        type="button"
        data-testid="confirm"
        onClick={() => {
          void state.confirmCriticalAction()
        }}
      >
        confirm
      </button>
      <button
        type="button"
        data-testid="close"
        onClick={() => {
          state.closeConfirmation()
        }}
      >
        close
      </button>
    </div>
  )
}

describe('useDetailsConfirmationFlow', () => {
  test('opens approve exception confirmation and dispatches the selected action', async () => {
    const approveException = vi.fn<ConfirmationFlowArgs['actions']['approveException']>().mockResolvedValue(undefined)

    render(<UseDetailsConfirmationFlowHarness approveException={approveException} />)

    fireEvent.click(screen.getByTestId('open-approve-exception'))

    expect(screen.getByTestId('is-open')).toHaveTextContent('true')
    expect(screen.getByTestId('action-id')).toHaveTextContent('approve-exception')
    expect(screen.getByTestId('title')).toHaveTextContent('Potwierdz akceptacje wyjatku')

    fireEvent.click(screen.getByTestId('confirm'))

    await waitFor(() => expect(approveException).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByTestId('is-open')).toHaveTextContent('false'))
  })

  test('uses SLA-specific cancel copy and can close without dispatch', () => {
    const cancelOrder = vi.fn<ConfirmationFlowArgs['actions']['cancelOrder']>().mockResolvedValue(undefined)

    render(
      <UseDetailsConfirmationFlowHarness
        isCancelAfterSla
        cancelOrder={cancelOrder}
      />,
    )

    fireEvent.click(screen.getByTestId('open-cancel-order'))

    expect(screen.getByTestId('action-id')).toHaveTextContent('cancel-order')
    expect(screen.getByTestId('description')).toHaveTextContent(
      'Uwaga: zlecenie jest po SLA, grozi kara 72h po odwolaniu.',
    )

    fireEvent.click(screen.getByTestId('close'))

    expect(cancelOrder).not.toHaveBeenCalled()
    expect(screen.getByTestId('is-open')).toHaveTextContent('false')
  })
})
