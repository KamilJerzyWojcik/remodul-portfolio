import { Button, Card } from '@remodul/ui-web'
import { AlertCircle, Camera, Check, CheckCircle2, CirclePlus, LoaderCircle, Smartphone } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useI18n, type TFunction } from '../../../i18n/I18nProvider'
import { PwaBottomActionBar, PwaScreenScaffold } from '../../../shared/ui/PwaMobileLayout'
import { StartWorkGuardBlocker } from './StartWorkGuardBlocker'
import { buildAfterWorkCompletedPath, buildAfterWorkExtraPath, buildAfterWorkFinalizePath, buildAfterWorkSlotPath } from './afterWorkPaths'
import { useAfterWorkflow } from './useAfterWorkflow'
import { useWorkflowPhotoPreviews } from './useWorkflowPhotoPreviews'
import { withWorkflowPhotoAutoOpen } from './workflowPhotoAutoOpen'
import type { AfterWorkRequiredSlotId, StartWorkPhotoVm, StartWorkRequiredSlotVm } from './workflowTypes'

type AfterWorkFlowMode = 'guided-required' | 'manual-edit'
type Translate = TFunction

function getSyncIcon(photo: StartWorkPhotoVm) {
  if (photo.syncState === 'syncing') {
    return <LoaderCircle className="h-4 w-4 animate-spin" />
  }

  if (photo.syncState === 'synced') {
    return <Check className="h-4 w-4" />
  }

  if (photo.syncState === 'error') {
    return <AlertCircle className="h-4 w-4" />
  }

  return <Smartphone className="h-4 w-4" />
}

function getSyncClasses(photo: StartWorkPhotoVm): string {
  if (photo.syncState === 'syncing') {
    return 'border-sky-300/70 bg-sky-50 text-sky-900'
  }

  if (photo.syncState === 'synced') {
    return 'border-emerald-300/70 bg-emerald-50 text-emerald-900'
  }

  if (photo.syncState === 'error') {
    return 'border-rose-300/70 bg-rose-50 text-rose-900'
  }

  return 'border-slate-300/70 bg-slate-50 text-slate-900'
}

function getSummaryClasses(tone: 'local' | 'syncing' | 'synced' | 'error' | 'queued' | null): string {
  if (tone === 'syncing') {
    return 'border-sky-300/70 bg-sky-50 text-sky-900'
  }

  if (tone === 'synced') {
    return 'border-emerald-300/70 bg-emerald-50 text-emerald-900'
  }

  if (tone === 'error') {
    return 'border-rose-300/70 bg-rose-50 text-rose-900'
  }

  if (tone === 'queued') {
    return 'border-amber-300/70 bg-amber-50 text-amber-900'
  }

  return 'border-slate-300/70 bg-slate-50 text-slate-900'
}

function getSlotStatusLabel(slot: StartWorkRequiredSlotVm, t: Translate): string {
  if (slot.status === 'done') {
    return t('workflow.after.page.checklist.done')
  }

  if (slot.status === 'current') {
    return t('workflow.after.page.checklist.current')
  }

  return t('workflow.after.page.checklist.pending')
}

function getSlotStatusClasses(status: StartWorkRequiredSlotVm['status']): string {
  if (status === 'done') {
    return 'border-emerald-300/70 bg-emerald-50 text-emerald-900'
  }

  if (status === 'current') {
    return 'border-primary/25 bg-primary/10 text-primary'
  }

  return 'border-border bg-surface-2 text-muted'
}

function RequiredChecklistItem({
  slot,
  disabled,
  lockedHelper,
  previewUrl,
  t,
  onClick,
}: {
  slot: StartWorkRequiredSlotVm
  disabled: boolean
  lockedHelper: string
  previewUrl: string | null
  t: Translate
  onClick: () => void
}) {
  return (
    <button
      type="button"
      data-testid={`pwa-after-work-slot-${slot.slotId}`}
      onClick={onClick}
      disabled={disabled}
      className={[
        'ui-focus-ring flex w-full items-center gap-3 rounded-[1.25rem] border px-4 py-4 text-left transition',
        slot.status === 'current'
          ? 'border-primary/35 bg-primary/5 shadow-sm'
          : 'border-border bg-surface hover:border-primary/25',
        disabled ? 'cursor-default opacity-80' : '',
      ].join(' ')}
    >
      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-surface-2">
        {previewUrl ? (
          <img src={previewUrl} alt={slot.photo?.alt ?? slot.label} className="h-full w-full object-cover" />
        ) : (
          <Camera className="h-5 w-5 text-muted" />
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-semibold text-ink">{slot.label}</p>
          {slot.photo ? (
            <span className={['inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-semibold', getSyncClasses(slot.photo)].join(' ')}>
              {getSyncIcon(slot.photo)}
            </span>
          ) : null}
        </div>
        <p className="text-xs leading-5 text-muted">{disabled ? lockedHelper : slot.helper}</p>
      </div>

      <span className={['shrink-0 rounded-full border px-3 py-2 text-xs font-semibold', getSlotStatusClasses(slot.status)].join(' ')}>
        {getSlotStatusLabel(slot, t)}
      </span>
    </button>
  )
}

function ExtraPhotoButton({
  photo,
  previewUrl,
  disabled,
  photoKindLabel,
  onClick,
}: {
  photo: StartWorkPhotoVm
  previewUrl: string | null
  disabled: boolean
  photoKindLabel: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      data-testid={`pwa-after-work-extra-${photo.entryId}`}
      onClick={onClick}
      disabled={disabled}
      className={[
        'ui-focus-ring flex w-full items-center gap-3 rounded-[1.15rem] border border-border bg-surface px-3 py-3 text-left transition',
        disabled ? 'cursor-default opacity-80' : 'hover:border-primary/25',
      ].join(' ')}
    >
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-2">
        {previewUrl ? (
          <img src={previewUrl} alt={photo.alt} className="h-full w-full object-cover" />
        ) : (
          <Camera className="h-4 w-4 text-muted" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-ink">{photo.alt}</p>
        <p className="text-xs text-muted">{photoKindLabel}</p>
      </div>
      <span className={['inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-semibold', getSyncClasses(photo)].join(' ')}>
        {getSyncIcon(photo)}
      </span>
    </button>
  )
}

export function TaskWorkflowAfterPage() {
  const navigate = useNavigate()
  const { orderId } = useParams()
  const { t, tx } = useI18n()
  const {
    afterWork,
    queueSubmit,
    refreshWorkflow,
    retryFailedPhotoSync,
    retryFailedSubmit,
  } = useAfterWorkflow(orderId)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const previewItems = useMemo(
    () => [
      ...afterWork.requiredSlots.flatMap((slot) => (
        slot.photo
          ? [{
              previewId: slot.photo.entryId,
              mediaId: slot.photo.mediaId,
              remoteMediaId: slot.photo.mediaId,
              blobKey: slot.photo.blobKey,
              contentType: slot.photo.contentType,
              previewUrl: slot.photo.previewUrl,
            }]
          : []
      )),
      ...afterWork.extras.map((photo) => ({
        previewId: photo.entryId,
        mediaId: photo.mediaId,
        remoteMediaId: photo.mediaId,
        blobKey: photo.blobKey,
        contentType: photo.contentType,
        previewUrl: photo.previewUrl,
      })),
    ],
    [afterWork.extras, afterWork.requiredSlots],
  )
  const previewUrls = useWorkflowPhotoPreviews(orderId, previewItems, 'after')
  const hydratedRequiredSlots = useMemo(
    () => afterWork.requiredSlots.map((slot) => ({
      ...slot,
      photo: slot.photo ? { ...slot.photo, previewUrl: previewUrls[slot.photo.entryId] ?? null } : null,
    })),
    [afterWork.requiredSlots, previewUrls],
  )
  const hydratedExtras = useMemo(
    () => afterWork.extras.map((photo) => ({ ...photo, previewUrl: previewUrls[photo.entryId] ?? null })),
    [afterWork.extras, previewUrls],
  )

  function handleOpenSlot(
    slotId: AfterWorkRequiredSlotId,
    flowMode: AfterWorkFlowMode,
    options: { openCameraImmediately?: boolean } = {},
  ) {
    if (!orderId) {
      return
    }

    const state = { afterWorkFlowMode: flowMode }
    navigate(buildAfterWorkSlotPath(orderId, slotId), {
      state: options.openCameraImmediately ? withWorkflowPhotoAutoOpen(state) : state,
    })
  }

  function handleOpenExtra(entryId?: string, options: { openCameraImmediately?: boolean } = {}) {
    if (!orderId) {
      return
    }

    const nextEntryId = entryId ?? `extra:${crypto.randomUUID()}`
    const state = { afterWorkFlowMode: 'manual-edit' satisfies AfterWorkFlowMode }
    navigate(buildAfterWorkExtraPath(orderId, nextEntryId), {
      state: options.openCameraImmediately ? withWorkflowPhotoAutoOpen(state) : state,
    })
  }

  async function handleSubmit() {
    setIsSubmitting(true)
    try {
      await queueSubmit()
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handlePrimaryAction() {
    if (afterWork.primaryAction.kind === 'finalize' && orderId) {
      navigate(buildAfterWorkFinalizePath(orderId))
      return
    }

    if (afterWork.primaryAction.kind === 'submit') {
      await handleSubmit()
      return
    }

    if (afterWork.primaryAction.kind === 'open-next-required' && afterWork.primaryAction.slotId) {
      handleOpenSlot(afterWork.primaryAction.slotId as AfterWorkRequiredSlotId, 'guided-required', { openCameraImmediately: true })
    }
  }

  if (afterWork.guardState !== 'ready') {
    return (
      <PwaScreenScaffold>
        <StartWorkGuardBlocker guardState={afterWork.guardState} onRetry={() => void refreshWorkflow()} />
      </PwaScreenScaffold>
    )
  }

  if (!orderId) {
    return <Navigate to="/tasks" replace />
  }

  if (afterWork.state === 'waiting' && !afterWork.submitPending) {
    return <Navigate to={`/tasks/${orderId}`} replace />
  }

  if (afterWork.state === 'completed') {
    return <Navigate to={buildAfterWorkCompletedPath(orderId)} replace />
  }

  const progressLabel = tx('workflow.after.page.requiredProgress', {
    completed: afterWork.requiredCompleted,
    total: afterWork.requiredTotal ?? 2,
  })
  const heroTitle = afterWork.state === 'approved'
    ? t('workflow.after.page.hero.approvedTitle')
    : afterWork.primaryAction.kind === 'submit'
      ? t('workflow.after.page.hero.submitTitle')
      : t('workflow.after.page.hero.nextTitle')
  const heroBody = afterWork.state === 'approved'
    ? t('workflow.after.page.hero.approvedBody')
    : (afterWork.nextRequiredSlotHelper ?? t('workflow.after.page.hero.fallbackBody'))

  return (
    <PwaScreenScaffold
      testId="pwa-after-work-page"
      bottomPadding={afterWork.primaryAction.kind !== 'none' ? 'action-bar' : 'default'}
    >
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">{t('workflow.after.page.eyebrow')}</p>
        <h1 className="text-3xl font-semibold tracking-tight text-ink">{t('workflow.after.page.title')}</h1>
        <p className="max-w-2xl text-sm leading-6 text-muted">
          {t('workflow.after.page.description')}
        </p>
      </div>

      {afterWork.lastDecisionNote ? (
        <Card className="tone-alert tone-warning flex gap-3">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="space-y-1">
            {afterWork.state === 'correction' ? (
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-warning-ink">{t('workflow.after.page.needsFix')}</p>
            ) : null}
            <p className="text-sm">{afterWork.lastDecisionNote}</p>
          </div>
        </Card>
      ) : null}

      {afterWork.state === 'approved' ? (
        <Card
          data-testid="pwa-after-work-approved-panel"
          className="border-success-border bg-success-surface text-success-ink"
        >
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-success-border bg-surface">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <p className="text-base font-semibold">{t('workflow.after.page.approvedPanel.title')}</p>
              <p className="text-sm leading-6">{t('workflow.after.page.approvedPanel.body')}</p>
            </div>
          </div>
        </Card>
      ) : null}

      <Card data-testid="pwa-after-work-next-step" className="space-y-4 rounded-[1.7rem] border border-primary/15 bg-[linear-gradient(180deg,rgba(78,115,189,0.08)_0%,rgba(78,115,189,0.02)_100%)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">{t('workflow.after.page.requiredEyebrow')}</p>
          <span className="rounded-full border border-border bg-surface px-3 py-2 text-xs font-semibold text-ink">{progressLabel}</span>
        </div>

        <div className="space-y-2">
          <h2 className="text-2xl font-semibold tracking-tight text-ink">{heroTitle}</h2>
          {afterWork.state !== 'approved' && afterWork.nextRequiredSlotLabel ? (
            <p className="text-lg font-semibold text-ink">{afterWork.nextRequiredSlotLabel}</p>
          ) : null}
          <p className="text-sm leading-6 text-muted">{heroBody}</p>
        </div>
      </Card>

      {afterWork.syncSummaryLabel ? (
        <Card className={['flex items-center justify-between gap-3', getSummaryClasses(afterWork.syncSummaryTone)].join(' ')}>
          <p className="text-sm font-medium">{afterWork.syncSummaryLabel}</p>
          {afterWork.photoSyncRetryLabel ? (
            <Button variant="secondary" onClick={() => void retryFailedPhotoSync()}>
              {afterWork.photoSyncRetryLabel}
            </Button>
          ) : null}
          {afterWork.submitRetryLabel ? (
            <Button variant="secondary" onClick={() => void retryFailedSubmit()}>
              {afterWork.submitRetryLabel}
            </Button>
          ) : null}
        </Card>
      ) : null}

      <section className="space-y-3">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-ink">{t('workflow.after.page.requiredPhotos')}</h2>
          <p className="text-sm text-muted">{t('workflow.after.page.requiredBody')}</p>
        </div>

        <div className="space-y-3">
          {hydratedRequiredSlots.map((slot) => (
            <RequiredChecklistItem
              key={slot.slotId}
              slot={slot}
              disabled={!afterWork.canEdit}
              lockedHelper={t('workflow.after.page.lockedHelper')}
              previewUrl={slot.photo?.previewUrl ?? null}
              t={t}
              onClick={() => void handleOpenSlot(slot.slotId as AfterWorkRequiredSlotId, 'manual-edit', { openCameraImmediately: !slot.photo })}
            />
          ))}
        </div>
      </section>

      <Card className="space-y-4 rounded-[1.5rem]">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-ink">{t('workflow.after.page.extraPhotos')}</h2>
          <p className="text-sm leading-6 text-muted">{t('workflow.after.page.extraBody')}</p>
        </div>

        <Button
          testId="pwa-after-work-add-extra"
          variant="secondary"
          className="min-h-12 w-full justify-center"
          leftIcon={<CirclePlus className="h-4 w-4" />}
          onClick={() => void handleOpenExtra(undefined, { openCameraImmediately: true })}
          disabled={!afterWork.canEdit}
        >
          {t('workflow.after.page.addExtraPhoto')}
        </Button>

        {hydratedExtras.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2">
            {hydratedExtras.map((photo) => (
              <ExtraPhotoButton
                key={photo.entryId}
                photo={photo}
                previewUrl={photo.previewUrl ?? null}
                disabled={!afterWork.canEdit}
                photoKindLabel={t('workflow.after.page.extraPhotoKind')}
                onClick={() => void handleOpenExtra(photo.entryId)}
              />
            ))}
          </div>
        ) : null}
      </Card>

      {afterWork.primaryAction.kind !== 'none' ? (
        <PwaBottomActionBar>
          <Button
            testId="pwa-after-work-primary-action"
            className="min-h-14 w-full justify-center rounded-[1.25rem] text-base font-semibold"
            onClick={() => void handlePrimaryAction()}
            disabled={!afterWork.primaryAction.enabled || isSubmitting}
          >
            {isSubmitting ? t('workflow.after.page.submitting') : afterWork.primaryAction.label}
          </Button>
        </PwaBottomActionBar>
      ) : null}
    </PwaScreenScaffold>
  )
}
