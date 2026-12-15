import {
  buildInvoiceChecklist,
  type OrderIntakeSnapshot,
  type SettlementSnapshot,
} from '../../detailsPresentation'
import type {
  OrdersV2FormStage,
  OrdersV2HistoryItem,
  OrdersV2PlanningCompletenessStatus,
  OrdersV2State,
} from '../../ordersV2Api'
import type { OrdersV2DetailsConfirmationIntent } from '../hooks/useDetailsConfirmationFlow'
import type { useSpecialistTechnicalForm } from '../hooks/useSpecialistTechnicalForm'
import type { useSubcontractorCrewForm } from '../hooks/useSubcontractorCrewForm'
import {
  buildSpecialistTechnicalSectionsVm,
  type SpecialistTechnicalSectionVm,
} from './specialistTechnicalFormModel'
import { buildDetailsSectionVms, type DetailsSectionVms } from './detailsSectionVms'

const CALENDAR_STATUS_PRESENTATION_KEYS: Record<OrdersV2PlanningCompletenessStatus, string> = {
  MissingDetails: 'ordersV2.planning.status.missingDetails',
  MissingEstimate: 'ordersV2.planning.status.missingEstimate',
  ReadyToStartExecution: 'ordersV2.planning.status.readyToStartExecution',
  AwaitingWorkDocumentationSeal: 'ordersV2.planning.status.awaitingWorkDocumentationSeal',
  AwaitingModernizationProtocol: 'ordersV2.planning.status.awaitingModernizationProtocol',
  Complete: 'ordersV2.planning.status.complete',
  Invoiced: 'ordersV2.planning.status.invoiced',
}

type SpecialistTechnicalFormState = ReturnType<typeof useSpecialistTechnicalForm>
type SubcontractorCrewFormState = ReturnType<typeof useSubcontractorCrewForm>

export type BuildDetailsPageVmInput = {
  t: (key: string) => string
  details: OrdersV2State | null
  history: OrdersV2HistoryItem[]
  isHistoryExpanded: boolean
  isSpecialist: boolean
  isSubcontractor: boolean
  intakeSnapshot: OrderIntakeSnapshot
  settlementSnapshot: SettlementSnapshot
  technicalForm: SpecialistTechnicalFormState
  subcontractorCrewForm: SubcontractorCrewFormState
  downloadGeneratedWorkDocumentationPdf: () => void | Promise<void>
  downloadSealedWorkDocumentationPdf: () => void | Promise<void>
  modernizationProtocolApproved: boolean
  isSavingWorkflow: boolean
  openConfirmation: (intent: Exclude<OrdersV2DetailsConfirmationIntent, null>) => void
}

export type DetailsPageVm = DetailsSectionVms & {
  stepperLabels: Record<OrdersV2FormStage, string>
  calendarCompletenessStatus: OrdersV2PlanningCompletenessStatus
  topStatusLabel: string
  topNextActionLabel: string
  visibleHistory: OrdersV2HistoryItem[]
  showHistoryToggle: boolean
  specialistTechnicalValues: SpecialistTechnicalFormState['values']
  specialistTechnicalSectionsVm: Record<string, SpecialistTechnicalSectionVm>
  specialistStage2StatusMessage: string
  showSpecialistStage2ReadyHighlight: boolean
  isDataCollectionStage: boolean
  showSpecialistTechnicalSection: boolean
  showSpecialistReadonlySection: boolean
  showSubcontractorExecutionSection: boolean
  canCancelOrder: boolean
  showDangerZoneSection: boolean
  showExceptionPendingBanner: boolean
  showExceptionDecisionPanel: boolean
}

function buildStepperLabels(t: (key: string) => string): Record<OrdersV2FormStage, string> {
  return {
    Inicjalizacja: t('ordersV2.stepper.initialization'),
    ZbieranieInformacji: t('ordersV2.stepper.dataCollection'),
    WRealizacji: t('ordersV2.stepper.execution'),
    WystawianieFaktury: t('ordersV2.stepper.invoice'),
  }
}

function resolveCalendarCompletenessStatus({
  details,
  modernizationProtocolApproved,
}: {
  details: OrdersV2State | null
  modernizationProtocolApproved: boolean
}): OrdersV2PlanningCompletenessStatus {
  if (!details) return 'MissingDetails'

  if (details.businessStatus === 'FakturaWystawiona' || details.businessStatus === 'Zamkniete') {
    return 'Invoiced'
  }

  if (details.businessStatus === 'Gotowe72h') return 'ReadyToStartExecution'
  if (details.businessStatus === 'WRealizacji') return 'AwaitingWorkDocumentationSeal'

  if (details.businessStatus === 'WystawianieFaktury') {
    return modernizationProtocolApproved ? 'Complete' : 'AwaitingModernizationProtocol'
  }

  return details.businessStatus === 'DoUzupelnienia' ? 'MissingDetails' : 'Complete'
}

function resolveTopNextActionKey({
  details,
  isSpecialist,
  isSubcontractor,
}: {
  details: OrdersV2State | null
  isSpecialist: boolean
  isSubcontractor: boolean
}) {
  if (!details) return 'ordersV2.details.nextAction.preview'
  if (isSubcontractor && details.subcontractorAssigned && details.crewStatus !== 'Completed') {
    return 'ordersV2.details.nextAction.completeCrew'
  }
  if (isSpecialist && (details.businessStatus === 'DoUzupelnienia' || details.businessStatus === 'Kara72h')) {
    return 'ordersV2.details.nextAction.fillSpecialistData'
  }

  return 'ordersV2.details.nextAction.preview'
}

export function buildDetailsPageVm(input: BuildDetailsPageVmInput): DetailsPageVm {
  const {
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
    downloadSealedWorkDocumentationPdf,
    modernizationProtocolApproved,
    isSavingWorkflow,
    openConfirmation,
  } = input

  const isDataCollectionStage = details?.formStage === 'ZbieranieInformacji'
  const isInvoiceStage =
    details?.formStage === 'WystawianieFaktury'
    || details?.businessStatus === 'WystawianieFaktury'
    || details?.businessStatus === 'FakturaWystawiona'
    || details?.businessStatus === 'Zamkniete'

  const specialistDataCollectionComplete = technicalForm.isComplete
  const specialistTechnicalSectionsVm = buildSpecialistTechnicalSectionsVm(technicalForm.values).sections
  const hasEstimatedAmount = (details?.stageData?.dataCollection?.coordinatorCrew?.estimatedAmount ?? '').trim().length > 0
  const specialistStage2StatusMessage = !specialistDataCollectionComplete
    ? 'Koordynator oczekuje na uzupelnienie brakujacych danych'
    : hasEstimatedAmount
      ? `Wycena dodana: ${details?.stageData?.dataCollection?.coordinatorCrew?.estimatedAmount}`
      : 'Gotowe - oczekujemy na Koordynatora'
  const showSpecialistStage2ReadyHighlight =
    technicalForm.saveFeedback === 'COMPLETE' || (specialistDataCollectionComplete && !hasEstimatedAmount)

  const calendarCompletenessStatus = resolveCalendarCompletenessStatus({
    details,
    modernizationProtocolApproved,
  })
  const topStatusLabel = t(CALENDAR_STATUS_PRESENTATION_KEYS[calendarCompletenessStatus])
  const topNextActionKey = resolveTopNextActionKey({
    details,
    isSpecialist,
    isSubcontractor,
  })
  const topNextActionLabel = isSpecialist && topNextActionKey === 'ordersV2.details.nextAction.preview'
    ? t('ordersV2.details.nextAction.dataComplete')
    : t(topNextActionKey)

  const activeGeneratedWorkDocumentation =
    details?.stageData?.invoice?.generatedWorkDocumentationPdf
    ?? details?.stageData?.execution?.generatedWorkDocumentationPdf
    ?? null

  const specialistChecklist = buildInvoiceChecklist({
    executionDate: details?.executionDate ?? '',
    location: intakeSnapshot.location,
    specialist: intakeSnapshot.specialistAccountId ? 'assigned' : '',
    partner: intakeSnapshot.partnerId ? 'assigned' : '',
    estimatedAmount: details?.stageData?.dataCollection?.coordinatorCrew?.estimatedAmount ?? '',
    sapNumber: intakeSnapshot.sapNumber,
    workDocumentation: activeGeneratedWorkDocumentation?.status === 'current' ? 'uploaded' : '',
    modernizationProtocol: modernizationProtocolApproved ? 'uploaded' : '',
  })

  const visibleHistory = isHistoryExpanded ? history : history.slice(0, 3)
  const sectionVms = buildDetailsSectionVms({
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
  })

  const canCancelOrder = Boolean(
    details
    && isSpecialist
    && (
      details.businessStatus === 'Draft'
      || details.businessStatus === 'DoUzupelnienia'
      || details.businessStatus === 'Gotowe72h'
      || details.businessStatus === 'Kara72h'
      || details.businessStatus === 'WRealizacji'
      || details.businessStatus === 'WystawianieFaktury'
    ),
  )

  return {
    ...sectionVms,
    stepperLabels: buildStepperLabels(t),
    calendarCompletenessStatus,
    topStatusLabel,
    topNextActionLabel,
    visibleHistory,
    showHistoryToggle: history.length > 3,
    specialistTechnicalValues: technicalForm.values,
    specialistTechnicalSectionsVm,
    specialistStage2StatusMessage,
    showSpecialistStage2ReadyHighlight,
    isDataCollectionStage,
    showSpecialistTechnicalSection: Boolean(
      isSpecialist
      && details
      && (details.formStage === 'Inicjalizacja' || details.formStage === 'ZbieranieInformacji'),
    ),
    showSpecialistReadonlySection: Boolean(
      isSpecialist
      && details
      && (details.formStage === 'WRealizacji' || details.formStage === 'WystawianieFaktury'),
    ),
    showSubcontractorExecutionSection: Boolean(isSubcontractor && sectionVms.subcontractorExecutionVm.detailsVm),
    canCancelOrder,
    showDangerZoneSection: Boolean(isSpecialist && canCancelOrder),
    showExceptionPendingBanner: Boolean(details?.exceptionMode && details.awaitingExceptionDecision),
    showExceptionDecisionPanel: false,
  }
}
