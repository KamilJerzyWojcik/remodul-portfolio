import { Button } from '../../../../shared/ui/Button'

export function DetailsExceptionPanel({
  title,
  approveLabel,
  rejectLabel,
  onApprove,
  onReject,
}: {
  title: string
  approveLabel: string
  rejectLabel: string
  onApprove: () => void
  onReject: () => void
}) {
  return (
    <section
      data-testid="orders-v2-details-exception-panel"
      className="rounded-surface border border-border bg-surface2 p-4"
    >
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" testId="orders-v2-exception-approve" onClick={onApprove}>
          {approveLabel}
        </Button>
        <Button
          type="button"
          variant="secondary"
          testId="orders-v2-exception-reject"
          onClick={onReject}
        >
          {rejectLabel}
        </Button>
      </div>
    </section>
  )
}
