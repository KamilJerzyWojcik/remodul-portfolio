import { Button, Card, ClickableCard } from '@remodul/ui-web'
import { CalendarDays, ChevronRight, MapPin } from 'lucide-react'
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import { consumePwaStateValue, PWA_STORAGE_KEYS, writePwaStateValue } from '../../shared/pwaStorage'
import { PwaScreenScaffold, PwaStateCard } from '../../shared/ui/PwaMobileLayout'
import { PwaOfflineStorageWarning } from '../../shared/ui/PwaOfflineStorageWarning'
import { PwaOfflineWorkNotice } from '../../shared/ui/PwaSyncStatusBanner'
import { AuthRetryCard } from '../auth/AuthRetryCard'
import { useAuth } from '../auth/AuthContext'
import { formatExecutionDate, formatOrderTypeLabel } from './taskPresentation'
import { usePwaTasksRuntime } from './PwaTasksRuntimeContext'

export function TasksPage() {
  const { language, t } = useI18n()
  const { sessionTrust } = useAuth()
  const { isHydrated, hasOfflineSnapshot, canPersistOffline, tasks, syncState, refreshTasks } = usePwaTasksRuntime()
  const navigate = useNavigate()

  useEffect(() => {
    if (!isHydrated || tasks.length === 0) {
      return
    }

    let cancelled = false

    void (async () => {
      try {
        const rawValue = await consumePwaStateValue<string | number>(PWA_STORAGE_KEYS.taskScrollRestore)
        if (cancelled || rawValue === null) {
          return
        }

        const scrollY = typeof rawValue === 'number' ? rawValue : Number.parseFloat(rawValue)
        if (Number.isFinite(scrollY) && scrollY > 0) {
          window.scrollTo({ top: scrollY, behavior: 'auto' })
        }
      } catch {
        // Best-effort UI state restore should never block the task list.
      }
    })()

    return () => {
      cancelled = true
    }
  }, [isHydrated, tasks.length])

  function openTaskDetails(orderId: string) {
    void (async () => {
      try {
        await writePwaStateValue(PWA_STORAGE_KEYS.taskScrollRestore, String(window.scrollY))
      } catch {
        // Navigation should still work even if UI state persistence is unavailable.
      }
      navigate(`/tasks/${orderId}`)
    })()
  }

  const showSessionRetry = isHydrated && sessionTrust !== 'verified' && !hasOfflineSnapshot && tasks.length === 0
  const showLoading = !isHydrated || (!showSessionRetry && !hasOfflineSnapshot && (syncState === 'preparing' || syncState === 'reconnecting'))
  const showOfflineNoData = !showSessionRetry && isHydrated && syncState === 'offline' && !hasOfflineSnapshot
  const showBlockingError = !showSessionRetry && isHydrated && syncState === 'error' && !hasOfflineSnapshot
  const showEmptyState = !showSessionRetry && !showLoading && !showOfflineNoData && !showBlockingError && tasks.length === 0
  const showTasksList = !showLoading && !showOfflineNoData && !showBlockingError && tasks.length > 0
  const showOfflineWorkNotice = isHydrated && syncState === 'offline' && hasOfflineSnapshot && tasks.length > 0

  return (
    <PwaScreenScaffold
      testId="pwa-tasks-page"
      contentMaxWidth="4xl"
      contentClassName="min-h-[calc(100vh-5rem)] gap-8"
    >
        <div className="space-y-1">
          <h1 className="text-3xl font-semibold tracking-tight text-ink">{t('tasks.title')}</h1>
          <p className="max-w-xl text-sm text-muted">{t('tasks.subtitle')}</p>
        </div>

        {isHydrated && !canPersistOffline ? <PwaOfflineStorageWarning /> : null}
        {showOfflineWorkNotice ? <PwaOfflineWorkNotice /> : null}

        {showSessionRetry ? (
          <AuthRetryCard
            className="mx-auto flex w-full max-w-xl flex-col gap-6"
            testIdPrefix="pwa-tasks-session-retry"
          />
        ) : null}

        {showLoading ? (
          <div className="grid gap-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <Card key={index} className="animate-pulse space-y-4 bg-surface">
                <div className="h-6 w-40 rounded bg-surface-2" />
                <div className="h-12 rounded bg-surface-2" />
                <div className="h-5 w-28 rounded bg-surface-2" />
              </Card>
            ))}
          </div>
        ) : null}

        {showOfflineNoData ? (
          <PwaStateCard
            testId="pwa-tasks-offline-empty"
            title={t('tasks.offlineEmptyTitle')}
            body={t('tasks.offlineEmptyBody')}
            tone="warning"
          />
        ) : null}

        {showBlockingError ? (
          <PwaStateCard
            testId="pwa-tasks-error"
            title={t('tasks.errorTitle')}
            body={t('tasks.errorBody')}
            tone="danger"
            action={(
              <Button testId="pwa-tasks-retry" onClick={() => void refreshTasks()}>
                {t('tasks.retry')}
              </Button>
            )}
          />
        ) : null}

        {showEmptyState ? (
          <PwaStateCard
            testId="pwa-tasks-empty"
            title={t('tasks.emptyTitle')}
            body={t('tasks.emptyBody')}
          />
        ) : null}

        {showTasksList ? (
          <div className="grid gap-4">
            {tasks.map((task, index) => (
              <ClickableCard
                key={task.orderId}
                testId={`pwa-task-card-${task.orderId}`}
                className="overflow-hidden border-border bg-surface p-0"
                onClick={() => openTaskDetails(task.orderId)}
              >
                <div
                  data-testid={index === 0 ? 'pwa-task-card' : undefined}
                  className="flex items-start gap-4 px-5 py-5"
                >
                  <div className="min-w-0 flex-1 space-y-4">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
                        {t('tasks.card.orderLabel')}
                      </p>
                      <h2 className="text-2xl font-semibold tracking-tight text-ink">{task.orderNumber}</h2>
                    </div>

                    <div className="space-y-1">
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
                        {t('tasks.card.typeLabel')}
                      </p>
                      <p className="text-base font-semibold text-ink">{formatOrderTypeLabel(task.orderType, language)}</p>
                    </div>

                    <div className="rounded-2xl border border-border bg-surface-2 px-4 py-4">
                      <div className="flex items-start gap-3">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                        <p className="text-base font-semibold leading-6 text-ink">{task.location}</p>
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-2 rounded-full bg-surface-2 px-3 py-2 text-sm font-medium text-ink">
                      <CalendarDays className="h-4 w-4 text-muted" />
                      {formatExecutionDate(task.executionDate)}
                    </div>
                  </div>

                  <div className="flex h-full items-center pt-2 text-muted">
                    <ChevronRight className="h-5 w-5" />
                  </div>
                </div>
              </ClickableCard>
            ))}
          </div>
        ) : null}
    </PwaScreenScaffold>
  )
}
