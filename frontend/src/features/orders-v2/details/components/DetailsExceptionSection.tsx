import { DetailsExceptionPanel } from './DetailsExceptionPanel'

export function DetailsExceptionSection({
  showPendingBanner,
  showDecisionPanel,
  pendingLabel,
  title,
  approveLabel,
  rejectLabel,
  onApprove,
  onReject,
}: {
  showPendingBanner: boolean
  showDecisionPanel: boolean
  pendingLabel: string
  title: string
  approveLabel: string
  rejectLabel: string
  onApprove: () => void
  onReject: () => void
}) {
  if (!showPendingBanner && !showDecisionPanel) {
    return null
  }

  return (
    <>
      {showPendingBanner ? (
        <div
          data-testid="orders-v2-details-exception-pending"
          className="rounded-control border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300"
        >
          {pendingLabel}
        </div>
      ) : null}

      {showDecisionPanel ? (
        <DetailsExceptionPanel
          title={title}
          approveLabel={approveLabel}
          rejectLabel={rejectLabel}
          onApprove={onApprove}
          onReject={onReject}
        />
      ) : null}
    </>
  )
}
