export function PlanningKpiCard({
  testId,
  label,
  value,
  toneClass,
}: {
  testId: string
  label: string
  value: number
  toneClass: string
}) {
  return (
    <article data-testid={testId} className={`rounded-control border px-3 py-2 ${toneClass}`}>
      <div className="text-[11px] font-semibold uppercase tracking-wide">{label}</div>
      <div className="mt-1 text-2xl font-bold leading-none">{value}</div>
    </article>
  )
}
