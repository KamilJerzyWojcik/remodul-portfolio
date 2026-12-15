import type { OrdersRole } from '../auth/authApi'
import { buildCoordinatorWorkspaceVm } from './model/coordinatorWorkspaceVm'
import type { OrdersV2ListItem } from './ordersV2Api'

export type OrdersV2DashboardRow = OrdersV2ListItem & {
  priorityOrder: number
  priorityLabel: 'Krytyczny' | 'Wysoki' | 'Sredni' | 'Niski'
  slaLabel: string
  statusLabel: string
  nextActionLabel: string
  crewStatusLabel: '' | 'Brak' | 'Niekompletna' | 'Kompletna'
  primaryStatusLabel: string
  blockerLabel: string
  crewSummaryLabel: string
}

function toDateOnly(value: string): Date {
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) {
    return new Date(0)
  }

  return date
}

function diffInDays(from: Date, to: Date): number {
  const fromDate = new Date(from)
  fromDate.setHours(0, 0, 0, 0)

  const toDate = new Date(to)
  toDate.setHours(0, 0, 0, 0)

  const msPerDay = 24 * 60 * 60 * 1000
  return Math.floor((toDate.getTime() - fromDate.getTime()) / msPerDay)
}

function toPriority(row: OrdersV2ListItem): Pick<OrdersV2DashboardRow, 'priorityOrder' | 'priorityLabel'> {
  if (row.awaitingExceptionDecision) {
    return { priorityOrder: 0, priorityLabel: 'Krytyczny' }
  }

  if (row.businessStatus === 'Kara72h') {
    return { priorityOrder: 1, priorityLabel: 'Krytyczny' }
  }

  if (row.requiresAction) {
    return { priorityOrder: 2, priorityLabel: 'Wysoki' }
  }

  if (
    row.businessStatus === 'WRealizacji'
    || row.businessStatus === 'WystawianieFaktury'
    || row.businessStatus === 'FakturaWystawiona'
  ) {
    return { priorityOrder: 3, priorityLabel: 'Sredni' }
  }

  return { priorityOrder: 4, priorityLabel: 'Niski' }
}

function toSlaLabel(row: OrdersV2ListItem, now: Date): string {
  const executionDate = toDateOnly(row.executionDate)
  const daysUntilExecution = diffInDays(now, executionDate)
  const daysToSla = daysUntilExecution - 3

  if (daysToSla > 0) {
    return `T-72h za ${daysToSla} d`
  }

  if (daysToSla === 0) {
    return 'T-72h dzis'
  }

  if (
    row.businessStatus === 'Gotowe72h' ||
    row.businessStatus === 'WRealizacji' ||
    row.businessStatus === 'WystawianieFaktury' ||
    row.businessStatus === 'FakturaWystawiona' ||
    row.businessStatus === 'Zamkniete'
  ) {
    return 'SLA domkniete'
  }

  return 'Po SLA'
}

function toCrewStatusLabel(row: OrdersV2ListItem, role: OrdersRole): OrdersV2DashboardRow['crewStatusLabel'] {
  if (role !== 'Podwykonawca') {
    return ''
  }

  if (!row.subcontractorAssigned) {
    return 'Brak'
  }

  if (row.crewStatus === 'Completed') {
    return 'Kompletna'
  }

  if (row.crewStatus === 'Pending') {
    return 'Niekompletna'
  }

  if (row.requiresAction) {
    return 'Niekompletna'
  }

  return 'Kompletna'
}

function toStatusLabel(row: OrdersV2ListItem, role: OrdersRole): string {
  if (row.businessStatus === 'Kara72h') {
    return row.businessStatus
  }

  if (role === 'Specjalista' && row.formStage === 'ZbieranieInformacji') {
    if (!row.specialistDataComplete) {
      return 'Oczekiwanie: uzupelnij dane'
    }

    if (!row.estimatedAmount) {
      return 'Oczekiwanie na Koordynatora'
    }

    return `Wycena dodana: ${row.estimatedAmount}`
  }

  if (role === 'Koordynator' && row.formStage === 'ZbieranieInformacji') {
    if (row.coordinatorStage2State === 'AwaitingWarehouseObjects') {
      return 'Oczekiwanie: uzupelnij obiekty do magazynu klienta'
    }

    if (row.coordinatorStage2State === 'AwaitingEstimateAndCrew' || !row.estimatedAmount) {
      return 'Oczekiwanie: dodaj wycene'
    }

    if (row.coordinatorStage2State === 'ReadyForExecution' || row.businessStatus === 'Gotowe72h') {
      return 'Gotowe: rozpocznij realizacje'
    }
  }

  if (
    role === 'Koordynator'
    && row.businessStatus === 'WRealizacji'
  ) {
    return row.workDocumentationReadyForSealing
      ? 'Gotowe do zakonczenia realizacji'
      : 'Do domkniecia dokumentacji prac'
  }

  if (
    role === 'Koordynator'
    && row.businessStatus === 'WystawianieFaktury'
  ) {
    return row.modernizationProtocolApproved !== true
      ? 'Czeka na zatwierdzony protokol modernizacji'
      : 'Gotowe do faktury'
  }

  return row.businessStatus
}

function toNextActionLabel(row: OrdersV2ListItem, role: OrdersRole): string {
  if (role === 'Koordynator') {
    return buildCoordinatorWorkspaceVm(row).nextActionLabel
  }

  if (role === 'Podwykonawca' && row.requiresAction) {
    return 'Uzupelnij obsade'
  }

  if (role === 'Specjalista' && row.businessStatus === 'Kara72h') {
    return 'Uzupelnij etap'
  }

  if (role === 'Specjalista' && row.businessStatus === 'DoUzupelnienia') {
    return 'Uzupelnij etap'
  }

  if (row.requiresAction) {
    return 'Uzupelnij etap'
  }

  return 'Podglad'
}

export function enrichAndSortDashboardRows(
  rows: OrdersV2ListItem[],
  role: OrdersRole,
  now: Date = new Date(),
): OrdersV2DashboardRow[] {
  const enriched = rows
    .map((row) => {
      const priority = toPriority(row)
      const coordinatorVm = role === 'Koordynator' ? buildCoordinatorWorkspaceVm(row) : null
      return {
        ...row,
        ...priority,
        slaLabel: toSlaLabel(row, now),
        statusLabel: toStatusLabel(row, role),
        nextActionLabel: coordinatorVm?.nextActionLabel ?? toNextActionLabel(row, role),
        crewStatusLabel: toCrewStatusLabel(row, role),
        primaryStatusLabel: coordinatorVm?.primaryStatusLabel ?? toStatusLabel(row, role),
        blockerLabel: coordinatorVm?.blockerLabel ?? '',
        crewSummaryLabel: coordinatorVm?.crewSummaryLabel ?? '',
        priorityOrder: coordinatorVm?.priorityOrder ?? priority.priorityOrder,
      }
    })

  if (role === 'Koordynator') {
    return enriched.sort((left, right) => {
      if (left.priorityOrder !== right.priorityOrder) {
        return left.priorityOrder - right.priorityOrder
      }

      const byDate = toDateOnly(left.executionDate).getTime() - toDateOnly(right.executionDate).getTime()
      if (byDate !== 0) {
        return byDate
      }

      const byCreatedAt = new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
      if (byCreatedAt !== 0) {
        return byCreatedAt
      }

      return left.orderNumber.localeCompare(right.orderNumber)
    })
  }

  if (role === 'Specjalista') {
    return enriched.sort((left, right) => {
      const byCreatedAt = new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
      if (byCreatedAt !== 0) {
        return byCreatedAt
      }

      return right.orderNumber.localeCompare(left.orderNumber)
    })
  }

  return enriched.sort((left, right) => {
      if (left.priorityOrder !== right.priorityOrder) {
        return left.priorityOrder - right.priorityOrder
      }

      const byDate = toDateOnly(left.executionDate).getTime() - toDateOnly(right.executionDate).getTime()
      if (byDate !== 0) {
        return byDate
      }

      return left.orderNumber.localeCompare(right.orderNumber)
    })
}
