import { Star } from 'lucide-react'
import { formatWorkerName, type TFunction } from './crewAssignmentUtils'
import type { OrdersV2Worker } from '../../ordersV2Api'

type ForemanChoiceProps = {
  worker: OrdersV2Worker
  isForeman: boolean
  isSaving: boolean
  t: TFunction
  onChoose: () => void
}

export function ForemanChoice({ worker, isForeman, isSaving, t, onChoose }: ForemanChoiceProps) {
  const workerName = formatWorkerName(worker)
  const ariaLabel = t('ordersV2.coordinatorFlow.crew.setForemanAriaLabel')
    .replace('{worker}', workerName)

  return (
    <button
      type="button"
      data-testid={`coordinator-flow-foreman-choice-${worker.workerId}`}
      className={[
        'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition',
        isForeman
          ? 'border-warning/60 bg-warning/15 text-warning'
          : 'border-border bg-surface text-muted hover:border-warning/50 hover:text-warning',
      ].join(' ')}
      disabled={isSaving}
      role="radio"
      aria-checked={isForeman}
      aria-label={ariaLabel}
      onClick={onChoose}
    >
      <Star className={isForeman ? 'h-4 w-4 fill-current' : 'h-4 w-4'} aria-hidden="true" />
    </button>
  )
}
