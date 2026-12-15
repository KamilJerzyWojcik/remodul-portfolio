import { Button, Card } from '@remodul/ui-web'
import { CalendarDays, Phone } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import { PwaOfflineStorageWarning } from '../../shared/ui/PwaOfflineStorageWarning'
import { PwaOfflineWorkNotice, PwaRealtimeStaleDataNotice } from '../../shared/ui/PwaSyncStatusBanner'
import { PwaBottomActionBar, PwaScreenScaffold, PwaStateCard } from '../../shared/ui/PwaMobileLayout'
import { AuthRetryCard } from '../auth/AuthRetryCard'
import { useAuth } from '../auth/AuthContext'
import { buildMapHref, buildPhoneHref, formatExecutionDate, formatOrderTypeLabel, getBrowserUserAgent } from './taskPresentation'
import { usePwaTasksRuntime } from './PwaTasksRuntimeContext'
import type { ForemanTaskDetail } from './taskTypes'
import { TaskWorkflowCard } from './workflow/TaskWorkflowCard'
import { useTaskWorkflow } from './workflow/useTaskWorkflow'
import { withWorkflowPhotoAutoOpen } from './workflow/workflowPhotoAutoOpen'
import type { TaskWorkflowPresentation } from './workflow/workflowTypes'
import { useWorkflowPhotoPreviews } from './workflow/useWorkflowPhotoPreviews'

function ActionLink({
  href,
  testId,
  children,
  primary = false,
}: {
  href: string
  testId: string
  children: React.ReactNode
  primary?: boolean
}) {
  return (
    <a
      data-testid={testId}
      href={href}
      className={[
        'ui-focus-ring inline-flex min-h-12 items-center justify-center rounded-control px-4 py-3 text-sm font-semibold transition',
        primary
          ? 'bg-primary text-white hover:brightness-105 active:brightness-95'
          : 'border border-border bg-surface-2 text-ink hover:bg-panel active:bg-surface-2',
      ].join(' ')}
    >
      {children}
    </a>
  )
}

function ActionRoute({
  to,
  testId,
  children,
  disabled = false,
  state,
}: {
  to: string
  testId: string
  children: React.ReactNode
  disabled?: boolean
  state?: unknown
}) {
  const classes = [
    'ui-focus-ring inline-flex min-h-12 items-center justify-center rounded-control px-4 py-3 text-sm font-semibold transition',
    disabled
      ? 'cursor-not-allowed border border-border bg-surface-2 text-muted'
      : 'bg-primary text-white hover:brightness-105 active:brightness-95',
  ].join(' ')

  if (disabled) {
    return (
      <button data-testid={testId} type="button" disabled className={classes}>
        {children}
      </button>
    )
  }

  return (
    <Link data-testid={testId} to={to} state={state} className={classes}>
      {children}
    </Link>
  )
}

function getWorkflowActionRouteState(orderId: string, href: string) {
  if (!href.startsWith(`/tasks/${orderId}/workflow/start-work/slot/`)) {
    return undefined
  }

  return withWorkflowPhotoAutoOpen({ startWorkFlowMode: 'guided-required' })
}

function TaskDetailsReadyState({
  task,
  orderId,
  presentation,
  retryFailedSubmit,
  canPersistOffline,
  showOfflineWorkNotice,
  showStaleDataNotice,
  onRefreshDetails,
}: {
  task: ForemanTaskDetail
  orderId: string
  presentation: TaskWorkflowPresentation
  retryFailedSubmit: () => Promise<void>
  canPersistOffline: boolean
  showOfflineWorkNotice: boolean
  showStaleDataNotice: boolean
  onRefreshDetails: () => Promise<void> | void
}) {
  const { language, t } = useI18n()
  const userAgent = getBrowserUserAgent()
  const mapHref = buildMapHref(task.location, userAgent)
  const phoneHref = buildPhoneHref(task.partnerPhone)
  const formattedDate = formatExecutionDate(task.executionDate)
  const workflowPreviewUrls = useWorkflowPhotoPreviews(
    orderId,
    presentation.activePhotos.map((photo) => ({ mediaId: photo.mediaId, contentType: photo.contentType, previewUrl: photo.previewUrl })),
  )
  const workflowActionRouteState = getWorkflowActionRouteState(orderId, presentation.ctaHref)

  return (
    <PwaScreenScaffold
      testId="pwa-task-details-page"
      bottomPadding={presentation.stepHref || phoneHref ? 'action-bar' : 'default'}
    >
      {!canPersistOffline ? <PwaOfflineStorageWarning /> : null}
      {showOfflineWorkNotice ? <PwaOfflineWorkNotice /> : null}
      {showStaleDataNotice ? <PwaRealtimeStaleDataNotice onRefresh={onRefreshDetails} /> : null}

      <div className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">{t('tasks.detail.eyebrow')}</p>
        <h1 className="text-3xl font-semibold tracking-tight text-ink">{task.orderNumber}</h1>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">{t('tasks.detail.typeLabel')}</p>
        <p className="text-sm font-semibold text-ink">{formatOrderTypeLabel(task.orderType, language)}</p>
      </div>

      <TaskWorkflowCard
        presentation={presentation}
        previewUrls={workflowPreviewUrls}
        showAction={false}
        showPhotos={false}
        showOnlyCurrentStep
        cardNavigation
        navigationHref={presentation.stepHref}
      />

      <Card className="space-y-5">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">{t('tasks.detail.addressLabel')}</p>
          {mapHref ? (
            <a
              data-testid="pwa-task-address-link"
              href={mapHref}
              className="ui-focus-ring block rounded-2xl border border-border bg-surface-2 px-4 py-5 text-lg font-semibold leading-tight text-ink transition hover:border-primary/30"
            >
              {task.location}
            </a>
          ) : (
            <div className="rounded-2xl border border-dashed border-border bg-surface-2 px-4 py-5 text-lg font-semibold text-muted">
              {t('tasks.detail.addressMissing')}
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 rounded-2xl bg-surface-2 px-4 py-4 text-sm text-ink">
          <CalendarDays className="h-4 w-4 shrink-0 text-muted" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{t('tasks.detail.dateLabel')}</p>
            <p className="font-semibold">{formattedDate}</p>
          </div>
        </div>
      </Card>

      <Card className="space-y-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">{t('tasks.detail.partnerLabel')}</p>
          <h2 className="text-xl font-semibold text-ink">{task.partnerName?.trim() || t('tasks.detail.partnerMissing')}</h2>
        </div>

        <div className="rounded-2xl border border-border bg-surface-2 px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{t('tasks.detail.phoneLabel')}</p>
          {phoneHref ? (
            <a
              data-testid="pwa-task-partner-phone-link"
              href={phoneHref}
              className="ui-focus-ring mt-2 inline-flex items-center gap-2 text-lg font-semibold text-ink underline decoration-border underline-offset-4"
            >
              <Phone className="h-4 w-4 text-muted" />
              {task.partnerPhone}
            </a>
          ) : (
            <p className="mt-2 text-base font-semibold text-muted">{t('tasks.detail.phoneMissing')}</p>
          )}
        </div>
      </Card>

      {presentation.stepHref || phoneHref ? (
        <PwaBottomActionBar contentClassName="gap-3">
          {presentation.retrySubmitLabel ? (
            <Button
              testId="pwa-task-workflow-retry"
              variant="secondary"
              onClick={() => void retryFailedSubmit()}
            >
              {presentation.retrySubmitLabel}
            </Button>
          ) : null}
          <ActionRoute
            to={presentation.ctaHref}
            testId="pwa-task-workflow-action"
            disabled={presentation.ctaDisabled}
            state={workflowActionRouteState}
          >
            {presentation.ctaLabel}
          </ActionRoute>
          {phoneHref ? (
            <ActionLink href={phoneHref} testId="pwa-task-call-action">
              <span className="inline-flex items-center gap-2">
                <Phone className="h-4 w-4" />
                {t('tasks.detail.callAction')}
              </span>
            </ActionLink>
          ) : null}
        </PwaBottomActionBar>
      ) : null}
    </PwaScreenScaffold>
  )
}

export function TaskDetailsPage() {
  const { t } = useI18n()
  const { sessionTrust } = useAuth()
  const { orderId } = useParams()
  const navigate = useNavigate()
  const {
    isHydrated,
    hasOfflineSnapshot,
    canPersistOffline,
    tasks,
    details,
    syncState,
    refreshTasks,
    refreshTaskDetails,
  } = usePwaTasksRuntime()
  const { presentation, retryFailedSubmit } = useTaskWorkflow(orderId)

  function handleBack() {
    navigate('/tasks')
  }

  const task = orderId ? details[orderId] : null
  const isKnownTask = !!orderId && tasks.some((item) => item.orderId === orderId)
  const showSessionRetry = isHydrated && sessionTrust !== 'verified' && !hasOfflineSnapshot && !task
  const showLoading = !isHydrated || (!showSessionRetry && (syncState === 'preparing' || syncState === 'reconnecting') && !task)
  const showOfflineNoData = !showSessionRetry && !hasOfflineSnapshot && syncState === 'offline'
  const showOfflineMissingDetail = !showSessionRetry && !task && syncState === 'offline' && isKnownTask
  const showTransientError = !showSessionRetry && !task && syncState === 'error'
  const showUnavailable = !showSessionRetry
    && !task
    && !isKnownTask
    && (syncState === 'synced' || (syncState === 'offline' && hasOfflineSnapshot))
  const showOfflineWorkNotice = syncState === 'offline' && hasOfflineSnapshot && !!task
  const showStaleDataNotice = syncState === 'error' && !!task

  if (showLoading) {
    return (
      <PwaScreenScaffold testId="pwa-task-details-page">
        <Card className="animate-pulse bg-surface">
          <div className="h-7 w-36 rounded bg-surface-2" />
          <div className="mt-4 h-20 rounded bg-surface-2" />
          <div className="mt-4 h-5 w-32 rounded bg-surface-2" />
        </Card>
      </PwaScreenScaffold>
    )
  }

  if (showSessionRetry) {
    return (
      <PwaScreenScaffold testId="pwa-task-details-page">
        {!canPersistOffline ? <PwaOfflineStorageWarning /> : null}
        <AuthRetryCard
          className="mx-auto flex w-full max-w-xl flex-col gap-6"
          testIdPrefix="pwa-task-details-session-retry"
        />
      </PwaScreenScaffold>
    )
  }

  if (showOfflineNoData) {
    return (
      <PwaScreenScaffold testId="pwa-task-details-page">
        <PwaStateCard
          title={t('tasks.offlineEmptyTitle')}
          body={t('tasks.offlineEmptyBody')}
          tone="warning"
          action={<Button testId="pwa-task-details-offline-back" onClick={handleBack}>{t('tasks.detail.backToList')}</Button>}
        />
      </PwaScreenScaffold>
    )
  }

  if (showOfflineMissingDetail) {
    return (
      <PwaScreenScaffold testId="pwa-task-details-page">
        {!canPersistOffline ? <PwaOfflineStorageWarning /> : null}
        <PwaStateCard
          title={t('tasks.detail.offlineMissingTitle')}
          body={t('tasks.detail.offlineMissingBody')}
          tone="warning"
          action={<Button testId="pwa-task-details-missing-back" onClick={handleBack}>{t('tasks.detail.backToList')}</Button>}
        />
      </PwaScreenScaffold>
    )
  }

  if (showTransientError) {
    return (
      <PwaScreenScaffold testId="pwa-task-details-page">
        {!canPersistOffline ? <PwaOfflineStorageWarning /> : null}
        <PwaStateCard
          testId="pwa-task-details-error"
          title={t('tasks.errorTitle')}
          body={t('tasks.errorBody')}
          tone="danger"
          action={<Button testId="pwa-task-details-retry" onClick={() => void refreshTasks()}>{t('tasks.retry')}</Button>}
        />
      </PwaScreenScaffold>
    )
  }

  if (showUnavailable) {
    return (
      <PwaScreenScaffold testId="pwa-task-details-page">
        {!canPersistOffline ? <PwaOfflineStorageWarning /> : null}
        <PwaStateCard
          title={t('tasks.detail.unavailableTitle')}
          body={t('tasks.detail.unavailableBody')}
          action={<Button testId="pwa-task-details-unavailable-back" onClick={handleBack}>{t('tasks.detail.backToList')}</Button>}
        />
      </PwaScreenScaffold>
    )
  }

  if (!task) {
    return (
      <PwaScreenScaffold testId="pwa-task-details-page">
        {!canPersistOffline ? <PwaOfflineStorageWarning /> : null}
        <PwaStateCard
          testId="pwa-task-details-error"
          title={t('tasks.errorTitle')}
          body={t('tasks.errorBody')}
          tone="danger"
          action={<Button testId="pwa-task-details-retry" onClick={() => void refreshTasks()}>{t('tasks.retry')}</Button>}
        />
      </PwaScreenScaffold>
    )
  }

  return (
    <TaskDetailsReadyState
      task={task}
      orderId={orderId ?? task.orderId}
      presentation={presentation}
      retryFailedSubmit={retryFailedSubmit}
      canPersistOffline={canPersistOffline}
      showOfflineWorkNotice={showOfflineWorkNotice}
      showStaleDataNotice={showStaleDataNotice}
      onRefreshDetails={() => refreshTaskDetails(orderId ?? task.orderId)}
    />
  )
}
