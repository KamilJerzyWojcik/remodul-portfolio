import type { OrdersV2PlanningCalendarItem } from '../ordersV2Api'
import { isCriticalStatus, planningStatus, priorityWeight } from './planningCalendarStatus'

export type PlanningStatusCounts = {
  missingDetails: number
  missingEstimate: number
  readyToStartExecution: number
  awaitingWorkDocumentationSeal: number
  awaitingModernizationProtocol: number
  complete: number
  invoiced: number
}

export type PlanningGridStatusChip = {
  key:
    | 'missing-details'
    | 'missing-estimate'
    | 'ready-to-start-execution'
    | 'awaiting-work-documentation-seal'
    | 'awaiting-modernization-protocol'
    | 'complete'
    | 'invoiced'
  tone: 'amber' | 'yellow' | 'sky' | 'green' | 'emerald'
  value: number
  labelKey: string
}

export type FutureDayModel = {
  iso: string
  criticalCount: number
  entries: OrdersV2PlanningCalendarItem[]
  preview: OrdersV2PlanningCalendarItem[]
  hiddenCount: number
}

export type FutureSummary = {
  dates: number
  orders: number
  needsAction: number
}

export function groupByDate(entries: OrdersV2PlanningCalendarItem[]): Map<string, OrdersV2PlanningCalendarItem[]> {
  const map = new Map<string, OrdersV2PlanningCalendarItem[]>()
  for (const entry of entries) {
    const items = map.get(entry.executionDate) ?? []
    items.push(entry)
    map.set(entry.executionDate, items)
  }
  return map
}

export function comparePriorityEntries(a: OrdersV2PlanningCalendarItem, b: OrdersV2PlanningCalendarItem): number {
  const statusDiff = priorityWeight(planningStatus(a)) - priorityWeight(planningStatus(b))
  if (statusDiff !== 0) return statusDiff
  if (a.executionDate < b.executionDate) return -1
  if (a.executionDate > b.executionDate) return 1
  return a.orderNumber.localeCompare(b.orderNumber)
}

export function sortEntriesByPriority(entries: OrdersV2PlanningCalendarItem[]): OrdersV2PlanningCalendarItem[] {
  return [...entries].sort(comparePriorityEntries)
}

export function buildPriorityEntries(
  entries: OrdersV2PlanningCalendarItem[],
  limit = 5,
): OrdersV2PlanningCalendarItem[] {
  return sortEntriesByPriority(entries.filter((entry) => isCriticalStatus(planningStatus(entry)))).slice(0, limit)
}

export function entriesForDate(
  entriesByDate: Map<string, OrdersV2PlanningCalendarItem[]>,
  isoDate: string | null,
): OrdersV2PlanningCalendarItem[] {
  if (!isoDate) return []
  return sortEntriesByPriority(entriesByDate.get(isoDate) ?? [])
}

export function filterCriticalEntries(entries: OrdersV2PlanningCalendarItem[]): OrdersV2PlanningCalendarItem[] {
  return entries.filter((entry) => isCriticalStatus(planningStatus(entry)))
}

export function statusCountsForDay(entries: OrdersV2PlanningCalendarItem[]): PlanningStatusCounts {
  return {
    missingDetails: entries.filter((entry) => planningStatus(entry) === 'MissingDetails').length,
    missingEstimate: entries.filter((entry) => planningStatus(entry) === 'MissingEstimate').length,
    readyToStartExecution: entries.filter((entry) => planningStatus(entry) === 'ReadyToStartExecution').length,
    awaitingWorkDocumentationSeal: entries.filter((entry) => planningStatus(entry) === 'AwaitingWorkDocumentationSeal').length,
    awaitingModernizationProtocol: entries.filter((entry) => planningStatus(entry) === 'AwaitingModernizationProtocol').length,
    complete: entries.filter((entry) => planningStatus(entry) === 'Complete').length,
    invoiced: entries.filter((entry) => planningStatus(entry) === 'Invoiced').length,
  }
}

export function buildGridStatusChips(statusCounts: PlanningStatusCounts): PlanningGridStatusChip[] {
  const chips: PlanningGridStatusChip[] = []

  if (statusCounts.missingDetails > 0) {
    chips.push({
      key: 'missing-details',
      tone: 'amber',
      value: statusCounts.missingDetails,
      labelKey: 'ordersV2.planning.status.missingDetails',
    })
  }
  if (statusCounts.missingEstimate > 0) {
    chips.push({
      key: 'missing-estimate',
      tone: 'yellow',
      value: statusCounts.missingEstimate,
      labelKey: 'ordersV2.planning.status.missingEstimate',
    })
  }
  if (statusCounts.readyToStartExecution > 0) {
    chips.push({
      key: 'ready-to-start-execution',
      tone: 'sky',
      value: statusCounts.readyToStartExecution,
      labelKey: 'ordersV2.planning.status.readyToStartExecution',
    })
  }
  if (statusCounts.awaitingWorkDocumentationSeal > 0) {
    chips.push({
      key: 'awaiting-work-documentation-seal',
      tone: 'yellow',
      value: statusCounts.awaitingWorkDocumentationSeal,
      labelKey: 'ordersV2.planning.status.awaitingWorkDocumentationSeal',
    })
  }
  if (statusCounts.awaitingModernizationProtocol > 0) {
    chips.push({
      key: 'awaiting-modernization-protocol',
      tone: 'yellow',
      value: statusCounts.awaitingModernizationProtocol,
      labelKey: 'ordersV2.planning.status.awaitingModernizationProtocol',
    })
  }
  if (statusCounts.complete > 0) {
    chips.push({
      key: 'complete',
      tone: 'green',
      value: statusCounts.complete,
      labelKey: 'ordersV2.planning.status.complete',
    })
  }
  if (statusCounts.invoiced > 0) {
    chips.push({
      key: 'invoiced',
      tone: 'emerald',
      value: statusCounts.invoiced,
      labelKey: 'ordersV2.planning.status.invoiced',
    })
  }

  return chips
}

export function buildFutureDayModels(
  futureByDate: Map<string, OrdersV2PlanningCalendarItem[]>,
  previewLimit = 3,
): FutureDayModel[] {
  return Array.from(futureByDate.entries())
    .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
    .map(([iso, entries]) => {
      const sorted = sortEntriesByPriority(entries)
      return {
        iso,
        entries: sorted,
        preview: sorted.slice(0, previewLimit),
        hiddenCount: Math.max(sorted.length - previewLimit, 0),
        criticalCount: filterCriticalEntries(sorted).length,
      }
    })
}

export function buildFutureSummary(futureDays: FutureDayModel[]): FutureSummary {
  return {
    dates: futureDays.length,
    orders: futureDays.reduce((total, day) => total + day.entries.length, 0),
    needsAction: futureDays.reduce((total, day) => total + day.criticalCount, 0),
  }
}
