import { CRO_PHOTOS, REQUIRED_SHOTS } from './duringWorkflowModel'
import type { DuringCroPhotoKey, DuringShotKey } from './duringWorkflowTypes'
import type { StartWorkRequiredSlotId } from './workflowTypes'
import { formatPwaCameraPrompt, type PwaCameraPrompt } from '../../../shared/media/pwaCameraPrompt'

export type WorkflowCameraPrompt = PwaCameraPrompt

const START_WORK_SLOT_ORDER: StartWorkRequiredSlotId[] = ['worksite', 'main-element', 'surroundings']

function joinPromptParts(parts: Array<string | undefined>) {
  return parts
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .join(' ')
}

function createPrompt(progressLabel: string | undefined, primaryLabel: string, contextLabel?: string): WorkflowCameraPrompt {
  const accessibleDescription = joinPromptParts([progressLabel, primaryLabel])

  return {
    progressLabel,
    primaryLabel,
    contextLabel,
    accessibleDescription,
  }
}

export function formatWorkflowCameraPrompt(prompt: WorkflowCameraPrompt) {
  return formatPwaCameraPrompt(prompt)
}

export function buildStartWorkCameraPrompt(slotId: StartWorkRequiredSlotId, label: string) {
  const index = START_WORK_SLOT_ORDER.indexOf(slotId)
  const progressLabel = index >= 0 ? `${index + 1}/${START_WORK_SLOT_ORDER.length}` : undefined

  return createPrompt(progressLabel, label)
}

export function buildRequiredShotCameraPrompt(shotKey: DuringShotKey, label: string, objectName?: string | null) {
  const index = REQUIRED_SHOTS.findIndex((shot) => shot.key === shotKey)
  const progressLabel = index >= 0 ? `${index + 1}/${REQUIRED_SHOTS.length}` : undefined

  return createPrompt(progressLabel, label, objectName?.trim() || undefined)
}

export function buildCroCameraPrompt(photoKey: DuringCroPhotoKey, label: string) {
  const index = CRO_PHOTOS.findIndex((photo) => photo.key === photoKey)
  const progressLabel = index >= 0 ? `${index + 1}/${CRO_PHOTOS.length}` : undefined

  return createPrompt(progressLabel, label, 'CRO')
}

export function buildExtraPhotoCameraPrompt(label: string, contextLabel?: string) {
  return createPrompt(undefined, label, contextLabel)
}
