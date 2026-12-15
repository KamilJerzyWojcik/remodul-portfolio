import { Button, Card } from '@remodul/ui-web'
import { Bell, CalendarDays, MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import { localeForLanguage } from '../../i18n/locale'
import type { Language } from '../../i18n/messages'
import { PwaScreenScaffold, PwaStateCard } from '../../shared/ui/PwaMobileLayout'
import { AuthRetryCard } from '../auth/AuthRetryCard'
import { useAuth } from '../auth/AuthContext'
import { useCoordinatorTasksRuntime } from './CoordinatorTasksRuntimeContext'
import type { CoordinatorOrderAlertKind, CoordinatorTaskAlert } from './coordinatorTaskTypes'

function eventSlug(eventKind: CoordinatorOrderAlertKind): string {
  return eventKind === 'SpecialistResigned' ? 'specialist-resigned' : 'new-order'
}

function formatAlertTime(value: string, language: Language): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }

  return new Intl.DateTimeFormat(localeForLanguage(language), {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function alertUrl(alert: CoordinatorTaskAlert): string {
  return `/tasks/${alert.orderId}?event=${eventSlug(alert.eventKind)}`
}

export function CoordinatorTasksPage() {
  const { language, t } = useI18n()
  const { sessionTrust } = useAuth()
  const { isHydrated, tasks, syncState, refreshTasks } = useCoordinatorTasksRuntime()
  const showSessionRetry = isHydrated && sessionTrust !== 'verified' && tasks.alerts.length === 0 && tasks.active.length === 0
  const showLoading = !showSessionRetry && !isHydrated
  const showBlockingError = !showSessionRetry && isHydrated && syncState === 'error' && tasks.alerts.length === 0 && tasks.active.length === 0
  const showContent = !showSessionRetry && !showLoading && !showBlockingError

  return (
    <PwaScreenScaffold
      testId="pwa-coordinator-tasks-page"
      contentMaxWidth="3xl"
      contentClassName="min-h-[calc(100vh-5rem)] gap-6"
    >
      <section className="space-y-1">
        <h1 className="text-2xl font-semibold text-ink">{t('coordinatorTasks.title')}</h1>
        <p className="text-sm text-muted">{t('coordinatorTasks.subtitle')}</p>
      </section>

      {showSessionRetry ? (
        <AuthRetryCard
          className="mx-auto flex w-full max-w-xl flex-col gap-6"
          testIdPrefix="pwa-coordinator-tasks-session-retry"
        />
      ) : null}

      {showLoading ? (
        <div data-testid="pwa-coordinator-tasks-loading" className="grid gap-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Card key={index} className="animate-pulse space-y-3 bg-surface">
              <div className="h-5 w-36 rounded bg-surface-2" />
              <div className="h-14 rounded bg-surface-2" />
            </Card>
          ))}
        </div>
      ) : null}

      {showBlockingError ? (
        <PwaStateCard
          testId="pwa-coordinator-tasks-error"
          title={t('coordinatorTasks.errorTitle')}
          body={t('coordinatorTasks.errorBody')}
          tone="danger"
          action={(
            <Button testId="pwa-coordinator-tasks-retry" onClick={() => void refreshTasks()}>
              {t('coordinatorTasks.retry')}
            </Button>
          )}
        />
      ) : null}

      {showContent ? (
        <>
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-ink">{t('coordinatorTasks.alertsTitle')}</h2>
              <span className="rounded-full border border-border bg-surface px-2 py-0.5 text-xs font-semibold text-muted">
                {tasks.alerts.length}
              </span>
            </div>

            {tasks.alerts.length === 0 ? (
              <Card testId="pwa-coordinator-alerts-empty" className="bg-surface text-sm font-semibold text-muted">
                {t('coordinatorTasks.alertsEmpty')}
              </Card>
            ) : (
              <div className="grid gap-3">
                {tasks.alerts.map((alert) => (
                  <Link
                    key={`${alert.orderId}-${alert.eventKind}-${alert.occurredAt}`}
                    to={alertUrl(alert)}
                    className="block rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-surface-2"
                  >
                    <Card testId="pwa-coordinator-alert-row" className="border-border bg-surface transition hover:bg-surface-2">
                      <div className="flex min-w-0 flex-col gap-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-start gap-3">
                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface-2 text-primary">
                              <Bell className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <div className="min-w-0 space-y-1">
                              <p data-testid="pwa-coordinator-alert-event" className="text-sm font-semibold text-ink">
                                {alert.eventLabel}
                              </p>
                              <p data-testid="pwa-coordinator-alert-order-number" className="text-xl font-semibold text-ink">
                                {alert.orderNumber}
                              </p>
                            </div>
                          </div>
                          <time className="shrink-0 text-xs font-semibold text-muted" dateTime={alert.occurredAt}>
                            {formatAlertTime(alert.occurredAt, language)}
                          </time>
                        </div>
                        <div className="flex items-start gap-2 text-sm font-medium text-muted">
                          <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                          <span data-testid="pwa-coordinator-alert-location">{alert.location}</span>
                        </div>
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-ink">{t('coordinatorTasks.activeTitle')}</h2>
              <span className="rounded-full border border-border bg-surface px-2 py-0.5 text-xs font-semibold text-muted">
                {tasks.active.length}
              </span>
            </div>

            {tasks.active.length === 0 ? (
              <Card testId="pwa-coordinator-active-empty" className="bg-surface text-sm font-semibold text-muted">
                {t('coordinatorTasks.activeEmpty')}
              </Card>
            ) : (
              <div className="grid gap-3">
                {tasks.active.map((task) => (
                  <Link
                    key={task.orderId}
                    to={`/tasks/${task.orderId}`}
                    className="block rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-surface-2"
                  >
                    <Card testId="pwa-coordinator-active-row" className="border-border bg-surface transition hover:bg-surface-2">
                      <div className="flex min-w-0 flex-col gap-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
                              {t('coordinatorTasks.orderLabel')}
                            </p>
                            <h3 data-testid="pwa-coordinator-active-order-number" className="text-xl font-semibold text-ink">
                              {task.orderNumber}
                            </h3>
                          </div>
                          <span className="rounded-full border border-border bg-surface-2 px-3 py-1 text-xs font-semibold text-muted">
                            {task.businessStatus}
                          </span>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                          <div className="flex items-start gap-2 text-sm font-medium text-muted">
                            <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                            <span data-testid="pwa-coordinator-active-location">{task.location}</span>
                          </div>
                          <div className="flex items-center gap-2 text-sm font-semibold text-muted">
                            <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{task.executionDate}</span>
                          </div>
                        </div>
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}
    </PwaScreenScaffold>
  )
}
