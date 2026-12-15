import { Button, Card } from '@remodul/ui-web'
import { CalendarDays, LockKeyhole, MapPin, PackageCheck } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import { PwaScreenScaffold, PwaStateCard } from '../../shared/ui/PwaMobileLayout'
import { PwaOfflineStorageWarning } from '../../shared/ui/PwaOfflineStorageWarning'
import { AuthRetryCard } from '../auth/AuthRetryCard'
import { useAuth } from '../auth/AuthContext'
import { useWarehousemanTasksRuntime } from './WarehousemanTasksRuntimeContext'
import {
  bucketWarehousemanTasks,
  getWarehousemanReadyObjectsCount,
  getWarehousemanTaskTab,
  getWarehousemanWaitingReason,
  warehousemanTasksTabs,
  type WarehousemanTasksTab,
} from './warehousemanTasksListModel'

export function WarehousemanTasksPage() {
  const { t } = useI18n()
  const { sessionTrust } = useAuth()
  const { isHydrated, hasOfflineSnapshot, canPersistOffline, tasks, syncState, refreshTasks } = useWarehousemanTasksRuntime()
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedTab: WarehousemanTasksTab = searchParams.get('tab') === 'waiting' ? 'waiting' : 'ready'
  const taskBuckets = useMemo(() => bucketWarehousemanTasks(tasks), [tasks])
  const selectedTasks = taskBuckets[selectedTab]

  const showSessionRetry = isHydrated && sessionTrust !== 'verified' && !hasOfflineSnapshot && tasks.length === 0
  const showLoading = !isHydrated || (!showSessionRetry && !hasOfflineSnapshot && (syncState === 'preparing' || syncState === 'reconnecting'))
  const showOfflineNoData = !showSessionRetry && isHydrated && syncState === 'offline' && !hasOfflineSnapshot
  const showBlockingError = !showSessionRetry && isHydrated && syncState === 'error' && !hasOfflineSnapshot
  const showTabs = !showSessionRetry && !showLoading && !showOfflineNoData && !showBlockingError
  const showEmptyState = showTabs && selectedTasks.length === 0
  const showTasksList = showTabs && selectedTasks.length > 0

  function selectTab(tab: WarehousemanTasksTab) {
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('tab', tab)
    setSearchParams(nextParams)
  }

  return (
    <PwaScreenScaffold
      testId="pwa-warehouseman-tasks-page"
      contentMaxWidth="4xl"
      contentClassName="min-h-[calc(100vh-5rem)] gap-8"
    >
        <div className="space-y-1">
          <h1 className="text-3xl font-semibold tracking-tight text-ink">{t('warehousemanTasks.title')}</h1>
          <p className="max-w-xl text-sm text-muted">{t('warehousemanTasks.subtitle')}</p>
        </div>

        {isHydrated && !canPersistOffline ? <PwaOfflineStorageWarning /> : null}

        {showSessionRetry ? (
          <AuthRetryCard
            className="mx-auto flex w-full max-w-xl flex-col gap-6"
            testIdPrefix="pwa-warehouseman-tasks-session-retry"
          />
        ) : null}

        {showLoading ? (
          <div className="grid gap-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <Card key={index} className="animate-pulse space-y-4 bg-surface">
                <div className="h-6 w-40 rounded bg-surface-2" />
                <div className="h-20 rounded bg-surface-2" />
              </Card>
            ))}
          </div>
        ) : null}

        {showOfflineNoData ? (
          <PwaStateCard
            testId="pwa-warehouseman-tasks-offline-empty"
            title={t('warehousemanTasks.offlineEmptyTitle')}
            body={t('warehousemanTasks.offlineEmptyBody')}
            tone="warning"
          />
        ) : null}

        {showBlockingError ? (
          <PwaStateCard
            testId="pwa-warehouseman-tasks-error"
            title={t('warehousemanTasks.errorTitle')}
            body={t('warehousemanTasks.errorBody')}
            tone="danger"
            action={(
              <Button testId="pwa-warehouseman-tasks-retry" onClick={() => void refreshTasks()}>
                {t('warehousemanTasks.retry')}
              </Button>
            )}
          />
        ) : null}

        {showTabs ? (
          <div
            role="group"
            aria-label={t('warehousemanTasks.tabs.filterLabel')}
            className="inline-flex w-full rounded-3xl border border-border bg-surface p-1 sm:w-fit"
          >
            {warehousemanTasksTabs.map((tab) => (
              <button
                key={tab}
                type="button"
                data-testid={`pwa-warehouseman-tasks-tab-${tab}`}
                aria-pressed={selectedTab === tab}
                onClick={() => selectTab(tab)}
                className={`ui-focus-ring flex min-h-11 flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold transition sm:flex-none ${
                  selectedTab === tab ? 'bg-primary text-white' : 'text-muted hover:bg-surface-2 hover:text-ink'
                }`}
              >
                <span>{t(`warehousemanTasks.tabs.${tab}`)}</span>
                <span className="rounded-full border border-current/30 px-2 py-0.5 text-xs">
                  {taskBuckets[tab].length}
                </span>
              </button>
            ))}
          </div>
        ) : null}

        {showEmptyState ? (
          <PwaStateCard
            testId="pwa-warehouseman-tasks-empty"
            title={t(selectedTab === 'waiting' ? 'warehousemanTasks.waitingEmptyTitle' : 'warehousemanTasks.readyEmptyTitle')}
            body={t(selectedTab === 'waiting' ? 'warehousemanTasks.waitingEmptyBody' : 'warehousemanTasks.readyEmptyBody')}
          />
        ) : null}

        {showTasksList ? (
          <div className="grid gap-4">
            {selectedTasks.map((task) => {
              const progressText = t('warehousemanTasks.card.progressValue')
                .replace('{completed}', task.warehousemanTask.completedObjects.toString())
                .replace('{total}', task.warehousemanTask.totalObjects.toString())
              const taskTab = getWarehousemanTaskTab(task)
              const readyObjects = getWarehousemanReadyObjectsCount(task)
              const waitingReason = getWarehousemanWaitingReason(task)

              return (
                <Link
                  key={task.orderId}
                  to={`/tasks/${task.orderId}?fromTab=${selectedTab}`}
                  className="block rounded-3xl focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-surface-2"
                >
                  <Card testId="pwa-warehouseman-task-card" className="border-border bg-surface transition hover:bg-surface-2">
                    <div className="flex min-w-0 flex-col gap-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
                            {t('warehousemanTasks.card.orderLabel')}
                          </p>
                          <h2 data-testid="pwa-warehouseman-task-order-number" className="text-2xl font-semibold tracking-tight text-ink">
                            {task.orderNumber}
                          </h2>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {taskTab === 'waiting' ? (
                            <div className="inline-flex items-center gap-2 rounded-full border border-warning-border bg-warning-surface px-3 py-1 text-sm font-semibold text-warning-ink">
                              <LockKeyhole className="h-4 w-4" aria-hidden="true" />
                              <span data-testid="pwa-warehouseman-task-waiting-badge">
                                {t(`warehousemanTasks.card.waiting.${waitingReason}`)}
                              </span>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-2 rounded-full border border-success-border bg-success-surface px-3 py-1 text-sm font-semibold text-success-ink">
                              <PackageCheck className="h-4 w-4" aria-hidden="true" />
                              <span data-testid="pwa-warehouseman-task-ready-badge">
                                {t('warehousemanTasks.card.readyNow').replace('{count}', readyObjects.toString())}
                              </span>
                            </div>
                          )}
                          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface-2 px-3 py-1 text-sm font-semibold text-ink">
                            <PackageCheck className="h-4 w-4 text-primary" />
                            <span data-testid="pwa-warehouseman-task-progress">{progressText}</span>
                          </div>
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                        <div className="flex items-start gap-3 rounded-2xl border border-border bg-surface-2 px-4 py-4">
                          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                          <p data-testid="pwa-warehouseman-task-location" className="text-base font-semibold leading-6 text-ink">
                            {task.location}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 rounded-2xl border border-border bg-surface-2 px-4 py-4 text-sm font-semibold text-ink">
                          <CalendarDays className="h-4 w-4 text-muted" />
                          <span>{task.executionDate}</span>
                        </div>
                      </div>
                    </div>
                  </Card>
                </Link>
              )
            })}
          </div>
        ) : null}
    </PwaScreenScaffold>
  )
}
