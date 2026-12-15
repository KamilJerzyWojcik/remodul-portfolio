import { useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import { saveBlobAsFile } from '../../shared/api/fileDownload'
import { Card } from '../../shared/ui/Card'
import { useAuth } from '../auth/AuthProvider'
import { DetailsConfirmationModalHost } from './details/components/DetailsConfirmationModalHost'
import { DetailsDangerZoneSection } from './details/components/DetailsDangerZoneSection'
import { DetailsExceptionSection } from './details/components/DetailsExceptionSection'
import { DetailsHistorySection } from './details/components/DetailsHistorySection'
import { DetailsPageHeader } from './details/components/DetailsPageHeader'
import { SpecialistReadonlySection } from './details/components/stage3/SpecialistReadonlySection'
import { SpecialistTechnicalSection } from './details/components/stage2/SpecialistTechnicalSection'
import { SubcontractorExecutionSection } from './details/components/stage3/SubcontractorExecutionSection'
import { useDetailsConfirmationFlow } from './details/hooks/useDetailsConfirmationFlow'
import { useDetailsWorkflowActions } from './details/hooks/useDetailsWorkflowActions'
import { useOrdersV2DetailsController } from './details/hooks/useOrdersV2DetailsController'
import { useSpecialistTechnicalForm } from './details/hooks/useSpecialistTechnicalForm'
import { useSubcontractorCrewForm } from './details/hooks/useSubcontractorCrewForm'
import { buildDetailsPageVm } from './details/model/detailsPageVm'
import { toDateOnly } from './details/utils/detailsDates'
import {
  extractOrderIntakeSnapshot,
  extractSettlementSnapshot,
  extractTechnicalSnapshot,
} from './detailsPresentation'
import * as ordersV2Api from './ordersV2Api'

export function OrdersV2DetailsPage() {
  const { orderId = '' } = useParams()
  const { session } = useAuth()
  const isSpecialist = session?.ordersRole === 'Specjalista'
  const isSubcontractor = session?.ordersRole === 'Podwykonawca'
  const { t } = useI18n()
  const {
    details,
    setDetails,
    error,
    history,
    refreshDetailsAndHistory,
  } = useOrdersV2DetailsController({
    orderId,
    isCoordinator: false,
    api: ordersV2Api,
  })
  const [, setSettlementError] = useState<string | null>(null)
  const [isSavingSettlement, setIsSavingSettlement] = useState(false)
  const [isHistoryExpanded, setIsHistoryExpanded] = useState(false)

  const intakeSnapshot = useMemo(() => extractOrderIntakeSnapshot(history), [history])
  const settlementSnapshot = useMemo(() => extractSettlementSnapshot(history), [history])
  const technicalSnapshot = useMemo(() => extractTechnicalSnapshot(history), [history])
  const technicalForm = useSpecialistTechnicalForm({
    orderId,
    isSpecialist,
    details,
    technicalSnapshot,
    setDetails,
    refreshDetailsAndHistory,
    api: ordersV2Api,
  })
  const subcontractorCrewForm = useSubcontractorCrewForm({
    orderId,
    isSubcontractor,
    details,
    history,
    refreshDetailsAndHistory,
    api: ordersV2Api,
  })
  const modernizationProtocolApproved = useMemo(
    () => details?.businessStatus === 'FakturaWystawiona' || details?.businessStatus === 'Zamkniete',
    [details],
  )

  const isCancelAfterSla = useMemo(() => {
    if (!details) return false
    const executionDate = toDateOnly(details.executionDate)
    const slaThreshold = new Date(executionDate)
    slaThreshold.setDate(slaThreshold.getDate() - 3)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    return today > slaThreshold
  }, [details])
  async function downloadGeneratedWorkDocumentationPdf() {
    if (!orderId) return

    try {
      setSettlementError(null)
      const { blob, fileName } = await ordersV2Api.downloadOrderV2GeneratedWorkDocumentationPdf(orderId)
      saveBlobAsFile(blob, fileName || 'work-documentation-generated.pdf')
    } catch {
      setSettlementError('UNKNOWN_ERROR')
    }
  }

  async function downloadSealedWorkDocumentationPdf() {
    if (!orderId) return

    try {
      setSettlementError(null)
      const { blob, fileName } = await ordersV2Api.downloadOrderV2SealedWorkDocumentationPdf(orderId)
      saveBlobAsFile(blob, fileName || 'work-documentation-sealed.pdf')
    } catch {
      setSettlementError('UNKNOWN_ERROR')
    }
  }

  const workflowActions = useDetailsWorkflowActions({
    orderId,
    canIssueInvoice: false,
    setDetails,
    refreshDetailsAndHistory,
    setSettlementError,
    setIsSavingSettlement,
    api: ordersV2Api,
  })
  const confirmationFlow = useDetailsConfirmationFlow({
    isCancelAfterSla,
    actions: {
      approveException: workflowActions.approveException,
      rejectException: workflowActions.rejectException,
      startExecution: workflowActions.startExecution,
      markExecutionDone: workflowActions.markExecutionDone,
      cancelOrder: workflowActions.cancelOrder,
    },
  })

  const pageVm = buildDetailsPageVm({
    t,
    details,
    history,
    isHistoryExpanded,
    isSpecialist,
    isSubcontractor,
    intakeSnapshot,
    settlementSnapshot,
    technicalForm,
    subcontractorCrewForm,
    downloadGeneratedWorkDocumentationPdf,
    modernizationProtocolApproved,
    downloadSealedWorkDocumentationPdf,
    isSavingWorkflow: isSavingSettlement,
    openConfirmation: confirmationFlow.openConfirmation,
  })

  return (
    <Card testId="orders-v2-details-page">
      <h1 className="text-xl font-semibold text-ink">{t('ordersV2.details.title')}</h1>

      {error ? (
        <div
          data-testid="orders-v2-details-error"
          role="alert"
          className="mt-4 rounded-control border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-500"
        >
          {error}
        </div>
      ) : null}

      {details ? (
        <div className="mt-6 space-y-6">
          <DetailsPageHeader
            status={pageVm.calendarCompletenessStatus}
            statusLabel={pageVm.topStatusLabel}
            nextActionLabel={pageVm.topNextActionLabel}
            currentStage={details.formStage}
            stepperLabels={pageVm.stepperLabels}
            baseInfoRows={pageVm.headerVm.baseInfoRows}
          />

          <DetailsExceptionSection
            showPendingBanner={pageVm.showExceptionPendingBanner}
            showDecisionPanel={pageVm.showExceptionDecisionPanel}
            pendingLabel={t('ordersV2.details.exceptionPending')}
            title={t('ordersV2.details.exceptionDecisionTitle')}
            approveLabel={t('ordersV2.actions.approveException')}
            rejectLabel={t('ordersV2.actions.rejectException')}
            onApprove={() => confirmationFlow.openConfirmation('approveException')}
            onReject={() => confirmationFlow.openConfirmation('rejectException')}
          />

          {pageVm.showSpecialistTechnicalSection ? (
            <SpecialistTechnicalSection
              isEditing={technicalForm.isEditing}
              values={pageVm.specialistTechnicalValues}
              sectionsVm={pageVm.specialistTechnicalSectionsVm}
              warehousemen={technicalForm.warehousemen}
              warehouseObjectCatalog={technicalForm.warehouseObjectCatalog}
              isLoadingWarehousemen={technicalForm.isLoadingWarehousemen}
              oldTechnologyFileName={technicalForm.oldTechnologyFileName}
              newTechnologyFileName={technicalForm.newTechnologyFileName}
              aggregatesLocationAttachmentFileName={technicalForm.aggregatesLocationAttachmentFileName}
              isUploadingOldTechnology={technicalForm.isUploadingOldTechnology}
              isUploadingNewTechnology={technicalForm.isUploadingNewTechnology}
              isUploadingAggregatesLocationAttachment={technicalForm.isUploadingAggregatesLocationAttachment}
              isDeletingAggregatesLocationAttachment={technicalForm.isDeletingAggregatesLocationAttachment}
              isUploadingAdditionalTechnicalAttachment={technicalForm.isUploadingAdditionalTechnicalAttachment}
              deletingAdditionalTechnicalAttachmentIds={technicalForm.deletingAdditionalTechnicalAttachmentIds}
              isSaving={technicalForm.isSaving}
              error={technicalForm.error}
              saveFeedback={technicalForm.saveFeedback}
              missingFields={technicalForm.missingFields}
              specialistStage2StatusMessage={pageVm.specialistStage2StatusMessage}
              specialistDataCollectionComplete={technicalForm.isComplete}
              showSpecialistStage2ReadyHighlight={pageVm.showSpecialistStage2ReadyHighlight}
              isFieldMissing={technicalForm.isFieldMissing}
              onFieldChange={technicalForm.setField}
              onSave={() => {
                void technicalForm.saveTechnicalStage()
              }}
              onUploadTechnicalPdf={(technology, file) => technicalForm.uploadTechnicalPdf(technology, file)}
              onDownloadTechnicalPdf={(technology, preferredFileName) => {
                void technicalForm.downloadTechnicalPdf(technology, preferredFileName)
              }}
              onUploadAggregatesLocationAttachment={(file) => technicalForm.uploadAggregatesLocationAttachment(file)}
              onDownloadAggregatesLocationAttachment={(preferredFileName) => {
                void technicalForm.downloadAggregatesLocationAttachment(preferredFileName)
              }}
              onDeleteAggregatesLocationAttachment={() => technicalForm.deleteAggregatesLocationAttachment()}
              onUploadAdditionalTechnicalAttachments={(files) => technicalForm.uploadAdditionalTechnicalAttachments(files)}
              onDownloadAdditionalTechnicalAttachment={(attachmentId, preferredFileName) => {
                void technicalForm.downloadAdditionalTechnicalAttachment(attachmentId, preferredFileName)
              }}
              onDeleteAdditionalTechnicalAttachment={(attachmentId) => technicalForm.deleteAdditionalTechnicalAttachment(attachmentId)}
              onEnterEditMode={() => technicalForm.enterEditMode()}
              t={t}
            />
          ) : null}

          {pageVm.showSpecialistReadonlySection ? (
            <SpecialistReadonlySection
              vm={pageVm.specialistReadonlySectionVm.vm}
              actionsVm={pageVm.specialistReadonlySectionVm.actionsVm}
              t={t}
            />
          ) : null}

          {pageVm.showSubcontractorExecutionSection ? (
            <SubcontractorExecutionSection
              detailsVm={pageVm.subcontractorExecutionVm.detailsVm!}
              formVm={pageVm.subcontractorExecutionVm.formVm}
              actionsVm={pageVm.subcontractorExecutionVm.actionsVm}
              t={t}
            />
          ) : null}

          <DetailsHistorySection
            historyRows={pageVm.visibleHistory}
            isExpanded={isHistoryExpanded}
            onToggle={() => setIsHistoryExpanded((current) => !current)}
            showToggle={pageVm.showHistoryToggle}
            showAllLabel={t('ordersV2.details.historyShowAll')}
            showLessLabel={t('ordersV2.details.historyShowLess')}
            emptyLabel={t('ordersV2.details.historyEmpty')}
            title={t('ordersV2.details.historyTitle')}
          />

          {pageVm.showDangerZoneSection ? (
            <DetailsDangerZoneSection
              vm={pageVm.dangerZoneSectionVm.vm}
              actionsVm={pageVm.dangerZoneSectionVm.actionsVm}
              t={t}
            />
          ) : null}
        </div>
      ) : null}

      <DetailsConfirmationModalHost
        confirmationCopy={confirmationFlow.confirmationCopy}
        confirmLabel={t('ordersV2.actions.confirm')}
        cancelLabel={t('ordersV2.actions.cancel')}
        onConfirm={() => void confirmationFlow.confirmCriticalAction()}
        onCancel={confirmationFlow.closeConfirmation}
      />
    </Card>
  )
}
