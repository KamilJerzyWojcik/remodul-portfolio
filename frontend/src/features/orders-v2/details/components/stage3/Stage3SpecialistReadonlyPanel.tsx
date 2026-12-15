import type { ReactNode } from 'react'

export function Stage3SpecialistReadonlyPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section data-testid="orders-v2-details-stage-3-specialist-readonly" className="rounded-surface border border-border bg-surface2 p-4">
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  )
}
