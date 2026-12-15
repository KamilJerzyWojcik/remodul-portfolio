export type CoordinatorOrderAlertKind = 'NewOrder' | 'SpecialistResigned'

export type CoordinatorTaskAlert = {
  orderId: string
  orderNumber: string
  eventKind: CoordinatorOrderAlertKind
  eventLabel: string
  location: string
  occurredAt: string
}

export type CoordinatorTaskListItem = {
  orderId: string
  orderNumber: string
  location: string
  executionDate: string
  businessStatus: string
}

export type CoordinatorTasksResponse = {
  alerts: CoordinatorTaskAlert[]
  active: CoordinatorTaskListItem[]
}

export type CoordinatorTaskDetails = CoordinatorTaskListItem & {
  latestAlert: CoordinatorTaskAlert | null
}
