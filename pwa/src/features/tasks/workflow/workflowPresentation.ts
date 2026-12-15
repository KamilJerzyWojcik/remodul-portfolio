import { createCatalogTranslator } from '../../../i18n/catalogTranslator'
import { DEFAULT_LANGUAGE } from '../../../i18n/messages'
import { buildDuringWorkflowOverviewPath } from './duringPaths'
import { buildAfterWorkFinalizePath, buildAfterWorkOverviewPath } from './afterWorkPaths'
import { buildAfterWorkWorkflowVm } from './afterWorkflowModel'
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
import { buildStartWorkOverviewPath, buildStartWorkSlotPath } from './startWorkPaths'
import { createEmptyStartWorkSessionSnapshotV2 } from './startWorkSession'
import type {
  PwaTaskWorkflow,
  PwaTaskWorkflowPhoto,
  StartWorkGuardState,
  StartWorkRemotePhotoSeed,
  StartWorkRequiredSlotId,
  StartWorkRequiredSlotVm,
  StartWorkSessionSnapshotV2,
  StartWorkWorkflowVm,
  TaskWorkflowCardStep,
  TaskWorkflowPresentation,
} from './workflowTypes'
import { buildWorkflowPresentationCopy, type WorkflowPresentationCopy } from './workflowCopy'

type WorkflowPresentationOptions = {
  localSnapshot?: StartWorkSessionSnapshotV2 | null
  isOnline?: boolean
  isWorkflowLoading?: boolean
  hasWorkflowLoadError?: boolean
  copy?: Partial<WorkflowPresentationCopy>
}

export type RemoteStartWorkLayout = PhotoEvidenceRemoteLayout<StartWorkRequiredSlotId>

const DEFAULT_WORKFLOW_PRESENTATION_COPY = buildWorkflowPresentationCopy(createCatalogTranslator(DEFAULT_LANGUAGE))

export type { PwaTaskWorkflow } from './workflowTypes'

function resolveWorkflowPresentationCopy(options: WorkflowPresentationOptions): WorkflowPresentationCopy {
  return {
    ...DEFAULT_WORKFLOW_PRESENTATION_COPY,
    ...options.copy,
    actions: {
      ...DEFAULT_WORKFLOW_PRESENTATION_COPY.actions,
      ...options.copy?.actions,
    },
    helpers: {
      ...DEFAULT_WORKFLOW_PRESENTATION_COPY.helpers,
      ...options.copy?.helpers,
    },
    stepLabels: {
      ...DEFAULT_WORKFLOW_PRESENTATION_COPY.stepLabels,
      ...options.copy?.stepLabels,
    },
  }
}

export function inferStartWorkSlotIdFromClientMediaId(clientMediaId: string | null): StartWorkRequiredSlotId | 'extra' | null {
  const value = clientMediaId?.trim().toLowerCase() ?? ''
  if (value.startsWith('start-work-worksite-') || value.startsWith('k1-worksite-')) {
    return 'worksite'
  }
  if (value.startsWith('start-work-main-element-') || value.startsWith('k1-main-element-')) {
    return 'main-element'
  }
  if (value.startsWith('start-work-surroundings-') || value.startsWith('k1-surroundings-')) {
    return 'surroundings'
  }
  if (value.startsWith('start-work-extra-') || value.startsWith('k1-extra-')) {
    return 'extra'
  }

  return null
}

function getActiveBeforePhotos(workflow: PwaTaskWorkflow | null): PwaTaskWorkflowPhoto[] {
  if (!workflow) {
    return []
  }

  if (workflow.beforeApproval.state === 'pending' && workflow.latestBeforeAttempt) {
    return workflow.latestBeforeAttempt.photos
  }

  if (workflow.beforeApproval.state === 'approved' && workflow.latestBeforeAttempt) {
    return workflow.latestBeforeAttempt.photos
  }

  if (workflow.beforeDraft) {
    return workflow.beforeDraft.photos
  }

  return workflow.latestBeforeAttempt?.photos ?? []
}

export function arrangeRemoteStartWorkPhotos(
  workflow: PwaTaskWorkflow | null,
  requiredSlots: ReadonlyArray<PhotoEvidenceRequiredSlot<StartWorkRequiredSlotId>> = DEFAULT_WORKFLOW_PRESENTATION_COPY.requiredSlots,
): RemoteStartWorkLayout {
  return arrangePhotoEvidenceRemotePhotos(
    getActiveBeforePhotos(workflow),
    requiredSlots,
    inferStartWorkSlotIdFromClientMediaId,
  )
}

export function findRemoteStartWorkPhotoSeed(
  layout: RemoteStartWorkLayout,
  target:
    | { targetType: 'slot'; targetId: StartWorkRequiredSlotId }
    | { targetType: 'extra'; targetId: string }
    | { targetType: 'slot' | 'extra'; targetId: string },
): StartWorkRemotePhotoSeed | null {
  return findPhotoEvidenceRemoteSeed(layout, target)
}

function buildRequiredSlots(
  layout: RemoteStartWorkLayout,
  localSnapshot: StartWorkSessionSnapshotV2,
  copy: WorkflowPresentationCopy,
): StartWorkRequiredSlotVm[] {
  return buildPhotoEvidenceRequiredSlots(layout, localSnapshot, copy.requiredSlots)
}

function countRequiredCompleted(requiredSlots: StartWorkRequiredSlotVm[]): number {
  return countPhotoEvidenceRequiredCompleted(requiredSlots)
}

function findHighlightedRequiredSlot(requiredSlots: StartWorkRequiredSlotVm[]): StartWorkRequiredSlotVm | null {
  return requiredSlots.find((slot) => !slot.photo) ?? null
}

function applyRequiredSlotStatuses(
  requiredSlots: StartWorkRequiredSlotVm[],
  currentSlotId: StartWorkRequiredSlotId | null,
): StartWorkRequiredSlotVm[] {
  return requiredSlots.map((slot) => ({
    ...slot,
    status: currentSlotId === slot.slotId ? 'current' : (slot.photo ? 'done' : 'pending'),
  }))
}

function resolveStartWorkGuardState(options: WorkflowPresentationOptions): StartWorkGuardState {
  if (options.isWorkflowLoading) {
    return 'loading'
  }

  if (options.hasWorkflowLoadError) {
    return 'error'
  }

  return 'ready'
}

function hasQueuedEntryWork(localSnapshot: StartWorkSessionSnapshotV2): boolean {
  return hasQueuedPhotoEvidenceEntryWork(localSnapshot)
}

function hasEntryErrors(localSnapshot: StartWorkSessionSnapshotV2): boolean {
  return hasPhotoEvidenceEntryErrors(localSnapshot)
}

function buildPrimaryStartWorkHref(orderId: string, requiredSlots: StartWorkRequiredSlotVm[]): string {
  const firstMissingSlot = (requiredSlots.find((slot) => !slot.photo)?.slotId ?? 'worksite') as StartWorkRequiredSlotId
  return buildStartWorkSlotPath(orderId, firstMissingSlot)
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
  if (
    localSnapshot.entries.length === 0
    && !localSnapshot.startIntent
    && !localSnapshot.submitIntent
    && !hasDisplayedPhotos
  ) {
    return {
      label: null,
      tone: null,
    }
  }

  if (localSnapshot.startIntent?.status === 'error' || localSnapshot.submitIntent?.status === 'error' || hasEntryErrors(localSnapshot)) {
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

  if (localSnapshot.startIntent) {
    return {
      label: localSnapshot.startIntent.status === 'syncing'
        ? copy.startSyncingLabel
        : copy.startQueuedLabel,
      tone: localSnapshot.startIntent.status === 'syncing' ? 'syncing' : 'queued',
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

function isDuringStepActive(workflow: PwaTaskWorkflow | null): boolean {
  const currentStep = workflow?.workflowProgress.currentStep
  if (currentStep === 'during') {
    return true
  }

  return workflow?.workflowProgress.steps.some((step) => (
    step.stepId === 'during' && (step.status === 'in_progress' || step.status === 'submitted')
  )) ?? false
}

function isAfterStepActive(workflow: PwaTaskWorkflow | null): boolean {
  const currentStep = workflow?.workflowProgress.currentStep
  if (currentStep === 'after') {
    return true
  }

  return workflow?.workflowProgress.steps.some((step) => (
    step.stepId === 'after' && (step.status === 'in_progress' || step.status === 'submitted' || step.status === 'confirmed')
  )) ?? false
}

function mapWorkflowStepStatus(
  step: PwaTaskWorkflow['workflowProgress']['steps'][number] | null,
  currentStep: PwaTaskWorkflow['workflowProgress']['currentStep'] | null,
): TaskWorkflowCardStep['status'] {
  if (!step) {
    return 'locked'
  }

  if (step.status === 'done' || step.status === 'confirmed') {
    return 'done'
  }

  if (step.status === 'submitted') {
    return 'waiting'
  }

  if (step.status === 'in_progress' || step.stepId === currentStep) {
    return 'current'
  }

  return 'locked'
}

function buildSteps(
  workflow: PwaTaskWorkflow | null,
  startWorkState: StartWorkWorkflowVm['state'],
  copy: WorkflowPresentationCopy,
): TaskWorkflowCardStep[] {
  const progress = workflow?.workflowProgress
  if (!progress) {
    return [
      { id: 'k1', label: copy.stepLabels.k1, status: startWorkState === 'waiting' ? 'waiting' : 'current' },
      { id: 'k2', label: copy.stepLabels.k2, status: 'locked' },
      { id: 'k3', label: copy.stepLabels.k3, status: 'locked' },
    ]
  }

  const beforeStep = progress.steps.find((step) => step.stepId === 'before') ?? null
  const duringStep = progress.steps.find((step) => step.stepId === 'during') ?? null
  const afterStep = progress.steps.find((step) => step.stepId === 'after') ?? null

  return [
    { id: 'k1', label: copy.stepLabels.k1, status: mapWorkflowStepStatus(beforeStep, progress.currentStep) },
    { id: 'k2', label: copy.stepLabels.k2, status: mapWorkflowStepStatus(duringStep, progress.currentStep) },
    { id: 'k3', label: copy.stepLabels.k3, status: mapWorkflowStepStatus(afterStep, progress.currentStep) },
  ]
}

export function buildStartWorkWorkflowVm(
  _orderId: string,
  workflow: PwaTaskWorkflow | null,
  options: WorkflowPresentationOptions = {},
): StartWorkWorkflowVm {
  const copy = resolveWorkflowPresentationCopy(options)
  const localSnapshot = options.localSnapshot ?? createEmptyStartWorkSessionSnapshotV2()
  const isOnline = options.isOnline ?? true
  const guardState = resolveStartWorkGuardState(options)
  const remoteLayout = arrangeRemoteStartWorkPhotos(workflow, copy.requiredSlots)
  const baseRequiredSlots = buildRequiredSlots(remoteLayout, localSnapshot, copy)
  const extras = buildPhotoEvidenceExtraPhotos(remoteLayout, localSnapshot, {
    formatExtraLabel: copy.formatExtraPhotoLabel,
  })
  const highlightedSlot = findHighlightedRequiredSlot(baseRequiredSlots)
  const highlightedStartSlotId = (highlightedSlot?.slotId ?? null) as StartWorkRequiredSlotId | null
  const requiredSlots = applyRequiredSlotStatuses(baseRequiredSlots, highlightedStartSlotId)
  const requiredCompleted = countRequiredCompleted(baseRequiredSlots)
  const hasDisplayedPhotos = requiredCompleted > 0 || extras.length > 0
  const syncSummary = guardState === 'ready'
    ? buildSyncSummary(localSnapshot, isOnline, hasDisplayedPhotos, copy)
    : { label: null, tone: null }
  const submitFailed = localSnapshot.submitIntent?.status === 'error'
  const photoSyncFailed = hasEntryErrors(localSnapshot) || localSnapshot.startIntent?.status === 'error'
  const lastDecisionNote = workflow?.latestBeforeAttempt?.status === 'rejected'
    ? workflow.latestBeforeAttempt.decisionNote
    : null
  const beforePending = workflow?.beforeApproval.state === 'pending'
  const beforeApproved = workflow?.beforeApproval.state === 'approved'
  const beforeRejected = workflow?.beforeApproval.state === 'rejected'
  const hasSubmitIntent = !!localSnapshot.submitIntent && !submitFailed
  const nextRequiredSlotId = highlightedStartSlotId
  const nextRequiredSlotLabel = highlightedSlot?.label ?? null
  const nextRequiredSlotHelper = highlightedSlot?.helper ?? null
  const canEdit = !localSnapshot.submitIntent || submitFailed
  const canSubmit = requiredCompleted >= 3 && !localSnapshot.submitIntent && !photoSyncFailed

  const primaryAction: StartWorkWorkflowVm['primaryAction'] = beforePending || beforeApproved || !canEdit
    ? {
        kind: 'none',
        label: '',
        slotId: null,
        enabled: false,
      }
    : (nextRequiredSlotId
        ? {
            kind: 'open-next-required',
            label: `${requiredCompleted === 0 ? copy.actions.takePhoto : copy.actions.next}: ${nextRequiredSlotLabel}`,
            slotId: nextRequiredSlotId,
            enabled: true,
          }
        : {
            kind: 'submit',
            label: copy.actions.submit,
            slotId: null,
            enabled: canSubmit,
          })

  if (guardState !== 'ready') {
    return {
      state: 'draft',
      guardState,
      requiredCompleted,
      requiredTotal: 3,
      canSubmit: false,
      canEdit: false,
      submitLabel: copy.actions.submit,
      submitRetryLabel: null,
      photoSyncRetryLabel: null,
      submitErrorMessage: null,
      syncSummaryLabel: null,
      syncSummaryTone: null,
      submitPending: false,
      requiredSlots,
      extras,
      lastDecisionNote: null,
      nextRequiredSlotId,
      nextRequiredSlotLabel,
      nextRequiredSlotHelper,
      primaryAction: {
        kind: 'none',
        label: '',
        slotId: null,
        enabled: false,
      },
      extraCount: extras.length,
    }
  }

  if (beforePending || beforeApproved) {
    return {
      state: beforeApproved ? 'approved' : 'waiting',
      guardState,
      requiredCompleted,
      requiredTotal: 3,
      canSubmit: false,
      canEdit: false,
      submitLabel: beforeApproved ? copy.actions.approvedStart : copy.waitingLabel,
      submitRetryLabel: null,
      photoSyncRetryLabel: null,
      submitErrorMessage: null,
      syncSummaryLabel: null,
      syncSummaryTone: null,
      submitPending: false,
      requiredSlots,
      extras,
      lastDecisionNote,
      nextRequiredSlotId: null,
      nextRequiredSlotLabel: null,
      nextRequiredSlotHelper: null,
      primaryAction: {
        kind: 'none',
        label: '',
        slotId: null,
        enabled: false,
      },
      extraCount: extras.length,
    }
  }

  return {
    state: hasSubmitIntent ? 'waiting' : (beforeRejected ? 'correction' : 'draft'),
    guardState,
    requiredCompleted,
    requiredTotal: 3,
    canSubmit,
    canEdit,
    submitLabel: localSnapshot.submitIntent && !submitFailed ? copy.actions.preparingSubmit : copy.actions.submit,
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
    nextRequiredSlotId,
    nextRequiredSlotLabel,
    nextRequiredSlotHelper,
    primaryAction,
    extraCount: extras.length,
  }
}

export function createTaskWorkflowPresentation(
  orderId: string,
  workflow: PwaTaskWorkflow | null,
  options: WorkflowPresentationOptions = {},
): TaskWorkflowPresentation {
  const copy = resolveWorkflowPresentationCopy(options)
  const startWork = buildStartWorkWorkflowVm(orderId, workflow, options)
  const afterWork = buildAfterWorkWorkflowVm(orderId, workflow, options)
  const startWorkHref = buildStartWorkOverviewPath(orderId)
  const ctaHref = startWork.state === 'correction'
    ? startWorkHref
    : buildPrimaryStartWorkHref(orderId, startWork.requiredSlots)
  const duringHref = buildDuringWorkflowOverviewPath(orderId)
  const afterHref = buildAfterWorkOverviewPath(orderId)

  if (afterWork.state === 'completed') {
    return {
      loading: false,
      statusLabel: copy.completedLabel,
      statusTone: 'done',
      helperText: copy.completedHelper,
      decisionNote: null,
      syncStatusLabel: null,
      syncStatusTone: null,
      retrySubmitLabel: null,
      ctaLabel: copy.completedCtaLabel,
      ctaDisabled: false,
      stepHref: '/tasks',
      ctaHref: '/tasks',
      waiting: false,
      progressLabel: copy.formatRequiredProgress(afterWork.requiredCompleted, 2),
      activePhotos: [],
      steps: buildSteps(workflow, startWork.state, copy),
    }
  }

  if (isDuringStepActive(workflow)) {
    return {
      loading: false,
      statusLabel: copy.activeWorkStatusLabel,
      statusTone: 'ready',
      helperText: copy.helpers.during,
      decisionNote: null,
      syncStatusLabel: null,
      syncStatusTone: null,
      retrySubmitLabel: null,
      ctaLabel: copy.actions.continue,
      ctaDisabled: false,
      stepHref: duringHref,
      ctaHref: duringHref,
      waiting: false,
      progressLabel: copy.stepTwoOfThreeLabel,
      activePhotos: [],
      steps: buildSteps(workflow, startWork.state, copy),
    }
  }

  if (isAfterStepActive(workflow)) {
    const afterPhotos = [...afterWork.requiredSlots.flatMap((slot) => (slot.photo ? [slot.photo] : [])), ...afterWork.extras].map((photo) => ({
      mediaId: photo.mediaId,
      alt: photo.alt,
      previewUrl: photo.previewUrl,
      contentType: photo.contentType,
    }))

    if (afterWork.state === 'waiting') {
      return {
        loading: false,
        statusLabel: copy.waitingLabel,
        statusTone: 'waiting',
        helperText: copy.helpers.waitingAfter,
        decisionNote: afterWork.lastDecisionNote,
        syncStatusLabel: null,
        syncStatusTone: null,
        retrySubmitLabel: null,
        ctaLabel: copy.waitingLabel,
        ctaDisabled: true,
        stepHref: afterHref,
        ctaHref: afterHref,
        waiting: true,
        progressLabel: copy.formatRequiredProgress(afterWork.requiredCompleted, 2),
        activePhotos: afterPhotos,
        steps: buildSteps(workflow, startWork.state, copy),
      }
    }

    if (afterWork.state === 'approved') {
      return {
        loading: false,
        statusLabel: copy.activeWorkStatusLabel,
        statusTone: 'ready',
        helperText: copy.helpers.approvedAfter,
        decisionNote: afterWork.lastDecisionNote,
        syncStatusLabel: null,
        syncStatusTone: null,
        retrySubmitLabel: null,
        ctaLabel: copy.actions.finalizeAfter,
        ctaDisabled: false,
        stepHref: afterHref,
        ctaHref: buildAfterWorkFinalizePath(orderId),
        waiting: false,
        progressLabel: copy.formatRequiredProgress(afterWork.requiredCompleted, 2),
        activePhotos: afterPhotos,
        steps: buildSteps(workflow, startWork.state, copy),
      }
    }

    return {
      loading: false,
      statusLabel: copy.activeWorkStatusLabel,
      statusTone: afterWork.state === 'correction' ? 'warning' : 'ready',
      helperText: afterWork.state === 'correction'
        ? copy.helpers.correctionAfter
        : copy.helpers.draftAfter,
      decisionNote: afterWork.lastDecisionNote,
      syncStatusLabel: afterWork.syncSummaryLabel,
      syncStatusTone: afterWork.syncSummaryTone,
      retrySubmitLabel: afterWork.submitRetryLabel,
      ctaLabel: afterWork.state === 'correction'
        ? copy.actions.correct
        : (afterWork.requiredCompleted > 0 ? copy.actions.continue : copy.actions.start),
      ctaDisabled: false,
      stepHref: afterHref,
      ctaHref: afterHref,
      waiting: false,
      progressLabel: copy.formatRequiredProgress(afterWork.requiredCompleted, 2),
      activePhotos: afterPhotos,
      steps: buildSteps(workflow, startWork.state, copy),
    }
  }

  if (startWork.state === 'approved') {
    return {
      loading: false,
      statusLabel: copy.activeWorkStatusLabel,
      statusTone: 'ready',
      helperText: copy.helpers.approvedStart,
      decisionNote: startWork.lastDecisionNote,
      syncStatusLabel: null,
      syncStatusTone: null,
      retrySubmitLabel: null,
      ctaLabel: copy.actions.continue,
      ctaDisabled: false,
      stepHref: duringHref,
      ctaHref: duringHref,
      waiting: false,
      progressLabel: copy.formatRequiredProgress(startWork.requiredCompleted, 3),
      activePhotos: [],
      steps: buildSteps(workflow, startWork.state, copy),
    }
  }

  if (startWork.state === 'waiting') {
    return {
      loading: false,
      statusLabel: copy.waitingLabel,
      statusTone: 'waiting',
      helperText: copy.waitingHelper,
      decisionNote: startWork.lastDecisionNote,
      syncStatusLabel: null,
      syncStatusTone: null,
      retrySubmitLabel: null,
      ctaLabel: copy.waitingLabel,
      ctaDisabled: true,
      stepHref: startWorkHref,
      ctaHref: startWorkHref,
      waiting: true,
      progressLabel: copy.formatRequiredProgress(startWork.requiredCompleted, 3),
      activePhotos: [...startWork.requiredSlots.flatMap((slot) => (slot.photo ? [slot.photo] : [])), ...startWork.extras].map((photo) => ({
        mediaId: photo.mediaId,
        alt: photo.alt,
        previewUrl: photo.previewUrl,
        contentType: photo.contentType,
      })),
      steps: buildSteps(workflow, startWork.state, copy),
    }
  }

  return {
    loading: false,
    statusLabel: copy.activeWorkStatusLabel,
    statusTone: startWork.state === 'correction' ? 'warning' : 'ready',
    helperText: startWork.state === 'correction'
      ? copy.helpers.correctionStart
      : copy.helpers.draftStart,
    decisionNote: startWork.lastDecisionNote,
    syncStatusLabel: startWork.syncSummaryLabel,
    syncStatusTone: startWork.syncSummaryTone,
    retrySubmitLabel: startWork.submitRetryLabel,
    ctaLabel: startWork.state === 'correction'
      ? copy.actions.correct
      : (startWork.requiredCompleted > 0 ? copy.actions.continue : copy.actions.start),
    ctaDisabled: false,
    stepHref: startWorkHref,
    ctaHref,
    waiting: false,
    progressLabel: copy.formatRequiredProgress(startWork.requiredCompleted, 3),
    activePhotos: [...startWork.requiredSlots.flatMap((slot) => (slot.photo ? [slot.photo] : [])), ...startWork.extras].map((photo) => ({
      mediaId: photo.mediaId,
      alt: photo.alt,
      previewUrl: photo.previewUrl,
      contentType: photo.contentType,
    })),
    steps: buildSteps(workflow, startWork.state, copy),
  }
}
