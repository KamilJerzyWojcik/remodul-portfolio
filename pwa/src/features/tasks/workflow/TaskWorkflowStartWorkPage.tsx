import { Button, Card } from '@remodul/ui-web'
import { AlertCircle, Camera, Check, CirclePlus, LoaderCircle, Smartphone } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useI18n, type TFunction } from '../../../i18n/I18nProvider'
import { PwaBottomActionBar, PwaScreenScaffold } from '../../../shared/ui/PwaMobileLayout'
import { StartWorkGuardBlocker } from './StartWorkGuardBlocker'
import { buildStartWorkExtraPath, buildStartWorkSlotPath } from './startWorkPaths'
import { useTaskWorkflow } from './useTaskWorkflow'
import { useWorkflowPhotoPreviews } from './useWorkflowPhotoPreviews'
import { withWorkflowPhotoAutoOpen } from './workflowPhotoAutoOpen'
import type { StartWorkPhotoVm, StartWorkRequiredSlotId, StartWorkRequiredSlotVm, StartWorkWorkflowVm } from './workflowTypes'

type Translate = TFunction
type StartWorkFlowMode = 'guided-required' | 'manual-edit'
type StartWorkState = StartWorkWorkflowVm['state']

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

function getSyncLabel(photo: StartWorkPhotoVm, t: Translate): string {
  if (photo.syncState === 'syncing') {
    return t('workflow.startWork.page.sync.syncing')
  }

  if (photo.syncState === 'synced') {
    return t('workflow.startWork.page.sync.synced')
  }

  if (photo.syncState === 'error') {
    return t('workflow.startWork.page.sync.error')
  }

  return t('workflow.startWork.page.sync.local')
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

function getLockedPhotoHelper(state: StartWorkState, t: Translate): string {
  if (state === 'approved' || state === 'completed') {
    return t('workflow.startWork.page.locked.approved')
  }

  if (state === 'waiting') {
    return t('workflow.startWork.page.locked.waiting')
  }

  return t('workflow.startWork.page.locked.preparing')
}

function getSlotStatusLabel(slot: StartWorkRequiredSlotVm, t: Translate): string {
  if (slot.status === 'done') {
    return t('workflow.startWork.page.checklist.done')
  }

  if (slot.status === 'current') {
    return t('workflow.startWork.page.checklist.current')
  }

  return t('workflow.startWork.page.checklist.pending')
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
  openPhotoHint,
  previewUrl,
  t,
  onClick,
}: {
  slot: StartWorkRequiredSlotVm
  disabled: boolean
  lockedHelper: string | null
  openPhotoHint: string
  previewUrl: string | null
  t: Translate
  onClick: () => void
}) {
  const helperText = disabled
    ? (lockedHelper ?? slot.helper)
    : (slot.photo ? openPhotoHint : slot.helper)

  return (
    <button
      type="button"
      data-testid={`pwa-start-work-slot-${slot.slotId}`}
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
            <span
              className={['inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-semibold', getSyncClasses(slot.photo)].join(' ')}
              title={getSyncLabel(slot.photo, t)}
            >
              {getSyncIcon(slot.photo)}
            </span>
          ) : null}
        </div>
        <p className="text-xs leading-5 text-muted">{helperText}</p>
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
  lockedHelper,
  openPhotoHint,
  t,
  onClick,
}: {
  photo: StartWorkPhotoVm
  previewUrl: string | null
  disabled: boolean
  lockedHelper: string | null
  openPhotoHint: string
  t: Translate
  onClick: () => void
}) {
  return (
    <button
      type="button"
      data-testid={`pwa-start-work-extra-${photo.entryId}`}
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
        <p className="text-xs text-muted">{disabled ? (lockedHelper ?? openPhotoHint) : openPhotoHint}</p>
      </div>
      <span
        className={['inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-semibold', getSyncClasses(photo)].join(' ')}
        title={getSyncLabel(photo, t)}
      >
        {getSyncIcon(photo)}
      </span>
    </button>
  )
}

function buildNextStepTitle(
  startWorkState: StartWorkState,
  primaryActionKind: 'open-next-required' | 'submit' | 'finalize' | 'none',
  t: Translate,
): string {
  if (startWorkState === 'waiting') {
    return t('workflow.startWork.page.hero.waitingTitle')
  }

  if (startWorkState === 'approved' || startWorkState === 'completed') {
    return t('workflow.startWork.page.hero.approvedTitle')
  }

  if (primaryActionKind === 'submit') {
    return t('workflow.startWork.page.hero.submitTitle')
  }

  return t('workflow.startWork.page.hero.nextTitle')
}

export function TaskWorkflowStartWorkPage() {
  const navigate = useNavigate()
  const { orderId } = useParams()
  const { t, tx } = useI18n()
  const {
    startWork,
    refreshWorkflow,
    queueSubmit,
    retryFailedSubmit,
    retryFailedPhotoSync,
  } = useTaskWorkflow(orderId)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const lockedPhotoHelper = startWork.canEdit ? null : getLockedPhotoHelper(startWork.state, t)

  const previewItems = useMemo(
    () => [
      ...startWork.requiredSlots.flatMap((slot) => (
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
      ...startWork.extras.map((photo) => ({
        previewId: photo.entryId,
        mediaId: photo.mediaId,
        remoteMediaId: photo.mediaId,
        blobKey: photo.blobKey,
        contentType: photo.contentType,
        previewUrl: photo.previewUrl,
      })),
    ],
    [startWork.extras, startWork.requiredSlots],
  )
  const previewUrls = useWorkflowPhotoPreviews(orderId, previewItems)

  const hydratedRequiredSlots = useMemo(
    () => startWork.requiredSlots.map((slot) => ({
      ...slot,
      photo: slot.photo ? { ...slot.photo, previewUrl: previewUrls[slot.photo.entryId] ?? null } : null,
    })),
    [previewUrls, startWork.requiredSlots],
  )
  const hydratedExtras = useMemo(
    () => startWork.extras.map((photo) => ({ ...photo, previewUrl: previewUrls[photo.entryId] ?? null })),
    [previewUrls, startWork.extras],
  )

  function handleOpenSlot(
    slotId: StartWorkRequiredSlotId,
    flowMode: StartWorkFlowMode,
    options: { openCameraImmediately?: boolean } = {},
  ) {
    if (!orderId) {
      return
    }

    const state = { startWorkFlowMode: flowMode }

    navigate(buildStartWorkSlotPath(orderId, slotId), {
      state: options.openCameraImmediately ? withWorkflowPhotoAutoOpen(state) : state,
    })
  }

  function handleOpenExtra(entryId?: string, options: { openCameraImmediately?: boolean } = {}) {
    if (!orderId) {
      return
    }

    const nextEntryId = entryId ?? `extra:${crypto.randomUUID()}`
    const state = { startWorkFlowMode: 'manual-edit' satisfies StartWorkFlowMode }
    navigate(buildStartWorkExtraPath(orderId, nextEntryId), {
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
    if (startWork.primaryAction.kind === 'submit') {
      await handleSubmit()
      return
    }

    if (startWork.primaryAction.kind === 'open-next-required' && startWork.primaryAction.slotId) {
      handleOpenSlot(startWork.primaryAction.slotId as StartWorkRequiredSlotId, 'guided-required', { openCameraImmediately: true })
    }
  }

  if (startWork.guardState !== 'ready') {
    return (
      <PwaScreenScaffold>
        <StartWorkGuardBlocker guardState={startWork.guardState} onRetry={() => void refreshWorkflow()} />
      </PwaScreenScaffold>
    )
  }

  if (!orderId) {
    return <Navigate to="/tasks" replace />
  }

  if (!startWork.canEdit && !startWork.submitPending) {
    return <Navigate to={`/tasks/${orderId}`} replace />
  }

  const progressLabel = tx('workflow.startWork.page.requiredProgress', {
    completed: startWork.requiredCompleted,
    total: startWork.requiredTotal ?? 3,
  })
  const nextStepTitle = buildNextStepTitle(startWork.state, startWork.primaryAction.kind, t)

  return (
    <PwaScreenScaffold
      testId="pwa-start-work-page"
      bottomPadding={startWork.primaryAction.kind !== 'none' ? 'action-bar' : 'default'}
    >
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">{t('workflow.startWork.page.eyebrow')}</p>
        <h1 className="text-3xl font-semibold tracking-tight text-ink">{t('workflow.startWork.page.title')}</h1>
        <p className="max-w-2xl text-sm leading-6 text-muted">{t('workflow.startWork.page.description')}</p>
      </div>

      {startWork.lastDecisionNote ? (
        <Card className="tone-alert tone-warning flex gap-3">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="space-y-1">
            {startWork.state === 'correction' ? (
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-warning-ink">{t('workflow.startWork.page.needsFix')}</p>
            ) : null}
            <p className="text-sm">{startWork.lastDecisionNote}</p>
          </div>
        </Card>
      ) : null}

      <Card data-testid="pwa-start-work-next-step" className="space-y-4 rounded-[1.7rem] border border-primary/15 bg-[linear-gradient(180deg,rgba(78,115,189,0.08)_0%,rgba(78,115,189,0.02)_100%)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">{t('workflow.startWork.page.hero.eyebrow')}</p>
          <span className="rounded-full border border-border bg-surface px-3 py-2 text-xs font-semibold text-ink">{progressLabel}</span>
        </div>

        <div className="space-y-2">
          <h2 className="text-2xl font-semibold tracking-tight text-ink">{nextStepTitle}</h2>
          {startWork.primaryAction.kind === 'submit' ? (
            <p className="text-lg font-semibold text-ink">{t('workflow.startWork.page.hero.submitBody')}</p>
          ) : null}
          {startWork.nextRequiredSlotLabel ? (
            <p className="text-lg font-semibold text-ink">{startWork.nextRequiredSlotLabel}</p>
          ) : null}
          <p className="text-sm leading-6 text-muted">
            {startWork.nextRequiredSlotHelper
              ?? (startWork.state === 'waiting'
                ? t('workflow.startWork.page.hero.waitingBody')
                : (startWork.state === 'approved'
                  ? t('workflow.startWork.page.hero.approvedBody')
                  : t('workflow.startWork.page.hero.submitHelper')))}
          </p>
        </div>
      </Card>

      {startWork.syncSummaryLabel ? (
        <Card className={['flex items-center justify-between gap-3', getSummaryClasses(startWork.syncSummaryTone)].join(' ')}>
          <p className="text-sm font-medium">{startWork.syncSummaryLabel}</p>
          {startWork.photoSyncRetryLabel ? (
            <Button variant="secondary" onClick={() => void retryFailedPhotoSync()}>
              {startWork.photoSyncRetryLabel}
            </Button>
          ) : null}
          {startWork.submitRetryLabel ? (
            <Button variant="secondary" onClick={() => void retryFailedSubmit()}>
              {startWork.submitRetryLabel}
            </Button>
          ) : null}
        </Card>
      ) : null}

      <section className="space-y-3">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-ink">{t('workflow.startWork.page.requiredPhotos')}</h2>
          <p className="text-sm text-muted">{t('workflow.startWork.page.requiredBody')}</p>
        </div>

        <div className="space-y-3">
          {hydratedRequiredSlots.map((slot) => (
            <RequiredChecklistItem
              key={slot.slotId}
              slot={slot}
              disabled={!startWork.canEdit}
              lockedHelper={lockedPhotoHelper}
              openPhotoHint={t('workflow.startWork.page.openPhotoHint')}
              previewUrl={slot.photo?.previewUrl ?? null}
              t={t}
              onClick={() => void handleOpenSlot(slot.slotId as StartWorkRequiredSlotId, 'manual-edit', { openCameraImmediately: !slot.photo })}
            />
          ))}
        </div>
      </section>

      <Card className="space-y-4 rounded-[1.5rem]">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-ink">{t('workflow.startWork.page.extraPhotosOptional')}</h2>
          <p className="text-sm leading-6 text-muted">{t('workflow.startWork.page.extrasBusinessBody')}</p>
          {startWork.extraCount > 0 ? (
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
              {t('workflow.startWork.page.extraCountLabel').replace('{count}', String(startWork.extraCount))}
            </p>
          ) : null}
        </div>

        <Button
          testId="pwa-start-work-add-extra"
          variant="secondary"
          className="min-h-12 w-full justify-center"
          leftIcon={<CirclePlus className="h-4 w-4" />}
          onClick={() => void handleOpenExtra(undefined, { openCameraImmediately: true })}
          disabled={!startWork.canEdit}
        >
          {t('workflow.startWork.page.addExtraPhoto')}
        </Button>

        {hydratedExtras.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2">
            {hydratedExtras.map((photo) => (
              <ExtraPhotoButton
                key={photo.entryId}
                photo={photo}
                previewUrl={photo.previewUrl ?? null}
                disabled={!startWork.canEdit}
                lockedHelper={lockedPhotoHelper}
                openPhotoHint={t('workflow.startWork.page.openPhotoHint')}
                t={t}
                onClick={() => void handleOpenExtra(photo.entryId)}
              />
            ))}
          </div>
        ) : null}
      </Card>

      {startWork.primaryAction.kind !== 'none' ? (
        <PwaBottomActionBar>
          <Button
            testId="pwa-start-work-primary-action"
            className="min-h-14 w-full justify-center rounded-[1.25rem] text-base font-semibold"
            onClick={() => void handlePrimaryAction()}
            disabled={!startWork.primaryAction.enabled || isSubmitting}
          >
            {isSubmitting ? t('workflow.startWork.page.submitting') : startWork.primaryAction.label}
          </Button>
        </PwaBottomActionBar>
      ) : null}
    </PwaScreenScaffold>
  )
}
