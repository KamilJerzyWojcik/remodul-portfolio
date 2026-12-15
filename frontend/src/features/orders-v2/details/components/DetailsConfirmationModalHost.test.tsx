import { fireEvent, render, screen } from '@testing-library/react'
import { DetailsConfirmationModalHost } from './DetailsConfirmationModalHost'

describe('DetailsConfirmationModalHost', () => {
  test('renders confirmation modal when copy is present and forwards actions', () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()

    render(
      <DetailsConfirmationModalHost
        confirmationCopy={{
          actionId: 'cancel-order',
          title: 'Potwierdz odwolanie zlecenia',
          description: 'Odwolanie zatrzymuje zlecenie.',
        }}
        confirmLabel="Potwierdz"
        cancelLabel="Anuluj"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    )

    expect(screen.getByTestId('orders-v2-confirmation-modal')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-confirmation-title')).toHaveAttribute('data-action', 'cancel-order')

    fireEvent.click(screen.getByTestId('orders-v2-confirmation-confirm'))
    fireEvent.click(screen.getByTestId('orders-v2-confirmation-cancel'))

    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  test('does not render modal when there is no active confirmation', () => {
    render(
      <DetailsConfirmationModalHost
        confirmationCopy={null}
        confirmLabel="Potwierdz"
        cancelLabel="Anuluj"
        onConfirm={() => {}}
        onCancel={() => {}}
      />,
    )

    expect(screen.queryByTestId('orders-v2-confirmation-modal')).not.toBeInTheDocument()
  })
})
