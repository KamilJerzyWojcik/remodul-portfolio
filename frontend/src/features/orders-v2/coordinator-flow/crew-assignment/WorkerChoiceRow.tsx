import { Check, Mail, Phone, User } from 'lucide-react'
import type { OrdersV2Worker } from '../../ordersV2Api'
import { ForemanChoice } from './ForemanChoice'
import { formatWorkerName, type TFunction } from './crewAssignmentUtils'

type WorkerChoiceRowProps = {
  worker: OrdersV2Worker
  isSelected: boolean
  isForeman: boolean
  isSaving: boolean
  t: TFunction
  onToggle: () => void
  onChooseForeman: () => void
}

export function WorkerChoiceRow({
  worker,
  isSelected,
  isForeman,
  isSaving,
  t,
  onToggle,
  onChooseForeman,
}: WorkerChoiceRowProps) {
  const workerName = formatWorkerName(worker)
  const rowClassName = [
    'grid min-h-[5.5rem] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-control border p-3 transition',
    isForeman
      ? 'border-warning/50 bg-warning/10'
      : isSelected
        ? 'border-primary/50 bg-primary/10'
        : 'border-border bg-surface2 hover:bg-surface',
  ].join(' ')

  return (
    <div data-testid={`coordinator-flow-worker-card-${worker.workerId}`} className={rowClassName}>
      <button
        type="button"
        data-testid={`coordinator-flow-worker-toggle-${worker.workerId}`}
        className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-3 text-left"
        disabled={isSaving}
        role="checkbox"
        aria-checked={isSelected}
        aria-label={`${isSelected ? t('ordersV2.coordinatorFlow.crew.removeWorker') : t('ordersV2.coordinatorFlow.crew.addWorker')} ${workerName}`}
        onClick={onToggle}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-ink">
          {isSelected ? (
            <Check className="h-4 w-4 text-primary" aria-hidden="true" />
          ) : (
            <User className="h-4 w-4 text-muted" aria-hidden="true" />
          )}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-ink">{workerName}</span>
          <span className="mt-1 flex min-h-4 flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
            {worker.phone ? (
              <span className="inline-flex items-center gap-1">
                <Phone className="h-3 w-3" aria-hidden="true" />
                {worker.phone}
              </span>
            ) : null}
            {worker.email ? (
              <span className="inline-flex min-w-0 items-center gap-1">
                <Mail className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{worker.email}</span>
              </span>
            ) : null}
          </span>
        </span>
      </button>
      <ForemanChoice
        worker={worker}
        isForeman={isForeman}
        isSaving={isSaving}
        t={t}
        onChoose={onChooseForeman}
      />
    </div>
  )
}
