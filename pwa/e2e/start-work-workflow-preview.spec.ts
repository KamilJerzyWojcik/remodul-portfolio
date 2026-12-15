import { Buffer } from 'node:buffer'
import { devices, expect, test } from '@playwright/test'

const pixel7 = devices['Pixel 7']
const orderId = 'order-k1'
const transparentPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9p7dxyzAAAAASUVORK5CYII=',
  'base64',
)

type MockTag = {
  kind: string
  value: string
}

type MockPhoto = {
  mediaId: string
  clientMediaId: string
  tagKind: string | null
  tagValue: string | null
  additionalTags: MockTag[]
  contentType: string
  completedAt: string
}

type MockAttempt = {
  attemptNumber: number
  status: 'pending' | 'approved' | 'rejected'
  submittedAt: string
  decidedAt: string | null
  decidedByRole: string | null
  decisionNote: string | null
  photos: MockPhoto[]
}

type PendingMedia = {
  mediaId: string
  clientMediaId: string
  contentType: string
  uploaded: boolean
}

type MockWorkflowState = {
  version: number
  beforeApprovalState: 'not_requested' | 'pending' | 'approved' | 'rejected'
  beforeDraftStatus: 'initial_draft' | 'rejected_resubmission' | null
  draftPhotos: MockPhoto[]
  latestBeforeAttempt: MockAttempt | null
  submittedAt: string | null
  approvedByRole: string | null
  approvedAt: string | null
  pendingMedia: Map<string, PendingMedia>
  nextMediaNumber: number
  requestLog: string[]
}

function jsonResponse(body: unknown, status = 200) {
  return {
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  }
}

function cloneTag(tag: MockTag): MockTag {
  return { kind: tag.kind, value: tag.value }
}

function clonePhoto(photo: MockPhoto): MockPhoto {
  return {
    mediaId: photo.mediaId,
    clientMediaId: photo.clientMediaId,
    tagKind: photo.tagKind,
    tagValue: photo.tagValue,
    additionalTags: photo.additionalTags.map(cloneTag),
    contentType: photo.contentType,
    completedAt: photo.completedAt,
  }
}

function createPhoto(input: {
  mediaId: string
  clientMediaId: string
  mainTag: MockTag
  additionalTags?: MockTag[]
}): MockPhoto {
  return {
    mediaId: input.mediaId,
    clientMediaId: input.clientMediaId,
    tagKind: input.mainTag.kind,
    tagValue: input.mainTag.value,
    additionalTags: (input.additionalTags ?? []).map(cloneTag),
    contentType: 'image/png',
    completedAt: '2026-04-10T10:15:00.000Z',
  }
}

function createDraftState(): MockWorkflowState {
  return {
    version: 1,
    beforeApprovalState: 'not_requested',
    beforeDraftStatus: null,
    draftPhotos: [],
    latestBeforeAttempt: null,
    submittedAt: null,
    approvedByRole: null,
    approvedAt: null,
    pendingMedia: new Map<string, PendingMedia>(),
    nextMediaNumber: 1,
    requestLog: [],
  }
}

function createStartedDraftState(): MockWorkflowState {
  const draftPhotos = [
    createPhoto({
      mediaId: 'media-1',
      clientMediaId: 'start-work-worksite-seeded',
      mainTag: { kind: 'preset', value: 'stan-ogolny' },
    }),
    createPhoto({
      mediaId: 'media-2',
      clientMediaId: 'start-work-main-element-seeded',
      mainTag: { kind: 'preset', value: 'punkt-demontazu' },
    }),
    createPhoto({
      mediaId: 'media-3',
      clientMediaId: 'start-work-surroundings-seeded',
      mainTag: { kind: 'preset', value: 'otoczenie' },
    }),
  ]

  return {
    version: 4,
    beforeApprovalState: 'not_requested',
    beforeDraftStatus: 'initial_draft',
    draftPhotos: draftPhotos.map(clonePhoto),
    latestBeforeAttempt: null,
    submittedAt: null,
    approvedByRole: null,
    approvedAt: null,
    pendingMedia: new Map<string, PendingMedia>(),
    nextMediaNumber: 4,
    requestLog: [],
  }
}

function createCorrectionState(): MockWorkflowState {
  const attemptPhotos = [
    createPhoto({
      mediaId: 'media-1',
      clientMediaId: 'k1-worksite-seeded',
      mainTag: { kind: 'preset', value: 'stan-ogolny' },
    }),
    createPhoto({
      mediaId: 'media-2',
      clientMediaId: 'k1-main-element-seeded',
      mainTag: { kind: 'preset', value: 'punkt-demontazu' },
    }),
    createPhoto({
      mediaId: 'media-3',
      clientMediaId: 'k1-surroundings-seeded',
      mainTag: { kind: 'preset', value: 'otoczenie' },
    }),
  ]

  return {
    version: 7,
    beforeApprovalState: 'rejected',
    beforeDraftStatus: 'rejected_resubmission',
    draftPhotos: attemptPhotos.map(clonePhoto),
    latestBeforeAttempt: {
      attemptNumber: 1,
      status: 'rejected',
      submittedAt: '2026-04-10T09:50:00.000Z',
      decidedAt: '2026-04-10T10:00:00.000Z',
      decidedByRole: 'Koordynator',
      decisionNote: 'Brakuje ostrego kadru głównego elementu.',
      photos: attemptPhotos.map(clonePhoto),
    },
    submittedAt: '2026-04-10T09:50:00.000Z',
    approvedByRole: null,
    approvedAt: null,
    pendingMedia: new Map<string, PendingMedia>(),
    nextMediaNumber: 4,
    requestLog: [],
  }
}

function buildWorkflowResponse(state: MockWorkflowState) {
  const latestAttempt = state.latestBeforeAttempt
  const currentStep = state.beforeApprovalState === 'approved' ? 'during' : 'before'

  return {
    orderId,
    foremanWorkflowStatus: state.beforeApprovalState === 'approved' ? 'KROK_1_ZATWIERDZONY' : 'KROK_1_AKTYWNY',
    stepStatuses: {
      before: state.beforeApprovalState,
      during: state.beforeApprovalState === 'approved' ? 'open' : 'locked',
      after: 'locked',
    },
    workflowProgress: {
      version: state.version,
      currentStep,
      steps: [
        {
          stepId: 'before',
          status: state.beforeApprovalState,
          canOpen: true,
          availableActions: [],
        },
        {
          stepId: 'during',
          status: state.beforeApprovalState === 'approved' ? 'open' : 'locked',
          canOpen: state.beforeApprovalState === 'approved',
          availableActions: [],
        },
        {
          stepId: 'after',
          status: 'locked',
          canOpen: false,
          availableActions: [],
        },
      ],
      availableActions: [],
    },
    beforeApproval: {
      state: state.beforeApprovalState,
      submittedAt: state.submittedAt,
      approvedByRole: state.approvedByRole,
      approvedAt: state.approvedAt,
    },
    latestBeforeAttempt: latestAttempt
      ? {
          attemptNumber: latestAttempt.attemptNumber,
          status: latestAttempt.status,
          submittedAt: latestAttempt.submittedAt,
          decidedAt: latestAttempt.decidedAt,
          decidedByRole: latestAttempt.decidedByRole,
          decisionNote: latestAttempt.decisionNote,
          photos: latestAttempt.photos.map(clonePhoto),
        }
      : null,
    beforeDraft: state.beforeDraftStatus
      ? {
          status: state.beforeDraftStatus,
          baseAttemptNumber: latestAttempt?.attemptNumber ?? null,
          photos: state.draftPhotos.map(clonePhoto),
        }
      : null,
  }
}

function nextIsoTimestamp(state: MockWorkflowState): string {
  return `2026-04-10T10:${String(state.version).padStart(2, '0')}:00.000Z`
}

function upsertDraftPhoto(state: MockWorkflowState, photo: MockPhoto) {
  const existingIndex = state.draftPhotos.findIndex((item) => item.clientMediaId === photo.clientMediaId)
  if (existingIndex >= 0) {
    state.draftPhotos.splice(existingIndex, 1, photo)
    return
  }

  state.draftPhotos.push(photo)
}

function updatePhotoTags(state: MockWorkflowState, mediaId: string, mainTag: MockTag | null, additionalTags: MockTag[]) {
  const apply = (photo: MockPhoto) => {
    photo.tagKind = mainTag?.kind ?? null
    photo.tagValue = mainTag?.value ?? null
    photo.additionalTags = additionalTags.map(cloneTag)
  }

  const draftPhoto = state.draftPhotos.find((photo) => photo.mediaId === mediaId)
  if (draftPhoto) {
    apply(draftPhoto)
  }

  const attemptPhoto = state.latestBeforeAttempt?.photos.find((photo) => photo.mediaId === mediaId)
  if (attemptPhoto) {
    apply(attemptPhoto)
  }
}

async function registerWorkflowApiMocks(
  page: import('@playwright/test').Page,
  state: MockWorkflowState,
  options: {
    workflowDelayMs?: number
  } = {},
) {
  await page.context().route(/\/(api\/(auth|orders-v2|pwa)|hubs\/orders-v2)\//, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const method = request.method()

    if (!path.startsWith('/api/')) {
      await route.continue()
      return
    }

    if (path === '/api/auth/login' && method === 'POST') {
      await route.fulfill(
        jsonResponse({
          accountId: 'worker-k1',
          role: 'Contractor',
          accountKind: 'OrdersActor',
          ordersRole: 'Pracownik',
          tenantAccountId: 'tenant-k1',
          companyName: 'Acme',
        }),
      )
      return
    }

    if (path === '/api/auth/csrf' && method === 'GET') {
      await route.fulfill(jsonResponse({ csrfToken: 'csrf-k1' }))
      return
    }

    if (path === '/api/auth/me' && method === 'GET') {
      await route.fulfill(
        jsonResponse({
          accountId: 'worker-k1',
          role: 'Contractor',
          accountKind: 'OrdersActor',
          ordersRole: 'Pracownik',
          tenantAccountId: 'tenant-k1',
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
            orderNumber: 'ZL/2026/0101',
            orderType: 'Demontaz',
            executionDate: '2026-04-10',
            location: 'Warszawa, ul. Przemysłowa 10',
          },
        ]),
      )
      return
    }

    if (path === `/api/pwa/foreman/tasks/${orderId}` && method === 'GET') {
      await route.fulfill(
        jsonResponse({
          orderId,
          orderNumber: 'ZL/2026/0101',
          orderType: 'Demontaz',
          executionDate: '2026-04-10',
          location: 'Warszawa, ul. Przemysłowa 10',
          partnerName: 'Anna Partner',
          partnerPhone: '+48 700 123 456',
        }),
      )
      return
    }

    if (path === `/api/orders-v2/orders/${orderId}/foreman-workflow` && method === 'GET') {
      if (options.workflowDelayMs) {
        await new Promise((resolve) => setTimeout(resolve, options.workflowDelayMs))
      }
      await route.fulfill(jsonResponse(buildWorkflowResponse(state)))
      return
    }

    if (path === `/api/orders-v2/orders/${orderId}/foreman-workflow/before/start` && method === 'POST') {
      state.requestLog.push('before/start')
      state.beforeDraftStatus = state.beforeDraftStatus ?? 'initial_draft'
      state.version += 1
      await route.fulfill({ status: 204, body: '' })
      return
    }

    if (path === `/api/orders-v2/orders/${orderId}/foreman-workflow/before/submit` && method === 'POST') {
      state.requestLog.push('before/submit')
      const body = request.postDataJSON() as { activeClientMediaIds?: string[] }
      const activeClientMediaIds = new Set(body.activeClientMediaIds ?? [])
      const submittedPhotos = state.draftPhotos
        .filter((photo) => activeClientMediaIds.size === 0 || activeClientMediaIds.has(photo.clientMediaId))
        .map(clonePhoto)

      state.version += 1
      state.beforeApprovalState = 'pending'
      state.beforeDraftStatus = null
      state.submittedAt = nextIsoTimestamp(state)
      state.latestBeforeAttempt = {
        attemptNumber: (state.latestBeforeAttempt?.attemptNumber ?? 0) + 1,
        status: 'pending',
        submittedAt: state.submittedAt,
        decidedAt: null,
        decidedByRole: null,
        decisionNote: null,
        photos: submittedPhotos,
      }
      state.draftPhotos = []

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
        contentType: body.mime ?? 'image/jpeg',
        uploaded: false,
      })
      state.version += 1
      await route.fulfill(jsonResponse({ mediaId }))
      return
    }

    const contentMatch = path.match(/^\/api\/orders-v2\/orders\/order-k1\/foreman-media\/([^/]+)\/content$/)
    if (contentMatch && method === 'PUT') {
      const mediaId = contentMatch[1]
      state.requestLog.push(`media/content:${mediaId}`)
      const pending = state.pendingMedia.get(mediaId)
      if (pending) {
        pending.uploaded = true
      }
      state.version += 1
      await route.fulfill({ status: 204, body: '' })
      return
    }

    const completeMatch = path.match(/^\/api\/orders-v2\/orders\/order-k1\/foreman-media\/([^/]+)\/complete$/)
    if (completeMatch && method === 'POST') {
      const mediaId = completeMatch[1]
      state.requestLog.push(`media/complete:${mediaId}`)
      const body = request.postDataJSON() as {
        tagKind?: string | null
        tagValue?: string | null
        additionalTags?: MockTag[]
      }
      const pending = state.pendingMedia.get(mediaId)
      if (!pending) {
        await route.fulfill(jsonResponse({ code: 'MEDIA_NOT_FOUND' }, 404))
        return
      }

      const photo: MockPhoto = {
        mediaId,
        clientMediaId: pending.clientMediaId,
        tagKind: body.tagKind ?? null,
        tagValue: body.tagValue ?? null,
        additionalTags: (body.additionalTags ?? []).map(cloneTag),
        contentType: pending.contentType,
        completedAt: nextIsoTimestamp(state),
      }

      state.beforeApprovalState = state.latestBeforeAttempt?.status === 'rejected' ? 'rejected' : 'not_requested'
      state.beforeDraftStatus = state.beforeApprovalState === 'rejected' ? 'rejected_resubmission' : 'initial_draft'
      upsertDraftPhoto(state, photo)
      state.version += 1

      await route.fulfill({ status: 204, body: '' })
      return
    }

    const replacementMatch = path.match(/^\/api\/orders-v2\/orders\/order-k1\/foreman-media\/([^/]+)\/complete-replacement$/)
    if (replacementMatch && method === 'POST') {
      const mediaId = replacementMatch[1]
      state.requestLog.push(`media/complete-replacement:${mediaId}`)
      const body = request.postDataJSON() as {
        replacementMediaId?: string | null
        tagKind?: string | null
        tagValue?: string | null
        additionalTags?: MockTag[]
      }
      const pending = state.pendingMedia.get(mediaId)
      if (!pending || !body.replacementMediaId) {
        await route.fulfill(jsonResponse({ code: 'MEDIA_NOT_FOUND' }, 404))
        return
      }

      state.draftPhotos = state.draftPhotos.filter((photo) => photo.mediaId !== body.replacementMediaId)
      state.draftPhotos.push({
        mediaId,
        clientMediaId: pending.clientMediaId,
        tagKind: body.tagKind ?? null,
        tagValue: body.tagValue ?? null,
        additionalTags: (body.additionalTags ?? []).map(cloneTag),
        contentType: pending.contentType,
        completedAt: nextIsoTimestamp(state),
      })
      state.beforeApprovalState = state.latestBeforeAttempt?.status === 'rejected' ? 'rejected' : 'not_requested'
      state.beforeDraftStatus = state.beforeApprovalState === 'rejected' ? 'rejected_resubmission' : 'initial_draft'
      state.version += 1

      await route.fulfill({ status: 204, body: '' })
      return
    }

    const tagsMatch = path.match(/^\/api\/orders-v2\/orders\/order-k1\/foreman-media\/([^/]+)\/tags$/)
    if (tagsMatch && method === 'PUT') {
      const mediaId = tagsMatch[1]
      state.requestLog.push(`media/tags:${mediaId}`)
      const body = request.postDataJSON() as {
        tagKind?: string | null
        tagValue?: string | null
        additionalTags?: MockTag[]
      }

      updatePhotoTags(
        state,
        mediaId,
        body.tagKind && body.tagValue ? { kind: body.tagKind, value: body.tagValue } : null,
        body.additionalTags ?? [],
      )
      state.version += 1

      await route.fulfill({ status: 204, body: '' })
      return
    }

    const archiveMatch = path.match(/^\/api\/orders-v2\/orders\/order-k1\/foreman-media\/([^/]+)\/archive$/)
    if (archiveMatch && method === 'POST') {
      const mediaId = archiveMatch[1]
      state.requestLog.push(`media/archive:${mediaId}`)
      state.draftPhotos = state.draftPhotos.filter((photo) => photo.mediaId !== mediaId)
      state.version += 1
      await route.fulfill({ status: 204, body: '' })
      return
    }

    const previewMatch = path.match(/^\/api\/orders-v2\/orders\/order-k1\/foreman-media\/([^/]+)\/preview$/)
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

async function disableLiveCamera(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: undefined,
    })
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

  await page.getByTestId('pwa-login-login').click()
  await page.getByTestId('pwa-login-login').pressSequentially('pracownik@example.com')
  await page.getByTestId('pwa-login-password').click()
  await page.getByTestId('pwa-login-password').pressSequentially('HASLO1')
  await expect(page.getByTestId('pwa-login-submit')).toBeEnabled()
  await page.getByTestId('pwa-login-submit').click()

  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page.getByTestId('pwa-task-card')).toBeVisible()
  await expect(page.getByText('Demontaż')).toBeVisible()
  await dismissPushPromptIfVisible(page)
}

async function dismissPushPromptIfVisible(page: import('@playwright/test').Page) {
  const dialog = page.getByTestId('pwa-push-permission-dialog')
  if (!(await dialog.isVisible().catch(() => false))) {
    return
  }

  await page.getByTestId('pwa-push-dismiss').click()
  await expect(dialog).toBeHidden()
}

async function openTaskDetail(page: import('@playwright/test').Page) {
  await page.getByTestId('pwa-task-card').click()
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}$`))
  await expect(page.getByTestId('pwa-task-details-page')).toBeVisible()
}

async function openStartWorkOverview(page: import('@playwright/test').Page) {
  await openTaskDetail(page)
  await page.getByTestId('pwa-task-workflow-card').click()
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/start-work$`))
  await expect(page.getByTestId('pwa-start-work-page')).toBeVisible()
}

async function setThemeFromOptions(page: import('@playwright/test').Page, theme: 'light' | 'dark') {
  await page.getByTestId('pwa-options-open').click()
  await expect(page).toHaveURL(/\/options$/)
  await page.getByTestId(theme === 'dark' ? 'pwa-options-theme-dark' : 'pwa-options-theme-light').click()
  if (theme === 'dark') {
    await expect(page.locator('html')).toHaveClass(/dark/)
  } else {
    await expect(page.locator('html')).not.toHaveClass(/dark/)
  }
  await page.getByTestId('pwa-shell-back').click()
  await expect(page.getByTestId('pwa-task-details-page')).toBeVisible()
}

async function uploadPreviewPhoto(page: import('@playwright/test').Page, fileName: string) {
  await page.evaluate(({ nextFileName, nextFileBase64 }) => {
    const input = document.querySelector('[data-testid="pwa-start-work-editor-file-input"]') as HTMLInputElement | null
    if (!input) {
      throw new Error('Start work file input not found')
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
  })

  await expect(page.getByTestId('pwa-start-work-review-page')).toBeVisible()
}

async function expectNoHorizontalOverflow(page: import('@playwright/test').Page) {
  await expect
    .poll(async () => {
      return await page.evaluate(() => {
        const bodyWidth = document.body ? document.body.scrollWidth : 0
        return Math.max(document.documentElement.scrollWidth, bodyWidth) - document.documentElement.clientWidth
      })
    })
    .toBeLessThanOrEqual(1)
}

test.describe('PWA Start Work workflow preview', () => {
  test.use({
    viewport: pixel7.viewport,
    userAgent: pixel7.userAgent,
    deviceScaleFactor: pixel7.deviceScaleFactor,
    isMobile: pixel7.isMobile,
    hasTouch: pixel7.hasTouch,
  })

  test('opens a field camera prompt for the active Start work slot after the primary CTA on mobile', async ({ page }) => {
    const state = createDraftState()
    await disableLiveCamera(page)
    await stabilizePwaRuntime(page)
    await registerWorkflowApiMocks(page, state)

    await signInAsForeman(page)
    await openStartWorkOverview(page)
    await page.getByTestId('pwa-start-work-primary-action').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/start-work/slot/worksite$`))
    await expect(page.getByTestId('pwa-start-work-editor-page')).toBeVisible()

    const camera = page.getByTestId('pwa-workflow-camera-capture')
    const prompt = camera.getByTestId('pwa-workflow-camera-prompt')
    await expect(camera).toBeVisible()
    await expect(prompt).toContainText('1/3')
    await expect(prompt).toContainText('Miejsce pracy')
    await expect(camera.getByText('Aparat jest gotowy w trybie terenowym')).toHaveCount(0)
    await expect(camera.getByTestId('pwa-workflow-camera-fallback')).toHaveAccessibleName(/Zrób lub dodaj zdjęcie: 1\/3 Miejsce pracy/)
    await expect(camera.getByText('Nie udało się uruchomić aparatu w aplikacji. Możesz zrobić zdjęcie aparatem systemowym albo wybrać zdjęcie z telefonu.')).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await page.screenshot({
      path: test.info().outputPath('camera-modal-start-work-mobile.png'),
      fullPage: true,
    })

    await page.getByTestId('pwa-workflow-camera-cancel').click()
    await expect(camera).toBeHidden()
  })

  test('lets the foreman finish the first Start work package with 3 required photos, one extra photo, and a waiting state on detail', async ({ page }) => {
    const state = createDraftState()
    await disableLiveCamera(page)
    await stabilizePwaRuntime(page)
    await registerWorkflowApiMocks(page, state)

    await signInAsForeman(page)
    await expectNoHorizontalOverflow(page)
    await openTaskDetail(page)

    await expect(page.getByText('Demontaż')).toBeVisible()
    await expect(page.getByTestId('pwa-task-workflow-step')).toHaveCount(1)
    await expect(page.getByTestId('pwa-task-workflow-action')).toHaveText('Zacznij')
    await expect(page.getByTestId('pwa-task-workflow-action')).toHaveAttribute(
      'href',
      new RegExp(`/tasks/${orderId}/workflow/start-work/slot/worksite$`),
    )
    await setThemeFromOptions(page, 'light')
    await expect(page.getByTestId('pwa-task-workflow-card')).toBeVisible()
    await setThemeFromOptions(page, 'dark')
    await expect(page.getByTestId('pwa-task-workflow-card')).toBeVisible()
    await page.getByTestId('pwa-task-workflow-card').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/start-work$`))

    await expect(page.getByTestId('pwa-start-work-page')).toBeVisible()
    await expect(page.getByText('0 z 3 zdjęć gotowe')).toBeVisible()

    const requiredCapturePlan = [
      { expectedSlotPath: 'worksite', presetTag: 'Stan ogólny', fileName: 'start-work-worksite.png', customTag: 'szyld' },
      { expectedSlotPath: 'main-element', presetTag: 'Punkt demontażu', fileName: 'start-work-main-element.png', customTag: null },
      { expectedSlotPath: 'surroundings', presetTag: 'Otoczenie', fileName: 'start-work-surroundings.png', customTag: null },
    ]

    await page.getByTestId('pwa-start-work-primary-action').click()

    for (const [index, shot] of requiredCapturePlan.entries()) {
      await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/start-work/slot/${shot.expectedSlotPath}$`))
      await expect(page.getByTestId('pwa-start-work-editor-page')).toBeVisible()
      const camera = page.getByTestId('pwa-workflow-camera-capture')
      await expect(camera).toBeVisible()
      await expect(camera.getByTestId('pwa-workflow-camera-prompt')).toContainText(`${index + 1}/3`)
      await uploadPreviewPhoto(page, shot.fileName)

      await page.getByRole('button', { name: shot.presetTag }).click()

      if (shot.customTag) {
        await page.getByPlaceholder('Dodaj własny tag').fill(shot.customTag)
        await page.getByRole('button', { name: 'Dodaj', exact: true }).click()
        await page.getByRole('button', { name: shot.customTag }).click()
      }

      await expect(page.getByTestId('pwa-start-work-review-confirm')).toHaveText('Potwierdź i dalej')
      await page.getByTestId('pwa-start-work-review-confirm').click()

      if (index < requiredCapturePlan.length - 1) {
        await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/start-work/slot/${requiredCapturePlan[index + 1].expectedSlotPath}$`))
        await expect(page.getByTestId('pwa-start-work-editor-page')).toBeVisible()
        await page.waitForSelector('[data-testid="pwa-start-work-editor-file-input"]', { state: 'attached' })
      }
    }

    await expect(page.getByTestId('pwa-start-work-page')).toBeVisible()
    await expect(page.getByText('3 z 3 zdjęć gotowe')).toBeVisible()

    await page.getByTestId('pwa-start-work-add-extra').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/start-work/extra/`))
    await expect(page.getByTestId('pwa-start-work-editor-page')).toBeVisible()
    await uploadPreviewPhoto(page, 'start-work-extra.png')
    await page.getByRole('button', { name: 'Ryzyko' }).click()
    await page.getByTestId('pwa-start-work-review-confirm').click()
    await expect(page.getByTestId('pwa-start-work-page')).toBeVisible()

    await expect(page.getByText(/Dodatkowe zdjęcia/)).toBeVisible()
    await expect(page.getByTestId('pwa-start-work-primary-action')).toBeEnabled()
    await expectNoHorizontalOverflow(page)

    await page.getByTestId('pwa-start-work-primary-action').click()

    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}$`))
    await expect(page.getByTestId('pwa-task-workflow-step')).toHaveCount(1)
    await expect(page.getByRole('heading', { name: 'Oczekiwanie na akceptację' })).toBeVisible()
    await expect(page.getByTestId('pwa-task-workflow-action')).toHaveText('Oczekiwanie na akceptację')
    await expect(page.getByTestId('pwa-task-workflow-action')).toBeDisabled()
    await expect(page.getByText('3/3 zdjęcia gotowe')).toBeVisible()
    await expectNoHorizontalOverflow(page)

    await page.goto(`/tasks/${orderId}/workflow/start-work`)
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}$`))

    await page.goto(`/tasks/${orderId}/workflow/start-work/slot/worksite`)
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}$`))
  })

  test('shows the correction note and exposes the editable correction state on detail and Start work screens', async ({ page }) => {
    const state = createCorrectionState()
    await disableLiveCamera(page)
    await stabilizePwaRuntime(page)
    await registerWorkflowApiMocks(page, state)

    await signInAsForeman(page)
    await openTaskDetail(page)

    await expect(page.getByText('Zdjęcia odrzucone. Popraw paczkę i wyślij ją ponownie.')).toBeVisible()
    await expect(page.getByText('Brakuje ostrego kadru głównego elementu.')).toBeVisible()
    await expect(page.getByTestId('pwa-task-workflow-action')).toHaveText('Popraw')
    await expect(page.getByTestId('pwa-task-workflow-action')).toHaveAttribute('href', new RegExp(`/tasks/${orderId}/workflow/start-work$`))

    await page.getByTestId('pwa-task-workflow-card').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/start-work$`))
    await expect(page.getByTestId('pwa-start-work-page')).toBeVisible()
    await expect(page.getByText('Do poprawy')).toBeVisible()
    await expect(page.getByText('Brakuje ostrego kadru głównego elementu.')).toBeVisible()
    await expect(page.getByTestId('pwa-start-work-primary-action')).toBeEnabled()
    await expect(page.getByTestId('pwa-start-work-slot-main-element')).toBeVisible()
    await expect(page.getByTestId('pwa-start-work-slot-worksite')).toBeVisible()
    await expect(page.getByTestId('pwa-start-work-slot-surroundings')).toBeVisible()
  })

  test('replaces an already synced required photo through complete-replacement without archive', async ({ page }) => {
    const state = createStartedDraftState()
    await disableLiveCamera(page)
    await stabilizePwaRuntime(page)
    await registerWorkflowApiMocks(page, state)

    await signInAsForeman(page)
    await openStartWorkOverview(page)

    await expect(page.getByText('3 z 3 zdjęć gotowe')).toBeVisible()

    await page.getByTestId('pwa-start-work-slot-worksite').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/start-work/slot/worksite$`))
    await expect(page.getByTestId('pwa-start-work-review-page')).toBeVisible()

    await page.getByTestId('pwa-start-work-review-replace').click()
    const camera = page.getByTestId('pwa-workflow-camera-capture')
    await expect(camera.getByTestId('pwa-workflow-camera-fallback')).toHaveAccessibleName(/Zrób lub dodaj zdjęcie: 1\/3 Miejsce pracy/)
    await uploadPreviewPhoto(page, 'start-work-worksite-replacement.png')
    await expect(camera).toBeHidden()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/start-work/slot/worksite$`))

    await page.getByTestId('pwa-start-work-review-confirm').click()
    await expect(page.getByTestId('pwa-start-work-page')).toBeVisible()

    await expect
      .poll(() => state.requestLog.filter((entry) => entry.startsWith('media/complete-replacement:')).length)
      .toBe(1)
    expect(state.requestLog.some((entry) => entry.startsWith('media/archive:'))).toBe(false)
    expect(state.requestLog.some((entry) => entry.startsWith('media/complete:'))).toBe(false)
  })

  test('keeps a complete Start work package unchanged after opening an existing photo and going back', async ({ page }) => {
    const state = createStartedDraftState()
    await disableLiveCamera(page)
    await stabilizePwaRuntime(page)
    await registerWorkflowApiMocks(page, state)

    await signInAsForeman(page)
    await openStartWorkOverview(page)

    await expect(page.getByText('3 z 3 zdjęć gotowe')).toBeVisible()
    await expect(page.getByTestId('pwa-start-work-primary-action')).toHaveText('Wyślij do zatwierdzenia')

    await page.getByTestId('pwa-start-work-slot-worksite').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/start-work/slot/worksite$`))
    await expect(page.getByTestId('pwa-start-work-review-page')).toBeVisible()

    await page.getByRole('button', { name: 'Wróć' }).click()

    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/start-work$`))
    await expect(page.getByTestId('pwa-start-work-page')).toBeVisible()
    await expect(page.getByText('3 z 3 zdjęć gotowe')).toBeVisible()
    await expect(page.getByTestId('pwa-start-work-primary-action')).toHaveText('Wyślij do zatwierdzenia')
    await expect(page.getByTestId('pwa-start-work-primary-action')).not.toContainText('Dokończ')
    expect(state.requestLog.some((entry) => entry.startsWith('media/'))).toBe(false)
  })

  test('discards a captured replacement when the photo details are left without confirm', async ({ page }) => {
    const state = createStartedDraftState()
    const originalWorksitePhoto = clonePhoto(state.draftPhotos[0])
    await disableLiveCamera(page)
    await stabilizePwaRuntime(page)
    await registerWorkflowApiMocks(page, state)

    await signInAsForeman(page)
    await openStartWorkOverview(page)

    await page.getByTestId('pwa-start-work-slot-worksite').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/start-work/slot/worksite$`))
    await expect(page.getByTestId('pwa-start-work-review-page')).toBeVisible()

    await uploadPreviewPhoto(page, 'start-work-worksite-unconfirmed-replacement.png')
    await page.getByRole('button', { name: 'Wróć' }).click()

    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/start-work/slot/worksite$`))
    await expect(page.getByTestId('pwa-start-work-review-page')).toBeVisible()
    expect(state.draftPhotos[0]).toEqual(originalWorksitePhoto)
    expect(state.requestLog.some((entry) => entry.startsWith('media/complete-replacement:'))).toBe(false)
    expect(state.requestLog.some((entry) => entry.startsWith('media/init:'))).toBe(false)
  })

  test('queues an offline replacement, syncs it before submit after going back online, and ends in waiting state', async ({ page, context }) => {
    const state = createStartedDraftState()
    await disableLiveCamera(page)
    await stabilizePwaRuntime(page)
    await registerWorkflowApiMocks(page, state)

    await signInAsForeman(page)
    await openStartWorkOverview(page)

    await context.setOffline(true)
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false)

    await page.getByTestId('pwa-start-work-slot-worksite').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/start-work/slot/worksite$`))
    await expect(page.getByTestId('pwa-start-work-review-page')).toBeVisible()

    await uploadPreviewPhoto(page, 'start-work-worksite-offline-replacement.png')
    await page.getByTestId('pwa-start-work-review-confirm').click()
    await expect(page.getByTestId('pwa-start-work-page')).toBeVisible()
    await expect(page.getByText('Część zdjęć czeka na wysyłkę')).toBeVisible()
    expect(state.requestLog.some((entry) => entry.startsWith('media/complete-replacement:'))).toBe(false)

    await expect(page.getByTestId('pwa-start-work-primary-action')).toBeEnabled()
    await page.getByTestId('pwa-start-work-primary-action').click()
    await expect(page.getByText('Zdjęcia gotowe. Wyślemy, gdy wróci internet')).toBeVisible()
    expect(state.requestLog.some((entry) => entry === 'before/submit')).toBe(false)

    await context.setOffline(false)
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(true)

    await expect
      .poll(() => state.requestLog.filter((entry) => entry.startsWith('media/complete-replacement:')).length)
      .toBe(1)
    await expect
      .poll(() => state.requestLog.filter((entry) => entry === 'before/submit').length)
      .toBe(1)

    const replacementIndex = state.requestLog.findIndex((entry) => entry.startsWith('media/complete-replacement:'))
    const submitIndex = state.requestLog.findIndex((entry) => entry === 'before/submit')
    expect(replacementIndex).toBeGreaterThanOrEqual(0)
    expect(submitIndex).toBeGreaterThan(replacementIndex)
    expect(state.requestLog.some((entry) => entry.startsWith('media/archive:'))).toBe(false)

    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}$`))
    await expect(page.getByRole('heading', { name: 'Oczekiwanie na akceptację' })).toBeVisible()
    await expect(page.getByTestId('pwa-task-workflow-action')).toHaveText('Oczekiwanie na akceptację')
    await expect(page.getByTestId('pwa-task-workflow-action')).toBeDisabled()
  })
})
