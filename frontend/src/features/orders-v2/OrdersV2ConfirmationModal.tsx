import { Button } from '../../shared/ui/Button'

export function OrdersV2ConfirmationModal({
  open,
  actionId,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: {
  open: boolean
  actionId: string
  title: string
  description: string
  confirmLabel: string
  cancelLabel: string
  onConfirm: () => void
  onCancel: () => void
}) {
  if (!open) return null

  return (
    <div
      data-testid="orders-v2-confirmation-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
    >
      <div
        data-testid="orders-v2-confirmation-modal"
        className="w-full max-w-lg rounded-surface border border-border bg-surface p-5 shadow-xl"
        role="dialog"
        aria-modal="true"
      >
        <div data-testid="orders-v2-confirmation-title" data-action={actionId} className="text-lg font-semibold text-ink">
          {title}
        </div>
        <p className="mt-2 text-sm text-muted">{description}</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" testId="orders-v2-confirmation-cancel" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button type="button" testId="orders-v2-confirmation-confirm" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
