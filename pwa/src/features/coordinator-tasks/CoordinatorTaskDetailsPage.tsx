import { Button, Card } from '@remodul/ui-web'
import { Bell, CalendarDays, ClipboardList, MapPin } from 'lucide-react'
import { useEffect } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import { localeForLanguage } from '../../i18n/locale'
import type { Language } from '../../i18n/messages'
import { PwaScreenScaffold, PwaStateCard } from '../../shared/ui/PwaMobileLayout'
import { PwaRealtimeStaleDataNotice } from '../../shared/ui/PwaSyncStatusBanner'
import { AuthRetryCard } from '../auth/AuthRetryCard'
import { useAuth } from '../auth/AuthContext'
import { useCoordinatorTasksRuntime } from './CoordinatorTasksRuntimeContext'

function formatAlertTime(value: string, language: Language): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }

  return new Intl.DateTimeFormat(localeForLanguage(language), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function CoordinatorTaskDetailsPage() {
  const { orderId } = useParams<{ orderId: string }>()
  const { language, t } = useI18n()
  const { sessionTrust } = useAuth()
  const {
    isHydrated,
    detailsByOrderId,
    detailStatusByOrderId,
    syncState,
    refreshTaskDetails,
  } = useCoordinatorTasksRuntime()
  const details = orderId ? detailsByOrderId[orderId] : undefined
  const detailStatus = orderId ? detailStatusByOrderId[orderId] ?? 'idle' : 'idle'

  useEffect(() => {
    if (orderId) {
      void refreshTaskDetails(orderId)
    }
  }, [orderId, refreshTaskDetails])

  if (!orderId) {
    return <Navigate to="/tasks" replace />
  }

  const showSessionRetry = isHydrated && sessionTrust !== 'verified' && !details
  const showLoading = !details && !showSessionRetry && (!isHydrated || detailStatus === 'idle' || detailStatus === 'loading')
  const showUnavailable = !details && !showSessionRetry && isHydrated && detailStatus === 'not_found'
  const showDetailError = !details
    && !showSessionRetry
    && isHydrated
    && detailStatus !== 'not_found'
    && (detailStatus === 'error' || syncState === 'error')

  return (
    <PwaScreenScaffold
      testId={details ? 'pwa-coordinator-task-details-page' : 'pwa-coordinator-task-details-shell'}
      contentMaxWidth="3xl"
      contentClassName="min-h-[calc(100vh-5rem)] gap-5"
    >
      {showSessionRetry ? (
        <AuthRetryCard
          className="mx-auto flex w-full max-w-xl flex-col gap-6"
          testIdPrefix="pwa-coordinator-task-detail-session-retry"
        />
      ) : null}

      {showLoading ? (
        <div data-testid="pwa-coordinator-task-detail-loading" className="grid gap-3">
          <Card className="animate-pulse space-y-4 bg-surface">
            <div className="h-6 w-40 rounded bg-surface-2" />
            <div className="h-16 rounded bg-surface-2" />
          </Card>
          <Card className="animate-pulse space-y-3 bg-surface">
            <div className="h-5 w-32 rounded bg-surface-2" />
            <div className="h-24 rounded bg-surface-2" />
          </Card>
        </div>
      ) : null}

      {showUnavailable ? (
        <PwaStateCard
          testId="pwa-coordinator-task-detail-unavailable"
          title={t('coordinatorTasks.detail.unavailableTitle')}
          body={t('coordinatorTasks.detail.unavailableBody')}
        />
      ) : null}

      {showDetailError ? (
        <PwaStateCard
          testId="pwa-coordinator-task-detail-error"
          title={t('coordinatorTasks.detail.loadErrorTitle')}
          body={t('coordinatorTasks.detail.loadErrorBody')}
          tone="danger"
          action={(
            <Button testId="pwa-coordinator-task-detail-retry" onClick={() => void refreshTaskDetails(orderId)}>
              {t('coordinatorTasks.retry')}
            </Button>
          )}
        />
      ) : null}

      {details ? (
        <>
          {syncState === 'error' ? (
            <PwaRealtimeStaleDataNotice onRefresh={() => refreshTaskDetails(orderId)} />
          ) : null}

          {details.latestAlert ? (
            <section
              data-testid="pwa-coordinator-detail-event-banner"
              className="rounded-surface border border-info-border bg-info-surface px-4 py-3"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-info-border bg-surface text-primary">
                  <Bell className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 space-y-1">
                  <p className="text-base font-semibold text-ink">{details.latestAlert.eventLabel}</p>
                  <time className="text-sm font-medium text-muted" dateTime={details.latestAlert.occurredAt}>
                    {formatAlertTime(details.latestAlert.occurredAt, language)}
                  </time>
                </div>
              </div>
            </section>
          ) : null}

          <section className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
              {t('coordinatorTasks.detail.eyebrow')}
            </p>
            <h1 data-testid="pwa-coordinator-detail-order-number" className="text-3xl font-semibold text-ink">
              {details.orderNumber}
            </h1>
          </section>

          <section className="grid gap-3">
            <Card className="border-border bg-surface">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
                    {t('coordinatorTasks.locationLabel')}
                  </p>
                  <p data-testid="pwa-coordinator-detail-location" className="text-base font-semibold text-ink">
                    {details.location}
                  </p>
                </div>
              </div>
            </Card>

            <div className="grid gap-3 sm:grid-cols-2">
              <Card className="border-border bg-surface">
                <div className="flex items-start gap-3">
                  <CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
                      {t('coordinatorTasks.dateLabel')}
                    </p>
                    <p data-testid="pwa-coordinator-detail-date" className="text-base font-semibold text-ink">
                      {details.executionDate}
                    </p>
                  </div>
                </div>
              </Card>

              <Card className="border-border bg-surface">
                <div className="flex items-start gap-3">
                  <ClipboardList className="mt-0.5 h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
                      {t('coordinatorTasks.statusLabel')}
                    </p>
                    <p data-testid="pwa-coordinator-detail-status" className="text-base font-semibold text-ink">
                      {details.businessStatus}
                    </p>
                  </div>
                </div>
              </Card>
            </div>
          </section>
        </>
      ) : null}
    </PwaScreenScaffold>
  )
}
