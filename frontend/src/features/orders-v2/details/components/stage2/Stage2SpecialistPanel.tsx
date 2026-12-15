import type { ReactNode } from 'react'

export function Stage2SpecialistPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section data-testid="orders-v2-details-stage-2-specialist" className="rounded-surface border border-border bg-surface2 p-4">
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}
