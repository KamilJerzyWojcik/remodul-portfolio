import { useMemo, useState } from 'react'
import type { OrdersV2Worker } from '../../ordersV2Api'
import { CrewEditSheet } from './CrewEditSheet'
import { SelectedCrewSummary } from './SelectedCrewSummary'
import { matchesWorkerSearch, type TFunction } from './crewAssignmentUtils'

type CrewAssignmentBuilderProps = {
  workers: OrdersV2Worker[]
  selectedWorkers: OrdersV2Worker[]
  foremanWorker: OrdersV2Worker | null
  foremanWorkerId: string | null
  workerIds: string[]
  isSaving: boolean
  t: TFunction
  onToggleWorker: (workerId: string) => void
  onChooseForeman: (workerId: string) => void
}

export function CrewAssignmentBuilder({
  workers,
  selectedWorkers,
  foremanWorker,
  foremanWorkerId,
  workerIds,
  isSaving,
  t,
  onToggleWorker,
  onChooseForeman,
}: CrewAssignmentBuilderProps) {
  const [query, setQuery] = useState('')
  const [isSheetOpen, setIsSheetOpen] = useState(false)
  const filteredWorkers = useMemo(
    () => workers.filter((worker) => matchesWorkerSearch(worker, query)),
    [query, workers],
  )

  return (
    <>
      <SelectedCrewSummary
        selectedWorkers={selectedWorkers}
        foremanWorker={foremanWorker}
        foremanWorkerId={foremanWorkerId}
        isSaving={isSaving}
        t={t}
        onEdit={() => setIsSheetOpen(true)}
        onToggleWorker={onToggleWorker}
      />
      <CrewEditSheet
        open={isSheetOpen}
        workers={workers}
        filteredWorkers={filteredWorkers}
        query={query}
        selectedWorkerIds={workerIds}
        foremanWorkerId={foremanWorkerId}
        isSaving={isSaving}
        t={t}
        onOpenChange={setIsSheetOpen}
        onQueryChange={setQuery}
        onToggleWorker={onToggleWorker}
        onChooseForeman={onChooseForeman}
      />
    </>
  )
}
