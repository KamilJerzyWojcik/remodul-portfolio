import type { DuringShotKey } from './duringWorkflowTypes'

export function buildDuringWorkflowOverviewPath(orderId: string): string {
  return `/tasks/${orderId}/workflow/during`
}

export function buildDuringWorkflowObjectPath(orderId: string, objectId: string): string {
  return `${buildDuringWorkflowOverviewPath(orderId)}/object/${encodeURIComponent(objectId)}`
}

export function buildDuringWorkflowObjectShotPath(orderId: string, objectId: string, shotKey: DuringShotKey): string {
  return `${buildDuringWorkflowObjectPath(orderId, objectId)}/shot/${encodeURIComponent(shotKey)}`
}

export function buildDuringWorkflowCroPath(orderId: string): string {
  return `${buildDuringWorkflowOverviewPath(orderId)}/cro`
}

export function buildDuringWorkflowNotePath(orderId: string): string {
  return `${buildDuringWorkflowOverviewPath(orderId)}/notes/new`
}
