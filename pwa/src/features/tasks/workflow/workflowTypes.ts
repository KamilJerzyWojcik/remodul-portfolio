export type PwaTaskWorkflowStepId = 'before' | 'during' | 'after'

export type PwaTaskWorkflowPhotoTag = {
  kind: string
  value: string
}

export type PwaTaskWorkflowPhoto = {
  mediaId: string
  clientMediaId: string | null
  tagKind: string | null
  tagValue: string | null
  additionalTags: PwaTaskWorkflowPhotoTag[]
  previewUrl: string | null
  contentType: string | null
  completedAt: string
}

export type PwaTaskWorkflowBeforeDraft = {
  attemptNumber?: number | null
  status: 'initial_draft' | 'rejected_resubmission'
  baseAttemptNumber: number | null
  photos: PwaTaskWorkflowPhoto[]
}

export type PwaTaskWorkflowBeforeAttempt = {
  attemptNumber: number
  status: 'pending' | 'approved' | 'rejected'
  submittedAt: string
  decidedAt: string | null
  decidedByRole: string | null
  decisionNote: string | null
  photos: PwaTaskWorkflowPhoto[]
}

export type PwaTaskWorkflowBeforeApproval = {
  state: 'not_requested' | 'pending' | 'approved' | 'rejected'
  submittedAt: string | null
  approvedByRole: string | null
  approvedAt: string | null
}

export type PwaTaskWorkflowAfterPartnerConfirmation = {
  status: 'not_sent' | 'pending' | 'confirmed' | 'rejected'
  sentAt: string | null
  confirmedAt: string | null
  decisionNote: string | null
  approvedByRole: string | null
}

export type PwaTaskWorkflowAfterDraft = {
  attemptNumber?: number | null
  status: 'initial_draft' | 'rejected_resubmission'
  baseAttemptNumber: number | null
  photos: PwaTaskWorkflowPhoto[]
}

export type PwaTaskWorkflowAfterAttempt = {
  attemptNumber: number
  status: 'pending' | 'approved' | 'rejected'
  submittedAt: string
  decidedAt: string | null
  decidedByRole: string | null
  decisionNote: string | null
  photos: PwaTaskWorkflowPhoto[]
}

export type PwaTaskWorkflowProgressStep = {
  stepId: PwaTaskWorkflowStepId
  status: string
  canOpen: boolean
  availableActions: string[]
}

export type PwaTaskWorkflowProgress = {
  version: number
  currentStep: PwaTaskWorkflowStepId | 'done'
  steps: PwaTaskWorkflowProgressStep[]
  availableActions: string[]
}

export type PwaTaskWorkflow = {
  orderId: string
  foremanWorkflowStatus: string
  nextAction?: string | null
  foremanCompletionState?: string | null
  stepStatuses: {
    before: string
    during: string
    after: string
  }
  workflowProgress: PwaTaskWorkflowProgress
  beforeApproval: PwaTaskWorkflowBeforeApproval
  latestBeforeAttempt: PwaTaskWorkflowBeforeAttempt | null
  beforeDraft: PwaTaskWorkflowBeforeDraft | null
  afterPartnerConfirmation?: PwaTaskWorkflowAfterPartnerConfirmation | null
  latestAfterAttempt?: PwaTaskWorkflowAfterAttempt | null
  afterAttempts?: PwaTaskWorkflowAfterAttempt[]
  afterDraft?: PwaTaskWorkflowAfterDraft | null
  afterPhotos?: PwaTaskWorkflowPhoto[]
  duringObjects?: PwaTaskWorkflowDuringObject[]
  croGas?: PwaTaskWorkflowCroGas | null
  additionalNotes?: PwaTaskWorkflowAdditionalNote[]
}

export type PwaTaskWorkflowAdditionalNote = {
  noteId: string
  body: string
  createdAt: string
  addedByRole: string
  mutationId: string | null
}

export type PwaTaskWorkflowDuringShot = {
  status: 'missing' | 'done'
  mediaId: string | null
  clientMediaId: string | null
  previewUrl: string | null
  storedPath: string | null
  contentType?: string | null
  completedAt: string | null
}

export type PwaTaskWorkflowDuringExtraPhoto = {
  mediaId: string
  clientMediaId: string | null
  previewUrl: string | null
  storedPath: string | null
  contentType?: string | null
  completedAt: string
}

export type PwaTaskWorkflowDuringObject = {
  objectId: string
  name: string
  isClientWarehouse?: boolean
  isMissingOnStore?: boolean
  completionMode?: 'photos' | 'cancelled_with_reason'
  cancellationReason?: string | null
  cancelledAt?: string | null
  cancelledByRole?: string | null
  createdByRole?: string | null
  tag?: string | null
  statusLabel?: string | null
  createdAt?: string | null
  shots: {
    front: PwaTaskWorkflowDuringShot
    left: PwaTaskWorkflowDuringShot
    right: PwaTaskWorkflowDuringShot
    back: PwaTaskWorkflowDuringShot
  }
  extraPhotos?: PwaTaskWorkflowDuringExtraPhoto[]
}

export type PwaTaskWorkflowCroGasPhoto = {
  mediaId: string
  clientMediaId: string | null
  previewUrl: string | null
  storedPath: string | null
  contentType: string | null
  completedAt: string
}

export type PwaTaskWorkflowCroGas = {
  required: boolean
  status: 'not_required' | 'pending_measurement' | 'measured' | 'deferred_to_coordinator' | 'confirmed_by_coordinator'
  quantityKg: string | null
  isBlockingDuringCompletion: boolean
  blockingReason: string | null
  authority?: 'foreman' | 'coordinator'
  photos: {
    nameplate: PwaTaskWorkflowCroGasPhoto | null
    scaleWithCylinder: PwaTaskWorkflowCroGasPhoto | null
  }
}

export type StartWorkRequiredSlotId = 'worksite' | 'main-element' | 'surroundings'
export type AfterWorkRequiredSlotId = 'room-after-demolition' | 'work-area-after'
export type PhotoStepRequiredSlotId = StartWorkRequiredSlotId | AfterWorkRequiredSlotId
export type StartWorkSlotId = PhotoStepRequiredSlotId | 'extra'
export type StartWorkPhotoTag = PwaTaskWorkflowPhotoTag

export type StartWorkPhotoTags = {
  mainTag: StartWorkPhotoTag | null
  additionalTags: StartWorkPhotoTag[]
}

export type StartWorkIntentState = {
  status: 'queued' | 'syncing' | 'error'
  mutationId: string
  lastError: string | null
  workflowAttemptNumberAtQueue?: number | null
}

export type StartWorkPhotoEntry = {
  entryId: string
  kind: 'required' | 'extra'
  slotId: StartWorkSlotId
  clientMediaId: string
  remoteMediaId: string | null
  replaceTargetMediaId: string | null
  blobKey: string | null
  tags: StartWorkPhotoTags
  syncAction: 'create' | 'replace' | 'retag' | null
  syncState: 'local_ready' | 'syncing' | 'synced' | 'error'
  entryRevision: number
  lastError: string | null
}

export type StartWorkEditorState = {
  targetType: 'slot' | 'extra'
  targetId: string
  phase: 'capture' | 'review'
}

export type StartWorkEditorTarget =
  | { targetType: 'slot'; targetId: PhotoStepRequiredSlotId }
  | { targetType: 'extra'; targetId: string }

export type StartWorkEditorDraftSaveCommand = {
  target: StartWorkEditorTarget
  file: File | null
  tags: StartWorkPhotoTags
}

export type StartWorkEditorDraftCommitFile = {
  blobKey: string
  clientMediaId: string
}

export type StartWorkEditorDraftCommitCommand = {
  target: StartWorkEditorTarget
  file: StartWorkEditorDraftCommitFile | null
  tags: StartWorkPhotoTags
  remoteSeed: StartWorkRemotePhotoSeed | null
  workflowStarted: boolean
}

export type StartWorkEditorDraftCommitResult = {
  session: StartWorkSessionSnapshotV2
  replacedBlobKey: string | null
  didCommit: boolean
}

export type PendingMutationKind =
  | 'upsert-object-identity'
  | 'cancel-object'
  | 'restore-object'
  | 'delete-object'
  | 'cro-snapshot'
  | 'cro-delegate'
  | 'cro-clear'
  | 'complete-step'
  | 'add-note'

export type PendingMutationSyncState = 'queued' | 'syncing' | 'synced' | 'error'

export type PendingMutation = {
  mutationId: string
  kind: PendingMutationKind
  payload: unknown
  dependsOn: string[]
  syncState: PendingMutationSyncState
  lastError: string | null
  mutationRevision: number
}

export type StartWorkSessionSnapshotV2 = {
  version: 2
  startIntent: StartWorkIntentState | null
  submitIntent: StartWorkIntentState | null
  entries: StartWorkPhotoEntry[]
  editor: StartWorkEditorState | null
  sessionVersion: number
  pendingMutations?: PendingMutation[]
}

export type StartWorkPhotoSyncState = StartWorkPhotoEntry['syncState']

export type StartWorkPhotoVm = {
  entryId: string
  mediaId: string
  clientMediaId: string | null
  slotId: StartWorkSlotId
  replaceTargetMediaId: string | null
  blobKey: string | null
  previewUrl: string | null
  contentType: string | null
  alt: string
  mainTag: StartWorkPhotoTag | null
  additionalTags: StartWorkPhotoTag[]
  syncState: StartWorkPhotoSyncState
  syncError: string | null
}

export type StartWorkRequiredSlotVm = {
  slotId: PhotoStepRequiredSlotId
  label: string
  helper: string
  status: 'done' | 'current' | 'pending'
  photo: StartWorkPhotoVm | null
}

export type StartWorkGuardState = 'loading' | 'ready' | 'error'

export type TaskWorkflowCardStep = {
  id: 'k1' | 'k2' | 'k3'
  label: string
  status: 'current' | 'done' | 'locked' | 'waiting'
}

export type TaskWorkflowPresentation = {
  loading: boolean
  statusLabel: string
  statusTone: 'ready' | 'warning' | 'waiting' | 'done'
  helperText: string
  decisionNote: string | null
  syncStatusLabel: string | null
  syncStatusTone: 'local' | 'syncing' | 'synced' | 'error' | 'queued' | null
  retrySubmitLabel: string | null
  ctaLabel: string
  ctaDisabled: boolean
  stepHref: string
  ctaHref: string
  waiting: boolean
  progressLabel: string
  activePhotos: Array<{ mediaId: string; alt: string; previewUrl: string | null; contentType: string | null }>
  steps: TaskWorkflowCardStep[]
}

export type StartWorkWorkflowVm = {
  state: 'draft' | 'waiting' | 'correction' | 'approved' | 'completed'
  guardState: StartWorkGuardState
  requiredCompleted: number
  requiredTotal: number
  canSubmit: boolean
  canEdit: boolean
  submitLabel: string
  submitRetryLabel: string | null
  photoSyncRetryLabel: string | null
  submitErrorMessage: string | null
  syncSummaryLabel: string | null
  syncSummaryTone: 'local' | 'syncing' | 'synced' | 'error' | 'queued' | null
  submitPending: boolean
  requiredSlots: StartWorkRequiredSlotVm[]
  extras: StartWorkPhotoVm[]
  lastDecisionNote: string | null
  nextRequiredSlotId: PhotoStepRequiredSlotId | null
  nextRequiredSlotLabel: string | null
  nextRequiredSlotHelper: string | null
  primaryAction: {
    kind: 'open-next-required' | 'submit' | 'finalize' | 'none'
    label: string
    slotId: PhotoStepRequiredSlotId | null
    enabled: boolean
  }
  extraCount: number
}

export type StartWorkRemotePhotoSeed = {
  entryId: string
  kind: 'required' | 'extra'
  slotId: StartWorkSlotId
  mediaId: string
  clientMediaId: string | null
  contentType: string | null
  previewUrl: string | null
  tags: StartWorkPhotoTags
}
