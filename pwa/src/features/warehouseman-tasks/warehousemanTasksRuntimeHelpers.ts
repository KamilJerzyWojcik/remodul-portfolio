import { ApiError } from '../../shared/api/apiClient'
import { getWarehousemanObjectDetail, getWarehousemanTaskDetails } from './warehousemanTasksApi'
import type { WarehousemanObjectDetail, WarehousemanTaskDetails, WarehousemanTaskListItem } from './warehousemanTaskTypes'

export function createWarehousemanObjectDetailKey(orderId: string, objectId: string): string {
  return `${orderId}::${objectId}`
}

function parseWarehousemanObjectDetailKey(key: string): { orderId: string; objectId: string } | null {
  const [orderId, objectId] = key.split('::')
  if (!orderId || !objectId) {
    return null
  }

  return { orderId, objectId }
}

function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404
}

function omitKeys<TValue>(records: Record<string, TValue>, keys: Iterable<string>): Record<string, TValue> {
  const nextRecords = { ...records }
  for (const key of keys) {
    delete nextRecords[key]
  }

  return nextRecords
}

export function keepDetailsForCurrentTasks(
  detailsByOrderId: Record<string, WarehousemanTaskDetails>,
  tasks: WarehousemanTaskListItem[],
): Record<string, WarehousemanTaskDetails> {
  const taskIds = new Set(tasks.map((task) => task.orderId))
  return Object.fromEntries(
    Object.entries(detailsByOrderId).filter(([, details]) => (
      taskIds.has(details.orderId)
      || details.warehousemanTask.status === 'not_required'
    )),
  )
}

export async function loadOpenedDetails(tasks: WarehousemanTaskListItem[],
  currentDetails: Record<string, WarehousemanTaskDetails>,
  openedDetailIds: Set<string>,
): Promise<Record<string, WarehousemanTaskDetails>> {
  const taskIds = new Set(tasks.map((task) => task.orderId))
  const openedTaskIds = [...openedDetailIds].filter((orderId) => taskIds.has(orderId))
  if (openedTaskIds.length === 0) {
    return keepDetailsForCurrentTasks(currentDetails, tasks)
  }

  const detailResults = await Promise.all(openedTaskIds.map(async (orderId) => {
    try {
      return {
        orderId,
        detail: await getWarehousemanTaskDetails(orderId),
      }
    } catch (error) {
      if (isNotFound(error)) {
        return {
          orderId,
          detail: null,
        }
      }

      throw error
    }
  }))
  const notFoundOrderIds = detailResults
    .filter((entry) => entry.detail === null)
    .map((entry) => entry.orderId)
  const detailEntries = detailResults
    .filter((entry): entry is { orderId: string; detail: WarehousemanTaskDetails } => entry.detail !== null)
    .map((entry) => [entry.orderId, entry.detail] as const)

  return {
    ...omitKeys(keepDetailsForCurrentTasks(currentDetails, tasks), notFoundOrderIds),
    ...Object.fromEntries(detailEntries),
  }
}

export function keepObjectDetailsForCurrentTasks(
  objectDetailsByKey: Record<string, WarehousemanObjectDetail>,
  tasks: WarehousemanTaskListItem[],
): Record<string, WarehousemanObjectDetail> {
  const taskIds = new Set(tasks.map((task) => task.orderId))
  return Object.fromEntries(
    Object.entries(objectDetailsByKey).filter(([key]) => {
      const parsed = parseWarehousemanObjectDetailKey(key)
      return parsed ? taskIds.has(parsed.orderId) : false
    }),
  )
}

export async function loadOpenedObjectDetails(tasks: WarehousemanTaskListItem[],
  currentObjectDetails: Record<string, WarehousemanObjectDetail>,
  openedObjectDetailKeys: Set<string>,
): Promise<Record<string, WarehousemanObjectDetail>> {
  const taskIds = new Set(tasks.map((task) => task.orderId))
  const openedObjectDetails = [...openedObjectDetailKeys]
    .map(parseWarehousemanObjectDetailKey)
    .filter((entry): entry is { orderId: string; objectId: string } => !!entry && taskIds.has(entry.orderId))

  if (openedObjectDetails.length === 0) {
    return keepObjectDetailsForCurrentTasks(currentObjectDetails, tasks)
  }

  const detailResults = await Promise.all(openedObjectDetails.map(async ({ orderId, objectId }) => {
    const key = createWarehousemanObjectDetailKey(orderId, objectId)
    try {
      return {
        key,
        detail: await getWarehousemanObjectDetail(orderId, objectId),
      }
    } catch (error) {
      if (isNotFound(error)) {
        return {
          key,
          detail: null,
        }
      }

      throw error
    }
  }))
  const notFoundObjectKeys = detailResults
    .filter((entry) => entry.detail === null)
    .map((entry) => entry.key)
  const detailEntries = detailResults
    .filter((entry): entry is { key: string; detail: WarehousemanObjectDetail } => entry.detail !== null)
    .map((entry) => [entry.key, entry.detail] as const)

  return {
    ...omitKeys(keepObjectDetailsForCurrentTasks(currentObjectDetails, tasks), notFoundObjectKeys),
    ...Object.fromEntries(detailEntries),
  }
}
