import { Sparkles } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { OrdersV2CoordinatorFlowStepId } from '../ordersV2Api'

// Slice 10 — "TWOJ RUCH" banner sitting above the active step content.
//
// Two roles:
//   1. Tell the coordinator in one sentence what to do next (the step
//      panels are dense; the banner is the quick read).
//   2. Move keyboard focus onto the first interactive control inside the
//      active panel once it mounts. That second part is wired through the
//      `panelRef` prop — we look for the first button or link with the
//      `coordinator-flow-*` test id and call .focus() on it. Honors
//      prefers-reduced-motion by skipping the smooth scroll.

type Translator = (key: string) => string

const NON_ACTIONABLE_STEPS: ReadonlyArray<OrdersV2CoordinatorFlowStepId> = [
  'waitingForSpecialistData',
  'completed',
]

export function CoordinatorActionBanner({
  activeStepId,
  panelRef,
  t,
}: {
  activeStepId: OrdersV2CoordinatorFlowStepId
  panelRef: React.RefObject<HTMLElement | null>
  t: Translator
}) {
  const lastFocusedStepRef = useRef<OrdersV2CoordinatorFlowStepId | null>(null)

  useEffect(() => {
    if (lastFocusedStepRef.current === activeStepId) return
    const panel = panelRef.current
    if (!panel) return

    const target = panel.querySelector<HTMLElement>(
      [
        'button[data-testid^="coordinator-flow-"]:not([disabled])',
        'a[data-testid^="coordinator-flow-"]',
        'input[data-testid^="coordinator-flow-"]:not([disabled])',
      ].join(', '),
    )

    if (target) {
      target.focus({ preventScroll: true })
      lastFocusedStepRef.current = activeStepId
    }
  }, [activeStepId, panelRef])

  if (NON_ACTIONABLE_STEPS.includes(activeStepId)) {
    return null
  }

  return (
    <div
      data-testid="coordinator-flow-action-banner"
      className="flex items-start gap-3 rounded-surface border border-accent/40 bg-accent/5 px-4 py-3 transition motion-reduce:transition-none"
    >
      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
      <div className="min-w-0">
        <div className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
          {t('ordersV2.coordinatorFlow.actionBanner.eyebrow')}
        </div>
        <p className="mt-1 text-sm font-medium text-ink">
          {t(`ordersV2.coordinatorFlow.actionBanner.${activeStepId}`)}
        </p>
      </div>
    </div>
  )
}
