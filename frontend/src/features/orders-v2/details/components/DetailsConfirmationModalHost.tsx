import { OrdersV2ConfirmationModal } from '../../OrdersV2ConfirmationModal'

export type DetailsConfirmationCopy = {
  actionId: string
  title: string
  description: string
} | null

export function DetailsConfirmationModalHost({
  confirmationCopy,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: {
  confirmationCopy: DetailsConfirmationCopy
  confirmLabel: string
  cancelLabel: string
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <OrdersV2ConfirmationModal
      open={confirmationCopy !== null}
      actionId={confirmationCopy?.actionId ?? ''}
      title={confirmationCopy?.title ?? ''}
      description={confirmationCopy?.description ?? ''}
      confirmLabel={confirmLabel}
      cancelLabel={cancelLabel}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  )
}
