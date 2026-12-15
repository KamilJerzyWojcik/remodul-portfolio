import type { ReactNode } from 'react'
import type {
  InvoiceChecklistItem,
  SettlementSnapshot,
} from '../../detailsPresentation'
import type {
  OrdersV2PlanningCompletenessStatus,
  OrdersV2State,
} from '../../ordersV2Api'
import type { DetailsDangerZoneActionsVm, DetailsDangerZoneVm } from '../components/DetailsDangerZoneSection'
import type { SpecialistReadonlySectionActionsVm, SpecialistReadonlySectionVm } from '../components/stage3/SpecialistReadonlySection'
import type { SubcontractorExecutionActionsVm, SubcontractorExecutionDetailsVm, SubcontractorExecutionFormVm } from '../components/stage3/SubcontractorExecutionSection'
import type { OrdersV2DetailsConfirmationIntent } from '../hooks/useDetailsConfirmationFlow'
import type { useSpecialistTechnicalForm } from '../hooks/useSpecialistTechnicalForm'
import type { useSubcontractorCrewForm } from '../hooks/useSubcontractorCrewForm'
import { calendarStatusBadgeClass } from './detailsSelectors'
import {
  normalizePdfFileNameForDisplay,
  workDocumentationFileNameFromPath,
} from '../utils/detailsFiles'

type BaseInfoRow = {
  label: string
  value: ReactNode
  testId: string
}

type SubcontractorCrewFormState = ReturnType<typeof useSubcontractorCrewForm>
type TechnicalFormState = Pick<
  ReturnType<typeof useSpecialistTechnicalForm>,
  'isSaving'
>

export type BuildDetailsSectionVmsInput = {
  t: (key: string) => string
  details: OrdersV2State | null
  settlementSnapshot: SettlementSnapshot
  calendarCompletenessStatus: OrdersV2PlanningCompletenessStatus
  topStatusLabel: string
  isInvoiceStage: boolean
  isSavingWorkflow: boolean
  specialistChecklist: InvoiceChecklistItem[]
  technicalForm: TechnicalFormState
  subcontractorCrewForm: SubcontractorCrewFormState
  downloadGeneratedWorkDocumentationPdf: () => void | Promise<void>
  downloadSealedWorkDocumentationPdf: () => void | Promise<void>
  openConfirmation: (intent: Exclude<OrdersV2DetailsConfirmationIntent, null>) => void
}

export type DetailsSectionVms = {
  headerVm: {
    baseInfoRows: BaseInfoRow[]
  }
  dangerZoneSectionVm: {
    vm: DetailsDangerZoneVm
    actionsVm: DetailsDangerZoneActionsVm
  }
  subcontractorExecutionVm: {
    detailsVm: SubcontractorExecutionDetailsVm | null
    formVm: SubcontractorExecutionFormVm
    actionsVm: SubcontractorExecutionActionsVm
  }
  specialistReadonlySectionVm: {
    vm: SpecialistReadonlySectionVm
    actionsVm: SpecialistReadonlySectionActionsVm
  }
}

export function buildDetailsSectionVms(input: BuildDetailsSectionVmsInput): DetailsSectionVms {
  const {
    t,
    details,
    settlementSnapshot,
    calendarCompletenessStatus,
    topStatusLabel,
    isInvoiceStage,
    isSavingWorkflow,
    specialistChecklist,
    technicalForm,
    subcontractorCrewForm,
    downloadGeneratedWorkDocumentationPdf,
    downloadSealedWorkDocumentationPdf,
    openConfirmation,
  } = input

  const baseInfoRows: BaseInfoRow[] = [
    {
      label: t('ordersV2.details.fields.orderNumber'),
      value: details?.orderNumber ?? '-',
      testId: 'orders-v2-details-order-number',
    },
    {
      label: t('ordersV2.details.fields.createdBySpecialist'),
      value: details?.createdBySpecialist?.displayName || details?.createdBySpecialist?.login || '-',
      testId: 'orders-v2-details-created-by-specialist',
    },
    {
      label: t('ordersV2.details.fields.formStage'),
      value: details ? t(`ordersV2.presentation.formStage.${details.formStage}`) : '-',
      testId: 'orders-v2-details-form-stage',
    },
    {
      label: t('ordersV2.details.fields.businessStatus'),
      value: (
        <span className={calendarStatusBadgeClass(calendarCompletenessStatus)}>
          {topStatusLabel}
        </span>
      ),
      testId: 'orders-v2-details-business-status',
    },
  ]

  const dangerZoneSectionVm = {
    vm: {
      title: 'ordersV2.details.dangerZoneTitle',
      description: 'ordersV2.details.dangerZoneDescription',
      isCancelDisabled: technicalForm.isSaving || isSavingWorkflow,
    },
    actionsVm: {
      cancelOrder: () => openConfirmation('cancelOrder'),
    },
  }

  const subcontractorExecutionVm = {
    detailsVm: details
      ? {
          location: details.location || '-',
          executionDate: details.executionDate,
          coordinatorContact: details.coordinatorContact || '-',
        }
      : null,
    formVm: {
      isEditing: subcontractorCrewForm.isEditing,
      workers: subcontractorCrewForm.workers,
      foremanWorkerId: subcontractorCrewForm.foremanWorkerId,
      workerIds: subcontractorCrewForm.workerIds,
      isWorkersDropdownOpen: subcontractorCrewForm.isWorkersDropdownOpen,
      selectedWorkers: subcontractorCrewForm.selectedWorkers,
      foremanLabel: subcontractorCrewForm.foremanLabel,
      workerLabels: subcontractorCrewForm.workerLabels,
      error: subcontractorCrewForm.error,
      completed: subcontractorCrewForm.completed,
    },
    actionsVm: {
      setForemanWorkerId: subcontractorCrewForm.setForemanWorkerId,
      toggleWorkersDropdown: subcontractorCrewForm.toggleWorkersDropdown,
      toggleWorker: subcontractorCrewForm.toggleWorker,
      enterEditMode: subcontractorCrewForm.enterEditMode,
      confirmCrew: () => {
        void subcontractorCrewForm.confirmCrew()
      },
    },
  }

  const activeGeneratedWorkDocumentation =
    details?.stageData?.invoice?.generatedWorkDocumentationPdf
    ?? details?.stageData?.execution?.generatedWorkDocumentationPdf
    ?? null

  const activeSealedWorkDocumentationPdf =
    details?.stageData?.invoice?.sealedWorkDocumentationPdf
    ?? details?.stageData?.execution?.sealedWorkDocumentationPdf
    ?? null

  const specialistWorkDocumentationStoredPath = activeSealedWorkDocumentationPdf?.storedPath
    ?? activeGeneratedWorkDocumentation?.fileName
    ?? settlementSnapshot.workDocumentationPdf

  const specialistWorkDocumentationFileName = normalizePdfFileNameForDisplay(details?.stageData?.execution?.workDocumentationFileName ?? '')
    || normalizePdfFileNameForDisplay(details?.stageData?.invoice?.workDocumentationFileName ?? '')
    || normalizePdfFileNameForDisplay(activeSealedWorkDocumentationPdf?.fileName ?? '')
    || normalizePdfFileNameForDisplay(activeGeneratedWorkDocumentation?.fileName ?? '')
    || workDocumentationFileNameFromPath(specialistWorkDocumentationStoredPath)

  const specialistReadonlySectionVm = {
    vm: {
      title: isInvoiceStage ? t('ordersV2.details.stage4ReadonlyTitle') : t('ordersV2.details.stage3ReadonlyTitle'),
      isInvoiceStage,
      workDocumentationStoredPath: specialistWorkDocumentationStoredPath,
      workDocumentationFileName: specialistWorkDocumentationFileName || '-',
      invoiceIssued: details?.stageData?.invoice?.invoiceIssued || settlementSnapshot.invoiceIssued || '-',
      checklist: specialistChecklist,
    },
    actionsVm: {
      downloadWorkDocumentation: () => {
        if (activeSealedWorkDocumentationPdf) {
          void downloadSealedWorkDocumentationPdf()
          return
        }

        void downloadGeneratedWorkDocumentationPdf()
      },
    },
  }

  return {
    headerVm: {
      baseInfoRows,
    },
    dangerZoneSectionVm,
    subcontractorExecutionVm,
    specialistReadonlySectionVm,
  }
}
