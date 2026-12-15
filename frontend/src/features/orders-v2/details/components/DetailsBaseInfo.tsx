import type { ReactNode } from 'react'

export function DetailsBaseInfo({
  rows,
}: {
  rows: Array<{ label: string; value: ReactNode; testId: string }>
}) {
  return (
    <dl data-testid="orders-v2-details-base-info" className="grid gap-2 text-sm text-ink">
      {rows.map((row) => (
        <div key={row.testId} className="grid grid-cols-[180px_1fr] gap-2">
          <dt>{row.label}</dt>
          <dd data-testid={row.testId}>{row.value}</dd>
        </div>
      ))}
    </dl>
  )
}
