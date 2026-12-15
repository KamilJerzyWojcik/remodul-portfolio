import { fireEvent, render, screen } from '@testing-library/react'
import { DetailsDangerZoneSection } from './DetailsDangerZoneSection'

describe('DetailsDangerZoneSection', () => {
  test('renders danger zone copy and forwards cancel action', () => {
    const cancelOrder = vi.fn()

    render(
      <DetailsDangerZoneSection
        vm={{
          title: 'ordersV2.details.dangerZoneTitle',
          description: 'ordersV2.details.dangerZoneDescription',
          isCancelDisabled: false,
        }}
        actionsVm={{
          cancelOrder,
        }}
        t={(key) => key}
      />,
    )

    expect(screen.getByTestId('orders-v2-danger-zone')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-danger-zone')).toHaveTextContent('ordersV2.details.dangerZoneTitle')
    expect(screen.getByTestId('orders-v2-danger-zone')).toHaveTextContent('ordersV2.details.dangerZoneDescription')

    fireEvent.click(screen.getByTestId('orders-v2-danger-cancel-order'))

    expect(cancelOrder).toHaveBeenCalledTimes(1)
  })

  test('disables cancel button when page is saving', () => {
    render(
      <DetailsDangerZoneSection
        vm={{
          title: 'ordersV2.details.dangerZoneTitle',
          description: 'ordersV2.details.dangerZoneDescription',
          isCancelDisabled: true,
        }}
        actionsVm={{
          cancelOrder: () => {},
        }}
        t={(key) => key}
      />,
    )

    expect(screen.getByTestId('orders-v2-danger-cancel-order')).toBeDisabled()
  })
})
