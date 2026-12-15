import type {
  OrdersV2CoordinatorFlowStepId,
  OrdersV2CoordinatorPlannerBadge,
  OrdersV2CoordinatorPlannerItem,
  OrdersV2CoordinatorTimeline,
  OrdersV2Worker,
} from '../ordersV2Api'
import { buildCoordinatorFlowViewModel } from '../coordinator-flow/coordinatorFlowModel'
import {
  resolveWorkDocumentationReviewActionState,
} from '../coordinator-flow/coordinatorFlowDisplay'
import { coordinatorStepDescriptionKey, coordinatorStepTitleKey } from '../coordinator-flow/coordinatorFlowText'
import {
  COORDINATOR_CALENDAR_RETURN_TO,
  coordinatorFlowStepHref,
} from '../coordinator-flow/coordinatorFlowAnchors'
import { addDaysIso } from './dispatchBoardDate'

export const DISPATCH_BOARD_DAYS = 14
export const DISPATCH_VISIBLE_ITEMS_PER_CELL = 3

export type DispatchReactionId = 'unassigned' | 'missingData' | 'workDocumentations' | 'invoices' | 'completed'

export type DispatchDayVm = {
  iso: string
  isToday: boolean
  ordersCount: number
  blockersCount: number
}

export type DispatchLaneVm = {
  laneId: string
  kind: 'unassigned' | 'foreman'
  primaryLabel: string
  secondaryLabel: string
  totalOrders: number
}

export type DispatchCellVm = {
  laneId: string
  dayIso: string
  items: OrdersV2CoordinatorPlannerItem[]
  visibleItems: OrdersV2CoordinatorPlannerItem[]
  overflowCount: number
}

export type DispatchReactionVm = {
  id: DispatchReactionId
  labelKey: string
  count: number
  tone: 'danger' | 'warning' | 'info' | 'success'
}

export type CoordinatorDispatchBoardVm = {
  days: DispatchDayVm[]
  lanes: DispatchLaneVm[]
  cells: Record<string, DispatchCellVm>
  alerts: DispatchReactionVm[]
  hiddenZeroAlertIds: DispatchReactionId[]
  neutralReactionKey: string
  activeReactionFilter: DispatchReactionId | null
}

export type CoordinatorDispatchOrderActionVm = {
  activeStepId: OrdersV2CoordinatorFlowStepId
  titleKey: string
  descriptionKey: string
  primaryHref: string
  blockerKeys: string[]
}

type BuildBoardInput = {
  todayIso: string
  anchorIso: string
  workers: OrdersV2Worker[]
  items: OrdersV2CoordinatorPlannerItem[]
  activeReactionFilter?: DispatchReactionId | null
}

const reactionOrder: DispatchReactionId[] = ['unassigned', 'missingData', 'workDocumentations', 'invoices', 'completed']

export function buildCoordinatorDispatchBoardVm(input: BuildBoardInput): CoordinatorDispatchBoardVm {
  const days = Array.from({ length: DISPATCH_BOARD_DAYS }, (_, index) => addDaysIso(input.anchorIso, index))
  const daySet = new Set(days)
  const activeReactionFilter = input.activeReactionFilter ?? null
  const scopedItems = input.items.filter((item) => daySet.has(getItemDayIso(item)))
  const visibleItems = activeReactionFilter
    ? scopedItems.filter((item) => matchesDispatchReactionFilter(item, activeReactionFilter))
    : scopedItems
  const lanes = buildLanes(input.workers, visibleItems, activeReactionFilter === null)
  const cells = buildCells(lanes, days, visibleItems)
  const dayVms = days.map((iso) => {
    const dayItems = visibleItems.filter((item) => getItemDayIso(item) === iso)
    return {
      iso,
      isToday: iso === input.todayIso,
      ordersCount: dayItems.length,
      blockersCount: dayItems.filter(isBlockingItem).length,
    }
  })
  const reactionCounts = buildReactionCounts(scopedItems)
  const alerts = reactionOrder
    .map((id) => buildReaction(id, reactionCounts[id]))
    .filter((alert) => alert.count > 0 || alert.id === activeReactionFilter)

  return {
    days: dayVms,
    lanes,
    cells,
    alerts,
    hiddenZeroAlertIds: reactionOrder.filter((id) => reactionCounts[id] === 0 && id !== activeReactionFilter),
    neutralReactionKey: 'ordersV2.coordinatorDispatchBoard.reactions.neutral',
    activeReactionFilter,
  }
}

export function buildCoordinatorDispatchOrderAction(
  timeline: OrdersV2CoordinatorTimeline,
): CoordinatorDispatchOrderActionVm {
  const flow = buildCoordinatorFlowViewModel(timeline)
  const activeStep = flow.steps.find((step) => step.stepId === flow.activeStepId)

  return {
    activeStepId: flow.activeStepId,
    titleKey: coordinatorStepTitleKey(flow.activeStepId),
    descriptionKey: coordinatorStepDescriptionKey(flow.activeStepId),
    primaryHref: coordinatorFlowStepHref(timeline.orderId, flow.activeStepId, COORDINATOR_CALENDAR_RETURN_TO),
    blockerKeys: buildDispatchOrderBlockerKeys(timeline, flow.activeStepId, activeStep?.blockers ?? []),
  }
}

function buildDispatchOrderBlockerKeys(
  timeline: OrdersV2CoordinatorTimeline,
  activeStepId: OrdersV2CoordinatorFlowStepId,
  backendBlockers: string[],
): string[] {
  const specificBackendBlockers = backendBlockers.filter((blocker) =>
    blocker !== 'WORK_DOCUMENTATION_REVIEW_REQUIRED')
  if (specificBackendBlockers.length > 0) {
    return specificBackendBlockers.map(dispatchBoardBlockerKey)
  }

  if (activeStepId === 'workDocumentationReview') {
    const actionBlockerKey = resolveWorkDocumentationReviewActionState(timeline).blockerKey
    return actionBlockerKey ? [mapCoordinatorFlowBlockerKey(actionBlockerKey)] : []
  }

  return backendBlockers.map(dispatchBoardBlockerKey)
}

function dispatchBoardBlockerKey(blocker: string): string {
  return `ordersV2.coordinatorDispatchBoard.blockers.${blocker}`
}

function mapCoordinatorFlowBlockerKey(blockerKey: string): string {
  const mappedBlocker = coordinatorFlowToDispatchBlockers[blockerKey]
  return mappedBlocker ? dispatchBoardBlockerKey(mappedBlocker) : blockerKey
}

const coordinatorFlowToDispatchBlockers: Record<string, string> = {
  'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForStartWorkDecision': 'FOREMAN_BEFORE_DECISION_REQUIRED',
  'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForStartWork': 'FOREMAN_BEFORE_REQUIRED',
  'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForDemolitionCro': 'FOREMAN_DURING_REQUIRED',
  'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForAfterWorkDecision': 'FOREMAN_AFTER_DECISION_REQUIRED',
  'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForAfterWork': 'FOREMAN_AFTER_REQUIRED',
  'ordersV2.coordinatorFlow.workDocumentation.blockers.generateCurrentPdf': 'WORK_DOCUMENTATION_GENERATION_REQUIRED',
  'ordersV2.coordinatorFlow.workDocumentation.blockers.approveWorkDocumentation': 'WORK_DOCUMENTATION_APPROVAL_REQUIRED',
}

export function dispatchCellKey(laneId: string, dayIso: string): string {
  return `${laneId}|${dayIso}`
}

export function getItemDayIso(item: OrdersV2CoordinatorPlannerItem): string {
  return item.executionDate.slice(0, 10)
}

export function matchesDispatchReactionFilter(
  item: OrdersV2CoordinatorPlannerItem,
  filter: DispatchReactionId,
): boolean {
  switch (filter) {
    case 'unassigned':
      return item.laneKind === 'unassigned'
    case 'missingData':
      return item.plannerBadge === 'MissingDetails' || item.plannerBadge === 'MissingEstimate'
    case 'workDocumentations':
      return item.plannerBadge === 'WorkDocumentations'
    case 'invoices':
      return item.plannerBadge === 'Invoices'
    case 'completed':
      return item.plannerBadge === 'Completed'
    default:
      return false
  }
}

function buildLanes(
  workers: OrdersV2Worker[],
  items: OrdersV2CoordinatorPlannerItem[],
  includeEmptyLanes: boolean,
): DispatchLaneVm[] {
  const laneMap = new Map<string, DispatchLaneVm>()
  if (includeEmptyLanes || items.some((item) => item.laneKind === 'unassigned')) {
    laneMap.set('unassigned', {
      laneId: 'unassigned',
      kind: 'unassigned',
      primaryLabel: 'ordersV2.coordinatorDispatchBoard.lanes.unassigned',
      secondaryLabel: 'ordersV2.coordinatorDispatchBoard.lanes.unassignedHint',
      totalOrders: 0,
    })
  }

  if (includeEmptyLanes) {
    workers
      .filter((worker) => worker.isActive)
      .forEach((worker) => {
        laneMap.set(worker.workerId, {
          laneId: worker.workerId,
          kind: 'foreman',
          primaryLabel: `${worker.firstName} ${worker.lastName}`.trim(),
          secondaryLabel: 'ordersV2.coordinatorDispatchBoard.lanes.ownCrew',
          totalOrders: 0,
        })
      })
  }

  items
    .filter((item) => item.laneKind === 'foreman')
    .forEach((item) => {
      if (!laneMap.has(item.laneId)) {
        laneMap.set(item.laneId, {
          laneId: item.laneId,
          kind: 'foreman',
          primaryLabel: item.lanePrimaryLabel,
          secondaryLabel: item.laneSecondaryLabel,
          totalOrders: 0,
        })
      }
    })

  for (const item of items) {
    const laneId = item.laneKind === 'unassigned' ? 'unassigned' : item.laneId
    const lane = laneMap.get(laneId)
    if (lane) lane.totalOrders += 1
  }

  const unassigned = laneMap.get('unassigned')
  const foremen = Array.from(laneMap.values())
    .filter((lane) => lane.kind === 'foreman')
    .sort((a, b) => a.primaryLabel.localeCompare(b.primaryLabel, 'pl'))

  return unassigned ? [unassigned, ...foremen] : foremen
}

function buildCells(
  lanes: DispatchLaneVm[],
  days: string[],
  items: OrdersV2CoordinatorPlannerItem[],
): Record<string, DispatchCellVm> {
  const cells: Record<string, DispatchCellVm> = {}
  for (const lane of lanes) {
    for (const dayIso of days) {
      cells[dispatchCellKey(lane.laneId, dayIso)] = {
        laneId: lane.laneId,
        dayIso,
        items: [],
        visibleItems: [],
        overflowCount: 0,
      }
    }
  }

  for (const item of items) {
    const laneId = item.laneKind === 'unassigned' ? 'unassigned' : item.laneId
    const key = dispatchCellKey(laneId, getItemDayIso(item))
    cells[key]?.items.push(item)
  }

  for (const cell of Object.values(cells)) {
    cell.items.sort(compareItemsForCell)
    cell.visibleItems = cell.items.slice(0, DISPATCH_VISIBLE_ITEMS_PER_CELL)
    cell.overflowCount = Math.max(0, cell.items.length - cell.visibleItems.length)
  }

  return cells
}

function buildReactionCounts(items: OrdersV2CoordinatorPlannerItem[]): Record<DispatchReactionId, number> {
  return {
    unassigned: items.filter((item) => item.laneKind === 'unassigned').length,
    missingData: items.filter((item) => item.plannerBadge === 'MissingDetails' || item.plannerBadge === 'MissingEstimate').length,
    workDocumentations: items.filter((item) => item.plannerBadge === 'WorkDocumentations').length,
    invoices: items.filter((item) => item.plannerBadge === 'Invoices').length,
    completed: items.filter((item) => item.plannerBadge === 'Completed').length,
  }
}

function buildReaction(id: DispatchReactionId, count: number): DispatchReactionVm {
  const toneById: Record<DispatchReactionId, DispatchReactionVm['tone']> = {
    unassigned: 'danger',
    missingData: 'warning',
    workDocumentations: 'info',
    invoices: 'info',
    completed: 'success',
  }

  return {
    id,
    count,
    tone: toneById[id],
    labelKey: `ordersV2.coordinatorDispatchBoard.reactions.${id}`,
  }
}

function isBlockingItem(item: OrdersV2CoordinatorPlannerItem): boolean {
  if (item.plannerBadge === 'Completed') return false
  if (item.laneKind === 'unassigned') return true
  return item.plannerBadge === 'MissingDetails'
    || item.plannerBadge === 'MissingEstimate'
    || item.plannerBadge === 'WorkDocumentations'
    || item.plannerBadge === 'Invoices'
}

function compareItemsForCell(
  left: OrdersV2CoordinatorPlannerItem,
  right: OrdersV2CoordinatorPlannerItem,
): number {
  const priority = badgePriority(left.plannerBadge) - badgePriority(right.plannerBadge)
  if (priority !== 0) return priority
  const leftTime = left.timeWindowLabel ?? '99:99'
  const rightTime = right.timeWindowLabel ?? '99:99'
  const time = leftTime.localeCompare(rightTime, 'pl')
  if (time !== 0) return time
  return left.orderNumber.localeCompare(right.orderNumber, 'pl')
}

function badgePriority(badge: OrdersV2CoordinatorPlannerBadge): number {
  switch (badge) {
    case 'MissingDetails':
      return 0
    case 'MissingEstimate':
      return 1
    case 'WorkDocumentations':
      return 2
    case 'Invoices':
      return 3
    case 'ReadyToStartExecution':
      return 4
    case 'Completed':
      return 5
    case 'Complete':
      return 6
    default:
      return 7
  }
}
