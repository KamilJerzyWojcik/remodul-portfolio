import { Button } from '../../../../shared/ui/Button'
import { Input } from '../../../../shared/ui/Input'
import {
  getCroCoordinatorHintKey,
  getCroCoordinatorStateKey,
  type CroUploadStatus,
} from '../work-documentationCroPresentation'
import { buildWorkDocumentationPageVm } from '../work-documentationPageVm'
import type { StatusType } from '../styles/work-documentationSectionColors'
import { WorkDocumentationPhotoCard } from './WorkDocumentationPhotoCard'
import { WorkDocumentationSectionWrapper } from './WorkDocumentationSectionWrapper'

type WorkDocumentationPageVm = ReturnType<typeof buildWorkDocumentationPageVm>
type Translate = (key: string) => string

function getCroChecklistTone(ready: boolean) {
  return ready
    ? 'border-emerald-500/40 bg-emerald-50 text-emerald-800 dark:border-emerald-500/50 dark:bg-emerald-950 dark:text-emerald-200'
    : 'border-amber-400/50 bg-amber-50 text-amber-800 dark:border-amber-600 dark:bg-amber-950 dark:text-amber-200'
}

function CroChecklistItem({
  testId,
  label,
  ready,
}: {
  testId: string
  label: string
  ready: boolean
}) {
  return (
    <div
      data-testid={testId}
      className={[
        'flex items-center justify-between gap-3 rounded-control border px-3 py-2 text-sm',
        getCroChecklistTone(ready),
      ].join(' ')}
    >
      <span className="font-medium">{label}</span>
      <span aria-hidden="true" className="text-base leading-none">{ready ? '●' : '○'}</span>
    </div>
  )
}

function CroUploadCard({
  inputTestId,
  statusTestId,
  fileNameTestId,
  triggerTestId,
  clearTestId,
  title,
  status,
  selectedFile,
  onChange,
  onClear,
  t,
}: {
  inputTestId: string
  statusTestId: string
  fileNameTestId: string
  triggerTestId: string
  clearTestId: string
  title: string
  status: CroUploadStatus
  selectedFile: File | null
  onChange: (file: File | null) => void
  onClear: () => void
  t: Translate
}) {
  const inputId = `${inputTestId}-input`
  const triggerLabel = status === 'missing'
    ? t('ordersV2.workDocumentation.cro.confirm.uploadActionAdd')
    : t('ordersV2.workDocumentation.cro.confirm.uploadActionReplace')

  return (
    <div className="grid min-h-[11rem] grid-rows-[auto_1fr_auto] rounded-surface border border-border bg-surface p-3 sm:p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="max-w-[12rem] text-base font-semibold leading-snug text-ink">{title}</p>
        <span
          className={[
            'shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em]',
            status === 'selected'
              ? 'border-emerald-500/40 bg-emerald-50 text-emerald-800 dark:border-emerald-500/50 dark:bg-emerald-950 dark:text-emerald-200'
              : status === 'existing'
                ? 'border-sky-500/40 bg-sky-50 text-sky-800 dark:border-sky-500/50 dark:bg-sky-950 dark:text-sky-200'
                : 'border-amber-400/50 bg-amber-50 text-amber-800 dark:border-amber-600 dark:bg-amber-950 dark:text-amber-200',
          ].join(' ')}
        >
          {t(`ordersV2.workDocumentation.cro.confirm.uploadStatus.${status}`)}
        </span>
      </div>
      <div className="mt-3">
        <p data-testid={statusTestId} className="text-sm text-muted">
          {t(`ordersV2.workDocumentation.cro.confirm.uploadHint.${status}`)}
        </p>
        {selectedFile ? (
          <p data-testid={fileNameTestId} className="mt-2 truncate text-xs font-medium text-ink">
            {selectedFile.name}
          </p>
        ) : null}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <label
          htmlFor={inputId}
          data-testid={triggerTestId}
          className="ui-focus-ring inline-flex min-h-11 cursor-pointer items-center justify-center rounded-control border border-border bg-surface2 px-3 py-2 text-sm font-semibold text-ink transition hover:bg-panel"
        >
          {triggerLabel}
        </label>
        {selectedFile ? (
          <Button type="button" variant="ghost" testId={clearTestId} onClick={onClear}>
            {t('ordersV2.workDocumentation.cro.confirm.uploadActionClear')}
          </Button>
        ) : null}
      </div>
      <input
        id={inputId}
        data-testid={inputTestId}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(event) => onChange(event.target.files?.[0] ?? null)}
      />
    </div>
  )
}

export function WorkDocumentationCroSection({
  vm,
  statusType,
  t,
  previewUrls,
  isPreviewLoading,
  language,
  canEditConfirmedCro,
  showCroEditor,
  croQuantityDraft,
  croQuantityError,
  croNameplateFile,
  croScaleFile,
  croNameplateStatus,
  croScaleStatus,
  croQuantityReady,
  croCanSubmit,
  croSubmitErrorKey,
  isConfirmingCroGas,
  setCroQuantityDraft,
  setCroNameplateFile,
  setCroScaleFile,
  setIsCroEditing,
  setIsCroSubmitAttempted,
  setCroSubmitErrorKey,
  onConfirmCroGas,
}: {
  vm: WorkDocumentationPageVm
  statusType: StatusType
  t: Translate
  previewUrls: Record<string, string>
  isPreviewLoading: boolean
  language: 'pl' | 'en'
  canEditConfirmedCro: boolean
  showCroEditor: boolean
  croQuantityDraft: string
  croQuantityError?: string
  croNameplateFile: File | null
  croScaleFile: File | null
  croNameplateStatus: CroUploadStatus
  croScaleStatus: CroUploadStatus
  croQuantityReady: boolean
  croCanSubmit: boolean
  croSubmitErrorKey: string | null
  isConfirmingCroGas: boolean
  setCroQuantityDraft: (value: string) => void
  setCroNameplateFile: (file: File | null) => void
  setCroScaleFile: (file: File | null) => void
  setIsCroEditing: (value: boolean) => void
  setIsCroSubmitAttempted: (value: boolean) => void
  setCroSubmitErrorKey: (value: string | null) => void
  onConfirmCroGas: () => void
}) {
  if (!vm.croSection.required) {
    return null
  }

  return (
    <WorkDocumentationSectionWrapper
      id="cro"
      title={t('ordersV2.workDocumentation.cro.title')}
      status={t(`ordersV2.workDocumentation.cro.status.${vm.croSection.status}`)}
      statusType={statusType}
      testId="orders-v2-work-documentation-cro-section"
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-amber-400 bg-amber-100 p-4 shadow-sm dark:border-amber-600 dark:bg-amber-950">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
              {t('ordersV2.workDocumentation.cro.quantityLabel')}
            </p>
            <p
              data-testid="orders-v2-work-documentation-cro-quantity"
              className="mt-2 text-2xl font-bold text-amber-900 dark:text-amber-100"
            >
              {vm.croSection.quantityKg ? `${vm.croSection.quantityKg} kg` : '-'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-300 bg-white p-4 shadow-sm dark:border-slate-600 dark:bg-slate-800">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              {t('ordersV2.workDocumentation.cro.coordinatorStateLabel')}
            </p>
            <p
              data-testid="orders-v2-work-documentation-cro-coordinator-state"
              className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              {t(getCroCoordinatorStateKey(vm.croSection))}
            </p>
            <p
              data-testid="orders-v2-work-documentation-cro-coordinator-hint"
              className="mt-1 text-xs text-slate-600 dark:text-slate-400"
            >
              {t(getCroCoordinatorHintKey(vm.croSection))}
            </p>
            {canEditConfirmedCro && !showCroEditor ? (
              <div className="mt-3">
                <Button type="button" variant="secondary" testId="orders-v2-work-documentation-cro-edit" onClick={() => setIsCroEditing(true)}>
                  {t('ordersV2.workDocumentation.cro.confirm.edit')}
                </Button>
              </div>
            ) : null}
          </div>
        </div>

        {showCroEditor ? (
          <div data-testid="orders-v2-work-documentation-cro-editor" className="rounded-xl border border-amber-400 bg-amber-100 p-5 dark:border-amber-600 dark:bg-amber-950">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-2xl">
                <p className="font-semibold text-amber-900 dark:text-amber-100">{t('ordersV2.workDocumentation.cro.confirm.title')}</p>
                <p className="mt-1 text-sm text-amber-800 dark:text-amber-200">
                  {t(canEditConfirmedCro ? 'ordersV2.workDocumentation.cro.confirm.editHint' : 'ordersV2.workDocumentation.cro.confirm.pendingHint')}
                </p>
              </div>
              {canEditConfirmedCro ? (
                <Button
                  type="button"
                  variant="ghost"
                  testId="orders-v2-work-documentation-cro-edit-cancel"
                  onClick={() => {
                    setCroQuantityDraft(vm.croSection.quantityKg ?? '')
                    setCroNameplateFile(null)
                    setCroScaleFile(null)
                    setIsCroEditing(false)
                    setIsCroSubmitAttempted(false)
                    setCroSubmitErrorKey(null)
                  }}
                >
                  {t('common.cancel')}
                </Button>
              ) : null}
            </div>

            <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(18rem,0.8fr)]">
              <div className="space-y-4">
                <Input
                  id="orders-v2-work-documentation-cro-confirm-input"
                  testId="orders-v2-work-documentation-cro-confirm-input"
                  label={t('ordersV2.workDocumentation.cro.confirm.quantityInputLabel')}
                  value={croQuantityDraft}
                  onChange={(event) => {
                    setCroQuantityDraft(event.target.value)
                    setCroSubmitErrorKey(null)
                  }}
                  placeholder={t('ordersV2.workDocumentation.cro.confirm.quantityPlaceholder')}
                  hint={t('ordersV2.workDocumentation.cro.confirm.pendingHint')}
                  error={croQuantityError}
                />
                <div className="grid gap-3 lg:grid-cols-2">
                  <CroUploadCard
                    inputTestId="orders-v2-work-documentation-cro-confirm-nameplate-file"
                    statusTestId="orders-v2-work-documentation-cro-upload-status-nameplate"
                    fileNameTestId="orders-v2-work-documentation-cro-upload-file-nameplate"
                    triggerTestId="orders-v2-work-documentation-cro-upload-trigger-nameplate"
                    clearTestId="orders-v2-work-documentation-cro-upload-clear-nameplate"
                    title={t('ordersV2.workDocumentation.cro.confirm.nameplateFileLabel')}
                    status={croNameplateStatus}
                    selectedFile={croNameplateFile}
                    onChange={(file) => {
                      setCroNameplateFile(file)
                      setCroSubmitErrorKey(null)
                    }}
                    onClear={() => setCroNameplateFile(null)}
                    t={t}
                  />
                  <CroUploadCard
                    inputTestId="orders-v2-work-documentation-cro-confirm-scale-file"
                    statusTestId="orders-v2-work-documentation-cro-upload-status-scaleWithCylinder"
                    fileNameTestId="orders-v2-work-documentation-cro-upload-file-scaleWithCylinder"
                    triggerTestId="orders-v2-work-documentation-cro-upload-trigger-scaleWithCylinder"
                    clearTestId="orders-v2-work-documentation-cro-upload-clear-scaleWithCylinder"
                    title={t('ordersV2.workDocumentation.cro.confirm.scaleFileLabel')}
                    status={croScaleStatus}
                    selectedFile={croScaleFile}
                    onChange={(file) => {
                      setCroScaleFile(file)
                      setCroSubmitErrorKey(null)
                    }}
                    onClear={() => setCroScaleFile(null)}
                    t={t}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-300 bg-white p-4 shadow-sm dark:border-slate-600 dark:bg-slate-800">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  {t('ordersV2.workDocumentation.cro.confirm.readinessTitle')}
                </p>
                <p className="mt-2 text-sm text-slate-800 dark:text-slate-200">
                  {t(croCanSubmit ? 'ordersV2.workDocumentation.cro.confirm.readinessReady' : 'ordersV2.workDocumentation.cro.confirm.readinessMissing')}
                </p>
                <div className="mt-4 space-y-2">
                  <CroChecklistItem
                    testId="orders-v2-work-documentation-cro-checklist-quantity"
                    label={t('ordersV2.workDocumentation.cro.confirm.quantityChecklistLabel')}
                    ready={croQuantityReady}
                  />
                  <CroChecklistItem
                    testId="orders-v2-work-documentation-cro-checklist-nameplate"
                    label={t('ordersV2.workDocumentation.cro.confirm.nameplateChecklistLabel')}
                    ready={croNameplateStatus !== 'missing'}
                  />
                  <CroChecklistItem
                    testId="orders-v2-work-documentation-cro-checklist-scale"
                    label={t('ordersV2.workDocumentation.cro.confirm.scaleChecklistLabel')}
                    ready={croScaleStatus !== 'missing'}
                  />
                </div>
                {croSubmitErrorKey ? (
                  <div
                    data-testid="orders-v2-work-documentation-cro-confirm-error"
                    className="mt-4 rounded-lg border border-red-400 bg-red-100 px-3 py-2 text-sm text-red-800 dark:border-red-600 dark:bg-red-900 dark:text-red-200"
                  >
                    {t(croSubmitErrorKey)}
                  </div>
                ) : null}
                <Button
                  type="button"
                  className="mt-4 w-full"
                  testId="orders-v2-work-documentation-cro-confirm-submit"
                  disabled={isConfirmingCroGas || !croCanSubmit}
                  onClick={onConfirmCroGas}
                >
                  {t(canEditConfirmedCro ? 'ordersV2.workDocumentation.cro.confirm.saveChanges' : 'ordersV2.workDocumentation.cro.confirm.submit')}
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          {vm.croSection.photos.map((slot) => (
            <div key={slot.key} data-testid={`orders-v2-work-documentation-cro-photo-slot-${slot.key}`} className="rounded-xl border border-slate-300 bg-white p-4 shadow-sm dark:border-slate-600 dark:bg-slate-800">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">{slot.label}</p>
              {slot.photo ? (
                <div className="mt-3">
                  <WorkDocumentationPhotoCard
                    photo={slot.photo}
                    previewUrl={previewUrls[slot.photo.id] ?? null}
                    isLoading={isPreviewLoading && !previewUrls[slot.photo.id]}
                    loadingLabel={t('ordersV2.workDocumentation.photoLoading')}
                    unavailableLabel={t('ordersV2.workDocumentation.previewUnavailable')}
                    testId={`orders-v2-work-documentation-cro-photo-${slot.key}`}
                    imageTestId={`orders-v2-work-documentation-cro-photo-image-${slot.key}`}
                    language={language}
                  />
                </div>
              ) : (
                <div className="mt-3 flex aspect-[4/3] items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-100 px-3 text-center text-sm text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-400">
                  {t('ordersV2.workDocumentation.cro.photoMissing')}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </WorkDocumentationSectionWrapper>
  )
}
