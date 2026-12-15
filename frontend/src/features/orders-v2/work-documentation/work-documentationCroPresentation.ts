import type { buildWorkDocumentationPageVm } from './work-documentationPageVm'

type WorkDocumentationPageVm = ReturnType<typeof buildWorkDocumentationPageVm>

type WorkDocumentationCroSectionState = {
  status: WorkDocumentationPageVm['croSection']['status']
  canCoordinatorComplete: boolean
}

export type CroUploadStatus = 'missing' | 'existing' | 'selected'

export function getCroCoordinatorStateKey(croSection: WorkDocumentationCroSectionState) {
  if (croSection.canCoordinatorComplete) {
    return 'ordersV2.workDocumentation.cro.coordinatorState.pending'
  }

  if (croSection.status === 'pending_measurement') {
    return 'ordersV2.workDocumentation.cro.coordinatorState.awaitingForeman'
  }

  return 'ordersV2.workDocumentation.cro.coordinatorState.done'
}

export function getCroCoordinatorHintKey(croSection: WorkDocumentationCroSectionState) {
  if (croSection.canCoordinatorComplete) {
    return 'ordersV2.workDocumentation.cro.coordinatorHint.pending'
  }

  if (croSection.status === 'pending_measurement') {
    return 'ordersV2.workDocumentation.cro.coordinatorHint.awaitingForeman'
  }

  return 'ordersV2.workDocumentation.cro.coordinatorHint.done'
}

export function getCroUploadStatus({
  selectedFile,
  hasExistingPhoto,
}: {
  selectedFile: File | null
  hasExistingPhoto: boolean
}): CroUploadStatus {
  if (selectedFile) {
    return 'selected'
  }

  return hasExistingPhoto ? 'existing' : 'missing'
}
