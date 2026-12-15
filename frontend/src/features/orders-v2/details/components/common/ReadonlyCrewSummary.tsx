export function ReadonlyCrewSummary({
  foremanLabel,
  workersLabel,
  testIdPrefix,
  foremanTitle,
  workersTitle,
  foremanTestId,
  workersTestId,
}: {
  foremanLabel: string
  workersLabel: string
  testIdPrefix: string
  foremanTitle: string
  workersTitle: string
  foremanTestId?: string
  workersTestId?: string
}) {
  return (
    <div
      data-testid={`${testIdPrefix}-readonly`}
      className="mt-3 grid gap-3"
    >
      <dl className="grid gap-3 text-sm text-ink">
        <div className="rounded-control border border-border bg-surface/40 p-3">
          <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            {foremanTitle}
          </dt>
          <dd
            data-testid={foremanTestId ?? `${testIdPrefix}-foreman`}
            className="mt-2 min-w-0 break-words text-sm font-medium leading-6 text-ink"
          >
            {foremanLabel}
          </dd>
        </div>
        <div className="rounded-control border border-border bg-surface/40 p-3">
          <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            {workersTitle}
          </dt>
          <dd
            data-testid={workersTestId ?? `${testIdPrefix}-workers`}
            className="mt-2 min-w-0 break-words text-sm font-medium leading-6 text-ink"
          >
            {workersLabel}
          </dd>
        </div>
      </dl>
    </div>
  )
}
