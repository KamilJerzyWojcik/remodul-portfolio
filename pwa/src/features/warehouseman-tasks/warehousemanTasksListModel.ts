import type { WarehousemanTaskListItem } from './warehousemanTaskTypes'

export type WarehousemanTasksTab = 'ready' | 'waiting'

export const warehousemanTasksTabs: WarehousemanTasksTab[] = ['ready', 'waiting']

export type WarehousemanWaitingReason = 'foremanPhotos' | 'k3Approval' | 'blocked'

export function getWarehousemanTaskTab(task: WarehousemanTaskListItem): WarehousemanTasksTab {
  const readiness = task.warehouseReceiptReadiness
  if (!readiness) {
    return 'ready'
  }

  if (
    readiness.readyObjects > 0
    || readiness.inProgressObjects > 0
    || task.warehousemanTask.canComplete
  ) {
    return 'ready'
  }

  return readiness.blockedObjects > 0 ? 'waiting' : 'ready'
}

export function bucketWarehousemanTasks(tasks: WarehousemanTaskListItem[]): Record<WarehousemanTasksTab, WarehousemanTaskListItem[]> {
  const buckets: Record<WarehousemanTasksTab, WarehousemanTaskListItem[]> = {
    ready: [],
    waiting: [],
  }

  for (const task of tasks) {
    buckets[getWarehousemanTaskTab(task)].push(task)
  }

  return buckets
}

export function getWarehousemanReadyObjectsCount(task: WarehousemanTaskListItem): number {
  const readiness = task.warehouseReceiptReadiness
  const actionableObjects = (readiness?.readyObjects ?? 0) + (readiness?.inProgressObjects ?? 0)

  if (actionableObjects > 0) {
    return actionableObjects
  }

  return task.warehousemanTask.canComplete ? task.warehousemanTask.totalObjects : 0
}

export function getWarehousemanWaitingReason(task: WarehousemanTaskListItem): WarehousemanWaitingReason {
  const blockers = task.warehouseReceiptReadiness?.blockers ?? []

  if (blockers.includes('foreman_required_photos')) {
    return 'foremanPhotos'
  }

  if (blockers.includes('k3_approval')) {
    return 'k3Approval'
  }

  return 'blocked'
}
