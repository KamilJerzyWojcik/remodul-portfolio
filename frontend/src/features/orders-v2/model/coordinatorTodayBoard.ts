import type { OrdersV2PlanningCalendarItem } from '../ordersV2Api'
import { planningStatus as resolvePlanningStatus } from '../planning/planningCalendarStatus'

export type CoordinatorTodayBoardBucketId =
  | 'waiting-specialist'
  | 'estimate-and-crew'
  | 'missing-crew'
  | 'missing-work-documentations'
  | 'ready-to-invoice'

export type CoordinatorTodayBoardFocusId = 't72-risk' | 'missing-crew' | 'awaiting-payment'
export type CoordinatorTodayBoardQuickPathId =
  | 'fill-details'
  | 'add-estimate'
  | 'assign-crew'
  | 'delegate'
  | 'start-execution'
  | 'upload-work-documentations'
  | 'issue-invoice'
  | 'close-after-payment'

export type CoordinatorTodayBoardEntryVm = {
  orderId: string
  orderNumber: string
  locationLabel: string
  planningStatus: OrdersV2PlanningCalendarItem['calendarCompletenessStatus'] | 'ReadyToStartExecution'
  statusLabelKey: string
  actionLabelKey: string | null
}

export type CoordinatorTodayBoardSummaryBucketVm = {
  id: CoordinatorTodayBoardBucketId
  titleKey: string
  hintKey: string
  count: number
  actionLabelKey: string | null
  firstEntry: CoordinatorTodayBoardEntryVm | null
}

export type CoordinatorTodayBoardFocusSectionVm = {
  id: CoordinatorTodayBoardFocusId
  titleKey: string
  emptyKey: string
  count: number
  entries: CoordinatorTodayBoardEntryVm[]
}

export type CoordinatorTodayBoardQuickPathVm = {
  id: CoordinatorTodayBoardQuickPathId
  titleKey: string
  count: number
  actionLabelKey: string
  firstEntry: CoordinatorTodayBoardEntryVm | null
}

export type CoordinatorTodayBoardVm = {
  summaryBuckets: CoordinatorTodayBoardSummaryBucketVm[]
  focusSections: CoordinatorTodayBoardFocusSectionVm[]
  quickPaths: CoordinatorTodayBoardQuickPathVm[]
}

export function buildCoordinatorTodayBoard(entries: OrdersV2PlanningCalendarItem[]): CoordinatorTodayBoardVm {
  const waitingSpecialistEntries = sortEntries(entries.filter((entry) => entry.calendarCompletenessStatus === 'MissingDetails'))
  const estimateAndCrewEntries = sortEntries(
    entries.filter((entry) => entry.calendarCompletenessStatus === 'MissingEstimate' && !isMissingCrew(entry)),
  )
  const missingCrewEntries = sortEntries(entries.filter(isMissingCrew))
  const missingWorkDocumentationsEntries = sortEntries(
    entries.filter((entry) =>
      entry.calendarCompletenessStatus === 'AwaitingWorkDocumentationSeal'
      || entry.calendarCompletenessStatus === 'AwaitingModernizationProtocol'),
  )
  const readyToInvoiceEntries = sortEntries(
    entries.filter(
      (entry) => entry.calendarCompletenessStatus === 'Complete' && entry.businessStatus === 'WystawianieFaktury',
    ),
  )
  const awaitingPaymentEntries = sortEntries(
    entries.filter(
      (entry) => entry.businessStatus === 'FakturaWystawiona' || entry.calendarCompletenessStatus === 'Invoiced',
    ),
  )
  const t72RiskEntries = sortEntries(entries.filter((entry) => entry.businessStatus === 'Kara72h'))
  const addEstimateEntries = sortEntries(entries.filter(isReadyForEstimate))
  const assignCrewEntries = sortEntries(entries.filter((entry) => isMissingCrew(entry) && !entry.subcontractorAssigned))
  const delegationEntries = sortEntries(entries.filter(isDelegationCandidate))
  const startExecutionEntries = sortEntries(entries.filter(isReadyToStartExecution))

  return {
    summaryBuckets: [
      {
        id: 'waiting-specialist',
        titleKey: 'ordersV2.planning.todayBoard.summary.waitingSpecialist',
        hintKey: 'ordersV2.planning.todayBoard.summary.waitingSpecialistHint',
        count: waitingSpecialistEntries.length,
        actionLabelKey: waitingSpecialistEntries[0]?.actionLabelKey ?? 'ordersV2.planning.todayBoard.action.fillDetails',
        firstEntry: waitingSpecialistEntries[0] ?? null,
      },
      {
        id: 'estimate-and-crew',
        titleKey: 'ordersV2.planning.todayBoard.summary.estimateAndCrew',
        hintKey: 'ordersV2.planning.todayBoard.summary.estimateAndCrewHint',
        count: estimateAndCrewEntries.length,
        actionLabelKey: estimateAndCrewEntries[0]?.actionLabelKey ?? 'ordersV2.planning.todayBoard.action.addEstimate',
        firstEntry: estimateAndCrewEntries[0] ?? null,
      },
      {
        id: 'missing-crew',
        titleKey: 'ordersV2.planning.todayBoard.summary.missingCrew',
        hintKey: 'ordersV2.planning.todayBoard.summary.missingCrewHint',
        count: missingCrewEntries.length,
        actionLabelKey: missingCrewEntries[0]?.actionLabelKey ?? 'ordersV2.planning.todayBoard.action.assignCrew',
        firstEntry: missingCrewEntries[0] ?? null,
      },
      {
        id: 'missing-work-documentations',
        titleKey: 'ordersV2.planning.todayBoard.summary.missingWorkDocumentations',
        hintKey: 'ordersV2.planning.todayBoard.summary.missingWorkDocumentationsHint',
        count: missingWorkDocumentationsEntries.length,
        actionLabelKey: missingWorkDocumentationsEntries[0]?.actionLabelKey ?? 'ordersV2.planning.todayBoard.action.uploadWorkDocumentations',
        firstEntry: missingWorkDocumentationsEntries[0] ?? null,
      },
      {
        id: 'ready-to-invoice',
        titleKey: 'ordersV2.planning.todayBoard.summary.readyToInvoice',
        hintKey: 'ordersV2.planning.todayBoard.summary.readyToInvoiceHint',
        count: readyToInvoiceEntries.length,
        actionLabelKey: readyToInvoiceEntries[0]?.actionLabelKey ?? 'ordersV2.planning.todayBoard.action.issueInvoice',
        firstEntry: readyToInvoiceEntries[0] ?? null,
      },
    ],
    focusSections: [
      {
        id: 't72-risk',
        titleKey: 'ordersV2.planning.todayBoard.focus.t72Risk',
        emptyKey: 'ordersV2.planning.todayBoard.empty',
        count: t72RiskEntries.length,
        entries: t72RiskEntries,
      },
      {
        id: 'missing-crew',
        titleKey: 'ordersV2.planning.todayBoard.focus.missingCrew',
        emptyKey: 'ordersV2.planning.todayBoard.empty',
        count: missingCrewEntries.length,
        entries: missingCrewEntries,
      },
      {
        id: 'awaiting-payment',
        titleKey: 'ordersV2.planning.todayBoard.focus.awaitingPayment',
        emptyKey: 'ordersV2.planning.todayBoard.empty',
        count: awaitingPaymentEntries.length,
        entries: awaitingPaymentEntries,
      },
    ],
    quickPaths: [
      {
        id: 'fill-details',
        titleKey: 'ordersV2.planning.todayBoard.action.fillDetails',
        count: waitingSpecialistEntries.length,
        actionLabelKey: 'ordersV2.planning.todayBoard.action.fillDetails',
        firstEntry: waitingSpecialistEntries[0] ?? null,
      },
      {
        id: 'add-estimate',
        titleKey: 'ordersV2.planning.todayBoard.action.addEstimate',
        count: addEstimateEntries.length,
        actionLabelKey: 'ordersV2.planning.todayBoard.action.addEstimate',
        firstEntry: addEstimateEntries[0] ?? null,
      },
      {
        id: 'assign-crew',
        titleKey: 'ordersV2.planning.todayBoard.action.assignCrew',
        count: assignCrewEntries.length,
        actionLabelKey: 'ordersV2.planning.todayBoard.action.assignCrew',
        firstEntry: assignCrewEntries[0] ?? null,
      },
      {
        id: 'delegate',
        titleKey: 'ordersV2.planning.todayBoard.action.delegate',
        count: delegationEntries.length,
        actionLabelKey: 'ordersV2.planning.todayBoard.action.delegate',
        firstEntry: delegationEntries[0] ?? null,
      },
      {
        id: 'start-execution',
        titleKey: 'ordersV2.planning.todayBoard.action.startExecution',
        count: startExecutionEntries.length,
        actionLabelKey: 'ordersV2.planning.todayBoard.action.startExecution',
        firstEntry: startExecutionEntries[0] ?? null,
      },
      {
        id: 'upload-work-documentations',
        titleKey: 'ordersV2.planning.todayBoard.action.uploadWorkDocumentations',
        count: missingWorkDocumentationsEntries.length,
        actionLabelKey: 'ordersV2.planning.todayBoard.action.uploadWorkDocumentations',
        firstEntry: missingWorkDocumentationsEntries[0] ?? null,
      },
      {
        id: 'issue-invoice',
        titleKey: 'ordersV2.planning.todayBoard.action.issueInvoice',
        count: readyToInvoiceEntries.length,
        actionLabelKey: 'ordersV2.planning.todayBoard.action.issueInvoice',
        firstEntry: readyToInvoiceEntries[0] ?? null,
      },
      {
        id: 'close-after-payment',
        titleKey: 'ordersV2.planning.todayBoard.action.closeAfterPayment',
        count: awaitingPaymentEntries.length,
        actionLabelKey: 'ordersV2.planning.todayBoard.action.closeAfterPayment',
        firstEntry: awaitingPaymentEntries[0] ?? null,
      },
    ],
  }
}

function sortEntries(entries: OrdersV2PlanningCalendarItem[]): CoordinatorTodayBoardEntryVm[] {
  return [...entries].sort(compareEntries).map(toEntryVm)
}

function toEntryVm(entry: OrdersV2PlanningCalendarItem): CoordinatorTodayBoardEntryVm {
  return {
    orderId: entry.orderId,
    orderNumber: entry.orderNumber,
    locationLabel: entry.locationLabel,
    planningStatus: planningStatus(entry),
    statusLabelKey: statusLabelKey(entry),
    actionLabelKey: actionLabelKey(entry),
  }
}

function statusLabelKey(entry: OrdersV2PlanningCalendarItem): string {
  if (planningStatus(entry) === 'ReadyToStartExecution') {
    return 'ordersV2.planning.status.readyToStartExecution'
  }
  if (entry.businessStatus === 'Kara72h') return 'ordersV2.planning.todayBoard.flag.afterSla'
  if (entry.businessStatus === 'FakturaWystawiona' || entry.calendarCompletenessStatus === 'Invoiced') {
    return 'ordersV2.planning.todayBoard.status.awaitingPayment'
  }
  if (isMissingCrew(entry)) {
    return entry.subcontractorAssigned
      ? 'ordersV2.planning.todayBoard.status.awaitingSubcontractorCrew'
      : 'ordersV2.planning.todayBoard.status.missingCrew'
  }
  if (entry.calendarCompletenessStatus === 'Complete' && entry.businessStatus === 'WystawianieFaktury') {
    return 'ordersV2.planning.todayBoard.status.readyToInvoice'
  }
  if (entry.calendarCompletenessStatus === 'AwaitingWorkDocumentationSeal') {
    return 'ordersV2.planning.status.awaitingWorkDocumentationSeal'
  }
  if (entry.calendarCompletenessStatus === 'AwaitingModernizationProtocol') {
    return 'ordersV2.planning.status.awaitingModernizationProtocol'
  }
  if (entry.calendarCompletenessStatus === 'MissingEstimate') {
    return 'ordersV2.planning.todayBoard.status.estimateAndCrew'
  }
  return 'ordersV2.planning.todayBoard.status.waitingSpecialist'
}

function actionLabelKey(entry: OrdersV2PlanningCalendarItem): string | null {
  if (planningStatus(entry) === 'ReadyToStartExecution') {
    return 'ordersV2.planning.todayBoard.action.startExecution'
  }
  if (entry.businessStatus === 'FakturaWystawiona' || entry.calendarCompletenessStatus === 'Invoiced') {
    return 'ordersV2.planning.todayBoard.action.closeAfterPayment'
  }
  if (isMissingCrew(entry)) {
    return entry.subcontractorAssigned
      ? 'ordersV2.planning.todayBoard.action.waitSubcontractorCrew'
      : 'ordersV2.planning.todayBoard.action.assignCrew'
  }
  if (entry.calendarCompletenessStatus === 'Complete' && entry.businessStatus === 'WystawianieFaktury') {
    return 'ordersV2.planning.todayBoard.action.issueInvoice'
  }
  if (entry.calendarCompletenessStatus === 'AwaitingWorkDocumentationSeal') {
    return 'ordersV2.planning.nextStep.sealWorkDocumentation'
  }
  if (entry.calendarCompletenessStatus === 'AwaitingModernizationProtocol') {
    return 'ordersV2.planning.nextStep.awaitModernizationProtocol'
  }
  if (entry.calendarCompletenessStatus === 'MissingEstimate') {
    return 'ordersV2.planning.todayBoard.action.addEstimate'
  }
  if (entry.calendarCompletenessStatus === 'MissingDetails') {
    return 'ordersV2.planning.todayBoard.action.fillDetails'
  }
  return null
}

function compareEntries(a: OrdersV2PlanningCalendarItem, b: OrdersV2PlanningCalendarItem): number {
  const statusDiff = priorityWeight(a) - priorityWeight(b)
  if (statusDiff !== 0) return statusDiff
  if (a.executionDate < b.executionDate) return -1
  if (a.executionDate > b.executionDate) return 1
  return a.orderNumber.localeCompare(b.orderNumber)
}

function priorityWeight(entry: OrdersV2PlanningCalendarItem): number {
  if (isReadyToStartExecution(entry)) return 1
  if (entry.businessStatus === 'Kara72h') return 0
  if (isMissingCrew(entry)) return 2
  switch (entry.calendarCompletenessStatus) {
    case 'MissingDetails':
      return 3
    case 'MissingEstimate':
      return 4
    case 'AwaitingModernizationProtocol':
      return 5
    case 'AwaitingWorkDocumentationSeal':
      return 5
    case 'Complete':
      return 6
    case 'Invoiced':
      return 7
    default:
      return 8
  }
}

function isMissingCrew(entry: OrdersV2PlanningCalendarItem): boolean {
  if (!entry.estimateProvided || entry.crewReady) return false
  if (entry.calendarCompletenessStatus === 'MissingDetails') return false
  if (entry.businessStatus === 'WRealizacji') return false
  if (entry.businessStatus === 'WystawianieFaktury') return false
  if (entry.businessStatus === 'FakturaWystawiona') return false
  if (entry.businessStatus === 'Zamkniete') return false
  if (entry.businessStatus === 'Odwolane') return false
  return true
}

function isReadyForEstimate(entry: OrdersV2PlanningCalendarItem): boolean {
  return planningStatus(entry) === 'MissingEstimate' && !entry.estimateProvided
}

function isDelegationCandidate(entry: OrdersV2PlanningCalendarItem): boolean {
  return isReadyForEstimate(entry) && !entry.subcontractorAssigned
}

function isReadyToStartExecution(entry: OrdersV2PlanningCalendarItem): boolean {
  return planningStatus(entry) === 'ReadyToStartExecution'
}

function planningStatus(entry: OrdersV2PlanningCalendarItem): OrdersV2PlanningCalendarItem['calendarCompletenessStatus'] | 'ReadyToStartExecution' {
  return resolvePlanningStatus(entry)
}
