import { Badge, Button, Callout, Card, CheckboxField } from '@remodul/ui-web'
import { ArrowLeft, Ban, Camera, Check, CirclePlus, ImagePlus, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import { useI18n } from '../../../i18n/I18nProvider'
import { DuringObjectNameCatalogField } from './DuringObjectNameCatalogField'
import { DuringObjectCompletionCard } from './DuringObjectCompletionCard'
import type {
  DuringObjectDetailShotVm,
  DuringObjectDetailVm,
  DuringObjectExtraPhotoVm,
  DuringShotKey,
} from './duringWorkflowTypes'
import type { WarehouseDeliveryObjectCatalogStatus } from './useWarehouseDeliveryObjectCatalog'
import type { PwaWarehouseDeliveryObjectCatalogItem } from './workflowApi'

function getShotBadge(shot: DuringObjectDetailShotVm, t: ReturnType<typeof useI18n>['t']) {
  if (shot.status === 'confirmed') {
    return {
      tone: 'success' as const,
      label: t('workflow.during.object.badges.preview'),
    }
  }

  if (shot.status === 'error') {
    return {
      tone: 'danger' as const,
      label: t('workflow.during.object.badges.error'),
    }
  }

  if (shot.status === 'pending') {
    return {
      tone: 'info' as const,
      label: t('workflow.during.object.badges.pending'),
    }
  }

  if (shot.interactionKind === 'next') {
    return {
      tone: 'warning' as const,
      label: t('workflow.during.object.badges.next'),
    }
  }

  return {
    tone: 'muted' as const,
    label: t('workflow.during.object.badges.locked'),
  }
}

function getShotShellClassName(interactionKind: DuringObjectDetailShotVm['interactionKind']) {
  if (interactionKind === 'preview') {
    return 'border-emerald-500/30 bg-emerald-500/8 hover:border-emerald-400/45'
  }

  if (interactionKind === 'next') {
    return 'border-primary/45 bg-primary/8 shadow-[0_0_0_1px_rgba(96,165,250,0.08)] hover:border-primary/70'
  }

  return 'border-border/80 bg-surface/80'
}

function getShotIconShellClassName(interactionKind: DuringObjectDetailShotVm['interactionKind']) {
  if (interactionKind === 'preview') {
    return 'border-emerald-400/35 bg-emerald-500/14 text-emerald-100'
  }

  if (interactionKind === 'next') {
    return 'border-primary/35 bg-primary/14 text-primary'
  }

  return 'border-border/80 bg-surface-2 text-muted'
}

function getShotHint(shot: DuringObjectDetailShotVm, t: ReturnType<typeof useI18n>['t']) {
  if (shot.status === 'confirmed') {
    return t('workflow.during.object.rowPreviewHint')
  }

  if (shot.status === 'error') {
    return shot.syncError || t('workflow.during.object.rowErrorHint')
  }

  if (shot.status === 'pending') {
    return t('workflow.during.object.rowPendingHint')
  }

  if (shot.interactionKind === 'next') {
    return t('workflow.during.object.rowNextHint')
  }

  return t('workflow.during.object.rowLockedHint')
}

function getPrimaryActionLabel(
  kind: 'start-required' | 'continue-required' | 'add-extra-photo',
  t: ReturnType<typeof useI18n>['t'],
) {
  switch (kind) {
    case 'start-required':
      return t('workflow.during.object.primary.start')
    case 'continue-required':
      return t('workflow.during.object.primary.continue')
    case 'add-extra-photo':
      return t('workflow.during.object.primary.addExtra')
    default:
      return t('workflow.during.object.primary.continue')
  }
}

export function DuringObjectOverviewStep({
  detail,
  objectCatalogItems,
  objectCatalogStatus,
  isClientWarehouse,
  isMissingOnStore,
  objectName,
  onAddExtraPhoto,
  onCancelObject,
  onClientWarehouseChange,
  onEditCancellation,
  onMissingOnStoreChange,
  onNameBlur,
  onNameChange,
  onNameSelect,
  onOpenExtraPreview,
  onOpenRequiredShot,
  onPrimaryAction,
  onReturnToList,
  onRestoreCancellation,
  onDeleteObject,
  requiredProgressPercent,
}: {
  detail: DuringObjectDetailVm
  objectCatalogItems: PwaWarehouseDeliveryObjectCatalogItem[]
  objectCatalogStatus: WarehouseDeliveryObjectCatalogStatus
  isClientWarehouse: boolean
  isMissingOnStore: boolean
  objectName: string
  onAddExtraPhoto: () => void
  onCancelObject: () => void
  onClientWarehouseChange: (checked: boolean) => void
  onEditCancellation: () => void
  onMissingOnStoreChange: (checked: boolean) => void
  onNameBlur: () => void
  onNameChange: (value: string) => void
  onNameSelect: (value: string) => void
  onOpenExtraPreview: (photo: DuringObjectExtraPhotoVm) => void
  onOpenRequiredShot: (
    shotKey: DuringShotKey,
    interactionKind: DuringObjectDetailShotVm['interactionKind'],
    options?: { flowMode?: 'guided' | 'manual'; openCameraImmediately?: boolean },
  ) => void
  onPrimaryAction: () => void
  onReturnToList: () => void
  onRestoreCancellation: () => void
  onDeleteObject: () => void
  requiredProgressPercent: number
}) {
  const { formatDate, t } = useI18n()
  const formattedCancellationDate = detail.cancelledAt
    ? formatDate(detail.cancelledAt, 'dateTime')
    : null

  return (
    <>
      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">{t('workflow.during.object.eyebrow')}</p>
            <h1 className="text-2xl font-semibold tracking-tight text-ink">{detail.name.trim() || t('workflow.during.object.defaultName')}</h1>
          </div>
          <Badge tone={detail.isMissingOnStore || detail.isCancelledWithReason || detail.canAddExtraPhotos ? 'success' : 'warning'}>
            {detail.isCancelledWithReason
              ? t('workflow.during.object.cancelled.badge')
              : detail.isMissingOnStore ? t('workflow.during.object.missingOnStore.badge') : detail.requiredProgressLabel}
          </Badge>
        </div>
        <p className="text-sm leading-6 text-muted">
          {detail.isCancelledWithReason
            ? t('workflow.during.object.cancelled.body')
            : detail.isMissingOnStore
            ? t('workflow.during.object.missingOnStore.body')
            : detail.canAddExtraPhotos
            ? t('workflow.during.object.heroCompleteBody')
            : t('workflow.during.object.heroBody')}
        </p>
      </Card>

      {detail.canAddExtraPhotos && !detail.isMissingOnStore ? (
        <DuringObjectCompletionCard
          progressLabel={detail.requiredProgressLabel}
          title={`${detail.requiredProgressLabel} ${t('workflow.during.object.completionTitleSuffix')}`}
          body={t('workflow.during.object.completionBody')}
          cta={t('workflow.during.object.completionCta')}
          onBackToList={onReturnToList}
        />
      ) : null}

      {(detail.isMissingOnStore || detail.isCancelledWithReason) && !detail.canAddExtraPhotos ? (
        <Button
          testId="pwa-during-object-back-to-list"
          size="lg"
          fullWidth
          leftIcon={<ArrowLeft className="h-5 w-5" />}
          onClick={onReturnToList}
        >
          {t('workflow.during.object.completionCta')}
        </Button>
      ) : null}

      <Card className="space-y-4">
        {!detail.isMissingOnStore && !detail.isCancelledWithReason ? (
          <>
            <DuringObjectNameCatalogField
              id="during-object-name"
              label={t('workflow.during.object.nameLabel')}
              value={objectName}
              onBlur={onNameBlur}
              onChange={onNameChange}
              onSelect={onNameSelect}
              catalogItems={objectCatalogItems}
              catalogStatus={objectCatalogStatus}
              copy={{
                hint: t('workflow.during.object.catalog.hint'),
                listLabel: t('workflow.during.object.catalog.listLabel'),
                loading: t('workflow.during.object.catalog.loading'),
                error: t('workflow.during.object.catalog.error'),
              }}
            />
            <CheckboxField
              testId="pwa-during-object-client-warehouse"
              label={t('workflow.during.object.clientWarehouse')}
              hint={t('workflow.during.object.clientWarehouseHint')}
              checked={isClientWarehouse}
              onChange={onClientWarehouseChange}
            />
            <CheckboxField
              testId="pwa-during-object-missing-on-store"
              label={t('workflow.during.object.missingOnStore.label')}
              hint={t('workflow.during.object.missingOnStore.hint')}
              checked={isMissingOnStore}
              onChange={onMissingOnStoreChange}
            />
          </>
        ) : null}
        {detail.isMissingOnStore ? (
          <CheckboxField
            testId="pwa-during-object-missing-on-store"
            label={t('workflow.during.object.missingOnStore.label')}
            hint={t('workflow.during.object.missingOnStore.hint')}
            checked={isMissingOnStore}
            onChange={onMissingOnStoreChange}
          />
        ) : null}
        {detail.isMissingOnStore ? (
          <Callout tone="success" role="status">
            <div data-testid="pwa-during-object-missing-on-store-status" className="space-y-1">
              <div className="text-sm font-semibold">{t('workflow.during.object.missingOnStore.badge')}</div>
              <div className="text-sm">{t('workflow.during.object.missingOnStore.comment')}</div>
            </div>
          </Callout>
        ) : null}
        {detail.isCancelledWithReason ? (
          <Callout tone="success" role="status">
            <div data-testid="pwa-during-object-cancellation-status" className="space-y-3">
              <div className="space-y-1">
                <div className="text-sm font-semibold">{t('workflow.during.object.cancelled.badge')}</div>
                <div className="text-sm">{detail.cancellationReason}</div>
                <div className="text-xs text-muted">
                  {detail.cancelledByRole || formattedCancellationDate
                    ? [detail.cancelledByRole, formattedCancellationDate].filter(Boolean).join(' · ')
                    : t('workflow.during.object.cancelled.metaFallback')}
                </div>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  data-testid="pwa-during-object-cancel-edit"
                  variant="secondary"
                  leftIcon={<Pencil className="h-4 w-4" />}
                  onClick={onEditCancellation}
                >
                  {t('workflow.during.object.cancelled.edit')}
                </Button>
                <Button
                  data-testid="pwa-during-object-cancel-restore"
                  variant="secondary"
                  leftIcon={<RotateCcw className="h-4 w-4" />}
                  onClick={onRestoreCancellation}
                >
                  {t('workflow.during.object.cancelled.restore')}
                </Button>
              </div>
            </div>
          </Callout>
        ) : null}
        {detail.syncError ? (
          <Callout tone="danger" role="alert">
            {detail.syncError}
          </Callout>
        ) : null}
        {!detail.isMissingOnStore && !detail.isCancelledWithReason && !detail.canCaptureRequiredShots ? (
          <Callout tone="warning" role="status">
            {t('workflow.during.object.missingName')}
          </Callout>
        ) : null}
        {!detail.isMissingOnStore && !detail.isCancelledWithReason ? (
          <Button
            testId="pwa-during-object-cancel"
            variant="secondary"
            leftIcon={<Ban className="h-4 w-4" />}
            onClick={onCancelObject}
          >
            {t('workflow.during.object.cancelled.action')}
          </Button>
        ) : null}
        {!detail.isMissingOnStore && !detail.isCancelledWithReason ? (
          <Button
            testId="pwa-during-object-primary-action"
            size="lg"
            disabled={!detail.primaryAction.enabled}
            onClick={onPrimaryAction}
          >
            {getPrimaryActionLabel(detail.primaryAction.kind, t)}
          </Button>
        ) : null}
        {detail.canDelete ? (
          <Button
            testId="pwa-during-object-delete"
            variant="secondary"
            leftIcon={<Trash2 className="h-4 w-4" />}
            onClick={onDeleteObject}
          >
            {t('workflow.during.object.delete.action')}
          </Button>
        ) : null}
      </Card>

      {!detail.isMissingOnStore && !detail.isCancelledWithReason ? (
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-ink">{t('workflow.during.object.requiredSection')}</h2>
          <Badge tone="muted">{detail.requiredProgressLabel}</Badge>
        </div>
        <div className="overflow-hidden rounded-full bg-surface">
          <div
            className="h-2 rounded-full bg-primary transition-[width]"
            style={{ width: `${requiredProgressPercent}%` }}
          />
        </div>
        {detail.requiredShots.map((shot) => {
          const shotBadge = getShotBadge(shot, t)
          const isInteractive = shot.interactionKind !== 'locked'
          const rowClassName = [
            'flex w-full items-center justify-between rounded-[1.25rem] border px-4 py-4 text-left transition',
            getShotShellClassName(shot.interactionKind),
            isInteractive ? 'ui-focus-ring' : '',
          ].join(' ').trim()
          const content = (
            <>
              <div className="flex min-w-0 items-center gap-3">
                {shot.previewUrl ? (
                  <img src={shot.previewUrl} alt={shot.label} className="h-12 w-12 rounded-xl border border-border object-cover" />
                ) : (
                  <div
                    className={[
                      'flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border',
                      getShotIconShellClassName(shot.interactionKind),
                    ].join(' ')}
                  >
                    {shot.interactionKind === 'preview'
                      ? <Check className="h-5 w-5" />
                      : <Camera className="h-5 w-5" />}
                  </div>
                )}
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                      {t('workflow.during.object.stepLabel')} {detail.requiredShots.findIndex((item) => item.key === shot.key) + 1}
                    </span>
                  </div>
                  <span className="block text-base font-semibold text-ink">{shot.label}</span>
                  <span className="block text-xs text-muted">
                    {getShotHint(shot, t)}
                  </span>
                </div>
              </div>
              <Badge tone={shotBadge.tone}>{shotBadge.label}</Badge>
            </>
          )

          if (!isInteractive) {
            return (
              <div
                key={shot.key}
                data-testid={`pwa-during-object-shot-${shot.key}`}
                className={rowClassName}
              >
                {content}
              </div>
            )
          }

          return (
            <button
              key={shot.key}
              data-testid={`pwa-during-object-shot-${shot.key}`}
              type="button"
              onClick={() => onOpenRequiredShot(shot.key, shot.interactionKind, {
                flowMode: 'manual',
                openCameraImmediately: shot.interactionKind !== 'preview',
              })}
              className={rowClassName}
            >
              {content}
            </button>
          )
        })}
      </section>
      ) : null}

      {detail.canAddExtraPhotos && !detail.isMissingOnStore && !detail.isCancelledWithReason ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-ink">{t('workflow.during.object.extraSection')}</h2>
            <Badge tone="muted">{detail.extraPhotos.length}</Badge>
          </div>
          {detail.extraPhotos.map((photo) => (
            <button
              key={photo.id}
              type="button"
              data-testid={`pwa-during-object-extra-photo-${photo.id}`}
              onClick={() => onOpenExtraPreview(photo)}
              className="ui-focus-ring flex w-full items-center justify-between gap-3 rounded-[1.1rem] border border-border bg-surface px-4 py-3 text-left text-sm text-ink transition hover:border-primary/25"
            >
              <div className="flex min-w-0 items-center gap-3">
                {photo.previewUrl ? (
                  <img src={photo.previewUrl} alt={photo.label} className="h-12 w-12 rounded-xl border border-border object-cover" />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-surface-2 text-muted">
                    <ImagePlus className="h-5 w-5" />
                  </div>
                )}
                <span>{photo.label}</span>
              </div>
              <Badge tone={photo.canReplace ? 'warning' : 'muted'}>
                {photo.canReplace ? t('workflow.during.shot.replace') : t('workflow.during.object.badges.preview')}
              </Badge>
            </button>
          ))}
          <Button
            testId="pwa-during-object-add-extra"
            variant="secondary"
            leftIcon={<CirclePlus className="h-4 w-4" />}
            onClick={onAddExtraPhoto}
          >
            {t('workflow.during.object.primary.addExtra')}
          </Button>
        </section>
      ) : null}
    </>
  )
}
