import { createCatalogTranslator } from '../../../i18n/catalogTranslator'
import { DEFAULT_LANGUAGE } from '../../../i18n/messages'
import { createEmptyStartWorkSessionSnapshotV2 } from './startWorkSession'
import {
  arrangePhotoEvidenceRemotePhotos,
  buildPhotoEvidenceExtraPhotos,
  buildPhotoEvidenceRequiredSlots,
  countPhotoEvidenceRequiredCompleted,
  findPhotoEvidenceRemoteSeed,
  hasPhotoEvidenceEntryErrors,
  hasQueuedPhotoEvidenceEntryWork,
  type PhotoEvidenceRemoteLayout,
  type PhotoEvidenceRequiredSlot,
} from './photoEvidence/photoEvidenceModel'
import type {
  AfterWorkRequiredSlotId,
  PwaTaskWorkflow,
  PwaTaskWorkflowAfterPartnerConfirmation,
  PwaTaskWorkflowPhoto,
  StartWorkGuardState,
  StartWorkRemotePhotoSeed,
  StartWorkRequiredSlotVm,
  StartWorkSessionSnapshotV2,
  StartWorkWorkflowVm,
} from './workflowTypes'
import { buildWorkflowPresentationCopy, type WorkflowPresentationCopy } from './workflowCopy'

type AfterWorkflowModelOptions = {
  localSnapshot?: StartWorkSessionSnapshotV2 | null
  isOnline?: boolean
  isWorkflowLoading?: boolean
  hasWorkflowLoadError?: boolean
  copy?: Partial<WorkflowPresentationCopy>
}

export type RemoteAfterWorkLayout = PhotoEvidenceRemoteLayout<AfterWorkRequiredSlotId>

const DEFAULT_AFTER_WORKFLOW_COPY = buildWorkflowPresentationCopy(createCatalogTranslator(DEFAULT_LANGUAGE))

export const AFTER_WORK_REQUIRED_SLOTS: ReadonlyArray<PhotoEvidenceRequiredSlot<AfterWorkRequiredSlotId>> = DEFAULT_AFTER_WORKFLOW_COPY.afterRequiredSlots

function resolveAfterWorkflowCopy(options: AfterWorkflowModelOptions): WorkflowPresentationCopy {
  return {
    ...DEFAULT_AFTER_WORKFLOW_COPY,
    ...options.copy,
    actions: {
      ...DEFAULT_AFTER_WORKFLOW_COPY.actions,
      ...options.copy?.actions,
    },
    helpers: {
      ...DEFAULT_AFTER_WORKFLOW_COPY.helpers,
      ...options.copy?.helpers,
    },
    stepLabels: {
      ...DEFAULT_AFTER_WORKFLOW_COPY.stepLabels,
      ...options.copy?.stepLabels,
    },
  }
}

function getAfterConfirmation(workflow: PwaTaskWorkflow | null): PwaTaskWorkflowAfterPartnerConfirmation {
  return workflow?.afterPartnerConfirmation ?? {
    status: 'not_sent',
    sentAt: null,
    confirmedAt: null,
    decisionNote: null,
    approvedByRole: null,
  }
}

function getActiveAfterPhotos(workflow: PwaTaskWorkflow | null): PwaTaskWorkflowPhoto[] {
  if (!workflow) {
    return []
  }

  const confirmation = getAfterConfirmation(workflow)
  if ((confirmation.status === 'pending' || confirmation.status === 'confirmed' || confirmation.status === 'rejected') && workflow.latestAfterAttempt) {
    return workflow.latestAfterAttempt.photos
  }

  if (workflow.afterDraft?.photos?.length) {
    return workflow.afterDraft.photos
  }

  return workflow.afterPhotos ?? workflow.latestAfterAttempt?.photos ?? []
}

function isCompletedAfterWorkflow(workflow: PwaTaskWorkflow | null): boolean {
  if (!workflow) {
    return false
  }

  const nextAction = workflow.nextAction?.trim().toLowerCase() ?? ''
  return workflow.foremanCompletionState === 'done'
    || workflow.workflowProgress.currentStep === 'done'
    || nextAction === 'returntolist'
    || nextAction === 'return_to_list'
}

export function inferAfterWorkSlotIdFromClientMediaId(clientMediaId: string | null): AfterWorkRequiredSlotId | 'extra' | null {
  const value = clientMediaId?.trim().toLowerCase() ?? ''
  if (value.startsWith('after-room-after-demolition-') || value.startsWith('k3-room-after-demolition-')) {
    return 'room-after-demolition'
  }
  if (value.startsWith('after-work-area-after-') || value.startsWith('k3-work-area-after-')) {
    return 'work-area-after'
  }
  if (value.startsWith('after-extra-') || value.startsWith('k3-extra-')) {
    return 'extra'
  }

  return null
}

export function arrangeRemoteAfterWorkPhotos(
  workflow: PwaTaskWorkflow | null,
  requiredSlots: ReadonlyArray<PhotoEvidenceRequiredSlot<AfterWorkRequiredSlotId>> = DEFAULT_AFTER_WORKFLOW_COPY.afterRequiredSlots,
): RemoteAfterWorkLayout {
  return arrangePhotoEvidenceRemotePhotos(
    getActiveAfterPhotos(workflow),
    requiredSlots,
    inferAfterWorkSlotIdFromClientMediaId,
  )
}

export function findRemoteAfterWorkPhotoSeed(
  layout: RemoteAfterWorkLayout,
  target:
    | { targetType: 'slot'; targetId: AfterWorkRequiredSlotId }
    | { targetType: 'extra'; targetId: string }
    | { targetType: 'slot' | 'extra'; targetId: string },
): StartWorkRemotePhotoSeed | null {
  return findPhotoEvidenceRemoteSeed(layout, target)
}

function buildRequiredSlots(
  layout: RemoteAfterWorkLayout,
  localSnapshot: StartWorkSessionSnapshotV2,
  copy: WorkflowPresentationCopy,
): StartWorkRequiredSlotVm[] {
  return buildPhotoEvidenceRequiredSlots(layout, localSnapshot, copy.afterRequiredSlots)
}

function countRequiredCompleted(requiredSlots: StartWorkRequiredSlotVm[]): number {
  return countPhotoEvidenceRequiredCompleted(requiredSlots)
}

function hasEntryErrors(localSnapshot: StartWorkSessionSnapshotV2): boolean {
  return hasPhotoEvidenceEntryErrors(localSnapshot)
}

function hasQueuedEntryWork(localSnapshot: StartWorkSessionSnapshotV2): boolean {
  return hasQueuedPhotoEvidenceEntryWork(localSnapshot)
}

function resolveGuardState(options: AfterWorkflowModelOptions): StartWorkGuardState {
  if (options.isWorkflowLoading) {
    return 'loading'
  }

  if (options.hasWorkflowLoadError) {
    return 'error'
  }

  return 'ready'
}

function buildSyncSummary(
  localSnapshot: StartWorkSessionSnapshotV2,
  isOnline: boolean,
  hasDisplayedPhotos: boolean,
  copy: WorkflowPresentationCopy,
): {
  label: StartWorkWorkflowVm['syncSummaryLabel']
  tone: StartWorkWorkflowVm['syncSummaryTone']
} {
  if (localSnapshot.entries.length === 0 && !localSnapshot.submitIntent && !hasDisplayedPhotos) {
    return { label: null, tone: null }
  }

  if (localSnapshot.submitIntent?.status === 'error' || hasEntryErrors(localSnapshot)) {
    return {
      label: copy.submitErrorLabel,
      tone: 'error',
    }
  }

  if (localSnapshot.submitIntent) {
    return {
      label: isOnline ? copy.submitReadyOnlineLabel : copy.submitReadyOfflineLabel,
      tone: localSnapshot.submitIntent.status === 'syncing' ? 'syncing' : 'queued',
    }
  }

  if (localSnapshot.entries.some((entry) => entry.syncState === 'syncing')) {
    return {
      label: copy.photosSendingLabel,
      tone: 'syncing',
    }
  }

  if (hasQueuedEntryWork(localSnapshot)) {
    return {
      label: isOnline ? copy.photosSavedOnlineLabel : copy.photosSavedOfflineLabel,
      tone: isOnline ? 'local' : 'queued',
    }
  }

  return {
    label: null,
    tone: null,
  }
}

function applyRequiredSlotStatuses(requiredSlots: StartWorkRequiredSlotVm[]): StartWorkRequiredSlotVm[] {
  const highlightedSlot = requiredSlots.find((slot) => !slot.photo) ?? null

  return requiredSlots.map((slot) => ({
    ...slot,
    status: highlightedSlot?.slotId === slot.slotId ? 'current' : (slot.photo ? 'done' : 'pending'),
  }))
}

export function buildAfterWorkWorkflowVm(
  _orderId: string,
  workflow: PwaTaskWorkflow | null,
  options: AfterWorkflowModelOptions = {},
): StartWorkWorkflowVm {
  const copy = resolveAfterWorkflowCopy(options)
  const localSnapshot = options.localSnapshot ?? createEmptyStartWorkSessionSnapshotV2()
  const isOnline = options.isOnline ?? true
  const guardState = resolveGuardState(options)
  const remoteLayout = arrangeRemoteAfterWorkPhotos(workflow, copy.afterRequiredSlots)
  const baseRequiredSlots = buildRequiredSlots(remoteLayout, localSnapshot, copy)
  const extras = buildPhotoEvidenceExtraPhotos(remoteLayout, localSnapshot, {
    formatExtraLabel: copy.formatExtraPhotoLabel,
  })
  const requiredSlots = applyRequiredSlotStatuses(baseRequiredSlots)
  const requiredCompleted = countRequiredCompleted(baseRequiredSlots)
  const nextRequiredSlot = requiredSlots.find((slot) => !slot.photo) ?? null
  const hasDisplayedPhotos = requiredCompleted > 0 || extras.length > 0
  const syncSummary = guardState === 'ready'
    ? buildSyncSummary(localSnapshot, isOnline, hasDisplayedPhotos, copy)
    : { label: null, tone: null }
  const submitFailed = localSnapshot.submitIntent?.status === 'error'
  const photoSyncFailed = hasEntryErrors(localSnapshot)
  const confirmation = getAfterConfirmation(workflow)
  const completed = isCompletedAfterWorkflow(workflow)
  const afterPending = confirmation.status === 'pending'
  const afterApproved = !completed && confirmation.status === 'confirmed'
  const afterRejected = confirmation.status === 'rejected' || workflow?.latestAfterAttempt?.status === 'rejected'
  const hasSubmitIntent = !!localSnapshot.submitIntent && !submitFailed
  const canEdit = !completed && !afterPending && !afterApproved && (!localSnapshot.submitIntent || submitFailed)
  const canSubmit = requiredCompleted >= 2 && !localSnapshot.submitIntent && !photoSyncFailed
  const lastDecisionNote = workflow?.latestAfterAttempt?.status === 'rejected'
    ? workflow.latestAfterAttempt.decisionNote
    : confirmation.decisionNote

  const primaryAction: StartWorkWorkflowVm['primaryAction'] = completed
    ? { kind: 'none', label: '', slotId: null, enabled: false }
    : afterPending
      ? { kind: 'none', label: '', slotId: null, enabled: false }
    : afterApproved
      ? { kind: 'finalize', label: copy.actions.finalizeAfter, slotId: null, enabled: true }
      : nextRequiredSlot
        ? {
            kind: 'open-next-required',
            label: `${requiredCompleted === 0 ? copy.actions.takePhoto : copy.actions.next}: ${nextRequiredSlot.label}`,
            slotId: nextRequiredSlot.slotId,
            enabled: canEdit,
          }
        : {
            kind: 'submit',
            label: copy.actions.submitAfter,
            slotId: null,
            enabled: canSubmit,
          }

  if (guardState !== 'ready') {
    return {
      state: 'draft',
      guardState,
      requiredCompleted,
      requiredTotal: 2,
      canSubmit: false,
      canEdit: false,
      submitLabel: copy.actions.submitAfter,
      submitRetryLabel: null,
      photoSyncRetryLabel: null,
      submitErrorMessage: null,
      syncSummaryLabel: null,
      syncSummaryTone: null,
      submitPending: false,
      requiredSlots,
      extras,
      lastDecisionNote: null,
      nextRequiredSlotId: nextRequiredSlot?.slotId ?? null,
      nextRequiredSlotLabel: nextRequiredSlot?.label ?? null,
      nextRequiredSlotHelper: nextRequiredSlot?.helper ?? null,
      primaryAction: { kind: 'none', label: '', slotId: null, enabled: false },
      extraCount: extras.length,
    }
  }

  return {
    state: completed ? 'completed' : (afterApproved ? 'approved' : (afterPending || hasSubmitIntent ? 'waiting' : (afterRejected ? 'correction' : 'draft'))),
    guardState,
    requiredCompleted,
    requiredTotal: 2,
    canSubmit,
    canEdit,
    submitLabel: localSnapshot.submitIntent && !submitFailed ? copy.actions.preparingSubmit : copy.actions.submitAfter,
    submitRetryLabel: submitFailed ? copy.actions.retry : null,
    photoSyncRetryLabel: photoSyncFailed ? copy.actions.retry : null,
    submitErrorMessage: submitFailed
      ? (localSnapshot.submitIntent?.lastError ?? copy.packageSubmitFailedMessage)
      : null,
    syncSummaryLabel: syncSummary.label,
    syncSummaryTone: syncSummary.tone,
    submitPending: hasSubmitIntent,
    requiredSlots,
    extras,
    lastDecisionNote,
    nextRequiredSlotId: nextRequiredSlot?.slotId ?? null,
    nextRequiredSlotLabel: nextRequiredSlot?.label ?? null,
    nextRequiredSlotHelper: nextRequiredSlot?.helper ?? null,
    primaryAction,
    extraCount: extras.length,
  }
}
