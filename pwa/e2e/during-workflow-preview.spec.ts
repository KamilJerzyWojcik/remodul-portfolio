import { Buffer } from 'node:buffer'
import { devices, expect, test } from '@playwright/test'

const pixel7 = devices['Pixel 7']
const orderId = 'order-k2'
const transparentPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9p7dxyzAAAAASUVORK5CYII=',
  'base64',
)

type MockStoredPhoto = {
  mediaId: string
  clientMediaId: string | null
  previewUrl: string
  contentType: string
  completedAt: string
}

type MockDuringObject = {
  objectId: string
  name: string
  isClientWarehouse: boolean
  isMissingOnStore: boolean
  createdByRole: string
  shots: {
    front: MockStoredPhoto | null
    right: MockStoredPhoto | null
    left: MockStoredPhoto | null
    back: MockStoredPhoto | null
  }
  extraPhotos: MockStoredPhoto[]
}

type MockCroGasState = {
  required: boolean
  status: 'not_required' | 'pending_measurement' | 'measured' | 'deferred_to_coordinator'
  quantityKg: string | null
  photos: {
    nameplate: MockStoredPhoto | null
    scaleWithCylinder: MockStoredPhoto | null
  }
}

type PendingMedia = {
  mediaId: string
  clientMediaId: string
  contentType: string
}

type MockDuringWorkflowState = {
  currentStep: 'during' | 'after'
  duringObjects: MockDuringObject[]
  croGas: MockCroGasState
  pendingMedia: Map<string, PendingMedia>
  storedMedia: Map<string, MockStoredPhoto>
  nextMediaNumber: number
  requestLog: string[]
  lastCompletePayload: Record<string, unknown> | null
}

function jsonResponse(body: unknown, status = 200) {
  return {
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  }
}

function buildPreviewUrl(mediaId: string) {
  return `/api/orders-v2/orders/${orderId}/foreman-media/${mediaId}/preview`
}

function createStoredPhoto(mediaId: string, clientMediaId: string | null): MockStoredPhoto {
  return {
    mediaId,
    clientMediaId,
    previewUrl: buildPreviewUrl(mediaId),
    contentType: 'image/png',
    completedAt: '2026-04-10T10:45:00.000Z',
  }
}

function createObject(
  objectId: string,
  name: string,
  isClientWarehouse: boolean,
  overrides: Partial<Pick<MockDuringObject, 'createdByRole' | 'isMissingOnStore'>> = {},
): MockDuringObject {
  return {
    objectId,
    name,
    isClientWarehouse,
    isMissingOnStore: false,
    createdByRole: 'specialist',
    shots: {
      front: null,
      right: null,
      left: null,
      back: null,
    },
    extraPhotos: [],
    ...overrides,
  }
}

function withAllShotsDone(object: MockDuringObject): MockDuringObject {
  return {
    ...object,
    shots: {
      front: createStoredPhoto(`${object.objectId}-front`, `${object.objectId}-front-client`),
      right: createStoredPhoto(`${object.objectId}-right`, `${object.objectId}-right-client`),
      left: createStoredPhoto(`${object.objectId}-left`, `${object.objectId}-left-client`),
      back: createStoredPhoto(`${object.objectId}-back`, `${object.objectId}-back-client`),
    },
  }
}

function createDuringWorkflowState(overrides: Partial<MockDuringWorkflowState> = {}): MockDuringWorkflowState {
  return {
    currentStep: 'during',
    duringObjects: [
      createObject('object-predefined-1', 'Agregat 1', false),
      createObject('object-warehouse-1', 'Skraplacz 2', true),
    ],
    croGas: {
      required: true,
      status: 'pending_measurement',
      quantityKg: null,
      photos: {
        nameplate: null,
        scaleWithCylinder: null,
      },
    },
    pendingMedia: new Map<string, PendingMedia>(),
    storedMedia: new Map<string, MockStoredPhoto>(),
    nextMediaNumber: 1,
    requestLog: [],
    lastCompletePayload: null,
    ...overrides,
  }
}

function isObjectDone(object: MockDuringObject) {
  return !!(object.shots.front && object.shots.right && object.shots.left && object.shots.back)
}

function toObjectShotResponse(photo: MockStoredPhoto | null) {
  if (!photo) {
    return {
      status: 'missing',
      mediaId: null,
      clientMediaId: null,
      previewUrl: null,
      storedPath: null,
      completedAt: null,
      contentType: null,
    }
  }

  return {
    status: 'done',
    mediaId: photo.mediaId,
    clientMediaId: photo.clientMediaId,
    previewUrl: photo.previewUrl,
    storedPath: null,
    completedAt: photo.completedAt,
    contentType: photo.contentType,
  }
}

function toCroPhotoResponse(photo: MockStoredPhoto | null) {
  if (!photo) {
    return null
  }

  return {
    mediaId: photo.mediaId,
    clientMediaId: photo.clientMediaId,
    previewUrl: photo.previewUrl,
    storedPath: null,
    contentType: photo.contentType,
    completedAt: photo.completedAt,
  }
}

function buildWorkflowResponse(state: MockDuringWorkflowState) {
  const beforeStep = { stepId: 'before', status: 'done', canOpen: true, availableActions: [] }
  const duringStep = {
    stepId: 'during',
    status: state.currentStep === 'during' ? 'in_progress' : 'done',
    canOpen: true,
    availableActions: [],
  }
  const afterStep = {
    stepId: 'after',
    status: state.currentStep === 'after' ? 'in_progress' : 'blocked',
    canOpen: state.currentStep === 'after',
    availableActions: [],
  }

  return {
    orderId,
    foremanWorkflowStatus: state.currentStep === 'during' ? 'W_REALIZACJI' : 'KROK_3_AKTYWNY',
    stepStatuses: {
      before: 'done',
      during: state.currentStep === 'during' ? 'in_progress' : 'done',
      after: state.currentStep === 'after' ? 'current' : 'blocked',
    },
    workflowProgress: {
      version: 3,
      currentStep: state.currentStep,
      steps: [beforeStep, duringStep, afterStep],
      availableActions: [],
    },
    beforeApproval: {
      state: 'approved',
      submittedAt: '2026-04-10T10:20:00.000Z',
      approvedByRole: 'Koordynator',
      approvedAt: '2026-04-10T10:25:00.000Z',
    },
    latestBeforeAttempt: {
      attemptNumber: 1,
      status: 'approved',
      submittedAt: '2026-04-10T10:20:00.000Z',
      decidedAt: '2026-04-10T10:25:00.000Z',
      decidedByRole: 'Koordynator',
      decisionNote: null,
      photos: [],
    },
    beforeDraft: null,
    duringObjects: state.duringObjects.map((object) => ({
      objectId: object.objectId,
      name: object.name,
      isClientWarehouse: object.isClientWarehouse,
      isMissingOnStore: object.isMissingOnStore,
      tag: object.isClientWarehouse ? 'Magazyn klienta' : null,
      statusLabel: isObjectDone(object) ? 'Gotowe' : 'Do uzupełnienia',
      createdByRole: object.createdByRole,
      createdAt: '2026-04-10T10:30:00.000Z',
      shots: {
        front: toObjectShotResponse(object.shots.front),
        right: toObjectShotResponse(object.shots.right),
        left: toObjectShotResponse(object.shots.left),
        back: toObjectShotResponse(object.shots.back),
      },
      extraPhotos: object.extraPhotos.map((photo) => ({
        mediaId: photo.mediaId,
        clientMediaId: photo.clientMediaId,
        previewUrl: photo.previewUrl,
        storedPath: null,
        contentType: photo.contentType,
        completedAt: photo.completedAt,
      })),
    })),
    croGas: {
      required: state.croGas.required,
      status: state.croGas.status,
      quantityKg: state.croGas.quantityKg,
      isBlockingDuringCompletion: state.croGas.required && state.croGas.status === 'pending_measurement',
      blockingReason: state.croGas.required && state.croGas.status === 'pending_measurement'
        ? 'Uzupełnij dane CRO.'
        : null,
      photos: {
        nameplate: toCroPhotoResponse(state.croGas.photos.nameplate),
        scaleWithCylinder: toCroPhotoResponse(state.croGas.photos.scaleWithCylinder),
      },
    },
    afterPhotos: [],
  }
}

function upsertObject(
  state: MockDuringWorkflowState,
  objectId: string,
  name: string,
  isClientWarehouse: boolean,
  isMissingOnStore: boolean,
) {
  const existing = state.duringObjects.find((candidate) => candidate.objectId === objectId)
  if (existing) {
    existing.name = name
    existing.isClientWarehouse = isClientWarehouse
    existing.isMissingOnStore = isMissingOnStore
    return
  }

  state.duringObjects.push(createObject(objectId, name, isClientWarehouse, {
    createdByRole: 'foreman',
    isMissingOnStore,
  }))
}

function resolveStoredPhoto(state: MockDuringWorkflowState, mediaId: string, clientMediaId: string | null): MockStoredPhoto {
  const existing = state.storedMedia.get(mediaId)
  if (existing) {
    return existing
  }

  const created = createStoredPhoto(mediaId, clientMediaId)
  state.storedMedia.set(mediaId, created)
  return created
}

function validateDuringCompletePayload(state: MockDuringWorkflowState, payload: Record<string, unknown>): string | null {
  const objects = Array.isArray(payload.objects) ? payload.objects as Array<Record<string, unknown>> : []
  for (const object of objects) {
    const front = object.front as Record<string, unknown> | null
    const right = object.right as Record<string, unknown> | null
    const left = object.left as Record<string, unknown> | null
    const back = object.back as Record<string, unknown> | null
    if (!front?.mediaId || !right?.mediaId || !left?.mediaId || !back?.mediaId) {
      return 'Uzupełnij brakujące zdjęcia obiektu.'
    }
  }

  if (!state.croGas.required) {
    return null
  }

  const croGas = payload.croGas as Record<string, unknown> | null
  if (!croGas) {
    return 'Uzupełnij dane CRO.'
  }

  if (croGas.mode === 'deferred_to_coordinator') {
    return null
  }

  const nameplate = croGas.nameplate as Record<string, unknown> | null
  const scaleWithCylinder = croGas.scaleWithCylinder as Record<string, unknown> | null
  if (!nameplate?.mediaId || !scaleWithCylinder?.mediaId || !String(croGas.quantityKg ?? '').trim()) {
    return 'Uzupełnij dane CRO.'
  }

  return null
}

async function registerDuringWorkflowApiMocks(page: import('@playwright/test').Page, state: MockDuringWorkflowState) {
  await page.context().route(/\/(api\/(auth|orders-v2|pwa)|hubs\/orders-v2)\//, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const method = request.method()

    if (path === '/api/auth/login' && method === 'POST') {
      await route.fulfill(
        jsonResponse({
          accountId: 'worker-k2',
          role: 'Contractor',
          accountKind: 'OrdersActor',
          ordersRole: 'Pracownik',
          tenantAccountId: 'tenant-k2',
          companyName: 'Acme',
        }),
      )
      return
    }

    if (path === '/api/auth/csrf' && method === 'GET') {
      await route.fulfill(jsonResponse({ csrfToken: 'csrf-k2' }))
      return
    }

    if (path === '/api/auth/me' && method === 'GET') {
      await route.fulfill(
        jsonResponse({
          accountId: 'worker-k2',
          role: 'Contractor',
          accountKind: 'OrdersActor',
          ordersRole: 'Pracownik',
          tenantAccountId: 'tenant-k2',
          companyName: 'Acme',
        }),
      )
      return
    }

    if (path === '/api/pwa/foreman/tasks' && method === 'GET') {
      await route.fulfill(
        jsonResponse([
          {
            orderId,
            orderNumber: 'ZL/2026/0202',
            orderType: 'Demontaz',
            executionDate: '2026-04-10',
            location: 'Warszawa, ul. Krok 2 5',
          },
        ]),
      )
      return
    }

    if (path === `/api/pwa/foreman/tasks/${orderId}` && method === 'GET') {
      await route.fulfill(
        jsonResponse({
          orderId,
          orderNumber: 'ZL/2026/0202',
          orderType: 'Demontaz',
          executionDate: '2026-04-10',
          location: 'Warszawa, ul. Krok 2 5',
          partnerName: 'Anna Partner',
          partnerPhone: '+48 700 123 456',
        }),
      )
      return
    }

    if (path === '/api/orders-v2/warehouse-delivery-object-catalog' && method === 'GET') {
      await route.fulfill(
        jsonResponse([
          { name: 'Klimatyzacja', defaultQuantity: 1 },
          { name: 'Agregat chłodniczy', defaultQuantity: 1 },
          { name: 'Szafa mroźnicza 1D', defaultQuantity: 1 },
        ]),
      )
      return
    }

    if (path === `/api/orders-v2/orders/${orderId}/foreman-workflow` && method === 'GET') {
      await route.fulfill(jsonResponse(buildWorkflowResponse(state)))
      return
    }

    if (path === `/api/orders-v2/orders/${orderId}/foreman-workflow/during/objects` && method === 'POST') {
      const body = request.postDataJSON() as {
        objectId: string
        name: string
        isClientWarehouse: boolean
        isMissingOnStore?: boolean
      }
      if (!body.name?.trim() || body.name === 'Nowy obiekt') {
        await route.fulfill(jsonResponse({ message: 'Podaj nazwę obiektu.' }, 400))
        return
      }

      state.requestLog.push(`during/object:${body.objectId}`)
      upsertObject(state, body.objectId, body.name.trim(), body.isClientWarehouse, body.isMissingOnStore ?? false)
      await route.fulfill({ status: 204, body: '' })
      return
    }

    const objectDeleteMatch = path.match(/^\/api\/orders-v2\/orders\/order-k2\/foreman-workflow\/during\/objects\/([^/]+)$/)
    if (objectDeleteMatch && method === 'DELETE') {
      const objectId = objectDeleteMatch[1]
      const object = state.duringObjects.find((candidate) => candidate.objectId === objectId)
      if (!object) {
        await route.fulfill(jsonResponse({ message: 'Brak obiektu.' }, 404))
        return
      }

      if (object.createdByRole !== 'foreman') {
        await route.fulfill(jsonResponse({ message: 'Tylko obiekt dodany przez brygadzistę może zostać usunięty.' }, 409))
        return
      }

      state.requestLog.push(`during/object/delete:${objectId}`)
      state.duringObjects = state.duringObjects.filter((candidate) => candidate.objectId !== objectId)
      await route.fulfill({ status: 204, body: '' })
      return
    }

    if (path === `/api/orders-v2/orders/${orderId}/foreman-media/init` && method === 'POST') {
      const body = request.postDataJSON() as { clientMediaId: string; mime?: string }
      const mediaId = `media-${state.nextMediaNumber}`
      state.nextMediaNumber += 1
      state.requestLog.push(`media/init:${body.clientMediaId}`)
      state.pendingMedia.set(mediaId, {
        mediaId,
        clientMediaId: body.clientMediaId,
        contentType: body.mime ?? 'image/png',
      })
      await route.fulfill(jsonResponse({ mediaId }))
      return
    }

    const mediaContentMatch = path.match(/^\/api\/orders-v2\/orders\/order-k2\/foreman-media\/([^/]+)\/content$/)
    if (mediaContentMatch && method === 'PUT') {
      state.requestLog.push(`media/content:${mediaContentMatch[1]}`)
      await route.fulfill({ status: 204, body: '' })
      return
    }

    const mediaCompleteMatch = path.match(/^\/api\/orders-v2\/orders\/order-k2\/foreman-media\/([^/]+)\/complete$/)
    if (mediaCompleteMatch && method === 'POST') {
      const mediaId = mediaCompleteMatch[1]
      const pending = state.pendingMedia.get(mediaId)
      if (!pending) {
        await route.fulfill(jsonResponse({ message: 'Brak media.' }, 404))
        return
      }

      state.requestLog.push(`media/complete:${mediaId}`)
      state.storedMedia.set(mediaId, createStoredPhoto(mediaId, pending.clientMediaId))
      await route.fulfill({ status: 204, body: '' })
      return
    }

    const objectShotMatch = path.match(/^\/api\/orders-v2\/orders\/order-k2\/foreman-workflow\/during\/objects\/([^/]+)\/shots\/([^/]+)$/)
    if (objectShotMatch && method === 'PUT') {
      const [, objectId, shotKey] = objectShotMatch
      const body = request.postDataJSON() as { clientPhotoId: string; mediaId: string }
      const object = state.duringObjects.find((candidate) => candidate.objectId === objectId)
      if (!object || !['front', 'right', 'left', 'back'].includes(shotKey)) {
        await route.fulfill(jsonResponse({ message: 'Brak obiektu.' }, 404))
        return
      }

      state.requestLog.push(`during/shot:${objectId}:${shotKey}`)
      object.shots[shotKey as keyof MockDuringObject['shots']] = resolveStoredPhoto(state, body.mediaId, body.clientPhotoId)
      await route.fulfill({ status: 204, body: '' })
      return
    }

    if (path === `/api/orders-v2/orders/${orderId}/foreman-workflow/during/cro` && method === 'POST') {
      const body = request.postDataJSON() as {
        mode: 'measured' | 'deferred_to_coordinator'
        quantityKg?: string | null
        nameplate?: { clientPhotoId: string; mediaId: string } | null
        scaleWithCylinder?: { clientPhotoId: string; mediaId: string } | null
      }

      state.requestLog.push(`during/cro:${body.mode}`)
      if (body.mode === 'deferred_to_coordinator') {
        state.croGas = {
          ...state.croGas,
          status: 'deferred_to_coordinator',
          quantityKg: null,
          photos: {
            nameplate: null,
            scaleWithCylinder: null,
          },
        }
      } else {
        state.croGas = {
          ...state.croGas,
          status: 'measured',
          quantityKg: body.quantityKg ?? null,
          photos: {
            nameplate: body.nameplate ? resolveStoredPhoto(state, body.nameplate.mediaId, body.nameplate.clientPhotoId) : null,
            scaleWithCylinder: body.scaleWithCylinder
              ? resolveStoredPhoto(state, body.scaleWithCylinder.mediaId, body.scaleWithCylinder.clientPhotoId)
              : null,
          },
        }
      }

      await route.fulfill({ status: 204, body: '' })
      return
    }

    if (path === `/api/orders-v2/orders/${orderId}/foreman-workflow/during/cro/clear` && method === 'POST') {
      state.requestLog.push('during/cro/clear')
      state.croGas = {
        ...state.croGas,
        status: state.croGas.required ? 'pending_measurement' : 'not_required',
        quantityKg: null,
        photos: {
          nameplate: null,
          scaleWithCylinder: null,
        },
      }
      await route.fulfill({ status: 204, body: '' })
      return
    }

    if (path === `/api/orders-v2/orders/${orderId}/foreman-workflow/during/complete` && method === 'POST') {
      const payload = request.postDataJSON() as Record<string, unknown>
      const blockingMessage = validateDuringCompletePayload(state, payload)
      if (blockingMessage) {
        await route.fulfill(jsonResponse({ message: blockingMessage }, 400))
        return
      }

      state.requestLog.push('during/complete')
      state.lastCompletePayload = payload
      state.currentStep = 'after'
      await route.fulfill({ status: 204, body: '' })
      return
    }

    const previewMatch = path.match(/^\/api\/orders-v2\/orders\/order-k2\/foreman-media\/([^/]+)\/preview$/)
    if (previewMatch && method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: transparentPng,
      })
      return
    }

    if (path.startsWith('/hubs/orders-v2') || path.startsWith('/api/hubs/orders-v2')) {
      await route.fulfill(jsonResponse({ code: 'REALTIME_DISABLED_IN_PREVIEW' }, 404))
      return
    }

    await route.fulfill(jsonResponse({ code: 'UNMOCKED_API', path, method }, 404))
  })
}

async function stabilizePwaRuntime(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    const registration = {
      waiting: null,
      installing: null,
      update: async () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }

    Object.defineProperty(window, 'PushManager', {
      configurable: true,
      value: class PushManagerMock {},
    })

    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        controller: null,
        ready: Promise.resolve({
          pushManager: {
            subscribe: async () => ({
              endpoint: 'https://push.example.test/browser',
              expirationTime: null,
              keys: { p256dh: 'browser-p256dh', auth: 'browser-auth' },
            }),
          },
        }),
        register: async () => registration,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        getRegistrations: async () => [registration],
      },
    })
  })
}

async function disableLiveCamera(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: undefined,
    })
  })
}

async function dismissPushPromptIfVisible(page: import('@playwright/test').Page) {
  const dialog = page.getByTestId('pwa-push-permission-dialog')
  if (!(await dialog.isVisible().catch(() => false))) {
    return
  }

  await page.getByTestId('pwa-push-dismiss').click()
  await expect(dialog).toBeHidden()
}

async function signInAsForeman(page: import('@playwright/test').Page) {
  await page.goto('/login')
  const loginInput = page.getByTestId('pwa-login-login')
  const needsLogin = await loginInput.waitFor({ state: 'visible', timeout: 1500 })
    .then(() => true)
    .catch(() => false)
  if (!needsLogin) {
    await expect(page).toHaveURL(/\/tasks$/)
    await expect(page.getByTestId('pwa-task-card')).toBeVisible()
    await dismissPushPromptIfVisible(page)
    return
  }

  await page.getByTestId('pwa-login-login').fill('pracownik@example.com')
  await page.getByTestId('pwa-login-password').fill('HASLO1')
  await page.getByTestId('pwa-login-submit').click()

  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page.getByTestId('pwa-task-card')).toBeVisible()
  await dismissPushPromptIfVisible(page)
}

async function openDuringOverview(page: import('@playwright/test').Page) {
  await page.getByTestId('pwa-task-card').click()
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}$`))
  await expect(page.getByTestId('pwa-task-details-page')).toBeVisible()
  await page.getByTestId('pwa-task-workflow-card').click()
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/during$`))
  await expect(page.getByTestId('pwa-during-workflow-page')).toBeVisible()
}

async function uploadHiddenInputPhoto(
  page: import('@playwright/test').Page,
  inputTestId: string,
  fileName: string,
) {
  await page.evaluate(({ nextFileName, nextFileBase64, nextInputTestId }) => {
    const input = document.querySelector(`[data-testid="${nextInputTestId}"]`) as HTMLInputElement | null
    if (!input) {
      throw new Error(`File input not found: ${nextInputTestId}`)
    }

    const binary = atob(nextFileBase64)
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    const file = new File([bytes], nextFileName, { type: 'image/png' })
    const transfer = new DataTransfer()
    transfer.items.add(file)
    input.files = transfer.files
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }, {
    nextFileName: fileName,
    nextFileBase64: transparentPng.toString('base64'),
    nextInputTestId: inputTestId,
  })
}

async function completeGuidedObjectShot(
  page: import('@playwright/test').Page,
  options: {
    title: string
    fileName: string
    nextTitle?: string
  },
) {
  await expect(page.getByText(options.title)).toBeVisible()
  await expect(page.getByTestId('pwa-during-shot-capture-card')).toBeVisible()
  const camera = page.getByTestId('pwa-workflow-camera-capture')
  await expect(camera).toBeVisible()
  await expect(camera.getByTestId('pwa-workflow-camera-fallback')).toBeVisible()
  await uploadHiddenInputPhoto(page, 'pwa-during-shot-file-input', options.fileName)
  await expect(page.getByTestId('pwa-during-shot-review-page')).toBeVisible()
  if (options.nextTitle) {
    await expect(page.getByTestId('pwa-during-shot-confirm')).toHaveText('Zatwierdź i dalej')
  }
  await page.getByTestId('pwa-during-shot-confirm').click()

  if (options.nextTitle) {
    await expect(page.getByText(options.nextTitle)).toBeVisible()
    return
  }

  await expect(page.getByTestId('pwa-during-object-page')).toBeVisible()
}

async function captureCroShot(page: import('@playwright/test').Page, label: string, fileName: string) {
  await page.getByRole('button', { name: new RegExp(label) }).click()
  await expect(page.getByTestId('pwa-during-cro-capture-card')).toBeVisible()
  await uploadHiddenInputPhoto(page, 'pwa-during-cro-file-input', fileName)
  await expect(page.getByTestId('pwa-during-cro-review-page')).toBeVisible()
  await page.getByTestId('pwa-during-cro-confirm').click()
  await expect(page.getByTestId('pwa-during-cro-page')).toBeVisible()
}

test.describe('PWA During workflow preview', () => {
  test.use({
    viewport: pixel7.viewport,
    userAgent: pixel7.userAgent,
    deviceScaleFactor: pixel7.deviceScaleFactor,
    isMobile: pixel7.isMobile,
    hasTouch: pixel7.hasTouch,
  })

  test('lets the foreman choose a catalog name without marking the object as client warehouse', async ({ page }) => {
    const state = createDuringWorkflowState()
    await disableLiveCamera(page)
    await stabilizePwaRuntime(page)
    await registerDuringWorkflowApiMocks(page, state)

    await signInAsForeman(page)
    await openDuringOverview(page)

    await expect(page.getByRole('button', { name: /Agregat 1/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /Skraplacz 2/ })).toBeVisible()
    await expect(page.getByText('Magazyn klienta')).toBeVisible()
    await expect(page.getByRole('button', { name: 'CRO CRO' })).toBeVisible()

    await page.getByTestId('pwa-during-add-object').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/during/object/`))
    await page.getByLabel('Nazwa obiektu').fill('Kli')
    await page.getByTestId('pwa-during-object-catalog-option-0').click()
    await expect(page.getByLabel('Nazwa obiektu')).toHaveValue('Klimatyzacja')
    await expect(page.getByTestId('pwa-during-object-client-warehouse').getByRole('checkbox')).not.toBeChecked()
    await page.getByRole('button', { name: 'Wróć', exact: true }).click()

    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/during$`))
    await expect(page.getByRole('button', { name: /Klimatyzacja/ })).toBeVisible()
    await expect(page.getByText('Magazyn klienta')).toHaveCount(1)

    await page.reload()

    await expect(page.getByTestId('pwa-during-workflow-page')).toBeVisible()
    await expect(page.getByRole('button', { name: /Klimatyzacja/ })).toBeVisible()
    await expect(page.getByText('Magazyn klienta')).toHaveCount(1)
  })

  test('keeps delete hidden when a predefined object is marked as client warehouse or missing on store', async ({ page }) => {
    const state = createDuringWorkflowState({
      duringObjects: [
        createObject('object-specialist-1', 'Lodówka podblatowa', false, { createdByRole: 'specialist' }),
      ],
      croGas: {
        required: false,
        status: 'not_required',
        quantityKg: null,
        photos: {
          nameplate: null,
          scaleWithCylinder: null,
        },
      },
    })
    await disableLiveCamera(page)
    await stabilizePwaRuntime(page)
    await registerDuringWorkflowApiMocks(page, state)

    await signInAsForeman(page)
    await openDuringOverview(page)

    await page.getByRole('button', { name: /Lodówka podblatowa/ }).click()
    await expect(page.getByTestId('pwa-during-object-page')).toBeVisible()
    await expect(page.getByTestId('pwa-during-object-delete')).toHaveCount(0)

    await page.getByLabel('Nazwa obiektu').fill('Lodówka podblatowa klienta')
    await expect(page.getByLabel('Nazwa obiektu')).toHaveValue('Lodówka podblatowa klienta')
    await expect(page.getByTestId('pwa-during-object-delete')).toHaveCount(0)

    const warehouseCheckbox = page.getByTestId('pwa-during-object-client-warehouse').getByRole('checkbox')
    await warehouseCheckbox.check()
    await expect(warehouseCheckbox).toBeChecked()
    await expect(page.getByTestId('pwa-during-object-delete')).toHaveCount(0)

    const missingCheckbox = page.getByTestId('pwa-during-object-missing-on-store').getByRole('checkbox')
    await missingCheckbox.check()
    await expect(missingCheckbox).toBeChecked()
    await expect(page.getByTestId('pwa-during-object-delete')).toHaveCount(0)

    await page.getByRole('button', { name: 'Wróć', exact: true }).click()
    await expect(page.getByRole('button', { name: /Lodówka podblatowa klienta/ })).toBeVisible()
  })

  test('keeps delete available for a foreman-created predefined object after identity edits', async ({ page }) => {
    const state = createDuringWorkflowState({
      duringObjects: [
        createObject('object-foreman-1', 'Witryna brygadzisty', false, { createdByRole: 'foreman' }),
      ],
      croGas: {
        required: false,
        status: 'not_required',
        quantityKg: null,
        photos: {
          nameplate: null,
          scaleWithCylinder: null,
        },
      },
    })
    await disableLiveCamera(page)
    await stabilizePwaRuntime(page)
    await registerDuringWorkflowApiMocks(page, state)

    await signInAsForeman(page)
    await openDuringOverview(page)

    await page.getByRole('button', { name: /Witryna brygadzisty/ }).click()
    await expect(page.getByTestId('pwa-during-object-page')).toBeVisible()
    await expect(page.getByTestId('pwa-during-object-delete')).toBeVisible()

    await page.getByLabel('Nazwa obiektu').fill('Witryna brygadzisty po edycji')
    await expect(page.getByLabel('Nazwa obiektu')).toHaveValue('Witryna brygadzisty po edycji')
    await expect(page.getByTestId('pwa-during-object-delete')).toBeVisible()

    const warehouseCheckbox = page.getByTestId('pwa-during-object-client-warehouse').getByRole('checkbox')
    await warehouseCheckbox.check()
    await expect(warehouseCheckbox).toBeChecked()
    await expect(page.getByTestId('pwa-during-object-delete')).toBeVisible()

    const missingCheckbox = page.getByTestId('pwa-during-object-missing-on-store').getByRole('checkbox')
    await missingCheckbox.check()
    await expect(missingCheckbox).toBeChecked()
    await expect(page.getByTestId('pwa-during-object-delete')).toBeVisible()
  })

  test('allows deleting an object created by the foreman through the add-object sheet', async ({ page }) => {
    const state = createDuringWorkflowState({
      duringObjects: [],
      croGas: {
        required: false,
        status: 'not_required',
        quantityKg: null,
        photos: {
          nameplate: null,
          scaleWithCylinder: null,
        },
      },
    })
    await disableLiveCamera(page)
    await stabilizePwaRuntime(page)
    await registerDuringWorkflowApiMocks(page, state)

    await signInAsForeman(page)
    await openDuringOverview(page)

    await page.getByTestId('pwa-during-add-object').click()
    await expect(page.getByTestId('pwa-during-add-object-sheet')).toBeVisible()
    await page.getByLabel('Nazwa obiektu').fill('Draft brygadzisty')
    await expect(page.getByTestId('pwa-during-add-object-confirm')).toBeEnabled()
    await page.getByTestId('pwa-during-add-object-confirm').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/during/object/`))
    await expect(page.getByTestId('pwa-during-object-delete')).toBeVisible()
    await page.getByTestId('pwa-during-object-delete').click()
    await expect(page.getByTestId('pwa-during-object-delete-dialog')).toBeVisible()
    await page.getByTestId('pwa-during-object-delete-confirm').click()

    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/during$`))
    await expect(page.getByRole('button', { name: /Draft brygadzisty/ })).toHaveCount(0)
    expect(state.requestLog.some((entry) => entry.startsWith('during/object:local-object-'))).toBe(true)
    expect(state.requestLog.some((entry) => entry.startsWith('during/object/delete:local-object-'))).toBe(true)
  })

  test('captures the four required photos in one guided flow, supports preview/replace, and moves the object to Gotowe', async ({ page }) => {
    const state = createDuringWorkflowState({
      duringObjects: [],
      croGas: {
        required: false,
        status: 'not_required',
        quantityKg: null,
        photos: {
          nameplate: null,
          scaleWithCylinder: null,
        },
      },
    })
    await disableLiveCamera(page)
    await stabilizePwaRuntime(page)
    await registerDuringWorkflowApiMocks(page, state)

    await signInAsForeman(page)
    await openDuringOverview(page)

    await page.getByTestId('pwa-during-add-object').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/during/object/`))
    await page.getByLabel('Nazwa obiektu').fill('Skraplacz 4')
    await page.getByTestId('pwa-during-object-client-warehouse').getByRole('checkbox').check()
    await expect(page.getByTestId('pwa-during-object-client-warehouse').getByRole('checkbox')).toBeChecked()
    await page.getByTestId('pwa-during-object-primary-action').click()

    await completeGuidedObjectShot(page, {
      title: 'Dodaj Przód obiektu',
      fileName: 'object-front.png',
      nextTitle: 'Dodaj Prawy bok obiektu',
    })
    await completeGuidedObjectShot(page, {
      title: 'Dodaj Prawy bok obiektu',
      fileName: 'object-right.png',
      nextTitle: 'Dodaj Lewy bok obiektu',
    })
    await completeGuidedObjectShot(page, {
      title: 'Dodaj Lewy bok obiektu',
      fileName: 'object-left.png',
      nextTitle: 'Dodaj Tył obiektu',
    })
    await completeGuidedObjectShot(page, {
      title: 'Dodaj Tył obiektu',
      fileName: 'object-back.png',
    })

    await expect(page.getByRole('heading', { name: 'Dodatkowe zdjęcia' })).toBeVisible()
    await page.getByTestId('pwa-during-object-primary-action').click()
    await expect(page.getByTestId('pwa-during-object-extra-capture-card')).toBeVisible()
    await uploadHiddenInputPhoto(page, 'pwa-during-object-extra-file-input', 'object-extra.png')
    await expect(page.getByTestId('pwa-during-object-extra-review-page')).toBeVisible()
    await page.getByTestId('pwa-during-object-extra-confirm').click()
    await expect(page.getByTestId('pwa-during-object-page')).toBeVisible()

    await page.getByRole('button', { name: /Dodatkowe zdjęcie 1/ }).click()
    await expect(page.getByTestId('pwa-during-object-extra-preview-page')).toBeVisible()
    await page.getByTestId('pwa-during-object-extra-replace').click()
    await uploadHiddenInputPhoto(page, 'pwa-during-object-extra-file-input', 'object-extra-replace.png')
    await expect(page.getByTestId('pwa-during-object-extra-review-page')).toBeVisible()
    await page.getByTestId('pwa-during-object-extra-confirm').click()
    await expect(page.getByTestId('pwa-during-object-page')).toBeVisible()

    await expect(page.getByAltText('Przód')).toBeVisible()
    await page.getByTestId('pwa-during-object-shot-front').click()
    await expect(page.getByTestId('pwa-during-shot-preview-page')).toBeVisible()
    await page.getByRole('button', { name: 'Wróć do obiektu' }).click()
    await expect(page.getByTestId('pwa-during-object-page')).toBeVisible()

    await page.getByTestId('pwa-during-object-shot-front').click()
    await expect(page.getByTestId('pwa-during-shot-preview-page')).toBeVisible()
    await page.getByRole('button', { name: 'Zamień zdjęcie' }).click()
    await uploadHiddenInputPhoto(page, 'pwa-during-shot-file-input', 'object-front-replace.png')
    await expect(page.getByTestId('pwa-during-shot-review-page')).toBeVisible()
    await expect(page.getByTestId('pwa-during-shot-confirm')).toHaveText('Zatwierdź i wróć do obiektu')
    await page.getByTestId('pwa-during-shot-confirm').click()
    await expect(page.getByTestId('pwa-during-object-page')).toBeVisible()

    await page.getByRole('button', { name: 'Wróć', exact: true }).click()

    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/during$`))
    await expect(page.getByRole('heading', { name: 'Gotowe' })).toBeVisible()
    await expect(page.getByText('Skraplacz 4')).toBeVisible()
    await expect(page.getByText('Magazyn klienta')).toBeVisible()
  })

  test('resumes the first missing required shot when an object is already partly filled', async ({ page }) => {
    const partialObject = createObject('object-predefined-1', 'Agregat 1', false)
    partialObject.shots.front = createStoredPhoto('object-predefined-1-front', 'object-predefined-1-front-client')
    partialObject.shots.right = createStoredPhoto('object-predefined-1-right', 'object-predefined-1-right-client')

    const state = createDuringWorkflowState({
      duringObjects: [partialObject],
      croGas: {
        required: false,
        status: 'not_required',
        quantityKg: null,
        photos: {
          nameplate: null,
          scaleWithCylinder: null,
        },
      },
    })
    await disableLiveCamera(page)
    await stabilizePwaRuntime(page)
    await registerDuringWorkflowApiMocks(page, state)

    await signInAsForeman(page)
    await openDuringOverview(page)

    await page.getByRole('button', { name: /Agregat 1/ }).click()
    await expect(page.getByTestId('pwa-during-object-page')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Kontynuuj zdjęcia' })).toBeVisible()
    await page.getByTestId('pwa-during-object-primary-action').click()

    await expect(page.getByText('Dodaj Lewy bok obiektu')).toBeVisible()
    const camera = page.getByTestId('pwa-workflow-camera-capture')
    await expect(camera).toBeVisible()
    await expect(camera.getByTestId('pwa-workflow-camera-fallback')).toBeVisible()
  })

  test('warns before CRO delegation, clears data after confirmation, allows refilling, and finishes K2', async ({ page }) => {
    const state = createDuringWorkflowState({
      duringObjects: [withAllShotsDone(createObject('object-predefined-1', 'Agregat 1', false))],
    })
    await disableLiveCamera(page)
    await stabilizePwaRuntime(page)
    await registerDuringWorkflowApiMocks(page, state)

    await signInAsForeman(page)
    await openDuringOverview(page)

    await page.getByRole('button', { name: 'CRO CRO' }).click()
    await expect(page.getByTestId('pwa-during-cro-page')).toBeVisible()

    await captureCroShot(page, 'Tabliczka znamionowa', 'cro-nameplate.png')
    await captureCroShot(page, 'Waga z butlą', 'cro-scale.png')
    await page.getByTestId('pwa-during-cro-quantity').fill('12.4')
    await page.getByTestId('pwa-during-cro-quantity').blur()

    await expect(page.getByAltText('Tabliczka znamionowa')).toBeVisible()
    await expect(page.getByAltText('Waga z butlą')).toBeVisible()

    await expect.poll(() => state.requestLog.filter((entry) => entry === 'during/cro:measured').length).toBeGreaterThan(0)
    const firstMeasuredCount = state.requestLog.filter((entry) => entry === 'during/cro:measured').length
    await expect(page.getByTestId('pwa-during-cro-back-to-overview')).toHaveText('Lista demontażu')
    await expect(page.getByText('Koordynator widzi stan CRO w dokumentacji prac na bieżąco po zapisaniu danych.')).toHaveCount(0)
    await page.getByTestId('pwa-during-cro-back-to-overview').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/during$`))
    await page.getByRole('button', { name: 'CRO CRO' }).click()
    await expect(page.getByTestId('pwa-during-cro-page')).toBeVisible()

    await page.getByRole('button', { name: 'Deleguj do koordynatora' }).click()
    await expect(page.getByText('Usunąć zapisane dane CRO?')).toBeVisible()
    await page.getByRole('button', { name: 'Potwierdź' }).click()

    await expect.poll(() => state.requestLog.filter((entry) => entry === 'during/cro/clear').length).toBe(1)
    await expect.poll(() => state.requestLog.filter((entry) => entry === 'during/cro:deferred_to_coordinator').length).toBe(1)
    await expect(page.getByTestId('pwa-during-cro-page')).toBeVisible()
    await expect(page.getByText('CRO zostało oddelegowane do koordynatora.')).toBeVisible()
    await expect(page.getByTestId('pwa-during-cro-quantity')).toHaveValue('')
    await expect(page.getByAltText('Tabliczka znamionowa')).toHaveCount(0)

    await page.getByRole('button', { name: 'Wypełnij samodzielnie' }).click()
    await captureCroShot(page, 'Tabliczka znamionowa', 'cro-nameplate-refill.png')
    await captureCroShot(page, 'Waga z butlą', 'cro-scale-refill.png')
    await page.getByTestId('pwa-during-cro-quantity').fill('11.0')
    await page.getByTestId('pwa-during-cro-quantity').blur()

    await expect.poll(() => state.requestLog.filter((entry) => entry === 'during/cro:measured').length).toBeGreaterThan(firstMeasuredCount)

    await expect(page.getByTestId('pwa-during-cro-back-to-overview')).toHaveText('Lista demontażu')
    await page.getByTestId('pwa-during-cro-back-to-overview').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/during$`))

    await page.getByTestId('pwa-during-complete').click()

    await expect.poll(() => state.requestLog.filter((entry) => entry === 'during/complete').length).toBe(1)
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}$`))
    await expect(page.getByTestId('pwa-task-details-page')).toBeVisible()
    expect(state.lastCompletePayload).not.toBeNull()
  })
})
