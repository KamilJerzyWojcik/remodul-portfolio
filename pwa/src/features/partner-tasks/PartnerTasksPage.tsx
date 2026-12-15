import { Button, Card } from '@remodul/ui-web'
import { CheckCircle2, MapPin } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import { localeForLanguage } from '../../i18n/locale'
import type { Language } from '../../i18n/messages'
import { PwaScreenScaffold, PwaStateCard } from '../../shared/ui/PwaMobileLayout'
import { PwaOfflineStorageWarning } from '../../shared/ui/PwaOfflineStorageWarning'
import { AuthRetryCard } from '../auth/AuthRetryCard'
import { useAuth } from '../auth/AuthContext'
import { usePartnerTasksRuntime } from './PartnerTasksRuntimeContext'
import type { PartnerTaskListItem } from './partnerTaskTypes'

type PartnerTasksTab = 'active' | 'completed'

function formatCompletedAt(value: string | null, language: Language): string | null {
  if (!value) {
    return null
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return null
  }

  return new Intl.DateTimeFormat(localeForLanguage(language), {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

function taskListForTab(
  tab: PartnerTasksTab,
  taskBuckets: { active: PartnerTaskListItem[]; completed: PartnerTaskListItem[] },
): PartnerTaskListItem[] {
  return tab === 'completed' ? taskBuckets.completed : taskBuckets.active
}

export function PartnerTasksPage() {
  const { language, t } = useI18n()
  const { sessionTrust } = useAuth()
  const { isHydrated, hasOfflineSnapshot, canPersistOffline, taskBuckets, syncState, refreshTasks } = usePartnerTasksRuntime()
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedTab: PartnerTasksTab = searchParams.get('tab') === 'completed' ? 'completed' : 'active'
  const highlightedOrderId = searchParams.get('highlight')
  const selectedTasks = taskListForTab(selectedTab, taskBuckets)
  const totalTaskCount = taskBuckets.active.length + taskBuckets.completed.length
  const highlightedTask = selectedTab === 'completed' && highlightedOrderId
    ? selectedTasks.find((task) => task.orderId === highlightedOrderId)
    : null

  const showSessionRetry = isHydrated && sessionTrust !== 'verified' && !hasOfflineSnapshot && totalTaskCount === 0
  const showLoading = !isHydrated || (!showSessionRetry && !hasOfflineSnapshot && (syncState === 'preparing' || syncState === 'reconnecting'))
  const showOfflineNoData = !showSessionRetry && isHydrated && syncState === 'offline' && !hasOfflineSnapshot
  const showBlockingError = !showSessionRetry && isHydrated && syncState === 'error' && !hasOfflineSnapshot
  const showTabs = !showSessionRetry && !showLoading && !showOfflineNoData && !showBlockingError
  const showEmptyState = showTabs && selectedTasks.length === 0
  const showTasksList = showTabs && selectedTasks.length > 0

  function selectTab(tab: PartnerTasksTab) {
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('tab', tab)
    nextParams.delete('highlight')
    setSearchParams(nextParams)
  }

  return (
    <PwaScreenScaffold
      testId="pwa-partner-tasks-page"
      contentMaxWidth="4xl"
      contentClassName="min-h-[calc(100vh-5rem)] gap-8"
    >
        <div className="space-y-1">
          <h1 className="text-3xl font-semibold tracking-tight text-ink">{t('partnerTasks.title')}</h1>
          <p className="max-w-xl text-sm text-muted">{t('partnerTasks.subtitle')}</p>
        </div>

        {isHydrated && !canPersistOffline ? <PwaOfflineStorageWarning /> : null}

        {showSessionRetry ? (
          <AuthRetryCard
            className="mx-auto flex w-full max-w-xl flex-col gap-6"
            testIdPrefix="pwa-partner-tasks-session-retry"
          />
        ) : null}

        {showLoading ? (
          <div className="grid gap-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <Card key={index} className="animate-pulse space-y-4 bg-surface">
                <div className="h-6 w-40 rounded bg-surface-2" />
                <div className="h-12 rounded bg-surface-2" />
              </Card>
            ))}
          </div>
        ) : null}

        {showOfflineNoData ? (
          <PwaStateCard
            testId="pwa-partner-tasks-offline-empty"
            title={t('partnerTasks.offlineEmptyTitle')}
            body={t('partnerTasks.offlineEmptyBody')}
            tone="warning"
          />
        ) : null}

        {showBlockingError ? (
          <PwaStateCard
            testId="pwa-partner-tasks-error"
            title={t('partnerTasks.errorTitle')}
            body={t('partnerTasks.errorBody')}
            tone="danger"
            action={(
              <Button testId="pwa-partner-tasks-retry" onClick={() => void refreshTasks()}>
                {t('partnerTasks.retry')}
              </Button>
            )}
          />
        ) : null}

        {showTabs ? (
          <div className="flex flex-col gap-4">
            <div
              role="group"
              aria-label={t('partnerTasks.tabs.filterLabel')}
              className="inline-flex w-full rounded-3xl border border-border bg-surface p-1 sm:w-fit"
            >
              {(['active', 'completed'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  data-testid={`pwa-partner-tasks-tab-${tab}`}
                  aria-pressed={selectedTab === tab}
                  onClick={() => selectTab(tab)}
                  className={`ui-focus-ring flex min-h-11 flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold transition sm:flex-none ${
                    selectedTab === tab ? 'bg-primary text-white' : 'text-muted hover:bg-surface-2 hover:text-ink'
                  }`}
                >
                  <span>{t(tab === 'active' ? 'partnerTasks.tabs.active' : 'partnerTasks.tabs.completed')}</span>
                  <span className="rounded-full border border-current/30 px-2 py-0.5 text-xs">
                    {tab === 'active' ? taskBuckets.active.length : taskBuckets.completed.length}
                  </span>
                </button>
              ))}
            </div>

            {highlightedTask ? (
              <Card testId="pwa-partner-task-completed-highlight" className="border-success-border bg-surface">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success-accent" aria-hidden="true" />
                  <div className="space-y-1">
                    <h2 className="text-lg font-semibold text-ink">{t('partnerTasks.completedBannerTitle')}</h2>
                    <p className="text-sm text-muted">{t('partnerTasks.completedBannerBody')}</p>
                  </div>
                </div>
              </Card>
            ) : null}
          </div>
        ) : null}

        {showEmptyState ? (
          <PwaStateCard
            testId="pwa-partner-tasks-empty"
            title={t(selectedTab === 'completed' ? 'partnerTasks.completedEmptyTitle' : 'partnerTasks.activeEmptyTitle')}
            body={t(selectedTab === 'completed' ? 'partnerTasks.completedEmptyBody' : 'partnerTasks.activeEmptyBody')}
          />
        ) : null}

        {showTasksList ? (
          <div className="grid gap-4">
            {selectedTasks.map((task) => {
              const completedAt = formatCompletedAt(task.completedAt, language)
              const isCompleted = selectedTab === 'completed'
              const isHighlighted = highlightedOrderId === task.orderId

              return (
              <Link
                key={task.orderId}
                to={`/tasks/${task.orderId}?fromTab=${selectedTab}`}
                className="block rounded-3xl focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-surface-2"
              >
                <Card
                  testId="pwa-partner-task-card"
                  className={`border-border bg-surface transition hover:bg-surface-2 ${isHighlighted ? 'ring-2 ring-success-accent' : ''}`}
                >
                  <div className="flex min-w-0 flex-col gap-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
                          {t('partnerTasks.card.orderLabel')}
                        </p>
                        <h2 data-testid="pwa-partner-task-order-number" className="text-2xl font-semibold tracking-tight text-ink">
                          {task.orderNumber}
                        </h2>
                      </div>
                      {isCompleted ? (
                        <div className="inline-flex items-center gap-2 rounded-full border border-success-border bg-surface-2 px-3 py-1 text-sm font-semibold text-ink">
                          <CheckCircle2 className="h-4 w-4 text-success-accent" aria-hidden="true" />
                          <span data-testid="pwa-partner-task-completed-label">{t('partnerTasks.card.completedLabel')}</span>
                        </div>
                      ) : null}
                    </div>

                    <div className="rounded-2xl border border-border bg-surface-2 px-4 py-4">
                      <div className="flex items-start gap-3">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                        <p data-testid="pwa-partner-task-address" className="text-base font-semibold leading-6 text-ink">
                          {task.address}
                        </p>
                      </div>
                    </div>
                    {isCompleted && completedAt ? (
                      <p data-testid="pwa-partner-task-completed-at" className="text-sm font-medium text-muted">
                        {t('partnerTasks.card.completedAtPrefix')} {completedAt}
                      </p>
                    ) : null}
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
