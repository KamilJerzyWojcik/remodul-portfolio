import { Button } from '../../../../../shared/ui/Button'
import { Select } from '../../../../../shared/ui/Select'
import type { OrdersV2Worker } from '../../../ordersV2Api'
import { SubcontractorCrewPanel } from '../SubcontractorCrewPanel'

export type SubcontractorExecutionDetailsVm = {
  location: string
  executionDate: string
  coordinatorContact: string
}

export type SubcontractorExecutionFormVm = {
  isEditing: boolean
  workers: OrdersV2Worker[]
  foremanWorkerId: string
  workerIds: string[]
  isWorkersDropdownOpen: boolean
  selectedWorkers: OrdersV2Worker[]
  foremanLabel: string
  workerLabels: string
  error: string | null
  completed: boolean
}

export type SubcontractorExecutionActionsVm = {
  setForemanWorkerId: (workerId: string) => void
  toggleWorkersDropdown: () => void
  toggleWorker: (workerId: string) => void
  enterEditMode: () => void
  confirmCrew: () => void
}

export function SubcontractorExecutionSection({
  detailsVm,
  formVm,
  actionsVm,
  t,
}: {
  detailsVm: SubcontractorExecutionDetailsVm
  formVm: SubcontractorExecutionFormVm
  actionsVm: SubcontractorExecutionActionsVm
  t: (key: string) => string
}) {
  const {
    location,
    executionDate,
    coordinatorContact,
  } = detailsVm
  const {
    isEditing,
    workers,
    foremanWorkerId,
    workerIds,
    isWorkersDropdownOpen,
    selectedWorkers,
    foremanLabel,
    workerLabels,
    error,
    completed,
  } = formVm
  const {
    setForemanWorkerId,
    toggleWorkersDropdown,
    toggleWorker,
    enterEditMode,
    confirmCrew,
  } = actionsVm

  return (
    <SubcontractorCrewPanel>
      <h2 className="text-base font-semibold text-ink">{t('ordersV2.subcontractor.title')}</h2>
      <div className="mt-2 text-sm text-muted">{t('ordersV2.subcontractor.description')}</div>

      <dl className="mt-4 grid gap-2 rounded-control border border-border bg-surface px-3 py-3 text-sm text-ink">
        <div className="grid grid-cols-[180px_1fr] gap-2">
          <dt>{t('ordersV2.subcontractor.minimal.location')}</dt>
          <dd data-testid="orders-v2-subcontractor-location">{location || '-'}</dd>
        </div>
        <div className="grid grid-cols-[180px_1fr] gap-2">
          <dt>{t('ordersV2.subcontractor.minimal.executionDate')}</dt>
          <dd data-testid="orders-v2-subcontractor-execution-date">{executionDate}</dd>
        </div>
        <div className="grid grid-cols-[180px_1fr] gap-2">
          <dt>{t('ordersV2.subcontractor.minimal.coordinatorContact')}</dt>
          <dd data-testid="orders-v2-subcontractor-coordinator-contact">{coordinatorContact || '-'}</dd>
        </div>
      </dl>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {isEditing ? (
          <div data-testid="orders-v2-subcontractor-crew-edit-panel" className="contents">
            <Select
              id="orders-v2-subcontractor-foreman"
              testId="orders-v2-subcontractor-foreman"
              label={t('ordersV2.subcontractor.foreman')}
              value={foremanWorkerId}
              onChange={(event) => setForemanWorkerId(event.target.value)}
            >
              <option value="">{t('ordersV2.subcontractor.selectForeman')}</option>
              {workers.map((worker) => (
                <option key={worker.workerId} value={worker.workerId}>
                  {worker.firstName} {worker.lastName}
                </option>
              ))}
            </Select>
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                {t('ordersV2.subcontractor.workers')}
              </label>
              <Button
                type="button"
                variant="secondary"
                testId="orders-v2-subcontractor-workers-toggle"
                onClick={toggleWorkersDropdown}
              >
                {workerIds.length > 0 ? `${workerIds.length} wybranych` : 'Wybierz pracownikow'}
              </Button>
              {isWorkersDropdownOpen ? (
                <div
                  data-testid="orders-v2-subcontractor-workers-dropdown"
                  className="mt-2 max-h-60 overflow-auto rounded-control border border-border bg-surface px-3 py-2"
                >
                  {workers.map((worker) => {
                    const checked = workerIds.includes(worker.workerId)
                    return (
                      <label
                        key={worker.workerId}
                        data-testid={`orders-v2-subcontractor-worker-option-${worker.workerId}`}
                        className="flex items-center gap-2 py-1 text-sm text-ink"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleWorker(worker.workerId)}
                        />
                        <span>{worker.firstName} {worker.lastName}</span>
                      </label>
                    )
                  })}
                </div>
              ) : null}
              <div data-testid="orders-v2-subcontractor-selected-workers" className="mt-2 text-sm text-muted">
                {selectedWorkers.length > 0
                  ? selectedWorkers.map((worker) => `${worker.firstName} ${worker.lastName}`).join(', ')
                  : 'Brak wybranych pracownikow.'}
              </div>
            </div>
          </div>
        ) : (
          <div
            data-testid="orders-v2-subcontractor-crew-readonly"
            className="md:col-span-2 rounded-control border border-border bg-surface px-3 py-3 text-sm text-ink"
          >
            <div className="grid gap-2">
              <div className="grid grid-cols-[180px_1fr] gap-2">
                <dt>{t('ordersV2.subcontractor.foreman')}</dt>
                <dd data-testid="orders-v2-subcontractor-crew-readonly-foreman">{foremanLabel}</dd>
              </div>
              <div className="grid grid-cols-[180px_1fr] gap-2">
                <dt>{t('ordersV2.subcontractor.workers')}</dt>
                <dd data-testid="orders-v2-subcontractor-crew-readonly-workers">{workerLabels}</dd>
              </div>
            </div>
            <div className="mt-3">
              <Button
                type="button"
                variant="secondary"
                testId="orders-v2-subcontractor-crew-edit"
                onClick={enterEditMode}
              >
                Edytuj
              </Button>
            </div>
          </div>
        )}
      </div>

      {error ? (
        <div
          data-testid="orders-v2-subcontractor-crew-error"
          role="alert"
          className="mt-3 rounded-control border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:border-red-500/35 dark:bg-red-500/15 dark:text-red-300"
        >
          {error}
        </div>
      ) : null}

      {completed ? (
        <div
          data-testid="orders-v2-subcontractor-crew-completed"
          className="mt-3 rounded-control border border-green-400/40 bg-green-500/10 px-3 py-2 text-sm text-green-700 dark:border-green-500/35 dark:bg-green-500/15 dark:text-green-300"
        >
          {t('ordersV2.subcontractor.completed')}
        </div>
      ) : null}

      {isEditing ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            type="button"
            testId="orders-v2-subcontractor-confirm-crew"
            onClick={confirmCrew}
          >
            {t('ordersV2.subcontractor.confirm')}
          </Button>
        </div>
      ) : null}
    </SubcontractorCrewPanel>
  )
}
