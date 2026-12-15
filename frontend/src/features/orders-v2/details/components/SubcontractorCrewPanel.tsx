import type { ReactNode } from 'react'

export function SubcontractorCrewPanel({ children }: { children: ReactNode }) {
  return (
    <section data-testid="orders-v2-details-subcontractor-crew" className="rounded-surface border border-border bg-surface2 p-4">
      {children}
    </section>
  )
}
