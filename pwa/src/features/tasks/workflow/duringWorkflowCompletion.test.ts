import { describe, expect, test } from 'vitest'
import { buildDuringWorkflowCompletionPayload } from './duringWorkflowCompletion'
import { createObjectDraft } from './duringWorkflowModel'
import type { PwaTaskWorkflow } from './workflowTypes'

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
    duringObjects: [
      {
        objectId: 'object-1',
        name: 'Agregat 1',
        isClientWarehouse: false,
        shots: {
          front: { status: 'done', mediaId: 'media-front-1', clientMediaId: 'front-1', previewUrl: null, storedPath: null, completedAt: '2026-04-14T09:00:00.000Z', contentType: 'image/jpeg' },
          left: { status: 'done', mediaId: 'media-left-1', clientMediaId: 'left-1', previewUrl: null, storedPath: null, completedAt: '2026-04-14T09:01:00.000Z', contentType: 'image/jpeg' },
          right: { status: 'done', mediaId: 'media-right-1', clientMediaId: 'right-1', previewUrl: null, storedPath: null, completedAt: '2026-04-14T09:02:00.000Z', contentType: 'image/jpeg' },
          back: { status: 'done', mediaId: 'media-back-1', clientMediaId: 'back-1', previewUrl: null, storedPath: null, completedAt: '2026-04-14T09:03:00.000Z', contentType: 'image/jpeg' },
        },
        extraPhotos: [
          {
            mediaId: 'media-extra-1',
            clientMediaId: 'extra-1',
            previewUrl: null,
            storedPath: null,
            contentType: 'image/jpeg',
            completedAt: '2026-04-14T09:04:00.000Z',
          },
        ],
      },
    ],
    croGas: {
      required: true,
      status: 'measured',
      quantityKg: '12.3',
      isBlockingDuringCompletion: false,
      blockingReason: null,
      photos: {
        nameplate: {
          mediaId: 'media-nameplate-1',
          clientMediaId: 'cro-nameplate-1',
          previewUrl: null,
          storedPath: null,
          contentType: 'image/jpeg',
          completedAt: '2026-04-14T09:05:00.000Z',
        },
        scaleWithCylinder: {
          mediaId: 'media-scale-1',
          clientMediaId: 'cro-scale-1',
          previewUrl: null,
          storedPath: null,
          contentType: 'image/jpeg',
          completedAt: '2026-04-14T09:06:00.000Z',
        },
      },
    },
    ...overrides,
  }
}

describe('duringWorkflowCompletion', () => {
  test('builds complete object payload with all four required slots and extra photos', () => {
    const draft = createObjectDraft('local-object-1')
    draft.name = 'Nowy obiekt'
    draft.shots.front = {
      clientPhotoId: 'front-local-1',
      blobKey: 'blob-front-1',
      previewUrl: 'blob:front',
      file: null,
      mediaId: 'media-front-local-1',
      contentType: 'image/jpeg',
      syncState: 'synced',
      syncError: null,
      completedAt: '2026-04-14T09:10:00.000Z',
    }
    draft.shots.left = {
      clientPhotoId: 'left-local-1',
      blobKey: 'blob-left-1',
      previewUrl: 'blob:left',
      file: null,
      mediaId: 'media-left-local-1',
      contentType: 'image/jpeg',
      syncState: 'synced',
      syncError: null,
      completedAt: '2026-04-14T09:11:00.000Z',
    }
    draft.shots.right = {
      clientPhotoId: 'right-local-1',
      blobKey: 'blob-right-1',
      previewUrl: 'blob:right',
      file: null,
      mediaId: 'media-right-local-1',
      contentType: 'image/jpeg',
      syncState: 'synced',
      syncError: null,
      completedAt: '2026-04-14T09:12:00.000Z',
    }
    draft.shots.back = {
      clientPhotoId: 'back-local-1',
      blobKey: 'blob-back-1',
      previewUrl: 'blob:back',
      file: null,
      mediaId: 'media-back-local-1',
      contentType: 'image/jpeg',
      syncState: 'synced',
      syncError: null,
      completedAt: '2026-04-14T09:13:00.000Z',
    }
    draft.extraPhotos = [
      {
        clientPhotoId: 'extra-local-1',
        blobKey: 'blob-extra-1',
        previewUrl: 'blob:extra',
        file: null,
        mediaId: 'media-extra-local-1',
        contentType: 'image/jpeg',
        syncState: 'synced',
        syncError: null,
        completedAt: '2026-04-14T09:14:00.000Z',
      },
    ]

    const payload = buildDuringWorkflowCompletionPayload(
      createWorkflow({ duringObjects: [] }),
      {
        objects: {
          [draft.objectId]: draft,
        },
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

    expect(payload.objects).toEqual([
      {
        objectId: 'local-object-1',
        front: { clientPhotoId: 'front-local-1', mediaId: 'media-front-local-1' },
        left: { clientPhotoId: 'left-local-1', mediaId: 'media-left-local-1' },
        right: { clientPhotoId: 'right-local-1', mediaId: 'media-right-local-1' },
        back: { clientPhotoId: 'back-local-1', mediaId: 'media-back-local-1' },
        isMissingOnStore: false,
        extraPhotos: [{ clientPhotoId: 'extra-local-1', mediaId: 'media-extra-local-1' }],
      },
    ])
    expect(payload.objects[0]).not.toHaveProperty('name')
  })

  test('builds measured CRO payload from mixed remote and local state', () => {
    const payload = buildDuringWorkflowCompletionPayload(
      createWorkflow(),
      {
        objects: {},
        cro: {
          status: 'measured',
          quantityKg: '14.2',
          photos: {
            scaleWithCylinder: {
              clientPhotoId: 'cro-scale-local-1',
              blobKey: 'blob-cro-scale-1',
              previewUrl: 'blob:cro-scale',
              file: null,
              mediaId: 'media-cro-scale-local-1',
              contentType: 'image/jpeg',
              syncState: 'synced',
              syncError: null,
              completedAt: '2026-04-14T09:20:00.000Z',
            },
          },
          syncState: 'synced',
          syncError: null,
          pendingMutationId: null,
        },
      },
    )

    expect(payload.croGas).toEqual({
      mode: 'measured',
      quantityKg: '14.2',
      nameplate: {
        clientPhotoId: 'cro-nameplate-1',
        mediaId: 'media-nameplate-1',
      },
      scaleWithCylinder: {
        clientPhotoId: 'cro-scale-local-1',
        mediaId: 'media-cro-scale-local-1',
      },
    })
  })

  test('builds delegated CRO payload without forcing stale kg or photos', () => {
    const payload = buildDuringWorkflowCompletionPayload(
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

    expect(payload.croGas).toEqual({
      mode: 'deferred_to_coordinator',
      quantityKg: null,
      nameplate: null,
      scaleWithCylinder: null,
    })
  })
})
