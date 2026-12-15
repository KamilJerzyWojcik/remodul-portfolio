import { Button, Callout, Card } from '@remodul/ui-web'
import { CheckCircle2, Circle, LockKeyhole, MapPin, PackageOpen } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useI18n, type MessageKey } from '../../i18n/I18nProvider'
import { PwaScreenScaffold, PwaStateCard } from '../../shared/ui/PwaMobileLayout'
import { useOnlineStatus } from '../../shared/useOnlineStatus'
import { PwaOfflineStorageWarning } from '../../shared/ui/PwaOfflineStorageWarning'
import { PwaRealtimeStaleDataNotice } from '../../shared/ui/PwaSyncStatusBanner'
import { AuthRetryCard } from '../auth/AuthRetryCard'
import { useAuth } from '../auth/AuthContext'
import { completeWarehousemanTask } from './warehousemanTasksApi'
import { useWarehousemanTasksRuntime } from './WarehousemanTasksRuntimeContext'
import { getWarehousemanObjectTagText } from './warehousemanObjectCopy'
import type { WarehousemanObjectListItem } from './warehousemanTaskTypes'

type ObjectSegment = 'todo' | 'blocked' | 'complete'
type ObjectStatusKey = 'todo' | 'blocked' | 'complete' | 'inProgress'

const objectSegments: ObjectSegment[] = ['todo', 'blocked', 'complete']

function getObjectSegment(object: WarehousemanObjectListItem): ObjectSegment {
  if (object.receiptSeriesStatus === 'complete') {
    return 'complete'
  }

  if (object.receiptSeriesStatus !== 'in_progress' && object.warehouseReceiptGateStatus === 'blocked') {
    return 'blocked'
  }

  return 'todo'
}

function getObjectStatusKey(object: WarehousemanObjectListItem): ObjectStatusKey {
  if (object.receiptSeriesStatus === 'complete') {
    return 'complete'
  }

  if (getObjectSegment(object) === 'blocked') {
    return 'blocked'
  }

  if (object.receiptSeriesStatus === 'in_progress') {
    return 'inProgress'
  }

  return 'todo'
}

function getObjectStatusLabelKey(object: WarehousemanObjectListItem): MessageKey {
  return `warehousemanTasks.detail.objectStatus.${getObjectStatusKey(object)}`
}

function getObjectStatusIcon(object: WarehousemanObjectListItem) {
  if (object.receiptSeriesStatus === 'complete') {
    return <CheckCircle2 className="h-5 w-5 text-success-ink" />
  }

  if (getObjectSegment(object) === 'blocked') {
    return <LockKeyhole className="h-5 w-5 text-warning-ink" />
  }

  return <Circle className="h-5 w-5 text-muted" />
}

function getObjectRowClassName(object: WarehousemanObjectListItem): string {
  const segment = getObjectSegment(object)
  const base = 'transition'

  if (segment === 'complete') {
    return `${base} border-success-border bg-success-surface hover:bg-success-surface`
  }

  if (segment === 'blocked') {
    return `${base} border-warning-border bg-warning-surface hover:bg-warning-surface`
  }

  return `${base} border-border bg-surface hover:bg-surface-2`
}

export function WarehousemanTaskDetailsPage() {
  const { orderId } = useParams<{ orderId: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { t } = useI18n()
  const { session, sessionTrust } = useAuth()
  const {
    isHydrated,
    hasOfflineSnapshot,
    canPersistOffline,
    tasks,
    detailsByOrderId,
    taskDetailStatusByOrderId,
    syncState,
    refreshTasks,
    refreshTaskDetails,
  } = useWarehousemanTasksRuntime()
  const [selectedSegment, setSelectedSegment] = useState<ObjectSegment>('todo')
  const isOnline = useOnlineStatus()
  const [isCompleting, setIsCompleting] = useState(false)
  const [completeError, setCompleteError] = useState<string | null>(null)
  const task = orderId ? tasks.find((item) => item.orderId === orderId) : undefined
  const details = orderId ? detailsByOrderId[orderId] : undefined
  const detailStatus = orderId ? taskDetailStatusByOrderId[orderId] ?? 'idle' : 'idle'
  const fromTab = searchParams.get('fromTab') === 'waiting' ? 'waiting' : 'ready'

  useEffect(() => {
    if (orderId) {
      void refreshTaskDetails(orderId)
    }
  }, [orderId, refreshTaskDetails])

  const segmentedObjects = useMemo(() => {
    const buckets: Record<ObjectSegment, WarehousemanObjectListItem[]> = {
      todo: [],
      blocked: [],
      complete: [],
    }

    for (const object of details?.objects ?? []) {
      buckets[getObjectSegment(object)].push(object)
    }

    return buckets
  }, [details?.objects])

  useEffect(() => {
    if (!details || segmentedObjects[selectedSegment].length > 0) {
      return
    }

    const nextSegment = objectSegments.find((segment) => segmentedObjects[segment].length > 0)
    if (nextSegment && nextSegment !== selectedSegment) {
      setSelectedSegment(nextSegment)
    }
  }, [details, selectedSegment, segmentedObjects])

  if (!orderId) {
    return <Navigate to="/tasks" replace />
  }
  const routeOrderId = orderId

  const showSessionRetry = isHydrated && sessionTrust !== 'verified' && !hasOfflineSnapshot && !details
  const showUnavailableAfterSync = isHydrated && syncState === 'synced' && !task && !details
  const showMissingOffline = !details && !showSessionRetry && isHydrated && syncState === 'offline'
  const showLoading = !details && !showSessionRetry && !showMissingOffline && (
    !isHydrated
    || syncState === 'preparing'
    || syncState === 'reconnecting'
    || (!showUnavailableAfterSync && detailStatus === 'idle')
    || detailStatus === 'loading'
  )
  const showUnavailable = !details && !showSessionRetry && isHydrated && (
    showUnavailableAfterSync
    || detailStatus === 'not_found'
  )
  const showDetailError = !details && !showSessionRetry && isHydrated && detailStatus === 'error'
  const progressSource = details?.warehousemanTask ?? task?.warehousemanTask
  const progressText = progressSource
    ? t('warehousemanTasks.card.progressValue')
      .replace('{completed}', progressSource.completedObjects.toString())
      .replace('{total}', progressSource.totalObjects.toString())
    : null

  async function handleCompleteTask() {
    if (!session) {
      return
    }

    // Finalisation requires the network: slot photos queue offline, but the final completion must
    // not be parked (the coordinator is only notified once it actually lands on the backend).
    if (!isOnline) {
      setCompleteError(t('warehousemanTasks.detail.completeOfflineBlocked'))
      return
    }

    setIsCompleting(true)
    setCompleteError(null)
    try {
      await completeWarehousemanTask(routeOrderId)
      await refreshTasks()
      navigate(`/tasks/${routeOrderId}/warehouseman-completed`, { replace: true })
    } catch {
      setCompleteError(t('warehousemanTasks.detail.completeError'))
    } finally {
      setIsCompleting(false)
    }
  }

  return (
    <PwaScreenScaffold
      testId="pwa-warehouseman-task-details-page"
      contentMaxWidth="4xl"
      contentClassName="min-h-[calc(100vh-4rem)] gap-6"
    >
        {isHydrated && !canPersistOffline ? <PwaOfflineStorageWarning /> : null}

        {showSessionRetry ? (
          <AuthRetryCard
            className="mx-auto flex w-full max-w-xl flex-col gap-6"
            testIdPrefix="pwa-warehouseman-task-detail-session-retry"
          />
        ) : null}

        {showLoading ? (
          <div data-testid="pwa-warehouseman-task-detail-loading" className="grid gap-4">
            <Card className="animate-pulse space-y-4 bg-surface">
              <div className="h-6 w-40 rounded bg-surface-2" />
              <div className="h-12 rounded bg-surface-2" />
            </Card>
            {Array.from({ length: 2 }).map((_, index) => (
              <Card key={index} className="animate-pulse space-y-4 bg-surface">
                <div className="h-5 w-48 rounded bg-surface-2" />
                <div className="h-10 rounded bg-surface-2" />
              </Card>
            ))}
          </div>
        ) : null}

        {showMissingOffline ? (
          <PwaStateCard
            testId="pwa-warehouseman-task-detail-offline-missing"
            title={t('warehousemanTasks.detail.offlineMissingTitle')}
            body={t('warehousemanTasks.detail.offlineMissingBody')}
            tone="warning"
          />
        ) : null}

        {showDetailError ? (
          <PwaStateCard
            testId="pwa-warehouseman-task-detail-error"
            title={t('warehousemanTasks.detail.loadErrorTitle')}
            body={t('warehousemanTasks.detail.loadErrorBody')}
            tone="danger"
            action={(
              <Button testId="pwa-warehouseman-task-detail-retry" onClick={() => void refreshTaskDetails(routeOrderId)}>
                {t('warehousemanTasks.retry')}
              </Button>
            )}
          />
        ) : null}

        {showUnavailable ? (
          <PwaStateCard
            testId="pwa-warehouseman-task-detail-unavailable"
            title={t('warehousemanTasks.detail.unavailableTitle')}
            body={t('warehousemanTasks.detail.unavailableBody')}
          />
        ) : null}

        {details ? (
          <>
            {syncState === 'error' ? (
              <PwaRealtimeStaleDataNotice onRefresh={() => refreshTaskDetails(routeOrderId)} />
            ) : null}

            <section className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
                {t('warehousemanTasks.detail.eyebrow')}
              </p>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2">
                  <h1
                    data-testid="pwa-warehouseman-task-detail-order-number"
                    className="text-3xl font-semibold tracking-tight text-ink"
                  >
                    {details.orderNumber}
                  </h1>
                  <div className="flex items-start gap-2 text-sm font-semibold text-muted">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{details.location}</span>
                  </div>
                </div>
                {progressText ? (
                  <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-sm font-semibold text-ink">
                    <PackageOpen className="h-4 w-4 text-primary" />
                    <span>{progressText}</span>
                  </div>
                ) : null}
              </div>
            </section>

            <section className="grid gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-semibold text-ink">{t('warehousemanTasks.detail.objectsTitle')}</h2>
                <p className="text-sm text-muted">{details.executionDate}</p>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-2xl border border-border bg-surface p-1">
                {objectSegments.map((segment) => {
                  const isActive = selectedSegment === segment
                  return (
                    <button
                      key={segment}
                      type="button"
                      data-testid={`pwa-warehouseman-objects-segment-${segment}`}
                      aria-pressed={isActive}
                      onClick={() => setSelectedSegment(segment)}
                      className={[
                        'ui-focus-ring rounded-control px-3 py-2 text-sm font-semibold transition focus-visible:outline-none',
                        isActive
                          ? 'border border-border bg-surface-2 text-ink shadow-subtle'
                          : 'text-muted hover:bg-surface-2 hover:text-ink',
                      ].join(' ')}
                    >
                      <span>{t(`warehousemanTasks.detail.segments.${segment}`)}</span>
                      <span className="ml-2">{` ${segmentedObjects[segment].length}`}</span>
                    </button>
                  )
                })}
              </div>

              <div data-testid="pwa-warehouseman-objects-segment-panel" className="grid gap-3">
                {segmentedObjects[selectedSegment].length > 0 ? segmentedObjects[selectedSegment].map((object) => (
                  <Link
                    key={object.objectId}
                    to={`/tasks/${details.orderId}/objects/${object.objectId}?fromTab=${fromTab}`}
                    className="block rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-surface-2"
                  >
                    <Card
                      testId="pwa-warehouseman-object-row"
                      className={getObjectRowClassName(object)}
                    >
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex min-w-0 items-center gap-3">
                          {getObjectStatusIcon(object)}
                          <div className="min-w-0">
                            <h3
                              data-testid="pwa-warehouseman-object-name"
                              className="truncate text-lg font-semibold text-ink"
                            >
                              {object.name}
                            </h3>
                            <p className="text-sm text-muted">{getWarehousemanObjectTagText(t, object.tag)}</p>
                          </div>
                        </div>
                        <span
                          data-testid="pwa-warehouseman-object-status"
                          className="shrink-0 rounded-full border border-border bg-surface-2 px-3 py-1 text-xs font-semibold text-muted"
                        >
                          {t(getObjectStatusLabelKey(object))}
                        </span>
                      </div>
                    </Card>
                  </Link>
                )) : (
                  <Card testId="pwa-warehouseman-objects-segment-empty" className="bg-surface text-sm font-semibold text-muted">
                    {t('warehousemanTasks.detail.segmentEmpty')}
                  </Card>
                )}
              </div>

              {details.warehousemanTask.canComplete ? (
                <Card testId="pwa-warehouseman-task-complete-card" className="flex flex-col gap-4 border-success-border bg-success-surface">
                  <div className="space-y-1">
                    <h2 className="text-lg font-semibold text-ink">{t('warehousemanTasks.detail.completeTitle')}</h2>
                    <p className="text-sm text-muted">{t('warehousemanTasks.detail.completeBody')}</p>
                  </div>
                  {completeError ? (
                    <Callout tone="danger" role="alert">
                      {completeError}
                    </Callout>
                  ) : null}
                  {!isOnline ? (
                    <Callout tone="warning" testId="pwa-warehouseman-task-complete-offline-hint">
                      {t('warehousemanTasks.detail.completeOfflineHint')}
                    </Callout>
                  ) : null}
                  <Button
                    testId="pwa-warehouseman-task-complete-cta"
                    leftIcon={<CheckCircle2 className="h-4 w-4" />}
                    loading={isCompleting}
                    disabled={!isOnline}
                    onClick={() => void handleCompleteTask()}
                    className="w-full sm:w-auto"
                  >
                    {t('warehousemanTasks.detail.completeCta')}
                  </Button>
                </Card>
              ) : null}
            </section>
          </>
        ) : null}
    </PwaScreenScaffold>
  )
}
