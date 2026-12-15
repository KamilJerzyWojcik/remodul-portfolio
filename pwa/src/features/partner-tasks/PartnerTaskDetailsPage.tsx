import { Badge, Card } from '@remodul/ui-web'
import { ArrowRight, Camera, CheckCircle2, Clock, Phone, XCircle } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import { useI18n, type MessageKey } from '../../i18n/I18nProvider'
import { PwaScreenScaffold, PwaStateCard } from '../../shared/ui/PwaMobileLayout'
import { PwaRealtimeStaleDataNotice } from '../../shared/ui/PwaSyncStatusBanner'
import { useOrdersRealtime } from '../tasks/OrdersRealtimeProvider'
import { buildPartnerTaskDetailsVm, type PartnerTaskDetailsVm } from './partnerTaskDetailsVm'
import { PartnerModernizationProtocolSection } from './PartnerModernizationProtocolSection'
import { PartnerWorkDocumentationInfoSection } from './PartnerWorkDocumentationInfoSection'
import { usePartnerTasksRuntime } from './PartnerTasksRuntimeContext'

function formatCount(count: number): string {
  return String(count)
}

function statusKey(statusKind: PartnerTaskDetailsVm['statusKind']): MessageKey {
  return `partnerTasks.detail.status.${statusKind}`
}

function reviewLabelKey(flow: 'before' | 'after'): MessageKey {
  return flow === 'before' ? 'partnerTasks.detail.beforeLabel' : 'partnerTasks.detail.afterLabel'
}

function approvedTitleKey(flow: 'before' | 'after'): MessageKey {
  return flow === 'before' ? 'partnerTasks.detail.approvedBeforeTitle' : 'partnerTasks.detail.approvedAfterTitle'
}

function ApprovedReviewCard({
  orderId,
  review,
  fromTab,
}: {
  orderId: string
  review: NonNullable<PartnerTaskDetailsVm['approvedBefore']>
  fromTab: 'active' | 'completed'
}) {
  const { t } = useI18n()

  return (
    <Link
      to={`/tasks/${orderId}/review/${review.flow}?fromTab=${fromTab}`}
      data-testid={`pwa-partner-approved-card-${review.flow}`}
      className="block rounded-3xl focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-surface-2"
    >
      <Card className="border-border bg-surface">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-ink">{t(approvedTitleKey(review.flow))}</h2>
            <p className="text-sm text-muted">
              {formatCount(review.photos.length)} {t('partnerTasks.detail.photosSuffix')}
            </p>
          </div>
        </div>
      </Card>
    </Link>
  )
}

export function PartnerTaskDetailsPage() {
  const { orderId } = useParams()
  const location = useLocation()
  const { t } = useI18n()
  const { subscribeToOrder } = useOrdersRealtime()
  const {
    detailsByOrderId,
    isHydrated,
    refreshTaskDetails,
    syncState,
    uploadSignedModernizationProtocol,
  } = usePartnerTasksRuntime()
  const [isRefreshingDetails, setIsRefreshingDetails] = useState(false)
  const details = orderId ? detailsByOrderId[orderId] : null
  const vm = useMemo(() => (details ? buildPartnerTaskDetailsVm(details) : null), [details])
  const fromTab = new URLSearchParams(location.search).get('fromTab') === 'completed' ? 'completed' : 'active'

  useEffect(() => {
    if (!orderId) {
      return undefined
    }

    const unsubscribeRealtime = subscribeToOrder(orderId, () => undefined)
    let disposed = false
    queueMicrotask(() => {
      if (disposed) {
        return
      }

      setIsRefreshingDetails(true)
      void Promise.resolve(refreshTaskDetails(orderId)).finally(() => {
        if (!disposed) {
          setIsRefreshingDetails(false)
        }
      })
    })

    return () => {
      disposed = true
      unsubscribeRealtime()
    }
  }, [orderId, refreshTaskDetails, subscribeToOrder])

  if (!orderId) {
    return <Navigate to="/tasks" replace />
  }

  const showLoading = !details && (isRefreshingDetails || !isHydrated || syncState === 'preparing' || syncState === 'reconnecting')
  const showOfflineMissing = !details && isHydrated && syncState === 'offline'
  const showUnavailable = !details && !showLoading && !showOfflineMissing
  const modernizationProtocol = details?.modernizationProtocol
  const showModernizationProtocol = Boolean(
    modernizationProtocol
    && (
      details?.afterPartnerConfirmation.status === 'confirmed'
      || modernizationProtocol.state !== 'not-generated'
    ),
  )

  return (
    <PwaScreenScaffold
      testId="pwa-partner-task-details-page"
      contentMaxWidth="4xl"
      contentClassName="gap-6"
    >
        {showLoading ? (
          <Card className="animate-pulse space-y-4 bg-surface">
            <div className="h-6 w-48 rounded bg-surface-2" />
            <div className="h-24 rounded bg-surface-2" />
          </Card>
        ) : null}

        {showOfflineMissing ? (
          <PwaStateCard
            title={t('partnerTasks.detail.offlineMissingTitle')}
            body={t('partnerTasks.detail.offlineMissingBody')}
            tone="warning"
          />
        ) : null}

        {showUnavailable ? (
          <PwaStateCard
            title={t('partnerTasks.detail.unavailableTitle')}
            body={t('partnerTasks.detail.unavailableBody')}
          />
        ) : null}

        {vm ? (
          <>
            {syncState === 'error' ? (
              <PwaRealtimeStaleDataNotice onRefresh={() => refreshTaskDetails(vm.orderId)} />
            ) : null}

            <Card className="space-y-4 bg-surface">
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
                  {t('partnerTasks.detail.eyebrow')}
                </p>
                <h1 className="text-3xl font-semibold tracking-tight text-ink">{vm.orderNumber}</h1>
                <p className="text-base text-muted">{vm.location ?? t('partnerTasks.detail.addressMissing')}</p>
              </div>
              <div className="rounded-2xl border border-border bg-surface-2 px-4 py-4">
                <div className="flex items-start gap-3">
                  {vm.statusKind.includes('rejected') ? (
                    <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                  ) : vm.currentReview ? (
                    <Camera className="mt-0.5 h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                  ) : (
                    <Clock className="mt-0.5 h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                  )}
                  <p className="text-sm font-medium leading-6 text-ink">{t(statusKey(vm.statusKind))}</p>
                </div>
              </div>
            </Card>

            {vm.foremanContact ? (
              <Card testId="pwa-partner-foreman-contact-card" className="space-y-3 bg-surface">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
                  {t('partnerTasks.detail.foremanLabel')}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-ink">{vm.foremanContact.fullName ?? t('partnerTasks.detail.foremanMissing')}</h2>
                    <p className="text-sm text-muted">{t('partnerTasks.detail.foremanPrompt')}</p>
                  </div>
                  {vm.foremanContact.phone ? (
                    <a
                      data-testid="pwa-partner-foreman-phone"
                      href={`tel:${vm.foremanContact.phone}`}
                      className="ui-focus-ring inline-flex h-10 items-center justify-center gap-2 rounded-control border border-border bg-surface-2 px-4 text-sm font-semibold text-ink transition hover:bg-panel"
                    >
                      <Phone className="h-4 w-4" aria-hidden="true" />
                      {vm.foremanContact.phone}
                    </a>
                  ) : null}
                </div>
              </Card>
            ) : null}

            {vm.currentReview ? (
              <Link
                to={`/tasks/${vm.orderId}/review/${vm.currentReview.flow}?fromTab=${fromTab}`}
                data-testid={`pwa-partner-review-card-${vm.currentReview.flow}`}
                className="block rounded-3xl focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-surface-2"
              >
                <Card className="border-2 border-accent/40 bg-accent/5 shadow-sm transition hover:bg-accent/10">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
                          {t('partnerTasks.detail.reviewCta')}
                        </p>
                        <Badge testId="pwa-partner-review-card-cta-badge" tone="info">
                          {t('partnerTasks.detail.reviewCta')}
                        </Badge>
                      </div>
                      <div className="space-y-1">
                        <h2 className="text-2xl font-semibold text-ink">{t(reviewLabelKey(vm.currentReview.flow))}</h2>
                        <p className="text-sm text-muted">
                          {t('partnerTasks.detail.attemptPrefix')} {vm.currentReview.attemptNumber} · {formatCount(vm.currentReview.photos.length)} {t('partnerTasks.detail.photosSuffix')}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="mt-1 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
                  </div>
                </Card>
              </Link>
            ) : null}

            <PartnerWorkDocumentationInfoSection workDocumentation={details?.workDocumentation ?? null} />

            {showModernizationProtocol && modernizationProtocol ? (
              <PartnerModernizationProtocolSection
                orderId={vm.orderId}
                protocol={modernizationProtocol}
                isOffline={syncState === 'offline'}
                onUpload={uploadSignedModernizationProtocol}
              />
            ) : null}

            {vm.approvedBefore ? <ApprovedReviewCard orderId={vm.orderId} review={vm.approvedBefore} fromTab={fromTab} /> : null}

            {vm.approvedAfter ? <ApprovedReviewCard orderId={vm.orderId} review={vm.approvedAfter} fromTab={fromTab} /> : null}
          </>
        ) : null}
    </PwaScreenScaffold>
  )
}
