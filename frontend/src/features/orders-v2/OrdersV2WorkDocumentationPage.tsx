import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import { saveBlobAsFile } from '../../shared/api/fileDownload'
import { formatLocalDateTimeToMinute, type UiLanguage } from '../../shared/services/timeService'
import { Button } from '../../shared/ui/Button'
import { Card } from '../../shared/ui/Card'
import { Input } from '../../shared/ui/Input'
import { useOrdersV2DetailsController } from './details/hooks/useOrdersV2DetailsController'
import * as ordersV2Api from './ordersV2Api'
import { buildWorkDocumentationPageVm } from './work-documentation/work-documentationPageVm'
import {
  useForemanMediaPreviewUrls,
  type ForemanMediaPreviewSource,
} from './work-documentation/useForemanMediaPreviewUrls'
import { useCoordinatorEvidenceDecision } from './work-documentation/useCoordinatorEvidenceDecision'
import {
  coordinatorOrderHref,
  resolveCoordinatorReturnTo,
} from './coordinator-flow/coordinatorFlowAnchors'
import {
  WorkDocumentationProgressStepper,
  WorkDocumentationProgressStepperCompact,
  WorkDocumentationStatusBanner,
  WorkDocumentationSectionWrapper,
  WorkDocumentationObjectCard,
  WorkDocumentationEmptyState,
  WorkDocumentationPhotoCard,
  AttemptsTimeline,
  DraftSection,
  WorkDocumentationCroSection,
  WorkDocumentationBackToTopButton,
  WorkDocumentationDecisionPanel,
  getCroUploadStatus,
} from './work-documentation/components'
import {
  buildWorkDocumentationProgressSteps,
  buildWorkDocumentationStatusBanner,
  getWorkDocumentationSectionStatusType,
} from './work-documentation/work-documentationPagePresentation'
import { WorkDocumentationForemanAdditionalNotes } from './work-documentation/WorkDocumentationForemanAdditionalNotes'

export function OrdersV2WorkDocumentationPage() {
  const { orderId = '' } = useParams()
  const location = useLocation()
  const { t, language = 'pl' } = useI18n()
  const uiLanguage: UiLanguage = language === 'en' ? 'en' : 'pl'
  const {
    details,
    error,
    foremanWorkflow,
    refreshDetailsAndHistory,
    refreshForemanWorkflow,
  } = useOrdersV2DetailsController({
    orderId,
    isCoordinator: true,
    api: ordersV2Api,
  })
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false)
  const [isDownloadingGeneratedPdf, setIsDownloadingGeneratedPdf] = useState(false)
  const [isApproving, setIsApproving] = useState(false)
  const [actionErrorKey, setActionErrorKey] = useState<string | null>(null)
  const [croQuantityDraft, setCroQuantityDraft] = useState('')
  const [isConfirmingCroGas, setIsConfirmingCroGas] = useState(false)
  const [croNameplateFile, setCroNameplateFile] = useState<File | null>(null)
  const [croScaleFile, setCroScaleFile] = useState<File | null>(null)
  const [isCroEditing, setIsCroEditing] = useState(false)
  const [isCroSubmitAttempted, setIsCroSubmitAttempted] = useState(false)
  const [croSubmitErrorKey, setCroSubmitErrorKey] = useState<string | null>(null)

  const vm = useMemo(() => (details ? buildWorkDocumentationPageVm({ details, workflow: foremanWorkflow }) : null), [details, foremanWorkflow])
  const canDecideBefore = Boolean(vm && vm.canDecideBefore && vm.beforeApprovalState === 'pending' && !vm.isSealed)
  const canDecideAfter = Boolean(vm && vm.canDecideAfter && vm.afterReviewState === 'pending' && !vm.isSealed)
  const evidenceDecision = useCoordinatorEvidenceDecision({
    orderId,
    canDecideBefore,
    canDecideAfter,
    api: ordersV2Api,
    refreshForemanWorkflow,
    refreshDetailsAndHistory,
  })
  const beforeDecision = evidenceDecision.before
  const afterDecision = evidenceDecision.after
  const canEditConfirmedCro = vm?.croSection.status === 'confirmed_by_coordinator' && !vm?.isSealed
  const showCroEditor = Boolean(
    !vm?.isSealed && (vm?.croSection.canCoordinatorComplete || (canEditConfirmedCro && isCroEditing)),
  )
  const croEditorScopeKey = !vm
    ? null
    : (vm.croSection.canCoordinatorComplete
        ? `${orderId}::pending`
        : (canEditConfirmedCro ? `${orderId}::confirmed:${vm.croSection.quantityKg ?? ''}` : `${orderId}::locked:${vm.croSection.status}`))
  const hasExistingCroNameplate = vm?.croSection.photos.some((slot) => slot.key === 'nameplate' && slot.photo != null) ?? false
  const hasExistingCroScale = vm?.croSection.photos.some((slot) => slot.key === 'scaleWithCylinder' && slot.photo != null) ?? false
  const croQuantityValue = croQuantityDraft.trim()
  const croNameplateStatus = getCroUploadStatus({ selectedFile: croNameplateFile, hasExistingPhoto: hasExistingCroNameplate })
  const croScaleStatus = getCroUploadStatus({ selectedFile: croScaleFile, hasExistingPhoto: hasExistingCroScale })
  const croQuantityReady = croQuantityValue.length > 0
  const croCanSubmit = croQuantityReady && croNameplateStatus !== 'missing' && croScaleStatus !== 'missing'
  const croQuantityError = isCroSubmitAttempted && !croQuantityReady
    ? t('ordersV2.workDocumentation.cro.confirm.quantityRequired')
    : undefined
  const beforeApprovedAt = vm?.beforeApprovedAt
    ? formatLocalDateTimeToMinute(vm.beforeApprovedAt, uiLanguage) || vm.beforeApprovedAt
    : null
  const hasCurrentGeneratedPdf = vm?.generatedPdfStatus === 'current'
  const isWorkDocumentationActionBusy = isGeneratingPdf || isDownloadingGeneratedPdf || isApproving
  const previewItems = useMemo<ForemanMediaPreviewSource[]>(() => {
    if (!vm) {
      return []
    }

    const items = [...vm.currentBefore.photos, ...vm.afterSection.photos]
    if (vm.beforeDraft) {
      items.push(...vm.beforeDraft.photos)
    }
    if (vm.afterDraft) {
      items.push(...vm.afterDraft.photos)
    }
    for (const attempt of vm.beforeAttemptsTimeline) {
      items.push(...attempt.photos)
    }
    for (const attempt of vm.afterAttempts) {
      items.push(...attempt.photos)
    }
    for (const objectVm of vm.duringSection.objects) {
      for (const slot of objectVm.demolitionSection.shotSlots) {
        if (slot.photo) {
          items.push(slot.photo)
        }
      }
      items.push(...objectVm.demolitionSection.extraPhotos)
      if (objectVm.warehouseReceiptSection) {
        for (const slot of objectVm.warehouseReceiptSection.shotSlots) {
          if (slot.photo) {
            items.push(slot.photo)
          }
        }
      }
    }
    for (const slot of vm.croSection.photos) {
      if (slot.photo) {
        items.push(slot.photo)
      }
    }

    const sources: ForemanMediaPreviewSource[] = []
    for (const item of items) {
      if (item.downloadPath) {
        sources.push({
          id: item.id,
          mediaId: null,
          previewPath: item.downloadPath,
          contentType: item.contentType,
        })
        continue
      }

      if (!item.previewUrl) {
        continue
      }

      sources.push({
        id: item.id,
        mediaId: item.id,
        previewPath: null,
        contentType: item.contentType,
      })
    }

    return sources
  }, [vm])
  const { previewUrls, isLoading: isPreviewLoading } = useForemanMediaPreviewUrls({
    orderId,
    items: previewItems,
    enabled: vm !== null,
    api: ordersV2Api,
  })

  const progressSteps = useMemo(() => (vm ? buildWorkDocumentationProgressSteps(vm, t) : []), [vm, t])
  const statusBanner = useMemo(() => (vm ? buildWorkDocumentationStatusBanner({ canDecideAfter, canDecideBefore, t, vm }) : null), [canDecideAfter, canDecideBefore, vm, t])
  const getSectionStatusType = (sectionKey: 'before' | 'during' | 'after' | 'cro') => (
    vm ? getWorkDocumentationSectionStatusType(vm, sectionKey) : 'pending'
  )
  const flowHref = coordinatorOrderHref(orderId, resolveCoordinatorReturnTo(location.search))

  useEffect(() => {
    setCroQuantityDraft(canEditConfirmedCro ? (vm?.croSection.quantityKg ?? '') : '')
    setCroNameplateFile(null)
    setCroScaleFile(null)
    setIsCroEditing(false)
    setIsCroSubmitAttempted(false)
    setCroSubmitErrorKey(null)
  }, [canEditConfirmedCro, croEditorScopeKey, vm?.croSection.quantityKg])

  async function handleGeneratePdf() {
    if (!vm || isGeneratingPdf) {
      return
    }

    setIsGeneratingPdf(true)
    setActionErrorKey(null)
    try {
      await ordersV2Api.generateOrderV2GeneratedWorkDocumentationPdf(orderId)
      await refreshDetailsAndHistory()
    } catch {
      setActionErrorKey('ordersV2.workDocumentation.errors.generatePdf')
    } finally {
      setIsGeneratingPdf(false)
    }
  }

  async function handleDownloadGeneratedPdf() {
    if (!vm || !hasCurrentGeneratedPdf || isDownloadingGeneratedPdf) {
      return
    }

    setIsDownloadingGeneratedPdf(true)
    setActionErrorKey(null)
    try {
      const { blob, fileName } = await ordersV2Api.downloadOrderV2GeneratedWorkDocumentationPdf(orderId)
      saveBlobAsFile(blob, fileName || 'work-documentation-generated.pdf')
    } catch {
      setActionErrorKey('ordersV2.workDocumentation.errors.downloadPdf')
    } finally {
      setIsDownloadingGeneratedPdf(false)
    }
  }

  async function handleApproveWorkDocumentation() {
    if (!vm || isApproving) {
      return
    }

    setIsApproving(true)
    setActionErrorKey(null)
    try {
      await ordersV2Api.approveOrderV2WorkDocumentation(orderId)
      await refreshDetailsAndHistory()
    } catch {
      setActionErrorKey('ordersV2.workDocumentation.errors.approve')
    } finally {
      setIsApproving(false)
    }
  }

  async function handleDownloadSealedPdf() {
    if (!vm?.isSealed) {
      return
    }

    const { blob, fileName } = await ordersV2Api.downloadOrderV2SealedWorkDocumentationPdf(orderId)
    saveBlobAsFile(blob, fileName || 'work-documentation-sealed.pdf')
  }

  async function handleConfirmCroGas() {
    if (!vm || !showCroEditor || isConfirmingCroGas) {
      return
    }

    setIsCroSubmitAttempted(true)
    setCroSubmitErrorKey(null)

    if (!croCanSubmit) {
      return
    }

    setIsConfirmingCroGas(true)
    try {
      await ordersV2Api.confirmOrderV2CoordinatorCroGas(orderId, {
        quantityKg: croQuantityValue,
        nameplateFile: croNameplateFile,
        scaleWithCylinderFile: croScaleFile,
      })
      setCroQuantityDraft('')
      setCroNameplateFile(null)
      setCroScaleFile(null)
      setIsCroEditing(false)
      setIsCroSubmitAttempted(false)
      await refreshForemanWorkflow()
      await refreshDetailsAndHistory()
    } catch {
      setCroSubmitErrorKey('ordersV2.workDocumentation.cro.confirm.submitError')
    } finally {
      setIsConfirmingCroGas(false)
    }
  }

  return (
    <div className="space-y-6" aria-busy={isWorkDocumentationActionBusy ? 'true' : 'false'}>
      {/* Header */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-3">
            <Link
              to={flowHref}
              data-testid="orders-v2-work-documentation-back-link"
              className="ui-focus-ring inline-flex w-fit items-center gap-2 rounded-control border border-border bg-surface2 px-3 py-1.5 text-sm font-medium text-muted transition hover:bg-panel hover:text-ink focus-visible:outline-none"
            >
              <span aria-hidden="true">{'<-'}</span>
              <span>{t('ordersV2.workDocumentation.backToOrder')}</span>
            </Link>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">{t('ordersV2.workDocumentation.eyebrow')}</p>
              <h1 data-testid="orders-v2-work-documentation-page-title" className="text-2xl font-bold text-ink">
                {t('ordersV2.workDocumentation.title')}
              </h1>
              {vm && (
                <p className="mt-1 text-sm text-muted">
                  {vm.orderNumber} &bull; {vm.location} &bull; {vm.executionDate}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              testId="orders-v2-work-documentation-refresh"
              onClick={() => {
                void refreshDetailsAndHistory()
                void refreshForemanWorkflow()
              }}
            >
              {t('ordersV2.workDocumentation.actions.refresh')}
            </Button>
            {vm?.isSealed ? (
              <Button
                type="button"
                variant="secondary"
                testId="orders-v2-work-documentation-download-sealed-pdf"
                onClick={() => {
                  void handleDownloadSealedPdf()
                }}
              >
                {t('ordersV2.workDocumentation.actions.downloadSealedPdf')}
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  testId="orders-v2-work-documentation-generate-pdf"
                  disabled={!vm || isWorkDocumentationActionBusy}
                  loading={isGeneratingPdf}
                  onClick={() => {
                    void handleGeneratePdf()
                  }}
                >
                  {t('ordersV2.workDocumentation.actions.generatePdf')}
                </Button>
                {hasCurrentGeneratedPdf ? (
                  <Button
                    type="button"
                    variant="secondary"
                    testId="orders-v2-work-documentation-download-current-pdf"
                    disabled={isWorkDocumentationActionBusy}
                    loading={isDownloadingGeneratedPdf}
                    onClick={() => {
                      void handleDownloadGeneratedPdf()
                    }}
                  >
                    {t('ordersV2.workDocumentation.actions.downloadCurrentPdf')}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="secondary"
                  testId="orders-v2-work-documentation-approve"
                  disabled={!vm || !vm.canApprove || isWorkDocumentationActionBusy}
                  loading={isApproving}
                  onClick={() => {
                    void handleApproveWorkDocumentation()
                  }}
                >
                  {t('ordersV2.workDocumentation.actions.approve')}
                </Button>
              </>
            )}
          </div>
          {!vm?.isSealed && vm?.approvalHintKey ? (
            <p
              data-testid="orders-v2-work-documentation-approve-hint"
              className="max-w-md text-xs text-slate-500 dark:text-slate-400"
            >
              {t(vm.approvalHintKey)}
            </p>
          ) : null}
        </div>

        {/* Progress Stepper */}
        {vm && progressSteps.length > 0 && (
          <>
            <div className="hidden sm:block">
              <WorkDocumentationProgressStepper steps={progressSteps} />
            </div>
            <div className="sm:hidden">
              <WorkDocumentationProgressStepperCompact steps={progressSteps} />
            </div>
          </>
        )}

        {vm ? (
          <WorkDocumentationDecisionPanel
            vm={vm}
            hasCurrentGeneratedPdf={hasCurrentGeneratedPdf}
            isGeneratingPdf={isGeneratingPdf}
            isDownloadingGeneratedPdf={isDownloadingGeneratedPdf}
            isApproving={isApproving}
            isWorkDocumentationActionBusy={isWorkDocumentationActionBusy}
            onGeneratePdf={() => { void handleGeneratePdf() }}
            onDownloadCurrentPdf={() => { void handleDownloadGeneratedPdf() }}
            onDownloadSealedPdf={() => { void handleDownloadSealedPdf() }}
            onApproveWorkDocumentation={() => { void handleApproveWorkDocumentation() }}
            t={t}
          />
        ) : null}
      </div>

      {/* Status Banner */}
      {statusBanner && (
        <WorkDocumentationStatusBanner
          variant={statusBanner.variant}
          title={statusBanner.title}
          description={statusBanner.description}
          items={statusBanner.items}
          actions={statusBanner.variant === 'warning' && beforeDecision.canDecide ? [
            {
              label: t('ordersV2.workDocumentation.actions.confirmBefore'),
              onClick: () => { void beforeDecision.approve() },
              disabled: beforeDecision.isApproving,
              testId: 'orders-v2-work-documentation-confirm-before-banner',
            },
          ] : undefined}
          testId="orders-v2-work-documentation-status-banner"
        />
      )}

      {error ? (
        <Card testId="orders-v2-work-documentation-error" className="pdf-tone-danger">
          {error}
        </Card>
      ) : null}
      {actionErrorKey ? (
        <Card testId="orders-v2-work-documentation-action-error" className="pdf-tone-danger">
          {t(actionErrorKey)}
        </Card>
      ) : null}

      {vm ? (
        <div className="mx-auto max-w-5xl space-y-6">
          {/* Order Info Card */}
          <Card testId="orders-v2-work-documentation-toolbar" className="border-slate-300 bg-white shadow-sm dark:border-slate-600 dark:bg-slate-800">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-4">
                <div className="space-y-1">
                  <p className="text-base font-bold text-slate-900 dark:text-slate-100">{vm.orderNumber}</p>
                  <p className="text-sm text-slate-600 dark:text-slate-400">{vm.location}</p>
                  <p className="text-sm text-slate-600 dark:text-slate-400">{vm.executionDate}</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                      {t('ordersV2.workDocumentation.clientCompanyLabel')}
                    </p>
                    <p data-testid="orders-v2-work-documentation-client-company" className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      {vm.clientCompanyName || '-'}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                      {t('ordersV2.workDocumentation.contractorCompanyLabel')}
                    </p>
                    <p data-testid="orders-v2-work-documentation-contractor-company" className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      {vm.contractorCompanyName || '-'}
                    </p>
                  </div>
                </div>
              </div>
              <div className="space-y-2 text-right">
                <div
                  data-testid={vm.isSealed ? 'orders-v2-work-documentation-sealed-banner' : 'orders-v2-work-documentation-banner'}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200"
                >
                  {t(vm.bannerKey)}
                </div>
                {beforeDecision.canDecide ? (
                  <Button
                    type="button"
                    variant="secondary"
                    testId="orders-v2-work-documentation-confirm-before"
                    disabled={beforeDecision.isApproving}
                    onClick={() => {
                      void beforeDecision.approve()
                    }}
                  >
                    {t('ordersV2.workDocumentation.actions.confirmBefore')}
                  </Button>
                ) : null}
                {afterDecision.canDecide ? (
                  <Button
                    type="button"
                    variant="secondary"
                    testId="orders-v2-work-documentation-confirm-after"
                    disabled={afterDecision.isApproving}
                    onClick={() => {
                      void afterDecision.approve()
                    }}
                  >
                    {t('ordersV2.workDocumentation.actions.confirmAfter')}
                  </Button>
                ) : null}
              <p data-testid="orders-v2-work-documentation-before-approval" className="text-xs text-slate-600 dark:text-slate-400">
                {t(`ordersV2.workDocumentation.beforeApproval.${vm.beforeApprovalState}`)}
              </p>
              {vm.beforeApprovedByRole ? (
                <p data-testid="orders-v2-work-documentation-before-approved-by" className="text-xs text-slate-600 dark:text-slate-400">
                  {t('ordersV2.workDocumentation.beforeApproval.approvedByRole')}
                  {': '}
                  {vm.beforeApprovedByRole}
                </p>
              ) : null}
              {beforeApprovedAt ? (
                <p data-testid="orders-v2-work-documentation-before-approved-at" className="text-xs text-slate-600 dark:text-slate-400">
                  {t('ordersV2.workDocumentation.beforeApproval.approvedAt')}
                  {': '}
                  {beforeApprovedAt}
                </p>
              ) : null}
              <p data-testid="orders-v2-work-documentation-coordinator-approval" className="text-xs text-slate-600 dark:text-slate-400">
                {t(`ordersV2.workDocumentation.coordinatorApproval.${vm.coordinatorApprovalState}`)}
              </p>
              <p data-testid="orders-v2-work-documentation-generated-pdf-status" className="text-xs text-slate-600 dark:text-slate-400">
                {t(`ordersV2.workDocumentation.generatedPdf.${vm.generatedPdfStatus}`)}
              </p>
              {beforeDecision.canDecide ? (
                <div className="mt-3 w-full max-w-sm space-y-2 rounded-control border border-slate-300 bg-slate-50 p-3 text-left dark:border-slate-600 dark:bg-slate-900/40">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                    {t('ordersV2.workDocumentation.beforeReview.noteLabel')}
                  </p>
                  <Input
                    label={t('ordersV2.workDocumentation.beforeReview.noteLabel')}
                    testId="orders-v2-work-documentation-reject-before-note"
                    value={beforeDecision.rejectNote}
                    onChange={(event) => beforeDecision.setRejectNote(event.target.value)}
                    placeholder={t('ordersV2.workDocumentation.beforeReview.notePlaceholder')}
                  />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('ordersV2.workDocumentation.beforeReview.noteHint')}
                  </p>
                  <Button
                    type="button"
                    variant="secondary"
                    testId="orders-v2-work-documentation-reject-before"
                    disabled={beforeDecision.rejectDisabled}
                    onClick={() => {
                      void beforeDecision.reject()
                    }}
                  >
                    {t('ordersV2.workDocumentation.actions.rejectBefore')}
                  </Button>
                </div>
              ) : null}
              {afterDecision.canDecide ? (
                <div className="mt-3 w-full max-w-sm space-y-2 rounded-control border border-slate-300 bg-slate-50 p-3 text-left dark:border-slate-600 dark:bg-slate-900/40">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                    {t('ordersV2.workDocumentation.afterReview.noteLabel')}
                  </p>
                  <Input
                    label={t('ordersV2.workDocumentation.afterReview.noteLabel')}
                    testId="orders-v2-work-documentation-reject-after-note"
                    value={afterDecision.rejectNote}
                    onChange={(event) => afterDecision.setRejectNote(event.target.value)}
                    placeholder={t('ordersV2.workDocumentation.afterReview.notePlaceholder')}
                  />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('ordersV2.workDocumentation.afterReview.noteHint')}
                  </p>
                  <Button
                    type="button"
                    variant="secondary"
                    testId="orders-v2-work-documentation-reject-after"
                    disabled={afterDecision.rejectDisabled}
                    onClick={() => {
                      void afterDecision.reject()
                    }}
                  >
                    {t('ordersV2.workDocumentation.actions.rejectAfter')}
                  </Button>
                </div>
              ) : null}
            </div>
          </div>
          </Card>

          {/* WEB VIEW - Coordinator Dashboard with colored sections */}
          <div className="space-y-6">
            {/* BEFORE Section */}
            <WorkDocumentationSectionWrapper
              id="before"
              title={t('ordersV2.workDocumentation.sections.before')}
              status={t(vm.currentBefore.statusKey)}
              statusType={getSectionStatusType('before')}
              testId="orders-v2-work-documentation-before-section"
              headerActions={
                beforeDecision.canDecide ? (
                  <Button
                    type="button"
                    variant="secondary"
                    testId="orders-v2-work-documentation-confirm-before-section"
                    disabled={beforeDecision.isApproving}
                    onClick={() => { void beforeDecision.approve() }}
                  >
                    {t('ordersV2.workDocumentation.actions.confirmBefore')}
                  </Button>
                ) : undefined
              }
            >
              <div className="space-y-6">
                {vm.currentBefore.photos.length > 0 ? (
                  <div data-testid="orders-v2-work-documentation-before-current" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {vm.currentBefore.photos.map((photo) => (
                      <WorkDocumentationPhotoCard
                        key={photo.id}
                        photo={photo}
                        previewUrl={previewUrls[photo.id] ?? null}
                        isLoading={isPreviewLoading && !previewUrls[photo.id]}
                        loadingLabel={t('ordersV2.workDocumentation.photoLoading')}
                        unavailableLabel={t('ordersV2.workDocumentation.previewUnavailable')}
                        testId="orders-v2-work-documentation-before-current-photo"
                        imageTestId="orders-v2-work-documentation-before-current-photo-image"
                        language={uiLanguage}
                      />
                    ))}
                  </div>
                ) : (
                  <div data-testid="orders-v2-work-documentation-before-section-empty">
                    <WorkDocumentationEmptyState
                      variant="waiting"
                      title={t('ordersV2.workDocumentation.empty.before')}
                      description={t('ordersV2.workDocumentation.emptyHint.before')}
                    />
                  </div>
                )}
                {vm.beforeDraft ? (
                  <div className="mt-6">
                    <DraftSection
                      draft={vm.beforeDraft}
                      previewUrls={previewUrls}
                      isPreviewLoading={isPreviewLoading}
                      loadingLabel={t('ordersV2.workDocumentation.photoLoading')}
                      unavailableLabel={t('ordersV2.workDocumentation.previewUnavailable')}
                      language={uiLanguage}
                      sectionTestId="orders-v2-work-documentation-before-draft"
                      imageTestId="orders-v2-work-documentation-before-draft-photo-image"
                      t={t}
                    />
                  </div>
                ) : null}
                {vm.beforeAttemptsTimeline.length > 0 ? (
                  <AttemptsTimeline
                    attempts={vm.beforeAttemptsTimeline}
                    previewUrls={previewUrls}
                    isPreviewLoading={isPreviewLoading}
                    loadingLabel={t('ordersV2.workDocumentation.photoLoading')}
                    unavailableLabel={t('ordersV2.workDocumentation.previewUnavailable')}
                    language={uiLanguage}
                    sectionTitle={t('ordersV2.workDocumentation.beforeAttempts.timelineLabel')}
                    sectionTestId="orders-v2-work-documentation-before-attempts"
                    attemptTestIdPrefix="orders-v2-work-documentation-before-attempt"
                    t={t}
                  />
                ) : null}
              </div>
            </WorkDocumentationSectionWrapper>

            {/* DURING Section */}
            <WorkDocumentationSectionWrapper
              id="during"
              title={t('ordersV2.workDocumentation.sections.during')}
              status={t(vm.duringSection.statusKey)}
              statusType={getSectionStatusType('during')}
              testId="orders-v2-work-documentation-during-section"
            >
              {vm.duringSection.objects.length === 0 ? (
                <div data-testid="orders-v2-work-documentation-during-section-empty">
                  <WorkDocumentationEmptyState
                    variant="waiting"
                    title={t('ordersV2.workDocumentation.empty.during')}
                    description={t('ordersV2.workDocumentation.emptyHint.during')}
                  />
                </div>
              ) : (
                <div className="space-y-4">
                  {vm.duringSection.objects.map((objectVm, index) => (
                    <div
                      key={objectVm.objectId}
                      data-testid={index === 0 ? 'orders-v2-work-documentation-during-object' : undefined}
                    >
                      <WorkDocumentationObjectCard
                        name={objectVm.name}
                        isClientWarehouse={objectVm.isClientWarehouse}
                        isMissingOnStore={objectVm.isMissingOnStore}
                        isCancelledWithReason={objectVm.isCancelledWithReason}
                        cancellationReason={objectVm.cancellationReason}
                        cancellationMetaLabel={objectVm.cancellationMetaLabel}
                        missingOnStoreComment={objectVm.missingOnStoreComment}
                        clientWarehouseLabel={objectVm.tag}
                        completeness={objectVm.completeness}
                        demolitionSection={{
                          title: t(objectVm.demolitionSection.titleKey),
                          statusLabel: t(objectVm.demolitionSection.statusKey),
                          emptyMessage: objectVm.demolitionSection.emptyMessageKey
                            ? t(objectVm.demolitionSection.emptyMessageKey)
                            : null,
                          photoCountLabel: objectVm.isCancelledWithReason
                            ? 'Zaliczone bez zdjęć'
                            : objectVm.isMissingOnStore
                            ? t('ordersV2.workDocumentation.missingOnStore.summary')
                            : `${objectVm.demolitionSection.photoCount.completed}/${objectVm.demolitionSection.photoCount.total} ${t('ordersV2.workDocumentation.progress.photos')}`,
                          shotSlots: objectVm.demolitionSection.shotSlots,
                          extraPhotos: objectVm.demolitionSection.extraPhotos,
                        }}
                        warehouseReceiptSection={objectVm.warehouseReceiptSection
                          ? {
                              title: t(objectVm.warehouseReceiptSection.titleKey),
                              statusLabel: t(objectVm.warehouseReceiptSection.statusKey),
                              emptyMessage: objectVm.warehouseReceiptSection.emptyMessageKey
                                ? t(objectVm.warehouseReceiptSection.emptyMessageKey)
                                : null,
                              photoCountLabel: `${objectVm.warehouseReceiptSection.photoCount.completed}/${objectVm.warehouseReceiptSection.photoCount.total} ${t('ordersV2.workDocumentation.progress.photos')}`,
                              shotSlots: objectVm.warehouseReceiptSection.shotSlots,
                            }
                          : null}
                        previewUrls={previewUrls}
                        isPreviewLoading={isPreviewLoading}
                        language={uiLanguage}
                        defaultExpanded={
                          objectVm.completeness !== 'complete'
                          || objectVm.isCancelledWithReason
                          || objectVm.isMissingOnStore
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
              <WorkDocumentationForemanAdditionalNotes notes={vm.additionalNotes} uiLanguage={uiLanguage} />
            </WorkDocumentationSectionWrapper>

            <WorkDocumentationCroSection
              vm={vm}
              statusType={getSectionStatusType('cro')}
              t={t}
              previewUrls={previewUrls}
              isPreviewLoading={isPreviewLoading}
              language={uiLanguage}
              canEditConfirmedCro={canEditConfirmedCro}
              showCroEditor={showCroEditor}
              croQuantityDraft={croQuantityDraft}
              croQuantityError={croQuantityError}
              croNameplateFile={croNameplateFile}
              croScaleFile={croScaleFile}
              croNameplateStatus={croNameplateStatus}
              croScaleStatus={croScaleStatus}
              croQuantityReady={croQuantityReady}
              croCanSubmit={croCanSubmit}
              croSubmitErrorKey={croSubmitErrorKey}
              isConfirmingCroGas={isConfirmingCroGas}
              setCroQuantityDraft={setCroQuantityDraft}
              setCroNameplateFile={setCroNameplateFile}
              setCroScaleFile={setCroScaleFile}
              setIsCroEditing={setIsCroEditing}
              setIsCroSubmitAttempted={setIsCroSubmitAttempted}
              setCroSubmitErrorKey={setCroSubmitErrorKey}
              onConfirmCroGas={() => { void handleConfirmCroGas() }}
            />

            {/* AFTER Section */}
            <WorkDocumentationSectionWrapper
              id="after"
              title={t('ordersV2.workDocumentation.sections.after')}
              status={t(vm.afterSection.statusKey)}
              statusType={getSectionStatusType('after')}
              testId="orders-v2-work-documentation-after-section"
              headerActions={
                afterDecision.canDecide ? (
                  <Button
                    type="button"
                    variant="secondary"
                    testId="orders-v2-work-documentation-confirm-after-section"
                    disabled={afterDecision.isApproving}
                    onClick={() => { void afterDecision.approve() }}
                  >
                    {t('ordersV2.workDocumentation.actions.confirmAfter')}
                  </Button>
                ) : undefined
              }
            >
              {afterDecision.canDecide ? (
                <div className="mb-5 rounded-control border border-slate-300 bg-slate-50 p-3 dark:border-slate-600 dark:bg-slate-900/40">
                  <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
                    <Input
                      label={t('ordersV2.workDocumentation.afterReview.noteLabel')}
                      testId="orders-v2-work-documentation-after-section-reject-note"
                      value={afterDecision.rejectNote}
                      onChange={(event) => afterDecision.setRejectNote(event.target.value)}
                      placeholder={t('ordersV2.workDocumentation.afterReview.notePlaceholder')}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      testId="orders-v2-work-documentation-after-section-reject"
                      disabled={afterDecision.rejectDisabled}
                      onClick={() => { void afterDecision.reject() }}
                    >
                      {t('ordersV2.workDocumentation.actions.rejectAfter')}
                    </Button>
                  </div>
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    {t('ordersV2.workDocumentation.afterReview.noteHint')}
                  </p>
                </div>
              ) : null}
              {vm.afterSection.photos.length > 0 ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {vm.afterSection.photos.map((photo) => (
                    <WorkDocumentationPhotoCard
                      key={photo.id}
                      photo={photo}
                      previewUrl={previewUrls[photo.id] ?? null}
                      isLoading={isPreviewLoading && !previewUrls[photo.id]}
                      loadingLabel={t('ordersV2.workDocumentation.photoLoading')}
                      unavailableLabel={t('ordersV2.workDocumentation.previewUnavailable')}
                      testId="orders-v2-work-documentation-after-photo"
                      imageTestId="orders-v2-work-documentation-after-photo-image"
                      language={uiLanguage}
                    />
                  ))}
                </div>
              ) : (
                <div data-testid="orders-v2-work-documentation-after-section-empty">
                  <WorkDocumentationEmptyState
                    variant="waiting"
                    title={t('ordersV2.workDocumentation.empty.after')}
                    description={t('ordersV2.workDocumentation.emptyHint.after')}
                  />
                </div>
              )}
              {vm.afterDraft ? (
                <div className="mt-6">
                  <DraftSection
                    draft={vm.afterDraft}
                    previewUrls={previewUrls}
                    isPreviewLoading={isPreviewLoading}
                    loadingLabel={t('ordersV2.workDocumentation.photoLoading')}
                    unavailableLabel={t('ordersV2.workDocumentation.previewUnavailable')}
                    language={uiLanguage}
                    sectionTestId="orders-v2-work-documentation-after-draft"
                    imageTestId="orders-v2-work-documentation-after-draft-photo-image"
                    t={t}
                  />
                </div>
              ) : null}
              {vm.afterAttempts.length > 0 ? (
                <div className="mt-6">
                  <AttemptsTimeline
                    attempts={vm.afterAttempts}
                    previewUrls={previewUrls}
                    isPreviewLoading={isPreviewLoading}
                    loadingLabel={t('ordersV2.workDocumentation.photoLoading')}
                    unavailableLabel={t('ordersV2.workDocumentation.previewUnavailable')}
                    language={uiLanguage}
                    sectionTitle={t('ordersV2.workDocumentation.sections.after')}
                    sectionTestId="orders-v2-work-documentation-after-attempts"
                    attemptTestIdPrefix="orders-v2-work-documentation-after-attempt"
                    t={t}
                  />
                </div>
              ) : null}
            </WorkDocumentationSectionWrapper>

          </div>
        </div>
      ) : (
        <Card testId="orders-v2-work-documentation-loading">{t('ordersV2.workDocumentation.loading')}</Card>
      )}

      <Link to={flowHref} className="sr-only">
        {t('ordersV2.workDocumentation.backToOrder')}
      </Link>
      <WorkDocumentationBackToTopButton label={t('ordersV2.workDocumentation.actions.backToTop')} />
    </div>
  )
}
