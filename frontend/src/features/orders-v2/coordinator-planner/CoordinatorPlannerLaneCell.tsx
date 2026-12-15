const PLANNER_ROW_HEIGHT_CLASS = 'h-[9rem]'
const PLANNER_STICKY_COLUMN_CLASS = 'sticky left-0 bg-surface shadow-[10px_0_12px_-12px_rgba(15,23,42,0.28)]'

export function CoordinatorPlannerLaneCell({
  testId,
  title,
  subtitle,
  total,
  totalTestId,
}: {
  testId?: string
  title: string
  subtitle: string
  total: number
  totalTestId: string
}) {
  return (
    <th
      data-testid={testId}
      className={`${PLANNER_STICKY_COLUMN_CLASS} ${PLANNER_ROW_HEIGHT_CLASS} z-10 border-b border-r border-border px-4 py-3 text-left align-top`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="text-lg font-semibold leading-7 text-ink">{title}</div>
        <span
          data-testid={totalTestId}
          className="inline-flex min-w-7 justify-center rounded-full border border-border bg-surface-2 px-2 py-0.5 text-xs font-semibold text-muted"
        >
          {total}
        </span>
      </div>
      <div className="mt-2 text-sm leading-6 text-muted">{subtitle}</div>
    </th>
  )
}
