import { Check, ChevronsUpDown } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { OrdersV2CoordinatorFlowStepId, OrdersV2CoordinatorTimeline, OrdersV2CoordinatorTimelineStepStatus } from '../ordersV2Api'
import { buildCoordinatorFlowViewModel } from './coordinatorFlowModel'
import { coordinatorStepTitleKey } from './coordinatorFlowText'

// Slice 10 — sidebar stepper polish.
//
// Done steps render compact (icon + title + summary) so the coordinator
// can focus on the active step. The active row is the largest element on
// the rail (border-accent + status pill). A toggle at the top hides all
// done rows when the trail gets long; we default to hidden once >= 3 are
// done so a fresh order keeps the full context visible.
//
// All transitions use Tailwind's `motion-reduce:` modifier so
// prefers-reduced-motion users see the snapped state.

type Translator = (key: string) => string

export function CoordinatorStepper({
  timeline,
  activeStepId,
  t,
}: {
  timeline: OrdersV2CoordinatorTimeline
  activeStepId: OrdersV2CoordinatorFlowStepId
  t: Translator
}) {
  const viewModel = useMemo(() => buildCoordinatorFlowViewModel(timeline), [timeline])
  const doneCount = viewModel.steps.filter((step) => step.status === 'complete').length
  const [hideDone, setHideDone] = useState<boolean>(() => doneCount >= 3)

  const visibleSteps = hideDone
    ? viewModel.steps.filter((step) => step.status !== 'complete' || step.stepId === activeStepId)
    : viewModel.steps

  return (
    <aside
      className="hidden min-w-0 rounded-surface border border-border bg-surface p-3 shadow-sm xl:block"
      data-testid="coordinator-flow-stepper"
    >
      {doneCount >= 1 ? (
        <button
          type="button"
          data-testid="coordinator-flow-stepper-toggle-done"
          aria-expanded={!hideDone}
          onClick={() => setHideDone((prev) => !prev)}
          className="mb-2 inline-flex w-full items-center justify-between rounded-surface border border-border bg-surface2 px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-surface motion-reduce:transition-none"
        >
          <span>
            {t('ordersV2.coordinatorFlow.stepper.doneCountPrefix')}: {doneCount}
          </span>
          <span className="inline-flex items-center gap-1">
            {hideDone
              ? t('ordersV2.coordinatorFlow.stepper.showAll')
              : t('ordersV2.coordinatorFlow.stepper.hideDone')}
            <ChevronsUpDown className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </button>
      ) : null}

      <ol className="grid gap-1">
        {visibleSteps.map((step) => {
          const isActive = step.stepId === activeStepId
          const isComplete = step.status === 'complete'

          if (isActive) {
            return (
              <li key={step.stepId} className="min-w-0">
                <div
                  data-testid={`coordinator-flow-stepper-${step.stepId}`}
                  data-state="active"
                  className="rounded-surface border border-accent/40 bg-accent/5 px-3 py-2.5 shadow-sm transition motion-reduce:transition-none"
                >
                  <div className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
                    {t('ordersV2.coordinatorFlow.stepStatus.active')}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-ink">
                    {t(coordinatorStepTitleKey(step.stepId))}
                  </div>
                </div>
              </li>
            )
          }

          if (isComplete) {
            return (
              <li key={step.stepId} className="min-w-0">
                <div
                  data-testid={`coordinator-flow-stepper-${step.stepId}`}
                  data-state="complete"
                  className="flex min-w-0 items-start gap-2 rounded-surface px-3 py-1.5 text-xs text-muted"
                >
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-ink">
                      {t(coordinatorStepTitleKey(step.stepId))}
                    </div>
                    <div className="truncate text-xs text-muted">
                      {t(stepperSummaryKey(step.stepId))}
                    </div>
                  </div>
                </div>
              </li>
            )
          }

          return (
            <li key={step.stepId} className="min-w-0">
              <div
                data-testid={`coordinator-flow-stepper-${step.stepId}`}
                data-state={step.status}
                className="rounded-surface px-3 py-2 text-muted"
              >
                <div className="text-sm font-medium">{t(coordinatorStepTitleKey(step.stepId))}</div>
                <div className="text-xs">{t(stepStatusKey(step.status))}</div>
              </div>
            </li>
          )
        })}
      </ol>
    </aside>
  )
}

function stepStatusKey(status: OrdersV2CoordinatorTimelineStepStatus): string {
  return `ordersV2.coordinatorFlow.stepStatus.${status}`
}

function stepperSummaryKey(stepId: OrdersV2CoordinatorFlowStepId): string {
  return `ordersV2.coordinatorFlow.stepper.summary.${stepId}`
}
