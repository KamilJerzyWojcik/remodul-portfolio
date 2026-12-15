import { fireEvent, render, screen } from '@testing-library/react'
import { DetailsExceptionSection } from './DetailsExceptionSection'

describe('DetailsExceptionSection', () => {
  test('renders only the pending banner when the decision panel is hidden', () => {
    render(
      <DetailsExceptionSection
        showPendingBanner
        showDecisionPanel={false}
        pendingLabel="oczekuje"
        title="decyzja"
        approveLabel="Akceptuj"
        rejectLabel="Odrzuc"
        onApprove={vi.fn()}
        onReject={vi.fn()}
      />,
    )

    expect(screen.getByTestId('orders-v2-details-exception-pending')).toHaveTextContent('oczekuje')
    expect(screen.queryByTestId('orders-v2-details-exception-panel')).not.toBeInTheDocument()
  })

  test('renders the decision panel for coordinator and delegates actions', () => {
    const onApprove = vi.fn()
    const onReject = vi.fn()

    render(
      <DetailsExceptionSection
        showPendingBanner
        showDecisionPanel
        pendingLabel="oczekuje"
        title="decyzja"
        approveLabel="Akceptuj"
        rejectLabel="Odrzuc"
        onApprove={onApprove}
        onReject={onReject}
      />,
    )

    fireEvent.click(screen.getByTestId('orders-v2-exception-approve'))
    fireEvent.click(screen.getByTestId('orders-v2-exception-reject'))

    expect(screen.getByTestId('orders-v2-details-exception-panel')).toBeInTheDocument()
    expect(onApprove).toHaveBeenCalledTimes(1)
    expect(onReject).toHaveBeenCalledTimes(1)
  })
})
