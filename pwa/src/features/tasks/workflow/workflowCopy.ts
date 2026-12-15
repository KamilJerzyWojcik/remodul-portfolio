import type { CatalogTranslator } from '../../../i18n/I18nProvider'
import type {
  AfterWorkRequiredSlotId,
  StartWorkRequiredSlotId,
} from './workflowTypes'
import type { PhotoEvidenceRequiredSlot } from './photoEvidence/photoEvidenceModel'

type WorkflowCopyTranslator = Pick<CatalogTranslator, 't' | 'tx'>
type WorkflowLabelTranslator = Pick<CatalogTranslator, 't'>

export type WorkflowPresentationCopy = {
  activeWorkStatusLabel: string
  loadingStatusLabel: string
  loadingHelper: string
  loadingCtaLabel: string
  waitingLabel: string
  waitingHelper: string
  startQueuedLabel: string
  startSyncingLabel: string
  submitErrorLabel: string
  submitReadyOnlineLabel: string
  submitReadyOfflineLabel: string
  photosSendingLabel: string
  photosSavedOnlineLabel: string
  photosSavedOfflineLabel: string
  packageSubmitFailedMessage: string
  completedLabel: string
  completedHelper: string
  completedCtaLabel: string
  stepTwoOfThreeLabel: string
  requiredSlots: ReadonlyArray<PhotoEvidenceRequiredSlot<StartWorkRequiredSlotId>>
  afterRequiredSlots: ReadonlyArray<PhotoEvidenceRequiredSlot<AfterWorkRequiredSlotId>>
  stepLabels: {
    k1: string
    k2: string
    k3: string
  }
  actions: {
    approvedStart: string
    continue: string
    correct: string
    next: string
    preparingSubmit: string
    retry: string
    start: string
    submit: string
    submitAfter: string
    takePhoto: string
    finalizeAfter: string
  }
  helpers: {
    approvedStart: string
    correctionStart: string
    draftStart: string
    during: string
    correctionAfter: string
    draftAfter: string
    waitingAfter: string
    approvedAfter: string
  }
  formatRequiredProgress: (completed: number, total: number) => string
  formatExtraPhotoLabel: (index: number) => string
}

export type TaskWorkflowCardCopy = {
  eyebrow: string
  stepMeta: {
    current: string
    done: string
    locked: string
    waiting: string
  }
}

export function buildWorkflowPresentationCopy({ t, tx }: WorkflowCopyTranslator): WorkflowPresentationCopy {
  return {
    activeWorkStatusLabel: t('workflow.startWork.presentation.status.activeWork'),
    loadingStatusLabel: t('workflow.startWork.presentation.status.loading'),
    loadingHelper: t('workflow.startWork.presentation.helper.loading'),
    loadingCtaLabel: t('workflow.startWork.presentation.action.loading'),
    waitingLabel: t('workflow.startWork.presentation.waiting.label'),
    waitingHelper: t('workflow.startWork.presentation.waiting.helper'),
    startQueuedLabel: t('workflow.startWork.presentation.sync.startQueued'),
    startSyncingLabel: t('workflow.startWork.presentation.sync.startSyncing'),
    submitErrorLabel: t('workflow.startWork.presentation.sync.submitError'),
    submitReadyOnlineLabel: t('workflow.startWork.presentation.sync.submitReadyOnline'),
    submitReadyOfflineLabel: t('workflow.startWork.presentation.sync.submitReadyOffline'),
    photosSendingLabel: t('workflow.startWork.presentation.sync.photosSending'),
    photosSavedOnlineLabel: t('workflow.startWork.presentation.sync.photosSavedOnline'),
    photosSavedOfflineLabel: t('workflow.startWork.presentation.sync.photosSavedOffline'),
    packageSubmitFailedMessage: t('workflow.startWork.presentation.sync.packageFailed'),
    completedLabel: t('workflow.afterCompleted.presentation.statusLabel'),
    completedHelper: t('workflow.afterCompleted.presentation.helper'),
    completedCtaLabel: t('workflow.afterCompleted.presentation.cta'),
    stepTwoOfThreeLabel: t('workflow.startWork.presentation.progress.stepTwoOfThree'),
    requiredSlots: [
      {
        slotId: 'worksite',
        label: t('workflow.startWork.page.slots.worksite.label'),
        helper: t('workflow.startWork.page.slots.worksite.helper'),
      },
      {
        slotId: 'main-element',
        label: t('workflow.startWork.page.slots.mainElement.label'),
        helper: t('workflow.startWork.page.slots.mainElement.helper'),
      },
      {
        slotId: 'surroundings',
        label: t('workflow.startWork.page.slots.surroundings.label'),
        helper: t('workflow.startWork.page.slots.surroundings.helper'),
      },
    ],
    afterRequiredSlots: [
      {
        slotId: 'room-after-demolition',
        label: t('workflow.after.presentation.slots.roomAfterDemolition.label'),
        helper: t('workflow.after.presentation.slots.roomAfterDemolition.helper'),
      },
      {
        slotId: 'work-area-after',
        label: t('workflow.after.presentation.slots.workAreaAfter.label'),
        helper: t('workflow.after.presentation.slots.workAreaAfter.helper'),
      },
    ],
    stepLabels: {
      k1: t('workflow.startWork.presentation.steps.k1'),
      k2: t('workflow.startWork.presentation.steps.k2'),
      k3: t('workflow.startWork.presentation.steps.k3'),
    },
    actions: {
      approvedStart: t('workflow.startWork.presentation.action.approved'),
      continue: t('workflow.startWork.presentation.action.continue'),
      correct: t('workflow.startWork.presentation.action.correct'),
      next: t('workflow.startWork.presentation.action.next'),
      preparingSubmit: t('workflow.startWork.presentation.action.preparingSubmit'),
      retry: t('workflow.startWork.presentation.action.retry'),
      start: t('workflow.startWork.presentation.action.start'),
      submit: t('workflow.startWork.presentation.action.submit'),
      submitAfter: t('workflow.after.presentation.action.submit'),
      takePhoto: t('workflow.startWork.presentation.action.takePhoto'),
      finalizeAfter: t('workflow.after.presentation.approved.cta'),
    },
    helpers: {
      approvedStart: t('workflow.startWork.presentation.helper.approvedStart'),
      correctionStart: t('workflow.startWork.presentation.helper.correction'),
      draftStart: t('workflow.startWork.presentation.helper.draft'),
      during: t('workflow.startWork.presentation.helper.during'),
      correctionAfter: t('workflow.after.presentation.correction.helper'),
      draftAfter: t('workflow.after.presentation.draft.helper'),
      waitingAfter: t('workflow.after.presentation.waiting.helper'),
      approvedAfter: t('workflow.after.presentation.approved.helper'),
    },
    formatRequiredProgress: (completed, total) => tx('workflow.startWork.presentation.progress.photosReady', {
      completed,
      total,
    }),
    formatExtraPhotoLabel: (index) => tx('workflow.photoEvidence.extraLabel', { index }),
  }
}

export function buildTaskWorkflowCardCopy({ t }: WorkflowLabelTranslator): TaskWorkflowCardCopy {
  return {
    eyebrow: t('workflow.startWork.presentation.card.eyebrow'),
    stepMeta: {
      current: t('workflow.startWork.presentation.card.stepMeta.current'),
      done: t('workflow.startWork.presentation.card.stepMeta.done'),
      locked: t('workflow.startWork.presentation.card.stepMeta.locked'),
      waiting: t('workflow.startWork.presentation.card.stepMeta.waiting'),
    },
  }
}
