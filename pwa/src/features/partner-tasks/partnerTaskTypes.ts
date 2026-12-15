export type PartnerTaskListStatus = 'active' | 'completed' | string

export type PartnerTaskListItem = {
  orderId: string
  orderNumber: string
  address: string
  listStatus: PartnerTaskListStatus
  completedAt: string | null
}

export type PartnerTaskBuckets = {
  active: PartnerTaskListItem[]
  completed: PartnerTaskListItem[]
}

export type PartnerReviewFlow = 'before' | 'after'

export type PartnerReviewDecision = {
  decision: 'approved' | 'rejected'
  note?: string
  mutationId?: string
}

export type PartnerConfirmationStatus = 'not_sent' | 'pending' | 'confirmed' | 'rejected' | string

export type PartnerConfirmation = {
  status: PartnerConfirmationStatus
  sentAt: string | null
  confirmedAt: string | null
  approvedByRole: string | null
  note: string | null
}

export type PartnerForemanContact = {
  fullName: string | null
  phone: string | null
  contactPrompt?: string | null
}

export type PartnerTaskPhotoTag = {
  kind: string
  value: string
}

export type PartnerTaskPhoto = {
  mediaId: string
  previewUrl: string | null
  completedAt: string | null
  primaryTag?: string | null
  additionalTags?: PartnerTaskPhotoTag[]
}

export type PartnerTaskAttemptStatus = 'pending' | 'approved' | 'rejected' | string

export type PartnerTaskAttempt = {
  attemptNumber: number
  status: PartnerTaskAttemptStatus
  submittedAt: string | null
  decidedAt: string | null
  decidedByRole: string | null
  decisionNote: string | null
  photos: PartnerTaskPhoto[]
}

export type PartnerTaskDocument = {
  isAvailable?: boolean
  fileName?: string | null
  downloadUrl?: string | null
  fingerprint?: string | null
  status?: string | null
  generatedAt?: string | null
  approvalStatus?: 'missing' | 'pending_approval' | 'approved' | 'stale' | string | null
} | null

export type PartnerModernizationProtocolState =
  | 'not-generated'
  | 'awaiting-signature'
  | 'signed-pending-review'
  | 'revision-requested'
  | 'approved'

export type PartnerModernizationProtocol = {
  state: PartnerModernizationProtocolState
  canUploadSigned: boolean
  canDownloadGenerated: boolean
  generatedAtUtc: string | null
  signedFileName: string | null
  signedPackageKind?: 'pdf' | 'photos' | string | null
  signedFilesCount?: number
  signedSubmittedAtUtc: string | null
  approvedAtUtc: string | null
  lastUpdatedAtUtc: string | null
  coordinatorComment: string | null
  revisionRequestedAtUtc: string | null
}

export type PartnerTaskDetails = {
  orderId: string
  orderNumber: string
  executionDate: string | null
  location: string | null
  businessStatus: string
  foremanWorkflowStatus: string
  foremanContact: PartnerForemanContact | null
  beforePartnerConfirmation: PartnerConfirmation
  afterPartnerConfirmation: PartnerConfirmation
  workDocumentation: PartnerTaskDocument
  // Slice 6 — backend always emits this since 2026-05-25.
  modernizationProtocol?: PartnerModernizationProtocol
  beforePhotos: PartnerTaskPhoto[]
  afterPhotos: PartnerTaskPhoto[]
  beforeAttempts: PartnerTaskAttempt[]
  afterAttempts: PartnerTaskAttempt[]
  availableActions: string[]
}
