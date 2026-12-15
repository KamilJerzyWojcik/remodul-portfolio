import { ApiError, apiFetch, apiRequest } from '../../shared/api/apiClient'
import { downloadFile, downloadPdf } from '../../shared/api/fileDownload'

export type OrdersV2BusinessStatus =
  | 'Draft'
  | 'DoUzupelnienia'
  | 'Gotowe72h'
  | 'Kara72h'
  | 'WRealizacji'
  | 'WystawianieFaktury'
  | 'FakturaWystawiona'
  | 'Zamkniete'
  | 'Odwolane'

export type OrdersV2FormStage = 'Inicjalizacja' | 'ZbieranieInformacji' | 'WRealizacji' | 'WystawianieFaktury'

export type OrdersV2CoordinatorStage2State =
  | 'WaitingForSpecialistData'
  | 'AwaitingWarehouseObjects'
  | 'AwaitingEstimateAndCrew'
  | 'AwaitingSubcontractorCrew'
  | 'ReadyForExecution'

export type OrdersV2OperationalContact = {
  fullName?: string | null
  phone?: string | null
}

export type OrdersV2SpecialistAccount = {
  accountId: string
  displayName: string
  login: string
}

export type OrdersV2ListItem = {
  orderId: string
  orderNumber: string
  createdAt: string
  executionDate: string
  location?: string
  formStage: OrdersV2FormStage
  businessStatus: OrdersV2BusinessStatus
  createdBySpecialist?: OrdersV2SpecialistAccount | null
  requiresAction: boolean
  missingFieldsCount: number
  exceptionMode: boolean
  awaitingExceptionDecision: boolean
  specialistDataComplete: boolean
  coordinatorDataComplete: boolean
  coordinatorStage2State?: OrdersV2CoordinatorStage2State
  estimatedAmount: string
  modernizationProtocolApproved?: boolean
  subcontractorAssigned: boolean
  crewStatus?: 'Pending' | 'Completed' | null
  foremanWorkflowStatus?: string
  workDocumentationReadyForSealing?: boolean
  sealedWorkDocumentationCreated?: boolean
  partnerContact?: OrdersV2OperationalContact | null
  foremanContact?: OrdersV2OperationalContact | null
  warehousemanContact?: OrdersV2OperationalContact | null
  warehouseTransportRequired?: boolean
}

export type OrdersV2PlanningCompletenessStatus =
  | 'MissingDetails'
  | 'MissingEstimate'
  | 'ReadyToStartExecution'
  | 'AwaitingWorkDocumentationSeal'
  | 'AwaitingModernizationProtocol'
  | 'Complete'
  | 'Invoiced'

export type OrdersV2PlanningCalendarItem = {
  orderId: string
  orderNumber: string
  executionDate: string
  locationLabel: string
  specialistLabel: string
  partnerLabel: string
  businessStatus: OrdersV2BusinessStatus
  calendarCompletenessStatus: OrdersV2PlanningCompletenessStatus
  estimateProvided: boolean
  subcontractorAssigned: boolean
  crewReady: boolean
  modernizationProtocolApproved?: boolean
}

export type OrdersV2CoordinatorFlowStepId =
  | 'waitingForSpecialistData'
  | 'exceptionDecision'
  | 'warehouseObjects'
  | 'estimate'
  | 'crewAssignment'
  | 'executionHandoff'
  | 'workDocumentationReview'
  | 'invoice'
  | 'paymentClose'
  | 'completed'

export type OrdersV2CoordinatorTimelineStepStatus = 'complete' | 'active' | 'blocked' | 'pending'

export type OrdersV2CoordinatorTimelineStep = {
  stepId: OrdersV2CoordinatorFlowStepId
  status: OrdersV2CoordinatorTimelineStepStatus
  blockers: string[]
}

export type OrdersV2CoordinatorDecisionItem = {
  itemId: string
  stepId: OrdersV2CoordinatorFlowStepId
  eventType: string
  actorRole: string
  occurredAt: string
  payload: Record<string, unknown> | null
}

export type OrdersV2WarehouseRequestedObject = {
  name: string
  quantity: number
  transportToWarehouse?: boolean
}

export type OrdersV2WarehouseDeliveryObjectCatalogItem = {
  name: string
  defaultQuantity: number
}

export type OrdersV2CoordinatorSpecialistSnapshot = {
  dataComplete: boolean
  activityDescription?: string
  keysLocation: string
  oldTechnologyPdf: string
  newTechnologyPdf: string
  workGuidelines: string
  copperInstallationScope: string
  aggregatesLocation: string
  aggregatesLocationAttachmentStoredPath?: string
  aggregatesLocationAttachmentFileName?: string
  aggregatesLocationAttachmentContentType?: string
  crewWorkLimitations: string
  itemsToTake: string
  warehouseTransportRequired: boolean
  itemsToWarehouse: string
  warehousemanId: string | null
  warehousemanName: string
  warehouseRequestedObjects?: OrdersV2WarehouseRequestedObject[]
  additionalTechnicalAttachments?: OrdersV2TechnicalAdditionalAttachment[]
  additionalInformation: string
}

export type OrdersV2CoordinatorSnapshot = {
  coordinatorStage2State: OrdersV2CoordinatorStage2State
  dataComplete: boolean
  estimatedAmount: string
  croRequired: boolean
  croQuantityKg: string | null
  crewMode: 'own' | 'subcontractor'
  subcontractorAssigned: boolean
  subcontractorId: string | null
  subcontractorName: string | null
  foremanWorkerId: string | null
  foreman: string
  workerIds: string[]
  workers: string
  warehouseDeliveryObjects: Array<{
    objectId: string
    name: string
    tag: string
    status: string
    transportToWarehouse: boolean
    sequence: number
  }>
}

export type OrdersV2CoordinatorForemanEvidenceStatus =
  | 'not_started'
  | 'in_progress'
  | 'pending_review'
  | 'approved'
  | 'revision_requested'
  | 'blocked'

export type OrdersV2CoordinatorForemanDuringStatus =
  | 'not_started'
  | 'in_progress'
  | 'complete'
  | 'blocked'

export type OrdersV2CoordinatorForemanEvidenceSnapshot = {
  status: OrdersV2CoordinatorForemanEvidenceStatus
  photosCount: number
  submittedAt: string | null
  decidedAt: string | null
  decidedByRole: string | null
  decisionNote: string | null
}

export type OrdersV2CoordinatorForemanDuringSnapshot = {
  status: OrdersV2CoordinatorForemanDuringStatus
  objectsCount: number
  croStatus: string
  croQuantityKg: string | null
  croQuantityPresent?: boolean
  croNameplatePhotoPresent?: boolean
  croScaleWithCylinderPhotoPresent?: boolean
  completedAt: string | null
}

export type OrdersV2CoordinatorForemanWorkflowSnapshot = {
  before: OrdersV2CoordinatorForemanEvidenceSnapshot
  during: OrdersV2CoordinatorForemanDuringSnapshot
  after: OrdersV2CoordinatorForemanEvidenceSnapshot
  blockers: string[]
}

export type OrdersV2CoordinatorWarehousemanTaskStatus = 'open' | 'completed' | 'cancelled'

export type OrdersV2CoordinatorWarehousemanTaskSnapshot = {
  status: OrdersV2CoordinatorWarehousemanTaskStatus
  canCancel: boolean
  completedAt: string | null
  cancelledAt: string | null
  completedObjects: number
  totalObjects: number
}

export type OrdersV2ModernizationProtocolState =
  | 'not-generated'
  | 'awaiting-signature'
  | 'signed-pending-review'
  | 'revision-requested'
  | 'approved'

export type OrdersV2CoordinatorModernizationProtocolSnapshot = {
  state: OrdersV2ModernizationProtocolState
  generatedFileName: string | null
  generatedAtUtc: string | null
  signedFileName: string | null
  signedPackageKind: 'pdf' | 'photos' | null
  signedFilesCount: number
  signedSubmittedAtUtc: string | null
  approvedAtUtc: string | null
  lastUpdatedAtUtc: string | null
  coordinatorComment: string | null
  revisionRequestedAtUtc: string | null
}

export type OrdersV2CoordinatorExecutionSnapshot = {
  executionStartedAt: string | null
  executionDoneAt: string | null
  foremanWorkflowStatus: string
  workDocumentationReadyForSealing: boolean
  generatedWorkDocumentationPdf: Pick<OrdersV2GeneratedWorkDocumentationPdf, 'fileName' | 'generatedAtUtc' | 'isDraft' | 'isStale' | 'status'> | null
  workDocumentationApproval: Pick<OrdersV2WorkDocumentationApproval, 'state' | 'approvedAtUtc' | 'isValid'> | null
  sealedWorkDocumentationPdf: Pick<OrdersV2SealedWorkDocumentationPdf, 'fileName' | 'sealedAtUtc' | 'status'> | null
  warehousemanTask?: OrdersV2CoordinatorWarehousemanTaskSnapshot | null
  foremanWorkflow?: OrdersV2CoordinatorForemanWorkflowSnapshot | null
  modernizationProtocol?: OrdersV2CoordinatorModernizationProtocolSnapshot
}

export type OrdersV2CoordinatorInvoiceSnapshot = {
  invoiceIssued: boolean
  modernizationProtocolApproved: boolean
  canIssueInvoice: boolean
  paymentCompleted: boolean
}

export type OrdersV2CoordinatorTimeline = {
  orderId: string
  orderNumber: string
  businessStatus: OrdersV2BusinessStatus
  formStage: OrdersV2FormStage
  activeStepId: OrdersV2CoordinatorFlowStepId
  steps: OrdersV2CoordinatorTimelineStep[]
  decisionItems: OrdersV2CoordinatorDecisionItem[]
  specialistSnapshot: OrdersV2CoordinatorSpecialistSnapshot
  coordinatorSnapshot: OrdersV2CoordinatorSnapshot
  executionSnapshot: OrdersV2CoordinatorExecutionSnapshot
  invoiceSnapshot: OrdersV2CoordinatorInvoiceSnapshot
}

export type OrdersV2CoordinatorPlannerBadge =
  | 'MissingDetails'
  | 'MissingEstimate'
  | 'ReadyToStartExecution'
  | 'WorkDocumentations'
  | 'Invoices'
  | 'Completed'
  | 'Complete'

export type OrdersV2CoordinatorPlannerLaneKind = 'unassigned' | 'foreman'

export type OrdersV2CoordinatorPlannerItem = {
  orderId: string
  orderNumber: string
  executionDate: string
  locationLabel: string
  timeWindowLabel: string | null
  plannerBadge: OrdersV2CoordinatorPlannerBadge
  plannerHint: string
  isToday: boolean
  laneKind: OrdersV2CoordinatorPlannerLaneKind
  laneId: string
  lanePrimaryLabel: string
  laneSecondaryLabel: string
  foremanLabel: string | null
  subcontractorLabel: string | null
  subcontractorAssigned: boolean
  crewStatus: 'Pending' | 'Completed' | null
}

export type OrdersV2CoordinatorCroItem = {
  orderId: string
  orderNumber: string
  executionDate: string
  locationLabel: string
  status: 'pending_measurement' | 'measured' | 'deferred_to_coordinator' | 'confirmed_by_coordinator'
  quantityKg: string | null
}

export type OrdersV2CoordinatorCroBoard = {
  rows: OrdersV2CoordinatorCroItem[]
  summary: {
    totalKg: string
  }
}

export type OrdersV2State = {
  orderId: string
  orderNumber: string
  executionDate: string
  location: string
  clientCompanyName: string
  contractorCompanyName: string
  createdBySpecialist?: OrdersV2SpecialistAccount | null
  formStage: OrdersV2FormStage
  businessStatus: OrdersV2BusinessStatus
  exceptionMode: boolean
  awaitingExceptionDecision: boolean
  subcontractorAssigned: boolean
  crewStatus?: 'Pending' | 'Completed' | null
  coordinatorContact?: string | null
  partnerContact?: {
    fullName?: string | null
    phone?: string | null
    email?: string | null
  } | null
  foremanWorkflowStatus?: string | null
  stageData?: OrdersV2StageData
}

export type OrdersV2ForemanBeforePartnerConfirmation = {
  status: 'not_sent' | 'pending' | 'confirmed' | 'rejected'
  sentAt: string | null
  confirmedAt: string | null
  decisionNote?: string | null
}

export type OrdersV2ForemanAfterPartnerConfirmation = {
  status: 'not_sent' | 'pending' | 'confirmed' | 'rejected'
  sentAt: string | null
  confirmedAt: string | null
  decisionNote?: string | null
  approvedByRole?: string | null
}

export type OrdersV2ForemanBeforeApproval = {
  state: 'not_requested' | 'pending' | 'approved' | 'rejected'
  submittedAt: string | null
  approvedByRole: string | null
  approvedAt: string | null
}

export type OrdersV2ForemanWorkflowProgressStep = {
  stepId: 'before' | 'during' | 'after'
  status: string
  canOpen: boolean
  availableActions: string[]
}

export type OrdersV2ForemanWorkflowProgress = {
  version: number
  currentStep: 'before' | 'during' | 'after' | 'done'
  steps: OrdersV2ForemanWorkflowProgressStep[]
  availableActions: string[]
}

export type OrdersV2ForemanPhotoTag = {
  kind: string
  value: string
}

export type OrdersV2ForemanWorkflowMediaItem = {
  mediaId: string
  context: 'before' | 'during' | 'during_cro' | 'after' | 'issue_towar' | 'issue_scope'
  objectId: string | null
  shotKey: string | null
  clientMediaId: string | null
  tagKind: string | null
  tagValue: string | null
  additionalTags: OrdersV2ForemanPhotoTag[]
  storedPath: string | null
  previewUrl: string | null
  contentType: string | null
  size: number | null
  completedAt: string
}

export type OrdersV2ForemanWorkflowMediaSummary = {
  total: number
  before: number
  during: number
  after: number
  issueTowar: number
  issueScope: number
  latest: OrdersV2ForemanWorkflowMediaItem[]
}

export type OrdersV2ForemanWorkflowDuringShot = {
  status: 'missing' | 'done'
  mediaId: string | null
  clientMediaId: string | null
  previewUrl: string | null
  storedPath: string | null
  contentType?: string | null
  completedAt: string | null
}

export type OrdersV2ForemanWorkflowStepPhoto = {
  mediaId: string
  context: 'before' | 'after'
  clientMediaId: string | null
  tagKind: string | null
  tagValue: string | null
  additionalTags: OrdersV2ForemanPhotoTag[]
  storedPath: string | null
  previewUrl: string | null
  contentType: string | null
  size: number | null
  completedAt: string
}

export type OrdersV2ForemanBeforeAttempt = {
  attemptNumber: number
  status: 'pending' | 'approved' | 'rejected'
  submittedAt: string
  decidedAt: string | null
  decidedByRole: string | null
  decisionNote: string | null
  photos: OrdersV2ForemanWorkflowStepPhoto[]
}

export type OrdersV2ForemanBeforeDraft = {
  attemptNumber: number
  status: 'initial_draft' | 'rejected_resubmission'
  baseAttemptNumber: number | null
  photos: OrdersV2ForemanWorkflowStepPhoto[]
}

export type OrdersV2ForemanAfterAttempt = {
  attemptNumber: number
  status: 'pending' | 'approved' | 'rejected'
  submittedAt: string
  decidedAt: string | null
  decidedByRole: string | null
  decisionNote: string | null
  photos: OrdersV2ForemanWorkflowStepPhoto[]
}

export type OrdersV2ForemanAfterDraft = {
  status: 'initial_draft' | 'rejected_resubmission'
  baseAttemptNumber: number | null
  photos: OrdersV2ForemanWorkflowStepPhoto[]
}

export type OrdersV2ForemanWorkflowDuringExtraPhoto = {
  mediaId: string
  clientMediaId: string | null
  previewUrl: string | null
  storedPath: string | null
  contentType?: string | null
  completedAt: string
}

export type OrdersV2WarehouseReceiptSeries = {
  status: 'empty' | 'in_progress' | 'complete'
  completedSlots: number
  totalSlots: number
}

export type OrdersV2WarehouseReceiptSlot = {
  slotKey: 'front' | 'left' | 'right' | 'back' | 'nameplate'
  mediaId: string | null
  previewUrl: string | null
  status: 'empty' | 'complete'
  completedAt: string | null
}

export type OrdersV2ForemanWorkflowDuringObject = {
  objectId: string
  name: string
  createdAt: string
  isClientWarehouse?: boolean
  isMissingOnStore?: boolean
  completionMode?: 'photos' | 'cancelled_with_reason'
  cancellationReason?: string | null
  cancelledAt?: string | null
  cancelledByRole?: string | null
  tag?: string | null
  statusLabel?: string | null
  shots: {
    front: OrdersV2ForemanWorkflowDuringShot
    left: OrdersV2ForemanWorkflowDuringShot
    right: OrdersV2ForemanWorkflowDuringShot
    back: OrdersV2ForemanWorkflowDuringShot
  }
  warehouseReceiptSeries?: OrdersV2WarehouseReceiptSeries | null
  warehouseReceiptSlots?: OrdersV2WarehouseReceiptSlot[]
  extraPhotos?: OrdersV2ForemanWorkflowDuringExtraPhoto[]
}

export type OrdersV2ForemanWorkflowAdditionalNote = {
  noteId: string
  body: string
  createdAt: string
  addedByRole: string
  mutationId: string | null
}

export type OrdersV2ForemanWorkflow = {
  orderId: string
  foremanWorkflowStatus: string
  stepStatuses: {
    before: string
    during: string
    after: string
  }
  nextAction: string
  foremanCompletionState: string
  beforePartnerConfirmation: OrdersV2ForemanBeforePartnerConfirmation
  afterPartnerConfirmation?: OrdersV2ForemanAfterPartnerConfirmation
  beforeApproval: OrdersV2ForemanBeforeApproval
  latestBeforeAttempt?: OrdersV2ForemanBeforeAttempt | null
  beforeAttempts?: OrdersV2ForemanBeforeAttempt[]
  beforeDraft?: OrdersV2ForemanBeforeDraft | null
  latestAfterAttempt?: OrdersV2ForemanAfterAttempt | null
  afterAttempts?: OrdersV2ForemanAfterAttempt[]
  afterDraft?: OrdersV2ForemanAfterDraft | null
  workflowProgress: OrdersV2ForemanWorkflowProgress
  mediaSummary: OrdersV2ForemanWorkflowMediaSummary
  beforePhotos?: OrdersV2ForemanWorkflowStepPhoto[]
  afterPhotos?: OrdersV2ForemanWorkflowStepPhoto[]
  duringObjects?: OrdersV2ForemanWorkflowDuringObject[]
  croGas?: OrdersV2ForemanWorkflowCroGas
  additionalNotes?: OrdersV2ForemanWorkflowAdditionalNote[]
}

export type OrdersV2ForemanWorkflowCroGasPhoto = {
  mediaId: string
  clientMediaId: string | null
  previewUrl: string | null
  storedPath: string | null
  contentType: string | null
  completedAt: string
}

export type OrdersV2ForemanWorkflowCroGas = {
  required: boolean
  status: 'not_required' | 'pending_measurement' | 'measured' | 'deferred_to_coordinator' | 'confirmed_by_coordinator'
  quantityKg: string | null
  isBlockingDuringCompletion: boolean
  blockingReason: string | null
  revision?: number
  authority?: 'foreman' | 'coordinator'
  photos: {
    nameplate: OrdersV2ForemanWorkflowCroGasPhoto | null
    scaleWithCylinder: OrdersV2ForemanWorkflowCroGasPhoto | null
  }
}

export type OrdersV2InitializationStageData = {
  location: string
  sapNumber: string
  partnerId: string | null
  specialistAccountId: string | null
}

export type OrdersV2TechnicalStageData = {
  activityDescription?: string
  keysLocation: string
  oldTechnologyPdf: string
  newTechnologyPdf: string
  workGuidelines: string
  copperInstallationScope: string
  aggregatesLocation: string
  aggregatesLocationAttachmentStoredPath?: string
  aggregatesLocationAttachmentFileName?: string
  aggregatesLocationAttachmentContentType?: string
  crewWorkLimitations: string
  itemsToTake: string
  warehouseTransportRequired?: boolean
  itemsToWarehouse: string
  warehousemanId?: string | null
  warehousemanName?: string
  warehouseRequestedObjects?: OrdersV2WarehouseRequestedObject[]
  additionalTechnicalAttachments?: OrdersV2TechnicalAdditionalAttachment[]
  additionalInformation: string
  complete: boolean
}

export type OrdersV2TechnicalAdditionalAttachment = {
  attachmentId: string
  fileName: string
  contentType: string
  sizeBytes: number
  uploadedAtUtc: string
}

export type OrdersV2WarehouseDeliveryObject = {
  objectId: string
  name: string
  tag: string
  status: string
  transportToWarehouse: boolean
  sequence: number
}

export type OrdersV2CoordinatorDataCollectionStageData = {
  subcontractorId: string | null
  delegated: boolean
  estimatedAmount: string
  collectGasForCro: boolean
  foreman: string
  workers: string
  foremanWorkerId: string | null
  workerIds: string[]
  crewStatus: 'Pending' | 'Completed' | null
  complete: boolean
}

export type OrdersV2CoordinatorStage2Progress = {
  state: OrdersV2CoordinatorStage2State
  warehouseObjectsRequired: boolean
  warehouseObjectsSatisfied: boolean
  coordinatorInputsSatisfied: boolean
  subcontractorCrewSatisfied: boolean
  complete: boolean
}

export type OrdersV2WarehouseDeliveryObjectInput = {
  objectId?: string
  name: string
  quantity?: number
  transportToWarehouse?: boolean
}

export type OrdersV2ExecutionStageData = {
  demolitionAmount: string
  workDocumentationPdf: string
  workDocumentationFileName: string
  workDocumentationStoredPath: string
  generatedWorkDocumentationPdf?: OrdersV2GeneratedWorkDocumentationPdf | null
  workDocumentationApproval?: OrdersV2WorkDocumentationApproval | null
  sealedWorkDocumentationPdf?: OrdersV2SealedWorkDocumentationPdf | null
  executionStartedAt: string | null
  executionDoneAt: string | null
}

export type OrdersV2InvoiceStageData = {
  invoiceIssued: string
  workDocumentationPdf: string
  workDocumentationFileName: string
  workDocumentationStoredPath: string
  generatedWorkDocumentationPdf?: OrdersV2GeneratedWorkDocumentationPdf | null
  workDocumentationApproval?: OrdersV2WorkDocumentationApproval | null
  sealedWorkDocumentationPdf?: OrdersV2SealedWorkDocumentationPdf | null
}

export type OrdersV2GeneratedWorkDocumentationPdf = {
  fileName: string
  generatedAtUtc: string
  generatedByUserId: string | null
  sourceFingerprint: string
  isDraft: boolean
  isStale: boolean
  status: 'draft' | 'current' | 'stale'
}

export type OrdersV2WorkDocumentationApproval = {
  state: 'not_approved' | 'approved' | 'invalid'
  approvedAtUtc: string | null
  approvedByUserId: string | null
  approvedSourceFingerprint: string | null
  isValid: boolean
}

export type OrdersV2SealedWorkDocumentationPdf = {
  fileName: string
  storedPath?: string | null
  sealedAtUtc: string
  sealedByUserId: string | null
  sourceFingerprint?: string | null
  status: 'sealed'
}

export type OrdersV2OrderDocumentCategory = 'specialist' | 'workDocumentation' | 'modernizationProtocol'
export type OrdersV2OrderDocumentStatus = 'available' | 'pending'
export type OrdersV2OrderDocumentDownloadKind =
  | 'technicalPdf'
  | 'technicalAdditionalAttachment'
  | 'generatedWorkDocumentationPdf'
  | 'sealedWorkDocumentationPdf'
  | 'modernizationProtocolPdf'
  | 'signedModernizationProtocolPackage'

export type OrdersV2OrderDocumentItem = {
  documentKey: string
  category: OrdersV2OrderDocumentCategory
  title: string
  fileName: string | null
  status: OrdersV2OrderDocumentStatus
  createdAt: string | null
  sourceRole: string
  downloadKind: OrdersV2OrderDocumentDownloadKind
  technology: 'old' | 'new' | null
  submissionId: string | null
  attachmentId?: string | null
}

export type OrdersV2DocumentsManifest = {
  orderId: string
  orderNumber: string
  location: string
  executionDate: string
  items: OrdersV2OrderDocumentItem[]
}

export type OrdersV2StageData = {
  initialization: OrdersV2InitializationStageData
  dataCollection: {
    specialistTechnical: OrdersV2TechnicalStageData
    warehouseDeliveryObjects?: OrdersV2WarehouseDeliveryObject[]
    coordinatorStage2?: OrdersV2CoordinatorStage2Progress
    coordinatorCrew: OrdersV2CoordinatorDataCollectionStageData
  }
  execution: OrdersV2ExecutionStageData
  invoice: OrdersV2InvoiceStageData
}

export type OrdersV2HistoryItem = {
  historyEntryId: string
  orderId: string
  eventType: string
  actorRole: string
  occurredAt: string
  payload: Record<string, unknown> | null
}

export type OrdersV2ExecutorCompany = {
  accountId: string
  companyName: string
}

export type OrdersV2Partner = {
  partnerId: string
  firstName: string
  lastName: string
  phone: string
  email: string
  isActive: boolean
}

export type OrdersV2Warehouseman = {
  warehousemanId: string
  firstName: string
  lastName: string
  phone: string
  email: string
  isActive: boolean
}

export type OrdersV2ManagedUserRole = 'Specjalista' | 'Koordynator'

export type OrdersV2ManagedUser = {
  accountId: string
  firstName: string
  lastName: string
  phone: string
  email: string
  ordersRole: OrdersV2ManagedUserRole
  isActive: boolean
}

export type CreateOrdersV2OrderRequest = {
  orderType: string
  executorCompanyId: string
  partnerId: string
  location: string
  sapNumber: string
  executionDate: string
  exceptionMode?: boolean
}

export type OrdersV2DateAvailabilityReason = {
  date: string
  codes: string[]
}

export type OrdersV2DateAvailability = {
  currentDate: string
  suggestedDate: string | null
  disabledDates: string[]
  reasons: OrdersV2DateAvailabilityReason[]
}

export type OrdersV2Subcontractor = {
  subcontractorId: string
  firstName: string
  lastName: string
  phone: string
  email: string
  isActive: boolean
}

export type OrdersV2Worker = {
  workerId: string
  subcontractorId: string | null
  firstName: string
  lastName: string
  phone: string
  email: string
  isActive: boolean
}

export type CreateOrdersV2PartnerRequest = {
  firstName: string
  lastName: string
  phone: string
  email: string
  password?: string
}

export type UpdateOrdersV2PartnerRequest = {
  firstName: string
  lastName: string
  phone: string
  email: string
}

export type CreateOrdersV2WarehousemanRequest = {
  firstName: string
  lastName: string
  phone: string
  email: string
  password?: string
}

export type UpdateOrdersV2WarehousemanRequest = {
  firstName: string
  lastName: string
  phone: string
  email: string
}

export type CreateOrdersV2WorkerRequest = {
  firstName: string
  lastName: string
  phone: string
  email: string
}

export type CreateOrdersV2SubcontractorRequest = {
  firstName: string
  lastName: string
  phone: string
  email: string
  password?: string
}

export type CreateOrdersV2ManagedUserRequest = {
  firstName: string
  lastName: string
  phone: string
  email: string
  password?: string
}

export type UpdateOrdersV2ManagedUserRequest = {
  firstName: string
  lastName: string
  phone: string
  email: string
}

export type UpdateOrdersV2SubcontractorRequest = {
  firstName: string
  lastName: string
  phone: string
  email: string
}

export type UpdateOrdersV2WorkerRequest = CreateOrdersV2WorkerRequest

type OrdersV2InitializationPayload = {
  location: string
  specialistContact: string
  partnerId: string
  sapNumber: string
  executionDate: string
}

type OrdersV2TechnicalDataPayload = {
  activityDescription: string
  keysLocation: string
  oldTechnologyPdf?: string
  newTechnologyPdf?: string
  workGuidelines: string
  copperInstallationScope: string
  aggregatesLocation: string
  aggregatesLocationAttachmentStoredPath?: string
  aggregatesLocationAttachmentFileName?: string
  aggregatesLocationAttachmentContentType?: string
  crewWorkLimitations: string
  itemsToTake: string
  warehouseTransportRequired?: boolean
  itemsToWarehouse: string
  warehousemanId?: string
  warehouseRequestedObjects?: OrdersV2WarehouseRequestedObject[]
  additionalInformation: string
}

type OrdersV2CoordinatorDataCollectionPayload = {
  subcontractorId?: string
  estimatedAmount?: string
  collectGasForCro?: boolean
  foremanWorkerId?: string
  workerIds?: string[]
  foreman?: string
  workers?: string
  warehouseDeliveryObjects?: OrdersV2WarehouseDeliveryObjectInput[]
}

type OrdersV2ExecutionPayload = {
  workDocumentationPdf: string
  invoiceIssued?: string
  subcontractorId?: string
  foreman?: string
  workers?: string
  foremanWorkerId?: string
  workerIds?: string[]
}

type OrdersV2InvoicePayload = {
  invoiceIssued: string
}

type OrdersV2StagePayloadByStage = {
  Inicjalizacja: OrdersV2InitializationPayload
  ZbieranieInformacji: OrdersV2TechnicalDataPayload | OrdersV2CoordinatorDataCollectionPayload
  WRealizacji: OrdersV2ExecutionPayload
  WystawianieFaktury: OrdersV2InvoicePayload
}

export type GeneratedPasswordResponse = {
  generatedPassword: string
}

export type OrdersV2ManagedUserCreateResponse = OrdersV2ManagedUser & {
  generatedPassword: string
}

export type OrdersV2PartnerCreateResponse = OrdersV2Partner & {
  generatedPassword: string
}

export type OrdersV2WarehousemanCreateResponse = OrdersV2Warehouseman & {
  generatedPassword: string
}

export type OrdersV2SubcontractorCreateResponse = OrdersV2Subcontractor & {
  generatedPassword: string
}

export type OrdersV2WorkerCreateResponse = OrdersV2Worker & {
  generatedPassword: string
}

function buildQuery(filters?: { status?: OrdersV2BusinessStatus; requiresAction?: boolean }): string {
  if (!filters) return ''

  const query = new URLSearchParams()
  if (filters.status) query.set('status', filters.status)
  if (typeof filters.requiresAction === 'boolean') query.set('requiresAction', String(filters.requiresAction))
  const serialized = query.toString()
  return serialized.length === 0 ? '' : `?${serialized}`
}

export async function listOrdersV2(filters?: { status?: OrdersV2BusinessStatus; requiresAction?: boolean },
): Promise<OrdersV2ListItem[]> {
  return apiRequest<OrdersV2ListItem[]>(`/api/orders-v2/orders${buildQuery(filters)}`, {
    method: 'GET',
  })
}

export async function listOrderV2PlanningCalendar(range: { from: string; to: string },
): Promise<OrdersV2PlanningCalendarItem[]> {
  const query = new URLSearchParams({
    from: range.from,
    to: range.to,
  })

  return apiRequest<OrdersV2PlanningCalendarItem[]>(`/api/orders-v2/planning/calendar?${query.toString()}`, {
    method: 'GET',
  })
}

export async function listOrderV2CoordinatorBoard(params: { from: string; days: number },
): Promise<OrdersV2CoordinatorPlannerItem[]> {
  const query = new URLSearchParams({
    from: params.from,
    days: String(params.days),
  })

  return apiRequest<OrdersV2CoordinatorPlannerItem[]>(`/api/orders-v2/planning/coordinator-board?${query.toString()}`, {
    method: 'GET',
  })
}

export async function listOrderV2PlanningCalendarFuture(params: { from: string; limit?: number },
): Promise<OrdersV2PlanningCalendarItem[]> {
  const query = new URLSearchParams({
    from: params.from,
  })
  if (typeof params.limit === 'number') {
    query.set('limit', String(params.limit))
  }

  return apiRequest<OrdersV2PlanningCalendarItem[]>(`/api/orders-v2/planning/calendar/future?${query.toString()}`, {
    method: 'GET',
  })
}

export async function listOrderV2CoordinatorCroBoard(params: { from: string; to: string },
): Promise<OrdersV2CoordinatorCroBoard> {
  const query = new URLSearchParams({
    from: params.from,
    to: params.to,
  })

  return apiRequest<OrdersV2CoordinatorCroBoard>(`/api/orders-v2/planning/coordinator-cro?${query.toString()}`, {
    method: 'GET',
  })
}

export async function getOrderV2(orderId: string): Promise<OrdersV2State> {
  return apiRequest<OrdersV2State>(`/api/orders-v2/orders/${orderId}`, {
    method: 'GET',
  })
}

export async function getOrderV2CoordinatorTimeline(orderId: string): Promise<OrdersV2CoordinatorTimeline> {
  return apiRequest<OrdersV2CoordinatorTimeline>(`/api/orders-v2/orders/${orderId}/coordinator-timeline`, {
    method: 'GET',
  })
}

export async function getOrderV2ForemanWorkflow(orderId: string,
): Promise<OrdersV2ForemanWorkflow | null> {
  try {
    return await apiRequest<OrdersV2ForemanWorkflow>(`/api/orders-v2/orders/${orderId}/foreman-workflow`, {
      method: 'GET',
    })
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null
    }
    throw error
  }
}

export async function decideOrderV2ForemanBeforeDecision(orderId: string,
  payload: { decision: 'approved' | 'rejected'; note?: string },
): Promise<void> {
  await apiRequest(`/api/orders-v2/orders/${orderId}/foreman-workflow/before/decision`, {
    method: 'POST',
    body: JSON.stringify({
      decision: payload.decision,
      note: payload.note ?? '',
    }),
  })
}

export async function decideOrderV2ForemanAfterDecision(orderId: string,
  payload: { decision: 'approved' | 'rejected'; note?: string },
): Promise<void> {
  await apiRequest(`/api/orders-v2/orders/${orderId}/foreman-workflow/after/decision`, {
    method: 'POST',
    body: JSON.stringify({
      decision: payload.decision,
      note: payload.note ?? '',
    }),
  })
}

function detectPreviewImageContentType(bytes: Uint8Array): string | null {
  if (
    bytes.length >= 3
    && bytes[0] === 0xff
    && bytes[1] === 0xd8
    && bytes[2] === 0xff
  ) {
    return 'image/jpeg'
  }

  if (
    bytes.length >= 8
    && bytes[0] === 0x89
    && bytes[1] === 0x50
    && bytes[2] === 0x4e
    && bytes[3] === 0x47
    && bytes[4] === 0x0d
    && bytes[5] === 0x0a
    && bytes[6] === 0x1a
    && bytes[7] === 0x0a
  ) {
    return 'image/png'
  }

  if (
    bytes.length >= 6
    && bytes[0] === 0x47
    && bytes[1] === 0x49
    && bytes[2] === 0x46
    && bytes[3] === 0x38
    && (bytes[4] === 0x37 || bytes[4] === 0x39)
    && bytes[5] === 0x61
  ) {
    return 'image/gif'
  }

  if (
    bytes.length >= 12
    && bytes[0] === 0x52
    && bytes[1] === 0x49
    && bytes[2] === 0x46
    && bytes[3] === 0x46
    && bytes[8] === 0x57
    && bytes[9] === 0x45
    && bytes[10] === 0x42
    && bytes[11] === 0x50
  ) {
    return 'image/webp'
  }

  if (
    bytes.length >= 12
    && bytes[4] === 0x66
    && bytes[5] === 0x74
    && bytes[6] === 0x79
    && bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(...bytes.slice(8, 12))
    if (brand === 'avif') {
      return 'image/avif'
    }
  }

  const sample = new TextDecoder().decode(bytes.slice(0, Math.min(bytes.length, 256))).trimStart()
  if (sample.startsWith('<svg') || sample.startsWith('<?xml')) {
    return 'image/svg+xml'
  }

  return null
}

function normalizePreviewContentType(
  responseContentType: string | null,
  fallbackContentType: string | null | undefined,
  bytes: Uint8Array,
): string {
  const normalizedResponse = responseContentType?.split(';', 1)[0]?.trim().toLowerCase() ?? ''
  const normalizedFallback = fallbackContentType?.split(';', 1)[0]?.trim().toLowerCase() ?? ''
  const detected = detectPreviewImageContentType(bytes)

  if (detected) {
    return detected
  }

  if (normalizedResponse.startsWith('image/')) {
    return normalizedResponse
  }

  if (normalizedFallback.startsWith('image/')) {
    return normalizedFallback
  }

  return normalizedResponse || normalizedFallback || 'application/octet-stream'
}

export async function downloadOrderV2ForemanMediaPreview(orderId: string,
  mediaId: string,
  fallbackContentType?: string | null,
): Promise<{ blob: Blob; contentType: string }> {
  const response = await apiFetch(`/api/orders-v2/orders/${orderId}/foreman-media/${mediaId}/preview`, {
    method: 'GET',
    headers: {
      Accept: 'image/*',
    },
  })

  if (!response.ok) {
    throw new ApiError(`Failed to download preview: ${response.status}`, response.status)
  }

  const bytesBuffer = await response.arrayBuffer()
  const bytes = new Uint8Array(bytesBuffer)
  const contentType = normalizePreviewContentType(
    response.headers.get('content-type'),
    fallbackContentType,
    bytes,
  )
  return {
    blob: new Blob([bytes], { type: contentType }),
    contentType,
  }
}

export async function downloadOrderV2ProtectedPreview(previewPath: string,
  fallbackContentType?: string | null,
): Promise<{ blob: Blob; contentType: string }> {
  const response = await apiFetch(previewPath, {
    method: 'GET',
    headers: {
      Accept: 'image/*',
    },
  })

  if (!response.ok) {
    throw new ApiError(`Failed to download preview: ${response.status}`, response.status)
  }

  const bytesBuffer = await response.arrayBuffer()
  const bytes = new Uint8Array(bytesBuffer)
  const contentType = normalizePreviewContentType(
    response.headers.get('content-type'),
    fallbackContentType,
    bytes,
  )

  return {
    blob: new Blob([bytes], { type: contentType }),
    contentType,
  }
}

export async function createOrderV2(payload: CreateOrdersV2OrderRequest): Promise<OrdersV2State> {
  return apiRequest<OrdersV2State>('/api/orders-v2/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateOrderV2Stage<TStage extends OrdersV2FormStage>(orderId: string,
  stage: TStage,
  payload: OrdersV2StagePayloadByStage[TStage],
): Promise<OrdersV2State> {
  return apiRequest<OrdersV2State>(`/api/orders-v2/orders/${orderId}/stages/${stage}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function replaceOrderV2WarehouseDeliveryObjects(orderId: string,
  payload: OrdersV2WarehouseDeliveryObjectInput[],
): Promise<OrdersV2State> {
  return apiRequest<OrdersV2State>(`/api/orders-v2/orders/${orderId}/warehouse-delivery-objects`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function listWarehouseDeliveryObjectCatalog(): Promise<OrdersV2WarehouseDeliveryObjectCatalogItem[]> {
  return apiRequest<OrdersV2WarehouseDeliveryObjectCatalogItem[]>('/api/orders-v2/warehouse-delivery-object-catalog', {
    method: 'GET',
  })
}

export async function transitionOrderV2(orderId: string, action: string): Promise<OrdersV2State> {
  return apiRequest<OrdersV2State>(`/api/orders-v2/orders/${orderId}/transitions/${action}`, {
    method: 'POST',
  })
}

export async function cancelOrderV2WarehousemanTask(orderId: string): Promise<void> {
  await apiRequest<void>(`/api/orders-v2/orders/${orderId}/warehouseman-task/cancel`, {
    method: 'POST',
  })
}


export async function generateOrderV2GeneratedWorkDocumentationPdf(orderId: string,
): Promise<OrdersV2GeneratedWorkDocumentationPdf> {
  return apiRequest<OrdersV2GeneratedWorkDocumentationPdf>(`/api/orders-v2/orders/${orderId}/work-documentation/generated-pdf/generate`, {
    method: 'POST',
  })
}

export async function getOrderV2Documents(orderId: string): Promise<OrdersV2DocumentsManifest> {
  return apiRequest<OrdersV2DocumentsManifest>(`/api/orders-v2/orders/${orderId}/documents`, {
    method: 'GET',
  })
}

export async function uploadOrderV2TechnicalPdf(orderId: string,
  technology: 'old' | 'new',
  file: File,
): Promise<OrdersV2State> {
  const formData = new FormData()
  formData.set('file', file)

  return apiRequest<OrdersV2State>(`/api/orders-v2/orders/${orderId}/technical-pdf/${technology}`, {
    method: 'POST',
    body: formData,
  })
}

export async function downloadOrderV2TechnicalPdf(orderId: string,
  technology: 'old' | 'new',
): Promise<{ blob: Blob; fileName: string }> {
  return downloadPdf(`/api/orders-v2/orders/${orderId}/technical-pdf/${technology}`, 'technical.pdf')
}

export async function uploadOrderV2AggregatesLocationEvidence(orderId: string,
  file: File,
): Promise<OrdersV2State> {
  const formData = new FormData()
  formData.set('file', file)

  return apiRequest<OrdersV2State>(`/api/orders-v2/orders/${orderId}/technical-evidence/aggregates-location`, {
    method: 'POST',
    body: formData,
  })
}

export async function downloadOrderV2AggregatesLocationEvidence(orderId: string,
): Promise<{ blob: Blob; fileName: string }> {
  return downloadFile(
    `/api/orders-v2/orders/${orderId}/technical-evidence/aggregates-location`,
    'aggregates-location',
  )
}

export async function deleteOrderV2AggregatesLocationEvidence(orderId: string): Promise<OrdersV2State> {
  return apiRequest<OrdersV2State>(`/api/orders-v2/orders/${orderId}/technical-evidence/aggregates-location`, {
    method: 'DELETE',
  })
}

export async function uploadOrderV2TechnicalAdditionalAttachment(orderId: string,
  file: File,
): Promise<OrdersV2State> {
  const formData = new FormData()
  formData.set('file', file)

  return apiRequest<OrdersV2State>(`/api/orders-v2/orders/${orderId}/technical-evidence/additional-files`, {
    method: 'POST',
    body: formData,
  })
}

export async function downloadOrderV2TechnicalAdditionalAttachment(orderId: string,
  attachmentId: string,
): Promise<{ blob: Blob; fileName: string }> {
  return downloadFile(
    `/api/orders-v2/orders/${orderId}/technical-evidence/additional-files/${attachmentId}`,
    'technical-additional-attachment',
  )
}

export async function deleteOrderV2TechnicalAdditionalAttachment(orderId: string,
  attachmentId: string,
): Promise<OrdersV2State> {
  return apiRequest<OrdersV2State>(
    `/api/orders-v2/orders/${orderId}/technical-evidence/additional-files/${attachmentId}`,
    { method: 'DELETE' },
  )
}

export async function getOrderV2WorkDocumentationApproval(orderId: string,
): Promise<OrdersV2WorkDocumentationApproval> {
  return apiRequest<OrdersV2WorkDocumentationApproval>(`/api/orders-v2/orders/${orderId}/work-documentation/coordinator-approval`, {
    method: 'GET',
  })
}

export async function approveOrderV2WorkDocumentation(orderId: string,
): Promise<OrdersV2WorkDocumentationApproval> {
  return apiRequest<OrdersV2WorkDocumentationApproval>(`/api/orders-v2/orders/${orderId}/work-documentation/coordinator-approval`, {
    method: 'POST',
  })
}

// Slice 5: modernization protocol API client (Slice 1 + 3 endpoints).
export type OrdersV2ModernizationProtocolGenerateResponse = {
  fileName: string
  storedPath: string
  generatedAtUtc: string
  generatedByUserId: string
}

export type OrdersV2ModernizationProtocolUploadResponse = {
  submissionId: string
  kind: 'pdf' | 'photos'
  filesCount: number
  fileName: string
  submittedAtUtc: string
  reviewStatus: 'pending' | 'approved' | 'revision_requested'
}

export type OrdersV2ModernizationProtocolApproveResponse = {
  submissionId: string
  reviewStatus: 'approved'
  approvedAtUtc: string
}

export async function generateOrderV2ModernizationProtocol(orderId: string,
): Promise<OrdersV2ModernizationProtocolGenerateResponse> {
  return apiRequest<OrdersV2ModernizationProtocolGenerateResponse>(
    `/api/orders-v2/orders/${orderId}/modernization-protocol/generate`,
    { method: 'POST' },
  )
}

export async function uploadOrderV2SignedModernizationProtocol(orderId: string,
  files: File | File[],
): Promise<OrdersV2ModernizationProtocolUploadResponse> {
  const formData = new FormData()
  const uploadFiles = Array.isArray(files) ? files : [files]
  for (const file of uploadFiles) {
    formData.append('files', file)
  }
  return apiRequest<OrdersV2ModernizationProtocolUploadResponse>(
    `/api/orders-v2/orders/${orderId}/modernization-protocol/upload-signed`,
    { method: 'POST', body: formData },
  )
}

export async function approveOrderV2SignedModernizationProtocol(orderId: string,
): Promise<OrdersV2ModernizationProtocolApproveResponse> {
  return apiRequest<OrdersV2ModernizationProtocolApproveResponse>(
    `/api/orders-v2/orders/${orderId}/modernization-protocol/approve`,
    { method: 'POST' },
  )
}

// Slice 3b — coordinator-only revision command with a mandatory comment.
export async function requestOrderV2ModernizationProtocolRevision(orderId: string,
  coordinatorComment: string,
): Promise<void> {
  await apiRequest(
    `/api/orders-v2/orders/${orderId}/modernization-protocol/request-revision`,
    { method: 'POST', body: JSON.stringify({ coordinatorComment }) },
  )
}

export function buildOrderV2ModernizationProtocolPdfUrl(orderId: string): string {
  return `/api/orders-v2/orders/${orderId}/modernization-protocol/pdf`
}

export function buildOrderV2SignedModernizationProtocolPackageUrl(orderId: string): string {
  return `/api/orders-v2/orders/${orderId}/modernization-protocol/signed-package`
}

export function buildOrderV2SignedModernizationProtocolPdfUrl(orderId: string): string {
  return buildOrderV2SignedModernizationProtocolPackageUrl(orderId)
}

export async function confirmOrderV2CoordinatorCroGas(orderId: string,
  payload: { quantityKg: string; nameplateFile?: File | null; scaleWithCylinderFile?: File | null },
): Promise<void> {
  const formData = new FormData()
  formData.set('quantityKg', payload.quantityKg)
  if (payload.nameplateFile) {
    formData.set('nameplateFile', payload.nameplateFile)
  }
  if (payload.scaleWithCylinderFile) {
    formData.set('scaleWithCylinderFile', payload.scaleWithCylinderFile)
  }

  await apiRequest<void>(`/api/orders-v2/orders/${orderId}/work-documentation/cro-gas/confirm`, {
    method: 'POST',
    body: formData,
  })
}

export async function downloadOrderV2GeneratedWorkDocumentationPdf(orderId: string,
): Promise<{ blob: Blob; fileName: string }> {
  return downloadPdf(`/api/orders-v2/orders/${orderId}/work-documentation/generated-pdf/download`, 'work-documentation-generated.pdf')
}

export async function downloadOrderV2SealedWorkDocumentationPdf(orderId: string,
): Promise<{ blob: Blob; fileName: string }> {
  return downloadPdf(`/api/orders-v2/orders/${orderId}/work-documentation/sealed-pdf/download`, 'work-documentation-sealed.pdf')
}

export async function downloadOrderV2ModernizationProtocolPdf(orderId: string,
): Promise<{ blob: Blob; fileName: string }> {
  return downloadPdf(buildOrderV2ModernizationProtocolPdfUrl(orderId), 'modernization-protocol.pdf')
}

export async function downloadOrderV2SignedModernizationProtocolPackage(orderId: string,
): Promise<{ blob: Blob; fileName: string }> {
  return downloadFile(buildOrderV2SignedModernizationProtocolPackageUrl(orderId), 'signed-modernization-protocol.bin')
}

export async function decideOrderV2Exception(orderId: string,
  decision: 'Approved' | 'Rejected',
  reason?: string,
): Promise<OrdersV2State> {
  return apiRequest<OrdersV2State>(`/api/orders-v2/orders/${orderId}/exception-decision`, {
    method: 'POST',
    body: JSON.stringify({ decision, reason }),
  })
}

export async function assignOrderV2Subcontractor(orderId: string,
  subcontractorId: string,
): Promise<OrdersV2State> {
  return apiRequest<OrdersV2State>(`/api/orders-v2/orders/${orderId}/subcontractor-assignment`, {
    method: 'POST',
    body: JSON.stringify({ subcontractorId }),
  })
}

export async function listExecutorCompanies(): Promise<OrdersV2ExecutorCompany[]> {
  return apiRequest<OrdersV2ExecutorCompany[]>('/api/orders-v2/executor-companies', {
    method: 'GET',
  })
}

export async function listPartners(includeInactive = false): Promise<OrdersV2Partner[]> {
  const query = includeInactive ? '?includeInactive=true' : ''
  return apiRequest<OrdersV2Partner[]>(`/api/orders-v2/partners${query}`, {
    method: 'GET',
  })
}

export async function getOrderDateAvailability(params: { executorCompanyId: string; from: string; to: string },
): Promise<OrdersV2DateAvailability> {
  const query = new URLSearchParams()
  query.set('executorCompanyId', params.executorCompanyId)
  query.set('from', params.from)
  query.set('to', params.to)
  return apiRequest<OrdersV2DateAvailability>(`/api/orders-v2/order-date-availability?${query.toString()}`, {
    method: 'GET',
  })
}

export async function createPartner(payload: CreateOrdersV2PartnerRequest,
): Promise<OrdersV2PartnerCreateResponse> {
  return apiRequest<OrdersV2PartnerCreateResponse>('/api/orders-v2/partners', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function listWarehousemen(includeInactive = false): Promise<OrdersV2Warehouseman[]> {
  const query = includeInactive ? '?includeInactive=true' : ''
  return apiRequest<OrdersV2Warehouseman[]>(`/api/orders-v2/warehousemen${query}`, {
    method: 'GET',
  })
}

export async function createWarehouseman(payload: CreateOrdersV2WarehousemanRequest,
): Promise<OrdersV2WarehousemanCreateResponse> {
  return apiRequest<OrdersV2WarehousemanCreateResponse>('/api/orders-v2/warehousemen', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateWarehouseman(warehousemanId: string,
  payload: UpdateOrdersV2WarehousemanRequest,
): Promise<OrdersV2Warehouseman> {
  return apiRequest<OrdersV2Warehouseman>(`/api/orders-v2/warehousemen/${warehousemanId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function deactivateWarehouseman(warehousemanId: string): Promise<OrdersV2Warehouseman> {
  return apiRequest<OrdersV2Warehouseman>(`/api/orders-v2/warehousemen/${warehousemanId}/deactivate`, {
    method: 'POST',
  })
}

export async function resetWarehousemanPassword(warehousemanId: string): Promise<GeneratedPasswordResponse> {
  return apiRequest<GeneratedPasswordResponse>(`/api/orders-v2/warehousemen/${warehousemanId}/reset-password`, {
    method: 'POST',
  })
}

export async function updatePartner(partnerId: string,
  payload: UpdateOrdersV2PartnerRequest,
): Promise<OrdersV2Partner> {
  return apiRequest<OrdersV2Partner>(`/api/orders-v2/partners/${partnerId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function deactivatePartner(partnerId: string): Promise<OrdersV2Partner> {
  return apiRequest<OrdersV2Partner>(`/api/orders-v2/partners/${partnerId}/deactivate`, {
    method: 'POST',
  })
}

export async function resetPartnerPassword(partnerId: string): Promise<GeneratedPasswordResponse> {
  return apiRequest<GeneratedPasswordResponse>(`/api/orders-v2/partners/${partnerId}/reset-password`, {
    method: 'POST',
  })
}

export async function listSpecialists(includeInactive = false): Promise<OrdersV2ManagedUser[]> {
  const query = includeInactive ? '?includeInactive=true' : ''
  return apiRequest<OrdersV2ManagedUser[]>(`/api/orders-v2/specialists${query}`, {
    method: 'GET',
  })
}

export async function createSpecialist(payload: CreateOrdersV2ManagedUserRequest,
): Promise<OrdersV2ManagedUserCreateResponse> {
  return apiRequest<OrdersV2ManagedUserCreateResponse>('/api/orders-v2/specialists', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateSpecialist(accountId: string,
  payload: UpdateOrdersV2ManagedUserRequest,
): Promise<OrdersV2ManagedUser> {
  return apiRequest<OrdersV2ManagedUser>(`/api/orders-v2/specialists/${accountId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function resetSpecialistPassword(accountId: string,
): Promise<GeneratedPasswordResponse> {
  return apiRequest<GeneratedPasswordResponse>(`/api/orders-v2/specialists/${accountId}/reset-password`, {
    method: 'POST',
  })
}

export async function deactivateSpecialist(accountId: string): Promise<OrdersV2ManagedUser> {
  return apiRequest<OrdersV2ManagedUser>(`/api/orders-v2/specialists/${accountId}/deactivate`, {
    method: 'POST',
  })
}

export async function listCoordinators(includeInactive = false): Promise<OrdersV2ManagedUser[]> {
  const query = includeInactive ? '?includeInactive=true' : ''
  return apiRequest<OrdersV2ManagedUser[]>(`/api/orders-v2/coordinators${query}`, {
    method: 'GET',
  })
}

export async function createCoordinator(payload: CreateOrdersV2ManagedUserRequest,
): Promise<OrdersV2ManagedUserCreateResponse> {
  return apiRequest<OrdersV2ManagedUserCreateResponse>('/api/orders-v2/coordinators', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateCoordinator(accountId: string,
  payload: UpdateOrdersV2ManagedUserRequest,
): Promise<OrdersV2ManagedUser> {
  return apiRequest<OrdersV2ManagedUser>(`/api/orders-v2/coordinators/${accountId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function resetCoordinatorPassword(accountId: string,
): Promise<GeneratedPasswordResponse> {
  return apiRequest<GeneratedPasswordResponse>(`/api/orders-v2/coordinators/${accountId}/reset-password`, {
    method: 'POST',
  })
}

export async function deactivateCoordinator(accountId: string): Promise<OrdersV2ManagedUser> {
  return apiRequest<OrdersV2ManagedUser>(`/api/orders-v2/coordinators/${accountId}/deactivate`, {
    method: 'POST',
  })
}

export async function listSubcontractors(includeInactive = false): Promise<OrdersV2Subcontractor[]> {
  const query = includeInactive ? '?includeInactive=true' : ''
  return apiRequest<OrdersV2Subcontractor[]>(`/api/orders-v2/subcontractors${query}`, {
    method: 'GET',
  })
}

export async function listOrderWorkers(orderId: string): Promise<OrdersV2Worker[]> {
  return apiRequest<OrdersV2Worker[]>(`/api/orders-v2/orders/${orderId}/workers`, {
    method: 'GET',
  })
}

export async function createOrderWorker(orderId: string,
  payload: CreateOrdersV2WorkerRequest,
): Promise<OrdersV2Worker> {
  return apiRequest<OrdersV2Worker>(`/api/orders-v2/orders/${orderId}/workers`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function createSubcontractor(payload: CreateOrdersV2SubcontractorRequest,
): Promise<OrdersV2SubcontractorCreateResponse> {
  return apiRequest<OrdersV2SubcontractorCreateResponse>('/api/orders-v2/subcontractors', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateSubcontractor(subcontractorId: string,
  payload: UpdateOrdersV2SubcontractorRequest,
): Promise<OrdersV2Subcontractor> {
  return apiRequest<OrdersV2Subcontractor>(`/api/orders-v2/subcontractors/${subcontractorId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function deactivateSubcontractor(subcontractorId: string): Promise<OrdersV2Subcontractor> {
  return apiRequest<OrdersV2Subcontractor>(`/api/orders-v2/subcontractors/${subcontractorId}/deactivate`, {
    method: 'POST',
  })
}

export async function resetSubcontractorPassword(subcontractorId: string,
): Promise<GeneratedPasswordResponse> {
  return apiRequest<GeneratedPasswordResponse>(`/api/orders-v2/subcontractors/${subcontractorId}/reset-password`, {
    method: 'POST',
  })
}

export async function listWorkers(options?: { includeInactive?: boolean },
): Promise<OrdersV2Worker[]> {
  const query = new URLSearchParams()
  if (options?.includeInactive) query.set('includeInactive', 'true')
  const serialized = query.toString()
  return apiRequest<OrdersV2Worker[]>(`/api/orders-v2/workers${serialized ? `?${serialized}` : ''}`, {
    method: 'GET',
  })
}

export async function createWorker(payload: CreateOrdersV2WorkerRequest,
): Promise<OrdersV2WorkerCreateResponse> {
  return apiRequest<OrdersV2WorkerCreateResponse>('/api/orders-v2/workers', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateWorker(workerId: string,
  payload: UpdateOrdersV2WorkerRequest,
): Promise<OrdersV2Worker> {
  return apiRequest<OrdersV2Worker>(`/api/orders-v2/workers/${workerId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function deactivateWorker(workerId: string): Promise<OrdersV2Worker> {
  return apiRequest<OrdersV2Worker>(`/api/orders-v2/workers/${workerId}/deactivate`, {
    method: 'POST',
  })
}

export async function resetWorkerPassword(workerId: string): Promise<GeneratedPasswordResponse> {
  return apiRequest<GeneratedPasswordResponse>(`/api/orders-v2/workers/${workerId}/reset-password`, {
    method: 'POST',
  })
}

export async function listOwnWorkers(includeInactive = false): Promise<OrdersV2Worker[]> {
  const query = includeInactive ? '?includeInactive=true' : ''
  return apiRequest<OrdersV2Worker[]>(`/api/orders-v2/subcontractor/workers${query}`, {
    method: 'GET',
  })
}

export async function createOwnWorker(payload: CreateOrdersV2WorkerRequest): Promise<OrdersV2WorkerCreateResponse> {
  return apiRequest<OrdersV2WorkerCreateResponse>('/api/orders-v2/subcontractor/workers', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateOwnWorker(workerId: string,
  payload: UpdateOrdersV2WorkerRequest,
): Promise<OrdersV2Worker> {
  return apiRequest<OrdersV2Worker>(`/api/orders-v2/subcontractor/workers/${workerId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function deactivateOwnWorker(workerId: string): Promise<OrdersV2Worker> {
  return apiRequest<OrdersV2Worker>(`/api/orders-v2/subcontractor/workers/${workerId}/deactivate`, {
    method: 'POST',
  })
}

export async function resetOwnWorkerPassword(workerId: string): Promise<GeneratedPasswordResponse> {
  return apiRequest<GeneratedPasswordResponse>(`/api/orders-v2/subcontractor/workers/${workerId}/reset-password`, {
    method: 'POST',
  })
}

export async function completeOrderV2Crew(orderId: string,
  foremanWorkerId: string,
  workerIds: string[],
): Promise<OrdersV2State> {
  return apiRequest<OrdersV2State>(`/api/orders-v2/orders/${orderId}/subcontractor-assignment/complete`, {
    method: 'POST',
    body: JSON.stringify({ foremanWorkerId, workerIds }),
  })
}

export async function listOrderV2History(orderId: string): Promise<OrdersV2HistoryItem[]> {
  return apiRequest<OrdersV2HistoryItem[]>(`/api/orders-v2/orders/${orderId}/history`, {
    method: 'GET',
  })
}
