import { type APIRequestContext, expect } from '@playwright/test'
import type { OrdersV2ForemanWorkflow } from '../../src/features/orders-v2/ordersV2Api'
import { apiGet, apiPost, apiPut, type CookieApiSession } from './apiSession'

const TEST_IMAGE_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+XWZ0AAAAASUVORK5CYII=',
  'base64',
)
const TEST_IMAGE_MIME = 'image/png'

type UploadedForemanMedia = {
  mediaId: string
  clientMediaId: string
}

type UploadedForemanMediaOptions = {
  context?: 'before' | 'during' | 'during_cro' | 'after'
  objectId?: string | null
  shotKey?: string | null
  tags?: {
    tagKind?: string | null
    tagValue?: string | null
    additionalTags?: Array<{ kind: string; value: string }>
  }
}

type DuringShotKey = 'front' | 'left' | 'right' | 'back'
type CroShotKey = 'nameplate' | 'scale_with_cylinder'

const K3_AFTER_EVIDENCE_SLOTS = [
  {
    clientMediaIdPrefix: 'after-room-after-demolition',
    label: 'Lokal po demontażu',
  },
  {
    clientMediaIdPrefix: 'after-work-area-after',
    label: 'Miejsce po pracach',
  },
]

async function uploadCompletedForemanMedia(
  _request: APIRequestContext,
  session: CookieApiSession,
  orderId: string,
  clientMediaId: string,
  options: UploadedForemanMediaOptions = {},
): Promise<UploadedForemanMedia> {
  const initResponse = await apiPost(session, `/api/orders-v2/orders/${orderId}/foreman-media/init`, {
    data: {
      clientMediaId,
      context: options.context ?? 'before',
      objectId: options.objectId ?? null,
      shotKey: options.shotKey ?? null,
      mime: TEST_IMAGE_MIME,
      size: TEST_IMAGE_BYTES.length,
      sha256: null,
      mutationId: `init-${clientMediaId}`,
    },
  })
  if (initResponse.status() !== 200) {
    const body = await initResponse.text()
    expect(initResponse.status(), `foreman media init failed for ${session.login}: ${body}`).toBe(200)
  }

  const initPayload = (await initResponse.json()) as { mediaId: string }
  expect(initPayload.mediaId).toBeTruthy()

  const uploadResponse = await apiPut(session, `/api/orders-v2/orders/${orderId}/foreman-media/${initPayload.mediaId}/content`, {
    headers: {
      'Content-Type': TEST_IMAGE_MIME,
    },
    data: TEST_IMAGE_BYTES,
  })
  expect(uploadResponse.status()).toBe(200)

  const completeResponse = await apiPost(
    session,
    `/api/orders-v2/orders/${orderId}/foreman-media/${initPayload.mediaId}/complete`,
    {
      data: {
        mutationId: `complete-${clientMediaId}`,
        tagKind: options.tags?.tagKind ?? null,
        tagValue: options.tags?.tagValue ?? null,
        additionalTags: options.tags?.additionalTags ?? [],
      },
    },
  )
  expect(completeResponse.status()).toBe(200)

  return {
    mediaId: initPayload.mediaId,
    clientMediaId,
  }
}

export async function getForemanWorkflowReadModel(
  _request: APIRequestContext,
  options: {
    foremanToken: CookieApiSession
    orderId: string
  },
): Promise<OrdersV2ForemanWorkflow> {
  const response = await apiGet(options.foremanToken, `/api/orders-v2/orders/${options.orderId}/foreman-workflow`)
  expect(response.status()).toBe(200)
  return await response.json() as OrdersV2ForemanWorkflow
}

export async function assertDuringShotVisibleInWorkflowReadModel(
  request: APIRequestContext,
  options: {
    foremanToken: CookieApiSession
    orderId: string
    objectId: string
    shotKey: DuringShotKey
  },
) {
  const workflow = await getForemanWorkflowReadModel(request, options)
  const object = workflow.duringObjects?.find((item) => item.objectId === options.objectId)
  expect(object, `object ${options.objectId} should exist in foreman workflow`).toBeTruthy()
  const shot = object?.shots[options.shotKey]
  expect(shot?.status).toBe('done')
  expect(shot?.mediaId).toBeTruthy()
}

export async function submitBeforePhotosForForeman(
  request: APIRequestContext,
  options: {
    foremanToken: CookieApiSession
    orderId: string
    clientMediaIdPrefix: string
    photoCount?: number
  },
) {
  const beforePhotos: UploadedForemanMedia[] = []
  for (let index = 0; index < (options.photoCount ?? 3); index++) {
    beforePhotos.push(await uploadCompletedForemanMedia(
      request,
      options.foremanToken,
      options.orderId,
      `${options.clientMediaIdPrefix}-${index + 1}`,
    ))
  }

  const beforeSubmit = await apiPost(
    options.foremanToken,
    `/api/orders-v2/orders/${options.orderId}/foreman-workflow/before/submit`,
    {
      data: {
        activeClientMediaIds: beforePhotos.map((photo) => photo.clientMediaId),
        mutationId: `mut-before-submit-${options.clientMediaIdPrefix}`,
      },
    },
  )
  expect(beforeSubmit.status()).toBe(200)
}

export async function unlockDuringStepForForeman(
  request: APIRequestContext,
  options: {
    foremanToken: CookieApiSession
    coordinatorToken: CookieApiSession
    orderId: string
    clientMediaIdPrefix: string
  },
) {
  await submitBeforePhotosForForeman(request, {
    foremanToken: options.foremanToken,
    orderId: options.orderId,
    clientMediaIdPrefix: options.clientMediaIdPrefix,
  })

  const approveBefore = await apiPost(options.coordinatorToken, `/api/orders-v2/orders/${options.orderId}/foreman-workflow/before/decision`, {
    data: {
      decision: 'approved',
      note: 'Koordynator odblokowuje krok 2 do testu live',
      mutationId: `mut-before-approved-${options.clientMediaIdPrefix}`,
    },
  })
  expect(approveBefore.status()).toBe(200)
}

export async function submitAfterPhotosForForeman(
  request: APIRequestContext,
  options: {
    foremanToken: CookieApiSession
    orderId: string
    clientMediaIdPrefix: string
    photoCount?: number
    includeExistingActiveAfterMedia?: boolean
  },
) {
  const slotPlan = K3_AFTER_EVIDENCE_SLOTS.map((slot) => ({
    clientMediaId: `${slot.clientMediaIdPrefix}-${options.clientMediaIdPrefix}`,
    label: slot.label,
  }))
  const requestedPhotoCount = options.photoCount ?? slotPlan.length
  const afterPhotos: UploadedForemanMedia[] = []
  for (let index = 0; index < requestedPhotoCount; index++) {
    const slot = slotPlan[index]
    const clientMediaId = slot?.clientMediaId ?? `after-extra-${index + 1}-${options.clientMediaIdPrefix}`
    const label = slot?.label ?? `Zdjęcie dodatkowe ${index + 1}`

    afterPhotos.push(await uploadCompletedForemanMedia(
      request,
      options.foremanToken,
      options.orderId,
      clientMediaId,
      {
        context: 'after',
        tags: {
          tagKind: 'preset',
          tagValue: label,
          additionalTags: [],
        },
      },
    ))
  }

  const activeClientMediaIds = options.includeExistingActiveAfterMedia
    ? await collectActiveAfterClientMediaIds(request, {
        foremanToken: options.foremanToken,
        orderId: options.orderId,
        fallbackClientMediaIds: afterPhotos.map((photo) => photo.clientMediaId),
      })
    : afterPhotos.map((photo) => photo.clientMediaId)

  const afterSubmit = await apiPost(
    options.foremanToken,
    `/api/orders-v2/orders/${options.orderId}/foreman-workflow/after/submit`,
    {
      data: {
        activeClientMediaIds,
        mutationId: `mut-after-submit-${options.clientMediaIdPrefix}`,
      },
    },
  )
  expect(afterSubmit.status()).toBe(200)

  return afterPhotos
}

export async function submitK3AfterEvidenceForForeman(
  request: APIRequestContext,
  options: {
    foremanToken: CookieApiSession
    orderId: string
    clientMediaIdPrefix: string
    photoCount?: number
  },
) {
  return await submitAfterPhotosForForeman(request, options)
}

export async function resubmitK3AfterEvidenceForForeman(
  request: APIRequestContext,
  options: {
    foremanToken: CookieApiSession
    orderId: string
    clientMediaIdPrefix: string
  },
) {
  return await submitAfterPhotosForForeman(request, {
    ...options,
    includeExistingActiveAfterMedia: true,
  })
}

async function collectActiveAfterClientMediaIds(
  request: APIRequestContext,
  options: {
    foremanToken: CookieApiSession
    orderId: string
    fallbackClientMediaIds: string[]
  },
): Promise<string[]> {
  const workflow = await getForemanWorkflowReadModel(request, {
    foremanToken: options.foremanToken,
    orderId: options.orderId,
  })
  const clientMediaIds = [
    ...(workflow.afterPhotos ?? []).map((photo) => photo.clientMediaId),
    ...(workflow.afterDraft?.photos ?? []).map((photo) => photo.clientMediaId),
    ...options.fallbackClientMediaIds,
  ]

  return Array.from(new Set(clientMediaIds.filter((clientMediaId): clientMediaId is string => Boolean(clientMediaId))))
}

export async function decideAfterAsCoordinator(
  _request: APIRequestContext,
  options: {
    coordinatorToken: CookieApiSession
    orderId: string
    decision: 'approved' | 'rejected'
    note: string
    mutationIdSuffix: string
  },
) {
  const response = await apiPost(options.coordinatorToken, `/api/orders-v2/orders/${options.orderId}/foreman-workflow/after/decision`, {
    data: {
      decision: options.decision,
      note: options.note,
      mutationId: `mut-after-${options.decision}-${options.mutationIdSuffix}`,
    },
  })
  expect(response.status()).toBe(200)
}

export async function approveK3AfterEvidenceAsCoordinator(
  request: APIRequestContext,
  options: {
    coordinatorToken: CookieApiSession
    orderId: string
    note: string
    mutationIdSuffix: string
  },
) {
  await decideAfterAsCoordinator(request, {
    ...options,
    decision: 'approved',
  })
}

export async function rejectK3AfterEvidenceAsCoordinator(
  request: APIRequestContext,
  options: {
    coordinatorToken: CookieApiSession
    orderId: string
    note: string
    mutationIdSuffix: string
  },
) {
  await decideAfterAsCoordinator(request, {
    ...options,
    decision: 'rejected',
  })
}

export async function finalizeAfterForForeman(
  _request: APIRequestContext,
  options: {
    foremanToken: CookieApiSession
    orderId: string
    mutationIdSuffix: string
  },
) {
  const response = await apiPost(options.foremanToken, `/api/orders-v2/orders/${options.orderId}/foreman-workflow/finalize`, {
    data: {
      mutationId: `mut-after-finalize-${options.mutationIdSuffix}`,
    },
  })
  expect(response.status()).toBe(200)
}

export async function createDuringObjectForForeman(
  request: APIRequestContext,
  options: {
    foremanToken: CookieApiSession
    orderId: string
    objectId?: string
    name: string
    isClientWarehouse?: boolean
    shotKeys?: DuringShotKey[]
  },
) {
  const objectId = options.objectId ?? `foreman-object-${Date.now()}`
  const shotKeys = options.shotKeys ?? ['front', 'left', 'right', 'back']

  const createObject = await apiPost(options.foremanToken, `/api/orders-v2/orders/${options.orderId}/foreman-workflow/during/objects`, {
    data: {
      objectId,
      name: options.name,
      isClientWarehouse: options.isClientWarehouse ?? false,
      mutationId: `mut-during-object-${objectId}`,
    },
  })
  expect(createObject.status()).toBe(200)

  const uploadedShots: Partial<Record<DuringShotKey, UploadedForemanMedia>> = {}

  for (const shotKey of shotKeys) {
    const photo = await uploadCompletedForemanMedia(
      request,
      options.foremanToken,
      options.orderId,
      `${shotKey}-${objectId}-${Date.now()}`,
      {
        context: 'during',
        objectId,
        shotKey,
      },
    )

    const saveShot = await apiPut(
      options.foremanToken,
      `/api/orders-v2/orders/${options.orderId}/foreman-workflow/during/objects/${objectId}/shots/${shotKey}`,
      {
        data: {
          clientPhotoId: photo.clientMediaId,
          mediaId: photo.mediaId,
          mutationId: `mut-during-shot-${shotKey}-${objectId}`,
        },
      },
    )
    expect(saveShot.status()).toBe(200)
    uploadedShots[shotKey] = photo
  }

  return {
    objectId,
    shotKeys,
    uploadedShots,
  }
}

function requireDuringShot(
  object: Awaited<ReturnType<typeof createDuringObjectForForeman>>,
  shotKey: DuringShotKey,
): UploadedForemanMedia {
  const photo = object.uploadedShots[shotKey]
  expect(photo, `during shot ${shotKey} should be present before completion`).toBeTruthy()
  return photo as UploadedForemanMedia
}

export async function completeDuringStepForForeman(
  _request: APIRequestContext,
  options: {
    foremanToken: CookieApiSession
    orderId: string
    objects: Array<Awaited<ReturnType<typeof createDuringObjectForForeman>>>
    mutationIdSuffix: string
    croGas?: {
      mode: 'measured' | 'deferred_to_coordinator'
      quantityKg: string | null
      nameplate?: { clientPhotoId: string | null; mediaId: string | null } | null
      scaleWithCylinder?: { clientPhotoId: string | null; mediaId: string | null } | null
    } | null
  },
) {
  const completeDuring = await apiPost(options.foremanToken, `/api/orders-v2/orders/${options.orderId}/foreman-workflow/during/complete`, {
    data: {
      objects: options.objects.map((object) => {
        const front = requireDuringShot(object, 'front')
        const left = requireDuringShot(object, 'left')
        const right = requireDuringShot(object, 'right')
        const back = requireDuringShot(object, 'back')

        return {
          objectId: object.objectId,
          front: { clientPhotoId: front.clientMediaId, mediaId: front.mediaId },
          left: { clientPhotoId: left.clientMediaId, mediaId: left.mediaId },
          right: { clientPhotoId: right.clientMediaId, mediaId: right.mediaId },
          back: { clientPhotoId: back.clientMediaId, mediaId: back.mediaId },
          extraPhotos: [],
        }
      }),
      croGas: options.croGas ?? null,
      mutationId: `mut-during-complete-${options.mutationIdSuffix}`,
    },
  })
  expect(completeDuring.status()).toBe(200)
}

export async function uploadDuringExtraPhotoForForeman(
  request: APIRequestContext,
  options: {
    foremanToken: CookieApiSession
    orderId: string
    objectId: string
    clientMediaIdPrefix: string
  },
) {
  return await uploadCompletedForemanMedia(
    request,
    options.foremanToken,
    options.orderId,
    `${options.clientMediaIdPrefix}-${Date.now()}`,
    {
      context: 'during',
      objectId: options.objectId,
      shotKey: null,
    },
  )
}

export async function saveMeasuredDuringCroGasForForeman(
  request: APIRequestContext,
  options: {
    foremanToken: CookieApiSession
    orderId: string
    quantityKg: string
    clientMediaIdPrefix: string
  },
) {
  const nameplate = await uploadCompletedForemanMedia(
    request,
    options.foremanToken,
    options.orderId,
    `${options.clientMediaIdPrefix}-nameplate`,
    {
      context: 'during_cro',
      shotKey: 'nameplate',
    },
  )
  const scaleWithCylinder = await uploadCompletedForemanMedia(
    request,
    options.foremanToken,
    options.orderId,
    `${options.clientMediaIdPrefix}-scale`,
    {
      context: 'during_cro',
      shotKey: 'scale_with_cylinder',
    },
  )

  const saveCro = await apiPost(options.foremanToken, `/api/orders-v2/orders/${options.orderId}/foreman-workflow/during/cro`, {
    data: {
      mode: 'measured',
      quantityKg: options.quantityKg,
      nameplate: {
        clientPhotoId: nameplate.clientMediaId,
        mediaId: nameplate.mediaId,
      },
      scaleWithCylinder: {
        clientPhotoId: scaleWithCylinder.clientMediaId,
        mediaId: scaleWithCylinder.mediaId,
      },
      mutationId: `mut-during-cro-measured-${options.clientMediaIdPrefix}`,
    },
  })
  expect(saveCro.status()).toBe(200)
}

export async function savePartialDuringCroPhotoForForeman(
  request: APIRequestContext,
  options: {
    foremanToken: CookieApiSession
    orderId: string
    shotKey: CroShotKey
    clientMediaIdPrefix: string
  },
) {
  const photo = await uploadCompletedForemanMedia(
    request,
    options.foremanToken,
    options.orderId,
    `${options.clientMediaIdPrefix}-${options.shotKey}`,
    {
      context: 'during_cro',
      shotKey: options.shotKey,
    },
  )

  const saveCro = await apiPost(options.foremanToken, `/api/orders-v2/orders/${options.orderId}/foreman-workflow/during/cro`, {
    data: {
      mode: 'measured',
      quantityKg: null,
      nameplate: options.shotKey === 'nameplate'
        ? {
            clientPhotoId: photo.clientMediaId,
            mediaId: photo.mediaId,
          }
        : null,
      scaleWithCylinder: options.shotKey === 'scale_with_cylinder'
        ? {
            clientPhotoId: photo.clientMediaId,
            mediaId: photo.mediaId,
          }
        : null,
      mutationId: `mut-during-cro-partial-${options.clientMediaIdPrefix}`,
    },
  })
  expect(saveCro.status()).toBe(200)

  return photo
}

export async function deferDuringCroToCoordinator(
  _request: APIRequestContext,
  options: {
    foremanToken: CookieApiSession
    orderId: string
    mutationIdSuffix: string
  },
) {
  const deferCro = await apiPost(options.foremanToken, `/api/orders-v2/orders/${options.orderId}/foreman-workflow/during/cro`, {
    data: {
      mode: 'deferred_to_coordinator',
      mutationId: `mut-during-cro-deferred-${options.mutationIdSuffix}`,
    },
  })
  expect(deferCro.status()).toBe(200)
}

export async function clearDuringCroGasForForeman(
  _request: APIRequestContext,
  options: {
    foremanToken: CookieApiSession
    orderId: string
    mutationIdSuffix: string
  },
) {
  const clearCro = await apiPost(options.foremanToken, `/api/orders-v2/orders/${options.orderId}/foreman-workflow/during/cro/clear`, {
    data: {
      mutationId: `mut-during-cro-clear-${options.mutationIdSuffix}`,
    },
  })
  expect(clearCro.status()).toBe(200)
}
