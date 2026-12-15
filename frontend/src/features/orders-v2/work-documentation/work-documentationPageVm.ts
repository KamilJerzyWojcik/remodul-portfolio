import type {
  OrdersV2ForemanAfterAttempt,
  OrdersV2ForemanAfterPartnerConfirmation,
  OrdersV2WorkDocumentationApproval,
  OrdersV2ForemanBeforeAttempt,
  OrdersV2ForemanWorkflowCroGas,
  OrdersV2ForemanWorkflow,
  OrdersV2ForemanWorkflowAdditionalNote,
  OrdersV2ForemanWorkflowDuringExtraPhoto,
  OrdersV2ForemanWorkflowDuringObject,
  OrdersV2ForemanWorkflowStepPhoto,
  OrdersV2GeneratedWorkDocumentationPdf,
  OrdersV2SealedWorkDocumentationPdf,
  OrdersV2State,
} from '../ordersV2Api'
import { formatLocalDateTimeToMinute } from '../../../shared/services/timeService'
import type { WorkDocumentationCompleteness } from './work-documentationCompleteness'

export type WorkDocumentationPhotoVm = {
  id: string
  previewUrl: string | null
  downloadPath?: string | null
  label: string
  tags: string[]
  contentType: string | null
  completedAt: string | null
}

export type WorkDocumentationPhotoSlotVm = {
  key: string
  label: string
  photo: WorkDocumentationPhotoVm | null
}

export type WorkDocumentationSectionVm = {
  titleKey: string
  statusKey: string
  emptyMessageKey: string
  photos: WorkDocumentationPhotoVm[]
  completeness: WorkDocumentationCompleteness
}

export type WorkDocumentationAttemptTimelineVm = {
  attemptNumber: number
  titleKey: string
  status: 'pending' | 'approved' | 'rejected'
  statusKey: string
  submittedAt: string
  decidedAt: string | null
  decidedByRole: string | null
  decisionNote: string | null
  photos: WorkDocumentationPhotoVm[]
  completeness: WorkDocumentationCompleteness
}

export type WorkDocumentationDuringObjectVm = {
  objectId: string
  name: string
  isClientWarehouse: boolean
  isMissingOnStore: boolean
  isCancelledWithReason: boolean
  cancellationReason: string | null
  cancellationMetaLabel: string | null
  missingOnStoreComment: string | null
  hasWarehouseReceiptSection: boolean
  tag: string | null
  statusLabel: string | null
  shotSlots: WorkDocumentationPhotoSlotVm[]
  extraPhotos: WorkDocumentationPhotoVm[]
  demolitionSection: {
    titleKey: string
    statusKey: string
    emptyMessageKey: string | null
    photoCount: {
      completed: number
      total: number
    }
    shotSlots: WorkDocumentationPhotoSlotVm[]
    extraPhotos: WorkDocumentationPhotoVm[]
    completeness: WorkDocumentationCompleteness
  }
  warehouseReceiptSection: {
    titleKey: string
    statusKey: string
    emptyMessageKey: string | null
    photoCount: {
      completed: number
      total: number
    }
    shotSlots: WorkDocumentationPhotoSlotVm[]
    completeness: WorkDocumentationCompleteness
  } | null
  completeness: WorkDocumentationCompleteness
}

export type WorkDocumentationAdditionalNoteVm = {
  noteId: string
  body: string
  createdAt: string
  addedByRole: string
}

export type WorkDocumentationPageVm = {
  orderId: string
  orderNumber: string
  location: string
  executionDate: string
  clientCompanyName: string
  contractorCompanyName: string
  beforeApprovalState: OrdersV2ForemanWorkflow['beforeApproval']['state'] | 'not_requested'
  canDecideBefore: boolean
  afterReviewState: OrdersV2ForemanAfterPartnerConfirmation['status'] | 'not_sent'
  canDecideAfter: boolean
  beforeApprovedByRole: string | null
  beforeApprovedAt: string | null
  generatedPdfStatus: OrdersV2GeneratedWorkDocumentationPdf['status'] | 'missing'
  coordinatorApprovalState: OrdersV2WorkDocumentationApproval['state'] | 'not_approved'
  isSealed: boolean
  sealedWorkDocumentationPdf: OrdersV2SealedWorkDocumentationPdf | null
  canApprove: boolean
  approvalHintKey: string | null
  bannerKey: string
  completeness: WorkDocumentationCompleteness
  currentBefore: WorkDocumentationSectionVm
  beforeSection: WorkDocumentationSectionVm
  beforeDraft?: {
    attemptNumber: number
    titleKey: string
    statusKey: string
    baseAttemptNumber: number | null
    photos: WorkDocumentationPhotoVm[]
    completeness: WorkDocumentationCompleteness
  } | null
  beforeAttemptsTimeline: WorkDocumentationAttemptTimelineVm[]
  beforeAttempts: WorkDocumentationAttemptTimelineVm[]
  afterDraft?: {
    titleKey: string
    statusKey: string
    baseAttemptNumber: number | null
    photos: WorkDocumentationPhotoVm[]
    completeness: WorkDocumentationCompleteness
  } | null
  afterAttempts: WorkDocumentationAttemptTimelineVm[]
  duringSection: {
    titleKey: string
    statusKey: string
    emptyMessageKey: string
    objects: WorkDocumentationDuringObjectVm[]
    completeness: WorkDocumentationCompleteness
  }
  additionalNotes: WorkDocumentationAdditionalNoteVm[]
  afterSection: WorkDocumentationSectionVm
  croSection: {
    required: boolean
    status: OrdersV2ForemanWorkflowCroGas['status']
    quantityKg: string | null
    photos: WorkDocumentationPhotoSlotVm[]
    canCoordinatorComplete: boolean
  }
}

function collectPhotoLabels(tagValue: string | null | undefined, additionalTags: { value: string }[] = []): string[] {
  return [tagValue?.trim() ?? '', ...additionalTags.map((tag) => tag.value.trim())]
    .filter((value, index, values) => value.length > 0 && values.indexOf(value) === index)
}

function toPhotoVm(
  id: string,
  previewUrl: string | null,
  contentType: string | null,
  tagValue: string | null | undefined,
  additionalTags: { value: string }[] = [],
  fallbackLabel: string,
  completedAt: string | null = null,
  downloadPath: string | null = null,
): WorkDocumentationPhotoVm {
  const tags = collectPhotoLabels(tagValue, additionalTags)

  return {
    id,
    previewUrl,
    downloadPath,
    label: tags[0] ?? fallbackLabel,
    tags: tags.slice(1),
    contentType,
    completedAt,
  }
}

function getCompleteness(count: number, expected?: number): WorkDocumentationCompleteness {
  if (count === 0) return 'waiting'
  if (typeof expected === 'number' && count < expected) return 'partial'
  return 'complete'
}

function buildSectionVm(
  titleKey: string,
  emptyMessageKey: string,
  photos: WorkDocumentationPhotoVm[],
  expected?: number,
): WorkDocumentationSectionVm {
  const completeness = getCompleteness(photos.length, expected)

  return {
    titleKey,
    statusKey:
      completeness === 'complete'
        ? 'ordersV2.workDocumentation.status.complete'
        : completeness === 'partial'
          ? 'ordersV2.workDocumentation.status.partial'
          : 'ordersV2.workDocumentation.status.waiting',
    emptyMessageKey,
    photos,
    completeness,
  }
}

function mapStepPhotos(photos: OrdersV2ForemanWorkflowStepPhoto[] | undefined): WorkDocumentationPhotoVm[] {
  return (photos ?? []).map((photo) =>
    toPhotoVm(
      photo.mediaId,
      photo.previewUrl,
      photo.contentType,
      photo.tagValue,
      photo.additionalTags,
      photo.clientMediaId ?? photo.mediaId,
      photo.completedAt,
    ),
  )
}

function mapBeforeAttempt(attempt: OrdersV2ForemanBeforeAttempt) {
  const photos = mapStepPhotos(attempt.photos)
  return {
    attemptNumber: attempt.attemptNumber,
    titleKey: 'ordersV2.workDocumentation.sections.before',
    status: attempt.status,
    statusKey: `ordersV2.workDocumentation.beforeAttempts.status.${attempt.status}`,
    submittedAt: attempt.submittedAt,
    decidedAt: attempt.decidedAt,
    decidedByRole: attempt.decidedByRole,
    decisionNote: attempt.decisionNote,
    photos,
    completeness: getCompleteness(photos.length),
  }
}

function mapAfterAttempt(attempt: OrdersV2ForemanAfterAttempt) {
  const photos = mapStepPhotos(attempt.photos)
  return {
    attemptNumber: attempt.attemptNumber,
    titleKey: 'ordersV2.workDocumentation.sections.after',
    status: attempt.status,
    statusKey: `ordersV2.workDocumentation.afterAttempts.status.${attempt.status}`,
    submittedAt: attempt.submittedAt,
    decidedAt: attempt.decidedAt,
    decidedByRole: attempt.decidedByRole,
    decisionNote: attempt.decisionNote,
    photos,
    completeness: getCompleteness(photos.length),
  }
}

function mapBeforeDraft(workflow: OrdersV2ForemanWorkflow | null): WorkDocumentationPageVm['beforeDraft'] {
  if (!workflow?.beforeDraft) {
    return null
  }

  const photos = mapStepPhotos(workflow.beforeDraft.photos)
  const titleKey = workflow.beforeDraft.status === 'initial_draft'
    ? 'ordersV2.workDocumentation.beforeDraft.title.initial'
    : 'ordersV2.workDocumentation.beforeDraft.title.resubmission'
  return {
    attemptNumber: workflow.beforeDraft.attemptNumber,
    titleKey,
    statusKey: `ordersV2.workDocumentation.beforeDraft.status.${workflow.beforeDraft.status}`,
    baseAttemptNumber: workflow.beforeDraft.baseAttemptNumber,
    photos,
    completeness: getCompleteness(photos.length),
  }
}

function mapAfterDraft(workflow: OrdersV2ForemanWorkflow | null): WorkDocumentationPageVm['afterDraft'] {
  if (!workflow?.afterDraft) {
    return null
  }

  const photos = mapStepPhotos(workflow.afterDraft.photos)
  const titleKey = workflow.afterDraft.status === 'initial_draft'
    ? 'ordersV2.workDocumentation.beforeDraft.title.initial'
    : 'ordersV2.workDocumentation.beforeDraft.title.resubmission'
  return {
    titleKey,
    statusKey: `ordersV2.workDocumentation.beforeDraft.status.${workflow.afterDraft.status}`,
    baseAttemptNumber: workflow.afterDraft.baseAttemptNumber,
    photos,
    completeness: getCompleteness(photos.length),
  }
}

function mapExtraPhotos(photos: OrdersV2ForemanWorkflowDuringExtraPhoto[] | undefined): WorkDocumentationPhotoVm[] {
  return (photos ?? []).map((photo, index) =>
    toPhotoVm(
      photo.mediaId,
      photo.previewUrl,
      photo.contentType ?? null,
      null,
      [],
      `Zdjecie dodatkowe ${index + 1}`,
      photo.completedAt,
    ),
  )
}

function buildCancellationMetaLabel(object: OrdersV2ForemanWorkflowDuringObject): string | null {
  const formattedCancelledAt = object.cancelledAt
    ? formatLocalDateTimeToMinute(object.cancelledAt, 'pl')
    : null
  const parts = [object.cancelledByRole, formattedCancelledAt]
    .map((part) => part?.trim() ?? '')
    .filter(Boolean)

  return parts.length > 0 ? parts.join(' · ') : null
}

function mapDuringObject(object: OrdersV2ForemanWorkflowDuringObject): WorkDocumentationDuringObjectVm {
  const isMissingOnStore = object.isMissingOnStore === true
  const isCancelledWithReason = object.completionMode === 'cancelled_with_reason'
  const demolitionShotSlots: WorkDocumentationPhotoSlotVm[] = [
    {
      key: 'front',
      label: 'Front',
      photo: object.shots.front.mediaId
        ? toPhotoVm(
          object.shots.front.mediaId,
          object.shots.front.previewUrl,
          object.shots.front.contentType ?? null,
          null,
          [],
          'Front',
          object.shots.front.completedAt,
        )
        : null,
    },
    {
      key: 'left',
      label: 'Left',
      photo: object.shots.left.mediaId
        ? toPhotoVm(
          object.shots.left.mediaId,
          object.shots.left.previewUrl,
          object.shots.left.contentType ?? null,
          null,
          [],
          'Left',
          object.shots.left.completedAt,
        )
        : null,
    },
    {
      key: 'right',
      label: 'Right',
      photo: object.shots.right.mediaId
        ? toPhotoVm(
          object.shots.right.mediaId,
          object.shots.right.previewUrl,
          object.shots.right.contentType ?? null,
          null,
          [],
          'Right',
          object.shots.right.completedAt,
        )
        : null,
    },
    {
      key: 'back',
      label: 'Back',
      photo: object.shots.back.mediaId
        ? toPhotoVm(
          object.shots.back.mediaId,
          object.shots.back.previewUrl,
          object.shots.back.contentType ?? null,
          null,
          [],
          'Back',
          object.shots.back.completedAt,
        )
        : null,
    },
  ]
  const completedDemolitionShots = demolitionShotSlots.filter((slot) => slot.photo !== null).length
  const extraPhotos = mapExtraPhotos(object.extraPhotos)
  const effectiveDemolitionShotSlots = isMissingOnStore || isCancelledWithReason ? [] : demolitionShotSlots
  const effectiveExtraPhotos = isMissingOnStore || isCancelledWithReason ? [] : extraPhotos
  const demolitionCompleteness = isMissingOnStore || isCancelledWithReason
    ? 'complete'
    : getCompleteness(completedDemolitionShots, demolitionShotSlots.length)
  const demolitionEmptyMessageKey = !isMissingOnStore && !isCancelledWithReason && completedDemolitionShots === 0 && extraPhotos.length === 0
    ? 'ordersV2.workDocumentation.empty.objectDemolition'
    : null
  const warehouseReceiptSlots: WorkDocumentationPhotoSlotVm[] = (object.warehouseReceiptSlots ?? []).map((slot) => ({
    key: slot.slotKey,
    label: slot.slotKey === 'nameplate'
      ? 'Tabliczka'
      : slot.slotKey.charAt(0).toUpperCase() + slot.slotKey.slice(1),
    photo: slot.mediaId
      ? toPhotoVm(
        slot.mediaId,
        slot.previewUrl,
        null,
        null,
        [],
        slot.slotKey,
        slot.completedAt,
        slot.previewUrl,
      )
      : null,
  }))
  const hasWarehouseReceiptSection = !isMissingOnStore && !isCancelledWithReason && object.isClientWarehouse === true && (
    object.warehouseReceiptSeries != null || warehouseReceiptSlots.length > 0
  )
  const receiptCompleted = object.warehouseReceiptSeries?.completedSlots
    ?? warehouseReceiptSlots.filter((slot) => slot.photo !== null).length
  const receiptTotal = object.warehouseReceiptSeries?.totalSlots ?? warehouseReceiptSlots.length
  const warehouseReceiptCompleteness = object.warehouseReceiptSeries
    ? getCompleteness(object.warehouseReceiptSeries.completedSlots, object.warehouseReceiptSeries.totalSlots)
    : getCompleteness(receiptCompleted, receiptTotal || undefined)

  return {
    objectId: object.objectId,
    name: object.name,
    isClientWarehouse: object.isClientWarehouse === true,
    isMissingOnStore,
    isCancelledWithReason,
    cancellationReason: isCancelledWithReason ? object.cancellationReason ?? null : null,
    cancellationMetaLabel: isCancelledWithReason ? buildCancellationMetaLabel(object) : null,
    missingOnStoreComment: isMissingOnStore ? 'Obiektu nie ma na sklepie' : null,
    hasWarehouseReceiptSection,
    tag: object.tag ?? null,
    statusLabel: object.statusLabel ?? null,
    shotSlots: effectiveDemolitionShotSlots,
    extraPhotos: effectiveExtraPhotos,
    demolitionSection: {
      titleKey: 'ordersV2.workDocumentation.objectSections.demolition',
      statusKey:
        demolitionCompleteness === 'complete'
          ? 'ordersV2.workDocumentation.status.complete'
          : demolitionCompleteness === 'partial'
            ? 'ordersV2.workDocumentation.status.partial'
            : 'ordersV2.workDocumentation.status.waiting',
      emptyMessageKey: demolitionEmptyMessageKey,
      photoCount: {
        completed: isMissingOnStore || isCancelledWithReason ? 0 : completedDemolitionShots,
        total: isMissingOnStore || isCancelledWithReason ? 0 : demolitionShotSlots.length,
      },
      shotSlots: effectiveDemolitionShotSlots,
      extraPhotos: effectiveExtraPhotos,
      completeness: demolitionCompleteness,
    },
    warehouseReceiptSection: hasWarehouseReceiptSection
      ? {
          titleKey: 'ordersV2.workDocumentation.objectSections.warehouseReceipt',
          statusKey:
            warehouseReceiptCompleteness === 'complete'
              ? 'ordersV2.workDocumentation.status.complete'
              : warehouseReceiptCompleteness === 'partial'
                ? 'ordersV2.workDocumentation.status.partial'
                : 'ordersV2.workDocumentation.status.waiting',
          emptyMessageKey: 'ordersV2.workDocumentation.empty.objectWarehouseReceipt',
          photoCount: {
            completed: receiptCompleted,
            total: receiptTotal,
          },
          shotSlots: warehouseReceiptSlots,
          completeness: warehouseReceiptCompleteness,
        }
      : null,
    completeness: demolitionCompleteness,
  }
}

function mapAdditionalNote(note: OrdersV2ForemanWorkflowAdditionalNote): WorkDocumentationAdditionalNoteVm {
  return {
    noteId: note.noteId,
    body: note.body,
    createdAt: note.createdAt,
    addedByRole: note.addedByRole,
  }
}

function buildBannerKey(
  beforeApprovalState: WorkDocumentationPageVm['beforeApprovalState'],
  generatedPdfStatus: WorkDocumentationPageVm['generatedPdfStatus'],
  coordinatorApprovalState: WorkDocumentationPageVm['coordinatorApprovalState'],
  completeness: WorkDocumentationCompleteness,
  isSealed: boolean,
): string {
  if (isSealed) {
    return 'ordersV2.workDocumentation.banner.sealed'
  }
  if (coordinatorApprovalState === 'invalid') {
    return 'ordersV2.workDocumentation.banner.approvalExpired'
  }
  if (generatedPdfStatus === 'stale') {
    return 'ordersV2.workDocumentation.banner.pdfStale'
  }
  if (beforeApprovalState === 'pending') {
    return 'ordersV2.workDocumentation.banner.beforePending'
  }
  if (coordinatorApprovalState === 'approved' && generatedPdfStatus === 'current' && completeness === 'complete') {
    return 'ordersV2.workDocumentation.banner.approved'
  }
  return 'ordersV2.workDocumentation.banner.waiting'
}

function buildApprovalHintKey({
  canCoordinatorComplete,
  completeness,
  generatedPdfStatus,
}: {
  canCoordinatorComplete: boolean
  completeness: WorkDocumentationCompleteness
  generatedPdfStatus: WorkDocumentationPageVm['generatedPdfStatus']
}): string {
  if (completeness !== 'complete') {
    return 'ordersV2.workDocumentation.approvalHints.foreman'
  }
  if (canCoordinatorComplete) {
    return 'ordersV2.workDocumentation.approvalHints.confirmCro'
  }
  if (generatedPdfStatus === 'missing') {
    return 'ordersV2.workDocumentation.approvalHints.generatePdf'
  }
  if (generatedPdfStatus === 'stale') {
    return 'ordersV2.workDocumentation.approvalHints.regeneratePdf'
  }
  return 'ordersV2.workDocumentation.approvalHints.unavailable'
}

export function buildWorkDocumentationPageVm({
  details,
  workflow,
}: {
  details: OrdersV2State
  workflow: OrdersV2ForemanWorkflow | null
}): WorkDocumentationPageVm {
  const currentBefore = buildSectionVm(
    'ordersV2.workDocumentation.sections.before',
    'ordersV2.workDocumentation.empty.before',
    mapStepPhotos(workflow?.beforePhotos),
  )
  const beforeDraft = mapBeforeDraft(workflow)
  const beforeAttemptsTimeline = (workflow?.beforeAttempts ?? []).map(mapBeforeAttempt)
  const afterDraft = mapAfterDraft(workflow)
  const afterAttempts = (workflow?.afterAttempts ?? []).map(mapAfterAttempt)
  const duringObjects = (workflow?.duringObjects ?? []).map(mapDuringObject)
  const additionalNotes = (workflow?.additionalNotes ?? []).map(mapAdditionalNote)
  const duringCompleteness = getCompleteness(
    duringObjects.filter((item) => item.completeness === 'complete').length,
    duringObjects.length > 0 ? duringObjects.length : undefined,
  )
  const afterSection = buildSectionVm(
    'ordersV2.workDocumentation.sections.after',
    'ordersV2.workDocumentation.empty.after',
    mapStepPhotos(workflow?.afterPhotos),
  )
  const sectionStates = [currentBefore.completeness, duringCompleteness, afterSection.completeness]
  const completeness: WorkDocumentationCompleteness = sectionStates.every((state) => state === 'complete')
    ? 'complete'
    : sectionStates.some((state) => state === 'partial' || state === 'complete')
      ? 'partial'
      : 'waiting'
  const beforeApprovalState = workflow?.beforeApproval.state ?? 'not_requested'
  const availableActions = workflow?.workflowProgress.availableActions ?? []
  const canDecideBefore = availableActions.includes('confirm_before')
  const afterReviewState = workflow?.afterPartnerConfirmation?.status ?? 'not_sent'
  const canDecideAfter = availableActions.includes('confirm_after') || availableActions.includes('reject_after')
  const beforeApprovedByRole = beforeApprovalState === 'approved'
    ? (workflow?.beforeApproval.approvedByRole ?? null)
    : null
  const beforeApprovedAt = beforeApprovalState === 'approved'
    ? (workflow?.beforeApproval.approvedAt ?? null)
    : null
  const generatedWorkDocumentationPdf =
    details.stageData?.invoice?.generatedWorkDocumentationPdf
    ?? details.stageData?.execution.generatedWorkDocumentationPdf
    ?? null
  const workDocumentationApproval =
    details.stageData?.invoice?.workDocumentationApproval
    ?? details.stageData?.execution.workDocumentationApproval
    ?? null
  const sealedWorkDocumentationPdf =
    details.stageData?.invoice?.sealedWorkDocumentationPdf
    ?? details.stageData?.execution?.sealedWorkDocumentationPdf
    ?? null
  const isSealed = sealedWorkDocumentationPdf !== null
  const generatedPdfStatus = generatedWorkDocumentationPdf?.status ?? 'missing'
  const coordinatorApprovalState = workDocumentationApproval?.state ?? 'not_approved'
  const croGas = workflow?.croGas ?? {
    required: false,
    status: 'not_required' as const,
    quantityKg: null,
    isBlockingDuringCompletion: false,
    blockingReason: null,
    photos: {
      nameplate: null,
      scaleWithCylinder: null,
    },
  }
  const croPhotosUseProtectedPreview =
    croGas.authority === 'coordinator' || croGas.status === 'confirmed_by_coordinator'
  const canCoordinatorComplete = croGas.required && croGas.status === 'deferred_to_coordinator' && !croGas.quantityKg
  const isCoordinatorApproved = coordinatorApprovalState === 'approved'
  const canApprove =
    !isSealed
    && !isCoordinatorApproved
    && generatedPdfStatus === 'current'
    && completeness === 'complete'
    && !canCoordinatorComplete
  const approvalHintKey = canApprove || isSealed || isCoordinatorApproved
    ? null
    : buildApprovalHintKey({ canCoordinatorComplete, completeness, generatedPdfStatus })

  return {
    orderId: details.orderId,
    orderNumber: details.orderNumber,
    location: details.location,
    executionDate: details.executionDate,
    clientCompanyName: details.clientCompanyName,
    contractorCompanyName: details.contractorCompanyName,
    beforeApprovalState,
    canDecideBefore,
    afterReviewState,
    canDecideAfter,
    beforeApprovedByRole,
    beforeApprovedAt,
    generatedPdfStatus,
    coordinatorApprovalState,
    isSealed,
    sealedWorkDocumentationPdf,
    canApprove,
    approvalHintKey,
    bannerKey: buildBannerKey(beforeApprovalState, generatedPdfStatus, coordinatorApprovalState, completeness, isSealed),
    completeness,
    currentBefore,
    beforeSection: currentBefore,
    beforeDraft,
    beforeAttemptsTimeline,
    beforeAttempts: beforeAttemptsTimeline,
    afterDraft,
    afterAttempts,
    duringSection: {
      titleKey: 'ordersV2.workDocumentation.sections.during',
      statusKey:
        duringCompleteness === 'complete'
          ? 'ordersV2.workDocumentation.status.complete'
          : duringCompleteness === 'partial'
            ? 'ordersV2.workDocumentation.status.partial'
            : 'ordersV2.workDocumentation.status.waiting',
      emptyMessageKey: 'ordersV2.workDocumentation.empty.during',
      objects: duringObjects,
      completeness: duringCompleteness,
    },
    additionalNotes,
    afterSection,
    croSection: {
      required: croGas.required,
      status: croGas.status,
      quantityKg: croGas.quantityKg,
      photos: [
        {
          key: 'nameplate',
          label: 'Tabliczka znamionowa',
          photo: croGas.photos.nameplate
            ? toPhotoVm(
              croGas.photos.nameplate.mediaId,
              croGas.photos.nameplate.previewUrl,
              croGas.photos.nameplate.contentType,
              null,
              [],
              'Tabliczka znamionowa',
              croGas.photos.nameplate.completedAt,
              croPhotosUseProtectedPreview ? croGas.photos.nameplate.previewUrl : null,
            )
            : null,
        },
        {
          key: 'scaleWithCylinder',
          label: 'Waga z butla',
          photo: croGas.photos.scaleWithCylinder
            ? toPhotoVm(
              croGas.photos.scaleWithCylinder.mediaId,
              croGas.photos.scaleWithCylinder.previewUrl,
              croGas.photos.scaleWithCylinder.contentType,
              null,
              [],
              'Waga z butla',
              croGas.photos.scaleWithCylinder.completedAt,
              croPhotosUseProtectedPreview ? croGas.photos.scaleWithCylinder.previewUrl : null,
            )
            : null,
        },
      ],
      canCoordinatorComplete,
    },
  }
}
