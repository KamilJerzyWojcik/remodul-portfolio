import { createCatalogTranslator, type CatalogTranslator } from '../../../../i18n/catalogTranslator'
import { DEFAULT_LANGUAGE } from '../../../../i18n/messages'
import { submitAfterWorkflow, submitBeforeWorkflow } from '../workflowApi'
import { createEmptyStartWorkSessionSnapshotV2 } from '../startWorkSession'
import {
  arrangeRemoteAfterWorkPhotos,
  buildAfterWorkWorkflowVm,
  findRemoteAfterWorkPhotoSeed,
} from '../afterWorkflowModel'
import {
  arrangeRemoteStartWorkPhotos,
  buildStartWorkWorkflowVm,
  findRemoteStartWorkPhotoSeed,
} from '../workflowPresentation'
import type {
  PwaTaskWorkflow,
  StartWorkEditorTarget,
  StartWorkIntentState,
  StartWorkRemotePhotoSeed,
  StartWorkSessionSnapshotV2,
  StartWorkWorkflowVm,
} from '../workflowTypes'

export type PhotoEvidenceRuntimeEnvironment = {
  handleConfirmedSessionLoss: (reason: 'generic' | 'reconnect') => void
  sessionTrust: string
  status: string}

export type PhotoEvidenceRuntimeState = {
  error: string | null
  isLoading: boolean
  isOnline: boolean
  isSnapshotRestorePending: boolean
  session: StartWorkSessionSnapshotV2
  workflow: PwaTaskWorkflow | null
}

export type PhotoEvidenceFlowId = 'before' | 'after'
type PhotoEvidenceRuntimeCopyTranslator = Pick<CatalogTranslator, 't'>

export type PhotoEvidenceRuntimeCopy = {
  entryPhotoSaveErrorMessage: string
  entryRetagSaveErrorMessage: string
  missingLocalPhotoMessage: string
  startIntentErrorMessage: string
  submitIntentErrorMessage: string
}

export function buildPhotoEvidenceRuntimeCopy(
  flowId: PhotoEvidenceFlowId,
  { t }: PhotoEvidenceRuntimeCopyTranslator,
): PhotoEvidenceRuntimeCopy {
  return {
    entryPhotoSaveErrorMessage: t('workflow.photoEvidence.runtime.entryPhotoSaveError'),
    entryRetagSaveErrorMessage: t('workflow.photoEvidence.runtime.entryRetagSaveError'),
    missingLocalPhotoMessage: t('workflow.photoEvidence.runtime.missingLocalPhoto'),
    startIntentErrorMessage: flowId === 'after'
      ? t('workflow.photoEvidence.runtime.afterStartIntentError')
      : t('workflow.photoEvidence.runtime.beforeStartIntentError'),
    submitIntentErrorMessage: flowId === 'after'
      ? t('workflow.photoEvidence.runtime.afterSubmitIntentError')
      : t('workflow.photoEvidence.runtime.beforeSubmitIntentError'),
  }
}

export type PhotoEvidenceRuntimeConfig = {
  flowId: PhotoEvidenceFlowId
  initialIsLoading: boolean
  orderId: string
  ownerKey: string
  scopeKey: string
}

export type PhotoEvidenceRuntimeDefinition = {
  clientMediaIdPrefix: string
  completeMutationPrefix: string
  context: 'before' | 'after'
  defaultCopy: PhotoEvidenceRuntimeCopy
  missingBlobError: string
  submitMutationPrefix: string
  requiredTotal: number
  requiresStartIntent: boolean
  arrangeRemotePhotos: (workflow: PwaTaskWorkflow | null) => unknown
  buildWorkflowVm: (
    orderId: string,
    workflow: PwaTaskWorkflow | null,
    options: { isOnline: boolean; localSnapshot: StartWorkSessionSnapshotV2 },
  ) => StartWorkWorkflowVm
  findRemotePhotoSeed: (layout: unknown, target: StartWorkEditorTarget) => StartWorkRemotePhotoSeed | null
  hasStartedState: (workflow: PwaTaskWorkflow | null) => boolean
  hasSubmittedState: (workflow: PwaTaskWorkflow | null, submitIntent?: StartWorkIntentState | null) => boolean
  resolveSubmitAttemptNumber: (workflow: PwaTaskWorkflow | null) => number | null
  submitWorkflow: (orderId: string, clientMediaIds: string[], mutationId: string) => Promise<void>
}

export function createPhotoEvidenceRuntimeState(initialIsLoading: boolean): PhotoEvidenceRuntimeState {
  return {
    error: null,
    isLoading: initialIsLoading,
    isOnline: typeof window === 'undefined' ? true : window.navigator.onLine,
    isSnapshotRestorePending: true,
    session: createEmptyStartWorkSessionSnapshotV2(),
    workflow: null,
  }
}

export function resolvePhotoEvidenceRuntimeDefinition(
  flowId: PhotoEvidenceRuntimeConfig['flowId'],
): PhotoEvidenceRuntimeDefinition {
  return flowId === 'after' ? AFTER_WORK_DEFINITION : BEFORE_WORK_DEFINITION
}

function hasStartedBeforeState(workflow: PwaTaskWorkflow | null): boolean {
  if (!workflow) {
    return false
  }

  return !!workflow.beforeDraft || !!workflow.latestBeforeAttempt || workflow.beforeApproval.state !== 'not_requested'
}

function hasSubmittedBeforeState(workflow: PwaTaskWorkflow | null): boolean {
  return workflow?.beforeApproval.state !== 'not_requested'
}

function hasStartedAfterState(workflow: PwaTaskWorkflow | null): boolean {
  if (!workflow) {
    return false
  }

  return !!workflow.afterDraft
    || !!workflow.latestAfterAttempt
    || !!workflow.afterPhotos?.length
    || workflow.afterPartnerConfirmation?.status !== undefined
}

function resolveNoSubmitAttemptNumber(): number | null {
  return null
}

function resolveAfterSubmitAttemptNumber(workflow: PwaTaskWorkflow | null): number | null {
  return workflow?.latestAfterAttempt?.attemptNumber ?? null
}

function hasSubmittedAfterState(
  workflow: PwaTaskWorkflow | null,
  submitIntent?: StartWorkIntentState | null,
): boolean {
  const status = workflow?.afterPartnerConfirmation?.status
  if (status === 'pending' || status === 'confirmed') {
    return true
  }

  if (status !== 'rejected') {
    return false
  }

  const queuedAfterAttemptNumber = submitIntent?.workflowAttemptNumberAtQueue
  if (queuedAfterAttemptNumber === undefined) {
    return true
  }

  const latestAttemptNumber = resolveAfterSubmitAttemptNumber(workflow)
  return latestAttemptNumber !== null && queuedAfterAttemptNumber !== null && latestAttemptNumber > queuedAfterAttemptNumber
}

const BEFORE_WORK_DEFINITION: PhotoEvidenceRuntimeDefinition = {
  arrangeRemotePhotos: arrangeRemoteStartWorkPhotos,
  buildWorkflowVm: buildStartWorkWorkflowVm,
  clientMediaIdPrefix: 'start-work',
  completeMutationPrefix: 'before-complete',
  context: 'before',
  defaultCopy: buildPhotoEvidenceRuntimeCopy('before', createCatalogTranslator(DEFAULT_LANGUAGE)),
  findRemotePhotoSeed: (layout, target) => findRemoteStartWorkPhotoSeed(
    layout as ReturnType<typeof arrangeRemoteStartWorkPhotos>,
    target as Parameters<typeof findRemoteStartWorkPhotoSeed>[1],
  ),
  hasStartedState: hasStartedBeforeState,
  hasSubmittedState: hasSubmittedBeforeState,
  missingBlobError: 'START_WORK_BLOB_MISSING',
  requiredTotal: 3,
  requiresStartIntent: true,
  resolveSubmitAttemptNumber: resolveNoSubmitAttemptNumber,
  submitMutationPrefix: 'before-submit',
  submitWorkflow: submitBeforeWorkflow,
}

const AFTER_WORK_DEFINITION: PhotoEvidenceRuntimeDefinition = {
  arrangeRemotePhotos: arrangeRemoteAfterWorkPhotos,
  buildWorkflowVm: buildAfterWorkWorkflowVm,
  clientMediaIdPrefix: 'after',
  completeMutationPrefix: 'after-complete',
  context: 'after',
  defaultCopy: buildPhotoEvidenceRuntimeCopy('after', createCatalogTranslator(DEFAULT_LANGUAGE)),
  findRemotePhotoSeed: (layout, target) => findRemoteAfterWorkPhotoSeed(
    layout as ReturnType<typeof arrangeRemoteAfterWorkPhotos>,
    target as Parameters<typeof findRemoteAfterWorkPhotoSeed>[1],
  ),
  hasStartedState: hasStartedAfterState,
  hasSubmittedState: hasSubmittedAfterState,
  missingBlobError: 'AFTER_WORK_BLOB_MISSING',
  requiredTotal: 2,
  requiresStartIntent: false,
  resolveSubmitAttemptNumber: resolveAfterSubmitAttemptNumber,
  submitMutationPrefix: 'after-submit',
  submitWorkflow: submitAfterWorkflow,
}
