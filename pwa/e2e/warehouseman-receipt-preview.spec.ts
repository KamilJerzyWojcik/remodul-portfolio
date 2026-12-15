import { Buffer } from 'node:buffer'
import { devices, expect, test, type Page } from '@playwright/test'

const pixel7 = devices['Pixel 7']
const orderId = 'order-warehouse'
const waitingOrderId = 'order-waiting'
const objectId = 'object-1'
const nextObjectId = 'object-2'
const slotKeys = ['front', 'left', 'right', 'back', 'nameplate'] as const
const testImage = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+XWZ0AAAAASUVORK5CYII=',
  'base64',
)

type SlotKey = typeof slotKeys[number]

type SlotState = {
  mediaId: string | null
  previewUrl: string | null
  status: 'empty' | 'complete'
  completedAt: string | null
}

type WarehousemanMockState = {
  slots: Record<SlotKey, SlotState>
  uploads: SlotKey[]
  gateStatus: 'blocked' | 'ready'
}

function jsonResponse(body: unknown, status = 200) {
  return {
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  }
}

function createWarehousemanState(): WarehousemanMockState {
  return {
    slots: Object.fromEntries(slotKeys.map((slotKey) => [
      slotKey,
      {
        mediaId: null,
        previewUrl: null,
        status: 'empty',
        completedAt: null,
      },
    ])) as Record<SlotKey, SlotState>,
    uploads: [],
    gateStatus: 'ready',
  }
}

function buildTaskDetails(state: WarehousemanMockState) {
  const completedSlots = slotKeys.filter((slotKey) => state.slots[slotKey].status === 'complete').length
  const objectStatus = completedSlots === slotKeys.length
    ? 'complete'
    : completedSlots > 0 ? 'in_progress' : 'empty'

  return {
    orderId,
    orderNumber: 'ZL/2026/MAG/001',
    executionDate: '2026-04-10',
    location: 'Warszawa, magazyn klienta',
    warehousemanTask: {
      status: 'open',
      canComplete: false,
      completedAt: null,
      completedObjects: objectStatus === 'complete' ? 1 : 0,
      totalObjects: 2,
    },
    objects: [
      {
        objectId,
        name: 'Regał biały',
        tag: 'OBJ-001',
        status: 'active',
        receiptSeriesStatus: objectStatus,
        warehouseReceiptGateStatus: state.gateStatus,
      },
      {
        objectId: nextObjectId,
        name: 'Szafa metalowa',
        tag: 'OBJ-002',
        status: 'active',
        receiptSeriesStatus: 'empty',
        warehouseReceiptGateStatus: state.gateStatus,
      },
    ],
  }
}

function buildTaskList(state: WarehousemanMockState) {
  const currentOrderReadiness = state.gateStatus === 'ready'
    ? {
        readyObjects: 2,
        inProgressObjects: 0,
        blockedObjects: 0,
        blockers: [],
      }
    : {
        readyObjects: 0,
        inProgressObjects: 0,
        blockedObjects: 2,
        blockers: ['foreman_required_photos', 'k3_approval'],
      }

  return [
    {
      orderId,
      orderNumber: 'ZL/2026/MAG/001',
      executionDate: '2026-04-10',
      location: 'Warszawa, magazyn klienta',
      warehousemanTask: {
        status: 'open',
        canComplete: false,
        completedAt: null,
        completedObjects: 0,
        totalObjects: 2,
      },
      warehouseReceiptReadiness: currentOrderReadiness,
    },
    {
      orderId: waitingOrderId,
      orderNumber: 'ZL/2026/MAG/WAIT',
      executionDate: '2026-04-11',
      location: 'Warszawa, oczekuje na brygadzistę',
      warehousemanTask: {
        status: 'open',
        canComplete: false,
        completedAt: null,
        completedObjects: 0,
        totalObjects: 1,
      },
      warehouseReceiptReadiness: {
        readyObjects: 0,
        inProgressObjects: 0,
        blockedObjects: 1,
        blockers: ['foreman_required_photos'],
      },
    },
  ]
}

function buildObjectDetail(state: WarehousemanMockState) {
  const completedSlots = slotKeys.filter((slotKey) => state.slots[slotKey].status === 'complete').length
  const seriesStatus = completedSlots === slotKeys.length
    ? 'complete'
    : completedSlots > 0 ? 'in_progress' : 'empty'

  return {
    orderId,
    objectId,
    name: 'Regał biały',
    tag: 'OBJ-001',
    status: 'active',
    warehousemanTask: {
      status: 'open',
      canComplete: false,
      completedAt: null,
      completedObjects: seriesStatus === 'complete' ? 1 : 0,
      totalObjects: 2,
    },
    foremanDemolitionPhotos: ['front', 'left', 'right', 'back'].map((shotKey, index) => ({
      mediaId: `foreman-${index + 1}`,
      previewUrl: null,
      shotKey,
      completedAt: '2026-04-10T12:00:00.000Z',
    })),
    warehouseReceiptGate: {
      status: state.gateStatus,
      blockers: state.gateStatus === 'ready' ? [] : ['foreman_required_photos', 'k3_approval'],
      foremanRequiredPhotos: {
        completed: state.gateStatus === 'ready' ? 4 : 0,
        total: 4,
        missingShotKeys: state.gateStatus === 'ready' ? [] : ['front', 'left', 'right', 'back'],
      },
      k3Approval: {
        status: state.gateStatus === 'ready' ? 'confirmed' : 'not_submitted',
        confirmedAt: state.gateStatus === 'ready' ? '2026-04-10T12:30:00.000Z' : null,
        approvedByRole: state.gateStatus === 'ready' ? 'Partner' : null,
      },
    },
    warehouseReceiptSeries: {
      status: seriesStatus,
      completedSlots,
      totalSlots: slotKeys.length,
    },
    warehouseReceiptSlots: slotKeys.map((slotKey) => ({
      slotKey,
      ...state.slots[slotKey],
    })),
  }
}

async function registerWarehousemanMocks(page: Page, state: WarehousemanMockState) {
  await page.context().route(/\/(api\/(auth|orders-v2|pwa|notifications)|hubs\/orders-v2)\//, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const method = request.method()

    if (!path.startsWith('/api/')) {
      await route.fulfill(jsonResponse({ connectionId: 'mock-hub' }))
      return
    }

    if (path === '/api/auth/login' && method === 'POST') {
      await route.fulfill(jsonResponse({
        accountId: 'warehouseman-1',
        role: 'Contractor',
        accountKind: 'OrdersActor',
        ordersRole: 'Magazynier',
        tenantAccountId: 'tenant-warehouseman',
        companyName: 'Acme',
      }))
      return
    }

    if (path === '/api/auth/csrf' && method === 'GET') {
      await route.fulfill(jsonResponse({ csrfToken: 'csrf-warehouseman' }))
      return
    }

    if (path === '/api/auth/me' && method === 'GET') {
      await route.fulfill(jsonResponse({
        accountId: 'warehouseman-1',
        role: 'Contractor',
        accountKind: 'OrdersActor',
        ordersRole: 'Magazynier',
        tenantAccountId: 'tenant-warehouseman',
        companyName: 'Acme',
      }))
      return
    }

    if (path === '/api/pwa/warehouseman/tasks' && method === 'GET') {
      await route.fulfill(jsonResponse(buildTaskList(state)))
      return
    }

    if (path === `/api/pwa/warehouseman/tasks/${orderId}` && method === 'GET') {
      await route.fulfill(jsonResponse(buildTaskDetails(state)))
      return
    }

    if (path === `/api/orders-v2/orders/${orderId}/warehouseman-objects/${objectId}` && method === 'GET') {
      await route.fulfill(jsonResponse(buildObjectDetail(state)))
      return
    }

    const uploadMatch = path.match(new RegExp(`/api/orders-v2/orders/${orderId}/warehouseman-objects/${objectId}/receipt-slots/([^/]+)/content$`))
    if (uploadMatch?.[1] && method === 'PUT') {
      const slotKey = uploadMatch[1] as SlotKey
      if (!slotKeys.includes(slotKey)) {
        await route.fulfill(jsonResponse({ code: 'INVALID_SLOT' }, 400))
        return
      }

      state.slots[slotKey] = {
        mediaId: `receipt-${slotKey}-${state.uploads.length + 1}`,
        previewUrl: null,
        status: 'complete',
        completedAt: '2026-04-10T13:00:00.000Z',
      }
      state.uploads.push(slotKey)
      await route.fulfill(jsonResponse({
        mediaId: state.slots[slotKey].mediaId,
        slotKey,
        storedPath: `warehouseman-receipts/${orderId}/${objectId}/${slotKey}.jpg`,
      }))
      return
    }

    if (path === '/api/orders-v2/realtime/events' && method === 'GET') {
      await route.fulfill(jsonResponse([]))
      return
    }

    if (path === '/api/notifications/web-push/public-key' && method === 'GET') {
      await route.fulfill(jsonResponse({ publicKey: 'mock-public-key' }))
      return
    }

    await route.fulfill(jsonResponse({ code: 'UNMOCKED_API', path, method }, 404))
  })
}

async function stabilizePwaRuntime(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(window.navigator, 'serviceWorker', {
      configurable: true,
      value: {
        register: async () => ({
          installing: null,
          waiting: null,
          active: null,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }),
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        ready: Promise.resolve({}),
      },
    })
  })
}

async function disableLiveCamera(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: undefined,
    })
  })
}

async function signInAsWarehouseman(page: Page) {
  await page.goto('/login')
  await page.getByTestId('pwa-login-login').fill('warehouseman@example.com')
  await page.getByTestId('pwa-login-password').fill('HASLO7')
  await page.getByTestId('pwa-login-submit').click()
  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page.getByTestId('pwa-warehouseman-tasks-page')).toBeVisible()
}

async function dismissPushPromptIfVisible(page: Page) {
  const dialog = page.getByTestId('pwa-push-permission-dialog')
  if (!(await dialog.isVisible().catch(() => false))) {
    return
  }

  await page.getByTestId('pwa-push-dismiss').click()
  await expect(dialog).toBeHidden()
}

async function setThemeThroughOptions(page: Page, theme: 'light' | 'dark') {
  const returnUrl = page.url()
  await page.getByTestId('pwa-options-open').click()
  await expect(page).toHaveURL(/\/options$/)
  await page.getByTestId(theme === 'dark' ? 'pwa-options-theme-dark' : 'pwa-options-theme-light').click()
  if (theme === 'dark') {
    await expect(page.locator('html')).toHaveClass(/dark/)
  } else {
    await expect(page.locator('html')).not.toHaveClass(/dark/)
  }
  await page.getByTestId('pwa-shell-back').click()
  await expect(page).toHaveURL(returnUrl)
}

async function uploadReceiptPhoto(page: Page, slotKey: SlotKey) {
  await page.getByTestId('pwa-warehouseman-receipt-slot-file-input').setInputFiles({
    name: `${slotKey}.png`,
    mimeType: 'image/png',
    buffer: testImage,
  })
  await expect(page.getByTestId('pwa-warehouseman-receipt-slot-review-page')).toBeVisible()
  await page.getByTestId('pwa-warehouseman-receipt-slot-confirm').click()
}

test.describe('PWA Warehouseman receipt preview', () => {
  test.use({
    viewport: pixel7.viewport,
    userAgent: pixel7.userAgent,
    deviceScaleFactor: pixel7.deviceScaleFactor,
    isMobile: pixel7.isMobile,
    hasTouch: pixel7.hasTouch,
  })

  test('segments task list into ready and waiting tabs in light and dark mode', async ({ page }, testInfo) => {
    const state = createWarehousemanState()
    await disableLiveCamera(page)
    await stabilizePwaRuntime(page)
    await registerWarehousemanMocks(page, state)

    await signInAsWarehouseman(page)
    await dismissPushPromptIfVisible(page)

    await expect(page.getByTestId('pwa-warehouseman-tasks-tab-ready')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('pwa-warehouseman-task-order-number')).toHaveText('ZL/2026/MAG/001')
    await expect(page.getByText('ZL/2026/MAG/WAIT')).toHaveCount(0)

    await page.getByTestId('pwa-warehouseman-tasks-tab-waiting').click()
    await expect(page).toHaveURL(/\/tasks\?tab=waiting$/)
    await expect(page.getByTestId('pwa-warehouseman-tasks-tab-waiting')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('pwa-warehouseman-task-order-number')).toHaveText('ZL/2026/MAG/WAIT')
    await expect(page.getByTestId('pwa-warehouseman-task-waiting-badge')).toHaveText('Czeka na zdjęcia brygadzisty')

    await setThemeThroughOptions(page, 'dark')
    await expect(page.getByTestId('pwa-warehouseman-tasks-tab-waiting')).toHaveAttribute('aria-pressed', 'true')
    await testInfo.attach('00-warehouseman-task-list-segments', {
      body: await page.screenshot({ fullPage: true }),
      contentType: 'image/png',
    })
  })

  test('opens a blocked warehouse object as a gate state instead of unavailable', async ({ page }, testInfo) => {
    const state = createWarehousemanState()
    state.gateStatus = 'blocked'
    await disableLiveCamera(page)
    await stabilizePwaRuntime(page)
    await registerWarehousemanMocks(page, state)

    await signInAsWarehouseman(page)
    await dismissPushPromptIfVisible(page)
    await page.getByTestId('pwa-warehouseman-tasks-tab-waiting').click()
    await page.getByRole('link', { name: /ZL\/2026\/MAG\/001/ }).click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}\\?fromTab=waiting$`))
    await expect(page.getByTestId('pwa-warehouseman-object-row').first()).toBeVisible()
    await page.getByTestId('pwa-warehouseman-object-row').first().click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/objects/${objectId}\\?fromTab=waiting$`))
    await expect(page.getByTestId('pwa-warehouseman-object-gate-blocked')).toBeVisible()
    await expect(page.getByTestId('pwa-warehouseman-object-unavailable')).toHaveCount(0)
    await expect(page.getByTestId('pwa-warehouseman-object-primary-cta')).toHaveCount(0)

    await setThemeThroughOptions(page, 'dark')
    await setThemeThroughOptions(page, 'light')
    await testInfo.attach('00-warehouseman-blocked-object-gate', {
      body: await page.screenshot({ fullPage: true }),
      contentType: 'image/png',
    })
  })

  test('takes five receipt photos in sequence, keeps foreman reference collapsed, and replaces a completed slot', async ({ page }, testInfo) => {
    const state = createWarehousemanState()
    await disableLiveCamera(page)
    await stabilizePwaRuntime(page)
    await registerWarehousemanMocks(page, state)

    await signInAsWarehouseman(page)
    await dismissPushPromptIfVisible(page)
    await page.getByTestId('pwa-warehouseman-task-card').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}\\?fromTab=ready$`))
    await page.getByTestId('pwa-warehouseman-object-row').first().click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/objects/${objectId}\\?fromTab=ready$`))
    await expect(page.getByTestId('pwa-warehouseman-object-cockpit')).toBeVisible()
    await expect(page.getByTestId('pwa-warehouseman-foreman-reference-toggle')).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByTestId('pwa-warehouseman-receipt-slots')).toBeVisible()

    await setThemeThroughOptions(page, 'dark')
    await setThemeThroughOptions(page, 'light')
    await testInfo.attach('01-warehouseman-object-cockpit', {
      body: await page.screenshot({ fullPage: true }),
      contentType: 'image/png',
    })

    await page.getByTestId('pwa-warehouseman-object-primary-cta').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/objects/${objectId}/receipt/front\\?fromTab=ready$`))

    for (const [index, slotKey] of slotKeys.entries()) {
      await expect(page.getByTestId('pwa-warehouseman-receipt-slot-capture-card')).toBeVisible()
      await uploadReceiptPhoto(page, slotKey)

      if (index < slotKeys.length - 1) {
        await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/objects/${objectId}/receipt/${slotKeys[index + 1]}\\?fromTab=ready$`))
      }
    }

    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/objects/${objectId}\\?fromTab=ready$`))
    await expect(page.getByTestId('pwa-warehouseman-receipt-success')).toBeVisible()
    await expect(page.getByTestId('pwa-warehouseman-next-object-cta')).toBeVisible()
    await testInfo.attach('02-warehouseman-receipt-complete', {
      body: await page.screenshot({ fullPage: true }),
      contentType: 'image/png',
    })

    await page.getByTestId('pwa-warehouseman-receipt-slot-front').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/objects/${objectId}/receipt/front\\?fromTab=ready$`))
    await expect(page.getByTestId('pwa-warehouseman-receipt-slot-preview-page')).toBeVisible()
    await page.getByTestId('pwa-warehouseman-receipt-slot-file-input').setInputFiles({
      name: 'front-replacement.png',
      mimeType: 'image/png',
      buffer: testImage,
    })
    await expect(page.getByTestId('pwa-warehouseman-receipt-slot-review-page')).toBeVisible()
    await page.getByTestId('pwa-warehouseman-receipt-slot-confirm').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/objects/${objectId}\\?fromTab=ready$`))
    expect(state.uploads).toEqual(['front', 'left', 'right', 'back', 'nameplate', 'front'])

    await dismissPushPromptIfVisible(page)
    await page.getByTestId('pwa-warehouseman-foreman-reference-toggle').click()
    await expect(page.getByTestId('pwa-warehouseman-foreman-reference-toggle')).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByTestId('pwa-warehouseman-foreman-reference-photo')).toHaveCount(4)
  })
})
