import type { AfterWorkRequiredSlotId } from './workflowTypes'

export function buildAfterWorkOverviewPath(orderId: string): string {
  return `/tasks/${orderId}/workflow/after`
}

export function buildAfterWorkCompletedPath(orderId: string): string {
  return `${buildAfterWorkOverviewPath(orderId)}/completed`
}

export function buildAfterWorkFinalizePath(orderId: string): string {
  return `${buildAfterWorkOverviewPath(orderId)}/finalize`
}

export function buildAfterWorkSlotPath(orderId: string, slotId: AfterWorkRequiredSlotId): string {
  return `${buildAfterWorkOverviewPath(orderId)}/slot/${encodeURIComponent(slotId)}`
}

export function buildAfterWorkExtraPath(orderId: string, entryId: string): string {
  return `${buildAfterWorkOverviewPath(orderId)}/extra/${encodeURIComponent(entryId)}`
}
