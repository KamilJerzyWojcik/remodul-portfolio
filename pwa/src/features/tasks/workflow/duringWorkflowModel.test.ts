import { describe, expect, test } from 'vitest'
import {
  buildDuringOverview,
  createEmptyDuringWorkflowDraft,
  createObjectDraft,
  mergeCro,
  mergeObject,
  toObjectPayload,
} from './duringWorkflowModel'
import type { PwaTaskWorkflow, PwaTaskWorkflowDuringObject } from './workflowTypes'

function createRemoteObject(
  overrides: Partial<PwaTaskWorkflowDuringObject> = {},
): PwaTaskWorkflowDuringObject {
  return {
    objectId: 'object-1',
    name: 'Agregat 1',
    isClientWarehouse: false,
    shots: {
      front: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null, contentType: null },
      left: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null, contentType: null },
      right: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null, contentType: null },
      back: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null, contentType: null },
    },
    extraPhotos: [],
    ...overrides,
  }
}

function createWorkflow(overrides: Partial<PwaTaskWorkflow> = {}): PwaTaskWorkflow {
  return {
    orderId: 'order-1',
    foremanWorkflowStatus: 'W_REALIZACJI',
    stepStatuses: {
      before: 'done',
      during: 'current',
      after: 'blocked',
    },
    workflowProgress: {
      version: 1,
      currentStep: 'during',
      steps: [],
      availableActions: [],
    },
    beforeApproval: {
      state: 'approved',
      submittedAt: '2026-04-10T10:20:00.000Z',
      approvedByRole: 'Koordynator',
      approvedAt: '2026-04-10T10:25:00.000Z',
    },
    latestBeforeAttempt: null,
    beforeDraft: null,
    duringObjects: [],
    croGas: {
      required: true,
      status: 'pending_measurement',
      quantityKg: null,
      isBlockingDuringCompletion: true,
      blockingReason: 'Gaz do CRO wymaga uzupelnienia.',
      photos: {
        nameplate: null,
        scaleWithCylinder: null,
      },
    },
    ...overrides,
  }
}

describe('duringWorkflowModel', () => {
  test('blocks required object shots until the object has a real name', () => {
    const draft = createObjectDraft('local-object-1')

    const detail = mergeObject(null, draft)

    expect(detail).not.toBeNull()
    expect(detail?.canCaptureRequiredShots).toBe(false)
    expect(detail?.nextRequiredShotKey).toBeNull()
    expect(detail?.primaryAction.kind).toBe('start-required')
    expect(detail?.primaryAction.enabled).toBe(false)
    expect(detail?.requiredProgressLabel).toBe('0/4')
    expect(detail?.requiredShots.every((shot) => !shot.done)).toBe(true)
    expect(detail?.requiredShots).toEqual([
      expect.objectContaining({ key: 'front', interactionKind: 'locked' }),
      expect.objectContaining({ key: 'right', interactionKind: 'locked' }),
      expect.objectContaining({ key: 'left', interactionKind: 'locked' }),
      expect.objectContaining({ key: 'back', interactionKind: 'locked' }),
    ])
  })

  test('advances the cursor past a locally captured shot to the next empty slot (offline-first)', () => {
    const draft = createObjectDraft('local-object-1')
    draft.name = 'Skraplacz 4'
    draft.shots.front = {
      clientPhotoId: 'front-1',
      blobKey: 'blob-front-1',
      previewUrl: 'blob:front',
      file: null,
      mediaId: null,
      contentType: 'image/jpeg',
      syncState: 'local',
      syncError: null,
      completedAt: '2026-04-14T09:00:00.000Z',
    }

    const detail = mergeObject(null, draft)

    expect(detail?.requiredProgressLabel).toBe('1/4')
    expect(detail?.nextRequiredShotKey).toBe('right')
    expect(detail?.primaryAction).toEqual({
      kind: 'continue-required',
      enabled: true,
      shotKey: 'right',
    })
    expect(detail?.requiredShots).toEqual([
      expect.objectContaining({ key: 'front', done: false, status: 'pending', interactionKind: 'preview' }),
      expect.objectContaining({ key: 'right', interactionKind: 'next' }),
      expect.objectContaining({ key: 'left', interactionKind: 'locked' }),
      expect.objectContaining({ key: 'back', interactionKind: 'locked' }),
    ])
  })

  test('counts an offline-queued shot as captured so the series can continue without a sync', () => {
    const draft = createObjectDraft('local-object-1')
    draft.name = 'Skraplacz 4'
    draft.shots.front = {
      clientPhotoId: 'front-1',
      blobKey: 'blob-front-1',
      previewUrl: 'blob:front',
      file: null,
      mediaId: null,
      contentType: 'image/jpeg',
      syncState: 'queued',
      syncError: null,
      completedAt: '2026-04-14T09:00:00.000Z',
    }

    const detail = mergeObject(null, draft)

    expect(detail?.requiredProgressLabel).toBe('1/4')
    expect(detail?.nextRequiredShotKey).toBe('right')
    expect(detail?.requiredShots[0]).toMatchObject({ key: 'front', done: false, interactionKind: 'preview' })
    expect(detail?.requiredShots[1]).toMatchObject({ key: 'right', interactionKind: 'next' })
  })

  test('keeps a locally synced shot pending until the remote read model confirms it', () => {
    const draft = createObjectDraft('local-object-1')
    draft.name = 'Skraplacz 4'
    draft.shots.front = {
      clientPhotoId: 'front-1',
      blobKey: 'blob-front-1',
      previewUrl: 'blob:front',
      file: null,
      mediaId: 'media-front-1',
      contentType: 'image/jpeg',
      syncState: 'synced',
      syncError: null,
      completedAt: '2026-04-14T09:00:00.000Z',
    }

    const detail = mergeObject(null, draft)

    expect(detail?.requiredProgressLabel).toBe('1/4')
    expect(detail?.requiredShots[0]).toMatchObject({
      key: 'front',
      done: false,
      status: 'pending',
      interactionKind: 'preview',
    })
    expect(detail?.nextRequiredShotKey).toBe('right')
  })

  test('marks an errored local shot as unconfirmed and keeps it as the next required step', () => {
    const draft = createObjectDraft('local-object-1')
    draft.name = 'Skraplacz 4'
    draft.shots.front = {
      clientPhotoId: 'front-1',
      blobKey: 'blob-front-1',
      previewUrl: 'blob:front',
      file: null,
      mediaId: null,
      contentType: 'image/jpeg',
      syncState: 'error',
      syncError: 'upload failed',
      completedAt: '2026-04-14T09:00:00.000Z',
    }

    const detail = mergeObject(null, draft)

    expect(detail?.requiredProgressLabel).toBe('0/4')
    expect(detail?.nextRequiredShotKey).toBe('front')
    expect(detail?.requiredShots[0]).toMatchObject({
      key: 'front',
      done: false,
      status: 'error',
      syncError: 'upload failed',
      interactionKind: 'next',
    })
  })

  test('marks an object as done only after all four required shots are confirmed by the remote workflow', () => {
    const detail = mergeObject(createRemoteObject({
      objectId: 'local-object-1',
      name: 'Skraplacz 4',
      isClientWarehouse: true,
      shots: {
        front: { status: 'done', mediaId: 'front-1', clientMediaId: 'front-1', previewUrl: '/front.jpg', storedPath: null, completedAt: '2026-04-14T09:00:00.000Z', contentType: 'image/jpeg' },
        left: { status: 'done', mediaId: 'left-1', clientMediaId: 'left-1', previewUrl: '/left.jpg', storedPath: null, completedAt: '2026-04-14T09:01:00.000Z', contentType: 'image/jpeg' },
        right: { status: 'done', mediaId: 'right-1', clientMediaId: 'right-1', previewUrl: '/right.jpg', storedPath: null, completedAt: '2026-04-14T09:02:00.000Z', contentType: 'image/jpeg' },
        back: { status: 'done', mediaId: 'back-1', clientMediaId: 'back-1', previewUrl: '/back.jpg', storedPath: null, completedAt: '2026-04-14T09:03:00.000Z', contentType: 'image/jpeg' },
      },
    }), null)
    const overview = buildDuringOverview(
      createWorkflow({
        duringObjects: [
          createRemoteObject({
            objectId: 'local-object-1',
            name: 'Skraplacz 4',
            isClientWarehouse: true,
            shots: {
              front: { status: 'done', mediaId: 'front-1', clientMediaId: 'front-1', previewUrl: '/front.jpg', storedPath: null, completedAt: '2026-04-14T09:00:00.000Z', contentType: 'image/jpeg' },
              left: { status: 'done', mediaId: 'left-1', clientMediaId: 'left-1', previewUrl: '/left.jpg', storedPath: null, completedAt: '2026-04-14T09:01:00.000Z', contentType: 'image/jpeg' },
              right: { status: 'done', mediaId: 'right-1', clientMediaId: 'right-1', previewUrl: '/right.jpg', storedPath: null, completedAt: '2026-04-14T09:02:00.000Z', contentType: 'image/jpeg' },
              back: { status: 'done', mediaId: 'back-1', clientMediaId: 'back-1', previewUrl: '/back.jpg', storedPath: null, completedAt: '2026-04-14T09:03:00.000Z', contentType: 'image/jpeg' },
            },
          }),
        ],
      }),
      {
        objects: {},
        cro: {
          status: 'deferred_to_coordinator',
          quantityKg: '',
          photos: {},
          syncState: 'synced',
          syncError: null,
          pendingMutationId: null,
        },
      },
    )

    expect(detail?.badge).toBe('Magazyn klienta')
    expect(detail?.requiredProgressLabel).toBe('4/4')
    expect(detail?.nextRequiredShotKey).toBeNull()
    expect(detail?.primaryAction).toEqual({
      kind: 'add-extra-photo',
      enabled: true,
      shotKey: null,
    })
    expect(detail?.requiredShots.every((shot) => shot.done)).toBe(true)
    expect(detail?.requiredShots.every((shot) => shot.interactionKind === 'preview')).toBe(true)
    expect(detail?.canAddExtraPhotos).toBe(true)
    expect(overview.todoItems).toEqual([])
    expect(overview.doneItems).toEqual([
      expect.objectContaining({
        objectId: 'local-object-1',
        name: 'Skraplacz 4',
        badge: 'Magazyn klienta',
        done: true,
      }),
    ])
    expect(overview.canComplete).toBe(true)
  })

  test('treats disposal objects as regular demolition objects with a disposal badge and required photos', () => {
    const disposalObject = createRemoteObject({
      objectId: 'disposal-object-1',
      name: 'Stare kasetony 1/2',
      isClientWarehouse: false,
      tag: 'Utylizacja',
      statusLabel: 'Do utylizacji',
    })

    const detail = mergeObject(disposalObject, null)
    const overview = buildDuringOverview(
      createWorkflow({
        duringObjects: [disposalObject],
        croGas: {
          required: false,
          status: 'not_required',
          quantityKg: null,
          isBlockingDuringCompletion: false,
          blockingReason: null,
          photos: {
            nameplate: null,
            scaleWithCylinder: null,
          },
        },
      }),
      createEmptyDuringWorkflowDraft(),
    )

    expect(detail?.isClientWarehouse).toBe(false)
    expect(detail?.badge).toBe('Utylizacja')
    expect(detail?.requiredShots).toHaveLength(4)
    expect(detail?.requiredProgressLabel).toBe('0/4')
    expect(overview.todoItems).toEqual([
      expect.objectContaining({
        objectId: 'disposal-object-1',
        name: 'Stare kasetony 1/2',
        badge: 'Utylizacja',
        done: false,
      }),
    ])
    expect(overview.canComplete).toBe(false)
  })

  test('marks a missing-on-store object as done without deleting shot-based progress', () => {
    const missingObject = createRemoteObject({
      objectId: 'missing-object-1',
      name: 'Agregat z planu',
      isMissingOnStore: true,
    })
    const detail = mergeObject(missingObject, null)
    const overview = buildDuringOverview(
      createWorkflow({
        duringObjects: [missingObject],
        croGas: {
          required: false,
          status: 'not_required',
          quantityKg: null,
          isBlockingDuringCompletion: false,
          blockingReason: null,
          photos: {
            nameplate: null,
            scaleWithCylinder: null,
          },
        },
      }),
      createEmptyDuringWorkflowDraft(),
    )

    expect(detail?.isMissingOnStore).toBe(true)
    expect(detail?.requiredShots).toHaveLength(0)
    expect(detail?.canAddExtraPhotos).toBe(false)
    expect(overview.todoItems).toEqual([])
    expect(overview.doneItems).toEqual([
      expect.objectContaining({
        objectId: 'missing-object-1',
        badge: 'Zaliczone wyjątkiem',
        done: true,
      }),
    ])
    expect(overview.canComplete).toBe(true)
    expect(toObjectPayload(missingObject, null)).toMatchObject({
      objectId: 'missing-object-1',
      isMissingOnStore: true,
    })
  })

  test('treats cancelled-with-reason object as complete and hides photos', () => {
    const cancelledObject = createRemoteObject({
      objectId: 'cancelled-object-1',
      name: 'Agregat niedostepny',
      completionMode: 'cancelled_with_reason',
      cancellationReason: 'Klient nie udostepnil obiektu.',
      cancelledAt: '2026-04-14T09:10:00.000Z',
      cancelledByRole: 'podwykonawca',
      shots: {
        front: { status: 'done', mediaId: 'front-1', clientMediaId: 'front-1', previewUrl: '/front.jpg', storedPath: null, completedAt: '2026-04-14T09:00:00.000Z', contentType: 'image/jpeg' },
        left: { status: 'done', mediaId: 'left-1', clientMediaId: 'left-1', previewUrl: '/left.jpg', storedPath: null, completedAt: '2026-04-14T09:01:00.000Z', contentType: 'image/jpeg' },
        right: { status: 'done', mediaId: 'right-1', clientMediaId: 'right-1', previewUrl: '/right.jpg', storedPath: null, completedAt: '2026-04-14T09:02:00.000Z', contentType: 'image/jpeg' },
        back: { status: 'done', mediaId: 'back-1', clientMediaId: 'back-1', previewUrl: '/back.jpg', storedPath: null, completedAt: '2026-04-14T09:03:00.000Z', contentType: 'image/jpeg' },
      },
      extraPhotos: [
        {
          mediaId: 'extra-1',
          clientMediaId: 'extra-1',
          previewUrl: '/extra.jpg',
          storedPath: null,
          contentType: 'image/jpeg',
          completedAt: '2026-04-14T09:04:00.000Z',
        },
      ],
    })
    const detail = mergeObject(cancelledObject, null)
    const overview = buildDuringOverview(
      createWorkflow({
        duringObjects: [cancelledObject],
        croGas: {
          required: false,
          status: 'not_required',
          quantityKg: null,
          isBlockingDuringCompletion: false,
          blockingReason: null,
          photos: {
            nameplate: null,
            scaleWithCylinder: null,
          },
        },
      }),
      createEmptyDuringWorkflowDraft(),
    )

    expect(detail?.isCancelledWithReason).toBe(true)
    expect(detail?.cancellationReason).toBe('Klient nie udostepnil obiektu.')
    expect(detail?.badge).toBe('Zaliczone bez zdjęć')
    expect(detail?.requiredShots).toHaveLength(0)
    expect(detail?.extraPhotos).toHaveLength(0)
    expect(detail?.canAddExtraPhotos).toBe(false)
    expect(overview.doneItems).toEqual([
      expect.objectContaining({
        objectId: 'cancelled-object-1',
        badge: 'Zaliczone bez zdjęć',
        done: true,
      }),
    ])
    expect(toObjectPayload(cancelledObject, null)).toMatchObject({
      objectId: 'cancelled-object-1',
      completionMode: 'cancelled_with_reason',
      cancellationReason: 'Klient nie udostepnil obiektu.',
      extraPhotos: [],
    })
  })

  test('uses server cancellation metadata after a synced local cancellation', () => {
    const remoteObject = createRemoteObject({
      objectId: 'cancelled-object-1',
      name: 'Agregat niedostepny',
      completionMode: 'cancelled_with_reason',
      cancellationReason: 'Klient nie udostepnil obiektu.',
      cancelledAt: '2026-04-14T09:10:00.000Z',
      cancelledByRole: 'Pracownik',
    })
    const syncedDraft = {
      ...createObjectDraft('cancelled-object-1'),
      name: 'Agregat niedostepny',
      completionMode: 'cancelled_with_reason' as const,
      cancellationReason: 'Klient nie udostepnil obiektu.',
      cancelledAt: '2026-04-14T09:09:30.000Z',
      cancelledByRole: null,
      isLocalOnly: false,
      syncState: 'synced' as const,
    }

    const detail = mergeObject(remoteObject, syncedDraft)

    expect(detail?.cancelledByRole).toBe('Pracownik')
    expect(detail?.cancelledAt).toBe('2026-04-14T09:10:00.000Z')
  })

  test('restores shot-based progress after unchecking missing-on-store', () => {
    const draft = createObjectDraft('object-1')
    draft.name = 'Agregat z planu'
    draft.isLocalOnly = false
    draft.syncState = 'syncing'
    draft.isMissingOnStore = false

    const detail = mergeObject(createRemoteObject({
      objectId: 'object-1',
      name: 'Agregat z planu',
      isMissingOnStore: true,
    }), draft)

    expect(detail?.isMissingOnStore).toBe(false)
    expect(detail?.requiredProgressLabel).toBe('0/4')
    expect(detail?.requiredShots).toHaveLength(4)
    expect(detail?.primaryAction).toMatchObject({
      kind: 'start-required',
      enabled: true,
      shotKey: 'front',
    })
  })

  test('numbers extra photos after existing remote photos instead of restarting from one', () => {
    const draft = createObjectDraft('object-1')
    draft.name = 'Skraplacz 4'
    draft.extraPhotos = [
      {
        clientPhotoId: 'extra-local-1',
        blobKey: 'blob-extra-1',
        previewUrl: 'blob:extra-1',
        file: null,
        mediaId: null,
        contentType: 'image/jpeg',
        syncState: 'local',
        syncError: null,
        completedAt: '2026-04-14T09:05:00.000Z',
      },
    ]

    const detail = mergeObject(createRemoteObject({
      objectId: 'object-1',
      extraPhotos: [
        {
          mediaId: 'remote-extra-1',
          clientMediaId: 'remote-extra-1',
          previewUrl: '/api/media/remote-extra-1',
          storedPath: null,
          contentType: 'image/jpeg',
          completedAt: '2026-04-14T09:04:00.000Z',
        },
      ],
    }), draft)

    expect(detail?.extraPhotos).toEqual([
      expect.objectContaining({ label: 'Dodatkowe zdjęcie 1' }),
      expect.objectContaining({ label: 'Dodatkowe zdjęcie 2' }),
    ])
  })

  test('deduplicates a synced local extra photo when the remote read model already contains the same media', () => {
    const draft = createObjectDraft('object-1')
    draft.name = 'Skraplacz 4'
    draft.extraPhotos = [
      {
        clientPhotoId: 'extra-local-1',
        blobKey: 'blob-extra-1',
        previewUrl: 'blob:extra-1',
        file: null,
        mediaId: 'media-extra-1',
        contentType: 'image/jpeg',
        syncState: 'synced',
        syncError: null,
        completedAt: '2026-04-14T09:05:00.000Z',
      },
    ]

    const detail = mergeObject(createRemoteObject({
      objectId: 'object-1',
      extraPhotos: [
        {
          mediaId: 'media-extra-1',
          clientMediaId: 'extra-local-1',
          previewUrl: '/api/media/media-extra-1',
          storedPath: null,
          contentType: 'image/jpeg',
          completedAt: '2026-04-14T09:05:00.000Z',
        },
      ],
    }), draft)

    expect(detail?.extraPhotos).toEqual([
      expect.objectContaining({
        id: 'media-extra-1',
        label: 'Dodatkowe zdjęcie 1',
        previewUrl: 'blob:extra-1',
        source: 'local',
        canReplace: true,
      }),
    ])
  })

  test('deduplicates synced local extra photos in the completion payload when the same media is already remote', () => {
    const draft = createObjectDraft('object-1')
    draft.name = 'Skraplacz 4'
    draft.extraPhotos = [
      {
        clientPhotoId: 'extra-local-1',
        blobKey: 'blob-extra-1',
        previewUrl: 'blob:extra-1',
        file: null,
        mediaId: 'media-extra-1',
        contentType: 'image/jpeg',
        syncState: 'synced',
        syncError: null,
        completedAt: '2026-04-14T09:05:00.000Z',
      },
    ]

    const payload = toObjectPayload(createRemoteObject({
      objectId: 'object-1',
      extraPhotos: [
        {
          mediaId: 'media-extra-1',
          clientMediaId: 'extra-local-1',
          previewUrl: '/api/media/media-extra-1',
          storedPath: null,
          contentType: 'image/jpeg',
          completedAt: '2026-04-14T09:05:00.000Z',
        },
      ],
    }), draft)

    expect(payload.extraPhotos).toEqual([
      {
        clientPhotoId: 'extra-local-1',
        mediaId: 'media-extra-1',
      },
    ])
  })

  test('uses the refreshed remote client-warehouse flag again after a synced draft round-trip', () => {
    const draft = createObjectDraft('object-1')
    draft.name = 'Skraplacz 4'
    draft.isLocalOnly = false
    draft.isClientWarehouse = true
    draft.syncState = 'synced'

    const detail = mergeObject(createRemoteObject({
      objectId: 'object-1',
      name: 'Skraplacz 4',
      isClientWarehouse: false,
    }), draft)

    expect(detail?.isClientWarehouse).toBe(false)
    expect(detail?.badge).toBeNull()
  })

  test('marks a remote foreman-created object as deletable', () => {
    const detail = mergeObject(createRemoteObject({
      objectId: 'object-1',
      name: 'Foreman added',
      createdByRole: 'foreman',
    }), null)

    expect(detail?.canDelete).toBe(true)
  })

  test('marks a remote specialist-created object as not deletable', () => {
    const detail = mergeObject(createRemoteObject({
      objectId: 'object-1',
      name: 'Specialist preset',
      createdByRole: 'specialist',
    }), null)

    expect(detail?.canDelete).toBe(false)
  })

  test('keeps a remote specialist-created object not deletable after local identity edits', () => {
    const draft = createObjectDraft('object-1')
    draft.name = 'Specialist preset'
    draft.isClientWarehouse = true
    draft.isMissingOnStore = true

    const detail = mergeObject(createRemoteObject({
      objectId: 'object-1',
      name: 'Specialist preset',
      createdByRole: 'specialist',
    }), draft)

    expect(detail?.canDelete).toBe(false)
  })

  test('keeps a synced remote specialist-created object not deletable after a flushed identity edit', () => {
    const draft = createObjectDraft('object-1')
    draft.name = 'Specialist preset'
    draft.isClientWarehouse = true
    draft.isLocalOnly = false
    draft.syncState = 'synced'

    const detail = mergeObject(createRemoteObject({
      objectId: 'object-1',
      name: 'Specialist preset',
      isClientWarehouse: true,
      createdByRole: 'specialist',
    }), draft)

    expect(detail?.canDelete).toBe(false)
  })

  test('keeps a remote foreman-created object deletable after local identity edits', () => {
    const draft = createObjectDraft('object-1')
    draft.name = 'Foreman added'
    draft.isClientWarehouse = true
    draft.isMissingOnStore = true

    const detail = mergeObject(createRemoteObject({
      objectId: 'object-1',
      name: 'Foreman added',
      createdByRole: 'foreman',
    }), draft)

    expect(detail?.canDelete).toBe(true)
  })

  test('marks a local-only draft (never synced) as deletable so foreman can drop typos offline', () => {
    const draft = createObjectDraft('local-object-1')
    draft.name = 'Pomylka'
    draft.isLocalOnly = true

    const detail = mergeObject(null, draft)

    expect(detail?.canDelete).toBe(true)
  })

  test('keeps the foreman cleared name empty instead of bouncing back to the remote name after a synced edit', () => {
    const draft = createObjectDraft('object-1')
    draft.name = ''
    draft.isLocalOnly = false
    draft.syncState = 'local'

    const detail = mergeObject(createRemoteObject({
      objectId: 'object-1',
      name: 'Skraplacz 4',
    }), draft)

    expect(detail?.name).toBe('')
  })

  test('keeps the local client-warehouse flag while the object is still syncing', () => {
    const draft = createObjectDraft('object-1')
    draft.name = 'Skraplacz 4'
    draft.isLocalOnly = false
    draft.isClientWarehouse = true
    draft.syncState = 'syncing'

    const detail = mergeObject(createRemoteObject({
      objectId: 'object-1',
      name: 'Skraplacz 4',
      isClientWarehouse: false,
    }), draft)

    expect(detail?.isClientWarehouse).toBe(true)
    expect(detail?.badge).toBe('Magazyn klienta')
  })

  test('treats measured and delegated CRO as completion-ready and exposes existing data', () => {
    const measuredCro = mergeCro(
      {
        required: true,
        status: 'measured',
        quantityKg: '12.5',
        isBlockingDuringCompletion: false,
        blockingReason: null,
        photos: {
          nameplate: {
            mediaId: 'media-nameplate-1',
            clientMediaId: 'cro-nameplate-1',
            previewUrl: '/api/media/nameplate',
            storedPath: null,
            contentType: 'image/jpeg',
            completedAt: '2026-04-14T09:00:00.000Z',
          },
          scaleWithCylinder: {
            mediaId: 'media-scale-1',
            clientMediaId: 'cro-scale-1',
            previewUrl: '/api/media/scale',
            storedPath: null,
            contentType: 'image/jpeg',
            completedAt: '2026-04-14T09:01:00.000Z',
          },
        },
      },
      null,
    )

    const delegatedOverview = buildDuringOverview(
      createWorkflow({
        croGas: {
          required: true,
          status: 'deferred_to_coordinator',
          quantityKg: null,
          isBlockingDuringCompletion: false,
          blockingReason: null,
          photos: {
            nameplate: null,
            scaleWithCylinder: null,
          },
        },
      }),
      createEmptyDuringWorkflowDraft(),
    )

    expect(measuredCro.hasAnyData).toBe(true)
    expect(measuredCro.status).toBe('measured')
    expect(measuredCro.photos.every((photo) => photo.done)).toBe(true)
    expect(delegatedOverview.croRow?.done).toBe(true)
  })
})
