import { Button, Card } from '@remodul/ui-web'
import { Camera, CheckCircle2, LockKeyhole, PackageOpen } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import { PwaScreenScaffold, PwaStateCard } from '../../shared/ui/PwaMobileLayout'
import { PwaOfflineStorageWarning } from '../../shared/ui/PwaOfflineStorageWarning'
import { withWorkflowPhotoAutoOpen } from '../tasks/workflow/workflowPhotoAutoOpen'
import { WarehousemanForemanReferenceAccordion } from './WarehousemanForemanReferenceAccordion'
import { WarehousemanReceiptSlotGrid } from './WarehousemanReceiptSlotGrid'
import { useWarehousemanTasksRuntime } from './WarehousemanTasksRuntimeContext'
import { getWarehousemanObjectTagText } from './warehousemanObjectCopy'
import { createWarehousemanObjectDetailKey } from './warehousemanTasksRuntimeHelpers'
import {
  buildWarehousemanObjectPath,
  buildWarehousemanReceiptSlotPath,
  buildWarehousemanReceiptSlots,
  findNextWarehousemanObject,
  getNextMissingWarehousemanReceiptSlot,
  getWarehousemanReceiptProgressText,
  getWarehousemanReceiptSlotLabel,
  type WarehousemanReceiptSlotKey,
} from './warehousemanReceiptSlots'

export function WarehousemanObjectDetailsPage() {
  const navigate = useNavigate()
  const { orderId, objectId } = useParams<{ orderId: string; objectId: string }>()
  const [searchParams] = useSearchParams()
  const { t } = useI18n()
  const {
    isHydrated,
    canPersistOffline,
    detailsByOrderId,
    objectDetailsByKey,
    objectDetailStatusByKey,
    syncState,
    refreshObjectDetail,
  } = useWarehousemanTasksRuntime()
  const objectKey = orderId && objectId ? createWarehousemanObjectDetailKey(orderId, objectId) : null
  const detail = objectKey ? objectDetailsByKey[objectKey] : null
  const detailStatus = objectKey ? objectDetailStatusByKey[objectKey] ?? 'idle' : 'idle'

  useEffect(() => {
    if (orderId && objectId) {
      void refreshObjectDetail(orderId, objectId)
    }
  }, [objectId, orderId, refreshObjectDetail])

  const receiptSlots = useMemo(() => (
    detail ? buildWarehousemanReceiptSlots(detail.warehouseReceiptSlots) : []
  ), [detail])
  const nextMissingSlot = useMemo(() => getNextMissingWarehousemanReceiptSlot(receiptSlots), [receiptSlots])

  if (!orderId || !objectId) {
    return <Navigate to="/tasks" replace />
  }

  const routeOrderId = orderId
  const routeObjectId = objectId
  const showLoading = !detail && (
    !isHydrated
    || syncState === 'preparing'
    || syncState === 'reconnecting'
    || detailStatus === 'idle'
    || detailStatus === 'loading'
  )
  const showUnavailable = !detail && isHydrated && detailStatus === 'not_found'
  const showDetailError = !detail && isHydrated && detailStatus === 'error'
  const isReady = detail?.warehouseReceiptGate.status === 'ready'
  const isComplete = detail ? !nextMissingSlot : false
  const progressText = detail ? getWarehousemanReceiptProgressText(t, detail) : null
  const nextMissingSlotLabel = nextMissingSlot ? getWarehousemanReceiptSlotLabel(t, nextMissingSlot.slotKey) : null
  const nextObject = findNextWarehousemanObject(detailsByOrderId[routeOrderId], routeObjectId)
  const fromTab = searchParams.get('fromTab') === 'waiting' ? 'waiting' : 'ready'
  const taskPath = `/tasks/${routeOrderId}?fromTab=${fromTab}`

  function buildReceiptSlotRoutePath(slotKey: WarehousemanReceiptSlotKey): string {
    return `${buildWarehousemanReceiptSlotPath(routeOrderId, routeObjectId, slotKey)}?fromTab=${fromTab}`
  }

  function navigateToSlot(slotKey: WarehousemanReceiptSlotKey, mode: 'guided' | 'manual', autoOpenCamera: boolean) {
    navigate(buildReceiptSlotRoutePath(slotKey), {
      state: autoOpenCamera
        ? withWorkflowPhotoAutoOpen({ flowMode: mode })
        : { flowMode: mode },
    })
  }

  function handleSlotClick(slotKey: WarehousemanReceiptSlotKey, slotComplete: boolean) {
    if (!isReady && !slotComplete) {
      return
    }

    navigateToSlot(slotKey, 'manual', !slotComplete)
  }

  function handlePrimaryAction() {
    if (nextMissingSlot) {
      navigateToSlot(nextMissingSlot.slotKey, 'guided', true)
    }
  }

  function handleNextObject() {
    if (nextObject) {
      navigate(`${buildWarehousemanObjectPath(routeOrderId, nextObject.objectId)}?fromTab=${fromTab}`)
      return
    }

    navigate(taskPath)
  }

  return (
    <PwaScreenScaffold
      testId="pwa-warehouseman-object-details-page"
      contentMaxWidth="4xl"
      contentClassName="min-h-[calc(100vh-3rem)] gap-5"
    >
        {isHydrated && !canPersistOffline ? <PwaOfflineStorageWarning /> : null}

        {showLoading ? (
          <Card testId="pwa-warehouseman-object-loading" className="animate-pulse space-y-4 bg-surface">
            <div className="h-6 w-48 rounded bg-surface-2" />
            <div className="h-20 rounded bg-surface-2" />
          </Card>
        ) : null}

        {showDetailError ? (
          <PwaStateCard
            testId="pwa-warehouseman-object-error"
            title={t('warehousemanTasks.object.loadErrorTitle')}
            body={t('warehousemanTasks.object.loadErrorBody')}
            tone="danger"
            action={(
              <Button testId="pwa-warehouseman-object-retry" onClick={() => void refreshObjectDetail(routeOrderId, routeObjectId)}>
                {t('warehousemanTasks.retry')}
              </Button>
            )}
          />
        ) : null}

        {showUnavailable ? (
          <PwaStateCard
            testId="pwa-warehouseman-object-unavailable"
            title={t('warehousemanTasks.object.unavailableTitle')}
            body={t('warehousemanTasks.object.unavailableBody')}
          />
        ) : null}

        {detail ? (
          <>
            <section className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
                {t('warehousemanTasks.object.eyebrow')}
              </p>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 space-y-2">
                  <h1 data-testid="pwa-warehouseman-object-title" className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                    {detail.name}
                  </h1>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-border bg-surface px-3 py-1 text-sm font-semibold text-muted">
                      {getWarehousemanObjectTagText(t, detail.tag)}
                    </span>
                    {progressText ? (
                      <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-sm font-semibold text-ink">
                        <PackageOpen className="h-4 w-4 text-primary" />
                        {progressText}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
            </section>

            <Card testId="pwa-warehouseman-object-cockpit" className={[
              'grid gap-5',
              isComplete ? 'border-success-border bg-success-surface' : 'bg-surface',
            ].join(' ')}
            >
              <div className="flex items-start gap-3">
                <div className={[
                  'flex h-12 w-12 shrink-0 items-center justify-center rounded-full',
                  isComplete ? 'bg-success-accent text-white' : 'bg-primary text-white',
                ].join(' ')}
                >
                  {isComplete ? <CheckCircle2 className="h-6 w-6" /> : <Camera className="h-6 w-6" />}
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
                    {t('warehousemanTasks.object.cockpitEyebrow')}
                  </p>
                  {isComplete ? (
                    <>
                      <h2 className="text-xl font-semibold tracking-tight text-ink">
                        {t('warehousemanTasks.object.receiptSuccessTitle')}
                      </h2>
                      <p className="text-sm leading-6 text-muted">
                        {t('warehousemanTasks.object.receiptSuccessBody')}
                      </p>
                    </>
                  ) : isReady && nextMissingSlot && nextMissingSlotLabel ? (
                    <>
                      <h2 className="text-xl font-semibold tracking-tight text-ink">
                        {t('warehousemanTasks.object.nextActionTitle')
                          .replace('{step}', `${nextMissingSlot.index + 1}/${detail.warehouseReceiptSeries.totalSlots}`)
                          .replace('{slot}', nextMissingSlotLabel)}
                      </h2>
                      <p className="text-sm leading-6 text-muted">
                        {t('warehousemanTasks.object.nextActionBody')}
                      </p>
                    </>
                  ) : (
                    <>
                      <h2 className="text-xl font-semibold tracking-tight text-ink">
                        {t('warehousemanTasks.object.blockedTitle')}
                      </h2>
                      <p className="text-sm leading-6 text-muted">
                        {t('warehousemanTasks.object.blockedBody')}
                      </p>
                    </>
                  )}
                </div>
              </div>

              {isReady && nextMissingSlot ? (
                <Button
                  testId="pwa-warehouseman-object-primary-cta"
                  size="lg"
                  fullWidth
                  leftIcon={<Camera className="h-5 w-5" />}
                  onClick={handlePrimaryAction}
                >
                  {t('warehousemanTasks.object.primaryCta')
                    .replace('{step}', `${nextMissingSlot.index + 1}/${detail.warehouseReceiptSeries.totalSlots}`)
                    .replace('{slot}', nextMissingSlotLabel ?? '')}
                </Button>
              ) : null}

              {!isReady ? (
                <div data-testid="pwa-warehouseman-object-gate-blocked" className="grid gap-3 rounded-2xl border border-warning-border bg-warning-surface p-4 text-sm text-ink sm:grid-cols-2">
                  <div className="flex items-start gap-3">
                    <LockKeyhole className="mt-0.5 h-5 w-5 text-warning-ink" />
                    <div>
                      <p className="font-semibold">{t('warehousemanTasks.object.foremanPhotosGate')}</p>
                      <p className="text-muted">
                        {detail.warehouseReceiptGate.foremanRequiredPhotos.completed}
                        /
                        {detail.warehouseReceiptGate.foremanRequiredPhotos.total}
                      </p>
                    </div>
                  </div>
                  <div>
                    <p className="font-semibold">{t('warehousemanTasks.object.k3Gate')}</p>
                    <p className="text-muted">{detail.warehouseReceiptGate.k3Approval.status}</p>
                  </div>
                </div>
              ) : null}
            </Card>

            <WarehousemanReceiptSlotGrid isReady={Boolean(isReady)} slots={receiptSlots} onSlotClick={handleSlotClick} />

            {isComplete ? (
              <Card testId="pwa-warehouseman-receipt-success" className="grid gap-4 border-success-border bg-success-surface">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-success-ink" />
                  <div className="space-y-1">
                    <h2 className="text-lg font-semibold text-ink">{t('warehousemanTasks.object.receiptSuccessTitle')}</h2>
                    <p className="text-sm leading-6 text-muted">{t('warehousemanTasks.object.receiptSuccessBody')}</p>
                  </div>
                </div>
                <Button
                  testId={nextObject ? 'pwa-warehouseman-next-object-cta' : 'pwa-warehouseman-back-to-order-cta'}
                  variant={nextObject ? 'primary' : 'secondary'}
                  onClick={handleNextObject}
                >
                  {nextObject
                    ? t('warehousemanTasks.object.nextObjectCta')
                    : t('warehousemanTasks.object.backToOrderCta')}
                </Button>
              </Card>
            ) : null}

            <WarehousemanForemanReferenceAccordion
              photos={detail.foremanDemolitionPhotos}
              defaultOpen={!isReady}
            />
          </>
        ) : null}
    </PwaScreenScaffold>
  )
}
