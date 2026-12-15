import type { OrdersV2ListItem } from '../ordersV2Api'

export type SpecialistWorkInboxFilter =
  | 'all'
  | 'requiresAction'
  | 'waitingCoordinator'
  | 'inProgress'
  | 'documents'
  | 'done'

export type SpecialistWorkInboxStatusKind =
  | 'draft'
  | 'missingSpecialistData'
  | 'waitingCoordinator'
  | 'readyForExecution'
  | 'inProgress'
  | 'documents'
  | 'awaitingModernizationProtocol'
  | 'modernizationProtocolApproved'
  | 'done'
  | 'closed'
  | 'cancelled'
  | 'unknown'

export type SpecialistWorkInboxRow = OrdersV2ListItem & {
  statusKind: SpecialistWorkInboxStatusKind
  statusLabelKey: string
  missingLabelKey: string
  nextActionLabelKey: string
  createdBySpecialistLabel: string
  partnerLabel: string
  foremanLabel: string
  warehousemanLabel: string
  filterKeys: SpecialistWorkInboxFilter[]
  priorityOrder: number
  searchText: string
}

const STATUS_LABEL_KEYS: Record<SpecialistWorkInboxStatusKind, string> = {
  draft: 'ordersV2.specialistWorkInbox.status.draft',
  missingSpecialistData: 'ordersV2.specialistWorkInbox.status.missingSpecialistData',
  waitingCoordinator: 'ordersV2.specialistWorkInbox.status.waitingCoordinator',
  readyForExecution: 'ordersV2.specialistWorkInbox.status.readyForExecution',
  inProgress: 'ordersV2.specialistWorkInbox.status.inProgress',
  documents: 'ordersV2.specialistWorkInbox.status.documents',
  awaitingModernizationProtocol: 'ordersV2.specialistWorkInbox.status.awaitingModernizationProtocol',
  modernizationProtocolApproved: 'ordersV2.specialistWorkInbox.status.modernizationProtocolApproved',
  done: 'ordersV2.specialistWorkInbox.status.done',
  closed: 'ordersV2.specialistWorkInbox.status.closed',
  cancelled: 'ordersV2.specialistWorkInbox.status.cancelled',
  unknown: 'ordersV2.specialistWorkInbox.status.unknown',
}

function contactLabel(value: OrdersV2ListItem['partnerContact']): string {
  return value?.fullName?.trim() ?? ''
}

function specialistAccountLabel(value: OrdersV2ListItem['createdBySpecialist']): string {
  return value?.displayName?.trim() || value?.login?.trim() || ''
}

function missingForWaitingCoordinator(row: OrdersV2ListItem): string {
  if (row.coordinatorStage2State === 'AwaitingWarehouseObjects') {
    return 'ordersV2.specialistWorkInbox.missing.warehouseObjects'
  }

  if (row.coordinatorStage2State === 'AwaitingSubcontractorCrew') {
    return 'ordersV2.specialistWorkInbox.missing.subcontractorCrew'
  }

  if (row.coordinatorStage2State === 'AwaitingEstimateAndCrew') {
    return 'ordersV2.specialistWorkInbox.missing.estimateOrCrew'
  }

  if (!row.estimatedAmount) {
    return 'ordersV2.specialistWorkInbox.missing.estimate'
  }

  return 'ordersV2.specialistWorkInbox.missing.coordinatorData'
}

function resolveStatus(row: OrdersV2ListItem): Pick<
  SpecialistWorkInboxRow,
  'statusKind' | 'missingLabelKey' | 'nextActionLabelKey' | 'filterKeys' | 'priorityOrder'
> {
  if (row.businessStatus === 'Draft') {
    return {
      statusKind: 'draft',
      missingLabelKey: 'ordersV2.specialistWorkInbox.missing.minimumData',
      nextActionLabelKey: 'ordersV2.specialistWorkInbox.nextAction.finishAndSubmit',
      filterKeys: ['all', 'requiresAction'],
      priorityOrder: 10,
    }
  }

  if (row.businessStatus === 'Kara72h' || !row.specialistDataComplete) {
    return {
      statusKind: 'missingSpecialistData',
      missingLabelKey: 'ordersV2.specialistWorkInbox.missing.specialistData',
      nextActionLabelKey: 'ordersV2.specialistWorkInbox.nextAction.completeData',
      filterKeys: ['all', 'requiresAction'],
      priorityOrder: 20,
    }
  }

  if (
    (row.businessStatus === 'DoUzupelnienia' || row.businessStatus === 'Gotowe72h') &&
    row.coordinatorStage2State !== 'ReadyForExecution'
  ) {
    return {
      statusKind: 'waitingCoordinator',
      missingLabelKey: missingForWaitingCoordinator(row),
      nextActionLabelKey: 'ordersV2.specialistWorkInbox.nextAction.openDetails',
      filterKeys: ['all', 'waitingCoordinator'],
      priorityOrder: 30,
    }
  }

  if (row.businessStatus === 'WRealizacji') {
    if (!row.workDocumentationReadyForSealing && !row.sealedWorkDocumentationCreated) {
      return {
        statusKind: 'documents',
        missingLabelKey: 'ordersV2.specialistWorkInbox.missing.workDocumentation',
        nextActionLabelKey: 'ordersV2.specialistWorkInbox.nextAction.trackDocumentation',
        filterKeys: ['all', 'documents'],
        priorityOrder: 25,
      }
    }

    return {
      statusKind: 'inProgress',
      missingLabelKey: 'ordersV2.specialistWorkInbox.missing.none',
      nextActionLabelKey: 'ordersV2.specialistWorkInbox.nextAction.trackProgress',
      filterKeys: ['all', 'inProgress'],
      priorityOrder: 50,
    }
  }

  if (row.businessStatus === 'WystawianieFaktury') {
    if (row.modernizationProtocolApproved !== true) {
      return {
        statusKind: 'awaitingModernizationProtocol',
        missingLabelKey: 'ordersV2.specialistWorkInbox.missing.modernizationProtocol',
        nextActionLabelKey: 'ordersV2.specialistWorkInbox.nextAction.waitForModernizationProtocol',
        filterKeys: ['all', 'documents'],
        priorityOrder: 60,
      }
    }

    return {
      statusKind: 'modernizationProtocolApproved',
      missingLabelKey: 'ordersV2.specialistWorkInbox.missing.none',
      nextActionLabelKey: 'ordersV2.specialistWorkInbox.nextAction.trackInvoice',
      filterKeys: ['all', 'documents'],
      priorityOrder: 65,
    }
  }

  if (row.businessStatus === 'Gotowe72h' || row.coordinatorStage2State === 'ReadyForExecution') {
    return {
      statusKind: 'readyForExecution',
      missingLabelKey: 'ordersV2.specialistWorkInbox.missing.none',
      nextActionLabelKey: 'ordersV2.specialistWorkInbox.nextAction.openDetails',
      filterKeys: ['all'],
      priorityOrder: 40,
    }
  }

  if (row.businessStatus === 'FakturaWystawiona') {
    return {
      statusKind: 'done',
      missingLabelKey: 'ordersV2.specialistWorkInbox.missing.none',
      nextActionLabelKey: 'ordersV2.specialistWorkInbox.nextAction.view',
      filterKeys: ['all', 'done'],
      priorityOrder: 90,
    }
  }

  if (row.businessStatus === 'Zamkniete') {
    return {
      statusKind: 'closed',
      missingLabelKey: 'ordersV2.specialistWorkInbox.missing.none',
      nextActionLabelKey: 'ordersV2.specialistWorkInbox.nextAction.view',
      filterKeys: ['all', 'done'],
      priorityOrder: 95,
    }
  }

  if (row.businessStatus === 'Odwolane') {
    return {
      statusKind: 'cancelled',
      missingLabelKey: 'ordersV2.specialistWorkInbox.missing.none',
      nextActionLabelKey: 'ordersV2.specialistWorkInbox.nextAction.view',
      filterKeys: ['all', 'done'],
      priorityOrder: 100,
    }
  }

  return {
    statusKind: 'unknown',
    missingLabelKey: 'ordersV2.specialistWorkInbox.missing.none',
    nextActionLabelKey: 'ordersV2.specialistWorkInbox.nextAction.openDetails',
    filterKeys: ['all'],
    priorityOrder: 80,
  }
}

function buildSearchText(
  row: OrdersV2ListItem,
  createdBySpecialistLabel: string,
  partnerLabel: string,
  foremanLabel: string,
  warehousemanLabel: string,
): string {
  return [
    row.orderNumber,
    row.executionDate,
    row.location,
    createdBySpecialistLabel,
    partnerLabel,
    foremanLabel,
    warehousemanLabel,
    row.businessStatus,
  ]
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase('pl')
}

export function buildSpecialistWorkInboxRows(rows: OrdersV2ListItem[]): SpecialistWorkInboxRow[] {
  return rows
    .map((row) => {
      const status = resolveStatus(row)
      const createdBySpecialistLabel = specialistAccountLabel(row.createdBySpecialist)
      const partnerLabel = contactLabel(row.partnerContact)
      const foremanLabel = contactLabel(row.foremanContact)
      const warehousemanLabel = contactLabel(row.warehousemanContact)

      return {
        ...row,
        ...status,
        statusLabelKey: STATUS_LABEL_KEYS[status.statusKind],
        createdBySpecialistLabel,
        partnerLabel,
        foremanLabel,
        warehousemanLabel,
        searchText: buildSearchText(row, createdBySpecialistLabel, partnerLabel, foremanLabel, warehousemanLabel),
      }
    })
    .sort((left, right) => {
      if (left.priorityOrder !== right.priorityOrder) {
        return left.priorityOrder - right.priorityOrder
      }

      const byDate = new Date(`${left.executionDate}T00:00:00`).getTime() - new Date(`${right.executionDate}T00:00:00`).getTime()
      if (byDate !== 0) {
        return byDate
      }

      return left.orderNumber.localeCompare(right.orderNumber)
    })
}

export function filterSpecialistWorkInboxRows(
  rows: SpecialistWorkInboxRow[],
  filter: SpecialistWorkInboxFilter,
  query = '',
): SpecialistWorkInboxRow[] {
  const normalizedQuery = query.trim().toLocaleLowerCase('pl')
  return rows.filter((row) => {
    if (!row.filterKeys.includes(filter)) {
      return false
    }

    if (!normalizedQuery) {
      return true
    }

    return row.searchText.includes(normalizedQuery)
  })
}

export function countSpecialistWorkInboxFilters(rows: SpecialistWorkInboxRow[]): Record<SpecialistWorkInboxFilter, number> {
  return {
    all: rows.length,
    requiresAction: rows.filter((row) => row.filterKeys.includes('requiresAction')).length,
    waitingCoordinator: rows.filter((row) => row.filterKeys.includes('waitingCoordinator')).length,
    inProgress: rows.filter((row) => row.filterKeys.includes('inProgress')).length,
    documents: rows.filter((row) => row.filterKeys.includes('documents')).length,
    done: rows.filter((row) => row.filterKeys.includes('done')).length,
  }
}
