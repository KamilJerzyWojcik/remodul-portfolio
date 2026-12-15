import type { StartWorkRequiredSlotId } from './workflowTypes'

export function buildStartWorkOverviewPath(orderId: string): string {
  return `/tasks/${orderId}/workflow/start-work`
}

export function buildStartWorkSlotPath(orderId: string, slotId: StartWorkRequiredSlotId): string {
  return `${buildStartWorkOverviewPath(orderId)}/slot/${encodeURIComponent(slotId)}`
}

export function buildStartWorkExtraPath(orderId: string, entryId: string): string {
  return `${buildStartWorkOverviewPath(orderId)}/extra/${encodeURIComponent(entryId)}`
}
