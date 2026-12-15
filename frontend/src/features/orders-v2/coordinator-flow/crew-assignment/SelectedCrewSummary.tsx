import { Star, Trash2, Users } from 'lucide-react'
import { Badge } from '../../../../shared/ui/Badge'
import { Button } from '../../../../shared/ui/Button'
import type { OrdersV2Worker } from '../../ordersV2Api'
import { formatWorkerName, type TFunction } from './crewAssignmentUtils'

type SelectedCrewSummaryProps = {
  selectedWorkers: OrdersV2Worker[]
  foremanWorker: OrdersV2Worker | null
  foremanWorkerId: string | null
  isSaving: boolean
  t: TFunction
  onEdit: () => void
  onToggleWorker: (workerId: string) => void
}

export function SelectedCrewSummary({
  selectedWorkers,
  foremanWorker,
  foremanWorkerId,
  isSaving,
  t,
  onEdit,
  onToggleWorker,
}: SelectedCrewSummaryProps) {
  return (
    <section
      data-testid="coordinator-flow-selected-crew-panel"
      className="grid gap-4 rounded-surface border border-border bg-surface2 p-4"
      aria-label={t('ordersV2.coordinatorFlow.crew.selectedPanelTitle')}
    >
      <div data-testid="coordinator-flow-crew-summary" className="grid gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-ink">{t('ordersV2.coordinatorFlow.crew.selectedPanelTitle')}</div>
            <p className="mt-1 text-sm text-muted">{t('ordersV2.coordinatorFlow.crew.selectedPanelHint')}</p>
          </div>
          <Badge variant="outline" size="sm" className="gap-2">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{selectedWorkers.length}</span>
          </Badge>
        </div>

        <div
          data-testid="coordinator-flow-foreman-slot"
          className={foremanWorker
            ? 'rounded-control border border-warning/50 bg-warning/10 p-3'
            : 'rounded-control border border-dashed border-border bg-surface p-3'}
        >
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
            <Star className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
            {t('ordersV2.coordinatorFlow.crew.foremanSummaryLabel')}
          </div>
          {foremanWorker ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-ink">{formatWorkerName(foremanWorker)}</span>
              <Badge
                variant="warning"
                size="sm"
                testId={`coordinator-flow-worker-foreman-badge-${foremanWorker.workerId}`}
                className="gap-1"
              >
                <Star className="h-3 w-3" aria-hidden="true" />
                {t('ordersV2.coordinatorFlow.crew.foremanBadge')}
              </Badge>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted">{t('ordersV2.coordinatorFlow.crew.noForeman')}</p>
          )}
        </div>
      </div>

      {selectedWorkers.length === 0 ? (
        <div className="rounded-control border border-dashed border-border bg-surface px-3 py-4 text-sm text-muted">
          {t('ordersV2.coordinatorFlow.crew.emptySelectedCrew')}
        </div>
      ) : (
        <div className="grid gap-2">
          {selectedWorkers.map((worker) => (
            <SelectedCrewMember
              key={worker.workerId}
              worker={worker}
              isForeman={foremanWorkerId === worker.workerId}
              isSaving={isSaving}
              t={t}
              onRemove={() => onToggleWorker(worker.workerId)}
            />
          ))}
        </div>
      )}

      <Button
        type="button"
        variant="outline"
        testId="coordinator-flow-crew-edit-open"
        disabled={isSaving}
        onClick={onEdit}
      >
        <Users className="h-4 w-4" aria-hidden="true" />
        {t('ordersV2.coordinatorFlow.crew.editCrew')}
      </Button>
    </section>
  )
}

function SelectedCrewMember({
  worker,
  isForeman,
  isSaving,
  t,
  onRemove,
}: {
  worker: OrdersV2Worker
  isForeman: boolean
  isSaving: boolean
  t: TFunction
  onRemove: () => void
}) {
  const workerName = formatWorkerName(worker)

  return (
    <div
      data-testid={`coordinator-flow-selected-worker-${worker.workerId}`}
      className={[
        'grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-control border bg-surface p-3',
        isForeman ? 'border-warning/50' : 'border-border',
      ].join(' ')}
    >
      <div className="min-w-0">
        <div className="truncate text-sm font-semibold text-ink">{workerName}</div>
        <div className="mt-1 text-xs text-muted">
          {isForeman
            ? t('ordersV2.coordinatorFlow.crew.foremanBadge')
            : t('ordersV2.coordinatorFlow.crew.selectedBadge')}
        </div>
      </div>
      <button
        type="button"
        data-testid={`coordinator-flow-selected-worker-remove-${worker.workerId}`}
        className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-control border border-border bg-surface2 text-muted transition hover:bg-surface"
        disabled={isSaving}
        aria-label={`${t('ordersV2.coordinatorFlow.crew.removeWorker')} ${workerName}`}
        onClick={onRemove}
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  )
}
