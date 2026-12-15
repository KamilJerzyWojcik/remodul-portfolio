import { Search, Users } from 'lucide-react'
import { Button } from '../../../../shared/ui/Button'
import { Input } from '../../../../shared/ui/Input'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '../../../../shared/ui/Sheet'
import type { OrdersV2Worker } from '../../ordersV2Api'
import { WorkerChoiceRow } from './WorkerChoiceRow'
import type { TFunction } from './crewAssignmentUtils'

type CrewEditSheetProps = {
  open: boolean
  workers: OrdersV2Worker[]
  filteredWorkers: OrdersV2Worker[]
  query: string
  selectedWorkerIds: string[]
  foremanWorkerId: string | null
  isSaving: boolean
  t: TFunction
  onOpenChange: (open: boolean) => void
  onQueryChange: (value: string) => void
  onToggleWorker: (workerId: string) => void
  onChooseForeman: (workerId: string) => void
}

export function CrewEditSheet({
  open,
  workers,
  filteredWorkers,
  query,
  selectedWorkerIds,
  foremanWorkerId,
  isSaving,
  t,
  onOpenChange,
  onQueryChange,
  onToggleWorker,
  onChooseForeman,
}: CrewEditSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="grid h-full w-full max-w-none grid-rows-[auto_minmax(0,1fr)_auto] gap-5 overflow-hidden sm:w-[min(100vw-2rem,38rem)] sm:max-w-[38rem]"
      >
        <SheetHeader>
          <SheetTitle>{t('ordersV2.coordinatorFlow.crew.editCrewTitle')}</SheetTitle>
          <SheetDescription>{t('ordersV2.coordinatorFlow.crew.workerPickerHint')}</SheetDescription>
        </SheetHeader>

        <section
          data-testid="coordinator-flow-worker-list"
          className="flex min-h-0 flex-col gap-4"
          aria-label={t('ordersV2.coordinatorFlow.crew.workersLabel')}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-semibold text-ink">{t('ordersV2.coordinatorFlow.crew.workersLabel')}</div>
            <div
              data-testid="coordinator-flow-worker-results-count"
              className="inline-flex min-h-8 items-center gap-2 rounded-full border border-border bg-surface2 px-3 text-xs font-semibold text-muted"
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{filteredWorkers.length}</span>
              <span>{t('ordersV2.coordinatorFlow.crew.resultsCountLabel')}</span>
            </div>
          </div>

          <Input
            id="coordinator-flow-worker-search"
            testId="coordinator-flow-worker-search"
            label={t('ordersV2.coordinatorFlow.crew.searchLabel')}
            placeholder={t('ordersV2.coordinatorFlow.crew.searchPlaceholder')}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
          />

          {workers.length === 0 ? (
            <EmptyCrew t={t} />
          ) : filteredWorkers.length === 0 ? (
            <NoSearchResults t={t} />
          ) : (
            <div className="grid min-h-0 flex-1 content-start gap-2 overflow-y-auto pr-1">
              {filteredWorkers.map((worker) => (
                <WorkerChoiceRow
                  key={worker.workerId}
                  worker={worker}
                  isSelected={selectedWorkerIds.includes(worker.workerId)}
                  isForeman={foremanWorkerId === worker.workerId}
                  isSaving={isSaving}
                  t={t}
                  onToggle={() => onToggleWorker(worker.workerId)}
                  onChooseForeman={() => onChooseForeman(worker.workerId)}
                />
              ))}
            </div>
          )}
        </section>

        <SheetFooter>
          <Button
            type="button"
            testId="coordinator-flow-crew-edit-done"
            onClick={() => onOpenChange(false)}
          >
            {t('ordersV2.coordinatorFlow.crew.done')}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

function EmptyCrew({ t }: { t: TFunction }) {
  return (
    <div className="rounded-surface border border-dashed border-border bg-surface2 px-4 py-6 text-center">
      <Users className="mx-auto h-8 w-8 text-muted" aria-hidden="true" />
      <p className="mt-2 text-sm font-semibold text-ink">{t('ordersV2.coordinatorFlow.crew.emptyCrewTitle')}</p>
      <p className="mt-1 text-sm text-muted">{t('ordersV2.coordinatorFlow.crew.emptyCrewDescription')}</p>
    </div>
  )
}

function NoSearchResults({ t }: { t: TFunction }) {
  return (
    <div
      data-testid="coordinator-flow-worker-no-results"
      className="rounded-surface border border-dashed border-border bg-surface2 px-4 py-6 text-center"
    >
      <Search className="mx-auto h-8 w-8 text-muted" aria-hidden="true" />
      <p className="mt-2 text-sm font-semibold text-ink">{t('ordersV2.coordinatorFlow.crew.noSearchResultsTitle')}</p>
      <p className="mt-1 text-sm text-muted">{t('ordersV2.coordinatorFlow.crew.noSearchResultsDescription')}</p>
    </div>
  )
}
