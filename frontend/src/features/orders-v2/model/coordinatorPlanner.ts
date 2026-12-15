import type {
  OrdersV2CoordinatorPlannerBadge,
  OrdersV2CoordinatorPlannerItem,
  OrdersV2Worker,
} from '../ordersV2Api'

export type CoordinatorPlannerFilter =
  | 'all'
  | 'today'
  | 'missingDetails'
  | 'missingEstimate'
  | 'readyToStartExecution'
  | 'invoices'

export type CoordinatorPlannerDayVm = {
  iso: string
  isToday: boolean
  loadCount: number
  assignedCount: number
  unassignedCount: number
}
type CoordinatorPlannerBaseDayVm = Omit<
  CoordinatorPlannerDayVm,
  'loadCount' | 'assignedCount' | 'unassignedCount'
>

export type CoordinatorPlannerForemanRowVm = {
  laneId: string
  lanePrimaryLabel: string
  laneSecondaryLabel: string
  slotByDay: Record<string, OrdersV2CoordinatorPlannerItem[]>
  assignedDayCount: number
}

export type CoordinatorPlannerVm = {
  days: CoordinatorPlannerDayVm[]
  unassignedByDay: Record<string, OrdersV2CoordinatorPlannerItem[]>
  foremanRows: CoordinatorPlannerForemanRowVm[]
  summary: {
    today: number
    missingDetails: number
    missingEstimate: number
    readyToStartExecution: number
    invoices: number
  }
}

export type CoordinatorPlannerForemanFilterOption = {
  laneId: string
  label: string
}

export type { OrdersV2CoordinatorPlannerItem }

const DAY_MS = 24 * 60 * 60 * 1000

export function buildCoordinatorPlannerVm(
  items: OrdersV2CoordinatorPlannerItem[],
  options: { from: string; days: number; activeFilter: CoordinatorPlannerFilter; todayIso: string; activeForemanLaneId?: string },
): CoordinatorPlannerVm {
  const days = buildDays(options.from, options.days, options.todayIso)
  const filteredItems = items.filter((item) =>
    matchesForemanFilter(item, options.activeForemanLaneId)
    && matchesFilter(item, options.activeFilter, options.todayIso),
  )
  const dayIsos = days.map((day) => day.iso)
  const unassignedByDay = buildUnassignedByDay(filteredItems, dayIsos)
  const foremanRows = buildForemanRows(filteredItems, dayIsos)
  const loadByDay = new Map<string, { loadCount: number; unassignedCount: number; assignedCount: number }>()

  for (const item of filteredItems) {
    const dayStats = loadByDay.get(item.executionDate) ?? { loadCount: 0, unassignedCount: 0, assignedCount: 0 }
    dayStats.loadCount += 1
    if (item.laneKind === 'unassigned') {
      dayStats.unassignedCount += 1
    } else {
      dayStats.assignedCount += 1
    }
    loadByDay.set(item.executionDate, dayStats)
  }

  return {
    days: days.map((day) => {
      const dayStats = loadByDay.get(day.iso) ?? { loadCount: 0, unassignedCount: 0, assignedCount: 0 }
      return {
        ...day,
        loadCount: dayStats.loadCount,
        assignedCount: dayStats.assignedCount,
        unassignedCount: dayStats.unassignedCount,
      }
    }),
    unassignedByDay,
    foremanRows,
    summary: {
      today: items.filter((item) => item.isToday).length,
      missingDetails: items.filter((item) => item.plannerBadge === 'MissingDetails').length,
      missingEstimate: items.filter((item) => item.plannerBadge === 'MissingEstimate').length,
      readyToStartExecution: items.filter((item) => item.plannerBadge === 'ReadyToStartExecution').length,
      invoices: items.filter((item) => item.plannerBadge === 'Invoices').length,
    },
  }
}

export function collectCoordinatorPlannerForemanOptions(
  workers: OrdersV2Worker[],
): CoordinatorPlannerForemanFilterOption[] {
  return workers
    .map((worker) => ({
      laneId: worker.workerId,
      label: `${worker.firstName} ${worker.lastName}`.trim(),
    }))
    .sort((left, right) => left.label.localeCompare(right.label, 'pl'))
}

function buildDays(from: string, count: number, todayIso: string): CoordinatorPlannerBaseDayVm[] {
  const start = parseIsoDate(from)
  return Array.from({ length: count }, (_, index) => {
    const iso = toIsoDate(new Date(start.getTime() + index * DAY_MS))
    return {
      iso,
      isToday: iso === todayIso,
    }
  })
}

function buildUnassignedByDay(
  items: OrdersV2CoordinatorPlannerItem[],
  dayIsos: string[],
): Record<string, OrdersV2CoordinatorPlannerItem[]> {
  const unassignedByDay = Object.fromEntries(dayIsos.map((iso) => [iso, [] as OrdersV2CoordinatorPlannerItem[]]))

  for (const item of items) {
    if (item.laneKind === 'unassigned') {
      unassignedByDay[item.executionDate]?.push(item)
    }
  }

  return Object.fromEntries(
    Object.entries(unassignedByDay).map(([iso, dayItems]) => [
      iso,
      [...dayItems].sort(compareCards),
    ]),
  )
}

function buildForemanRows(
  items: OrdersV2CoordinatorPlannerItem[],
  dayIsos: string[],
): CoordinatorPlannerForemanRowVm[] {
  const grouped = new Map<string, CoordinatorPlannerForemanRowVm>()

  for (const item of items) {
    if (item.laneKind !== 'foreman') continue

    if (!grouped.has(item.laneId)) {
      grouped.set(item.laneId, {
        laneId: item.laneId,
        lanePrimaryLabel: item.lanePrimaryLabel,
        laneSecondaryLabel: item.laneSecondaryLabel,
        slotByDay: Object.fromEntries(dayIsos.map((iso) => [iso, [] as OrdersV2CoordinatorPlannerItem[]])),
        assignedDayCount: 0,
      })
    }

    const row = grouped.get(item.laneId)
    if (!row) continue

    row.slotByDay[item.executionDate]?.push(item)
  }

  return [...grouped.values()]
    .map((row) => ({
      ...row,
      slotByDay: Object.fromEntries(
        Object.entries(row.slotByDay).map(([iso, dayItems]) => [iso, [...dayItems].sort(compareCards)]),
      ),
      assignedDayCount: Object.values(row.slotByDay).reduce((count, dayItems) => count + dayItems.length, 0),
    }))
    .sort(compareForemanRows)
}

function matchesFilter(
  item: OrdersV2CoordinatorPlannerItem,
  activeFilter: CoordinatorPlannerFilter,
  todayIso: string,
): boolean {
  switch (activeFilter) {
    case 'today':
      return item.executionDate === todayIso
    case 'missingDetails':
      return item.plannerBadge === 'MissingDetails'
    case 'missingEstimate':
      return item.plannerBadge === 'MissingEstimate'
    case 'readyToStartExecution':
      return item.plannerBadge === 'ReadyToStartExecution'
    case 'invoices':
      return item.plannerBadge === 'Invoices'
    default:
      return true
  }
}

function matchesForemanFilter(
  item: OrdersV2CoordinatorPlannerItem,
  activeForemanLaneId?: string,
): boolean {
  if (!activeForemanLaneId) return true
  return item.laneKind === 'foreman' && item.laneId === activeForemanLaneId
}

function compareForemanRows(left: CoordinatorPlannerForemanRowVm, right: CoordinatorPlannerForemanRowVm): number {
  return left.lanePrimaryLabel.localeCompare(right.lanePrimaryLabel, 'pl')
}

function compareCards(left: OrdersV2CoordinatorPlannerItem, right: OrdersV2CoordinatorPlannerItem): number {
  return badgePriority(left.plannerBadge) - badgePriority(right.plannerBadge)
    || left.orderNumber.localeCompare(right.orderNumber, 'pl')
}

function badgePriority(badge: OrdersV2CoordinatorPlannerBadge): number {
  switch (badge) {
    case 'MissingDetails':
      return 0
    case 'MissingEstimate':
      return 1
    case 'ReadyToStartExecution':
      return 2
    case 'WorkDocumentations':
      return 3
    case 'Invoices':
      return 4
    default:
      return 5
  }
}

function toIsoDate(value: Date): string {
  return [
    value.getUTCFullYear(),
    String(value.getUTCMonth() + 1).padStart(2, '0'),
    String(value.getUTCDate()).padStart(2, '0'),
  ].join('-')
}

function parseIsoDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1))
}
