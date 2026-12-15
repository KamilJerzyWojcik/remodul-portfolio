import { AlertCircle, ArrowRight, CheckCircle2 } from 'lucide-react'
import { Button } from '../../../shared/ui/Button'
import type { CoordinatorPlannerActionVm } from './coordinatorPlannerDetailsVm'

type CoordinatorPlannerActionCardProps = {
  action: CoordinatorPlannerActionVm
  t: (key: string) => string
  onPrimaryAction: () => void
  compact?: boolean
}

export function CoordinatorPlannerActionCard({
  action,
  t,
  onPrimaryAction,
  compact = false,
}: CoordinatorPlannerActionCardProps) {
  return (
    <section
      data-testid="orders-v2-coordinator-planner-action-card"
      className="rounded-control border border-primary/25 bg-primary/5 p-4"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-xs font-semibold uppercase text-primary">
            {t('ordersV2.coordinatorPlanner.nextAction')}
          </p>
          <p
            data-testid="orders-v2-coordinator-planner-focus-next-step"
            className="text-sm font-semibold text-ink"
          >
            {t(action.titleKey)}
          </p>
          {!compact && (
            <p className="text-sm text-muted">
              {t(action.descriptionKey)}
            </p>
          )}
          <p className="text-xs font-medium text-muted">
            {t(action.statusKey)}
          </p>
        </div>
      </div>
      {action.blockerKeys.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs text-muted">
          {action.blockerKeys.map((blockerKey) => (
            <li key={blockerKey} className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span>{t(blockerKey)}</span>
            </li>
          ))}
        </ul>
      )}
      <Button
        variant="default"
        className="mt-4 w-full"
        onClick={onPrimaryAction}
      >
        {t('ordersV2.coordinatorPlanner.openOrder')}
        <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
      </Button>
    </section>
  )
}
