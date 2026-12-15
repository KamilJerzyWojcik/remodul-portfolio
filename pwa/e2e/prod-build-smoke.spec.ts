import { devices, expect, test } from '@playwright/test'
import {
  PWA_APP_STATE_KEYS,
  readIndexedDbAppStateValue,
  writeIndexedDbAppStateValues,
} from './helpers/pwaAppState'

const pixel7 = devices['Pixel 7']

function jsonResponse(body: unknown, status = 200) {
  return {
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  }
}

function requestPathname(url: string | null) {
  return url ? new URL(url).pathname : null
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

function isMockedRealtimeAuthConsoleError(message: string, sawRealtimeAuthFailure: boolean) {
  if (!sawRealtimeAuthFailure) {
    return false
  }

  return message === 'Failed to load resource: the server responded with a status of 401 (Unauthorized)'
    || (
      message.includes('Failed to complete negotiation with the server')
      && message.includes("Status code '401'")
    )
    || (
      message.includes('Failed to start the connection')
      && message.includes("Status code '401'")
    )
}

async function expectTouchSafeField(page: import('@playwright/test').Page, testId: string) {
  const field = page.getByTestId(testId)
  await expect(field).toBeVisible()
  await expect(field).toHaveCSS('font-size', '16px')
  await expect(field).toHaveClass(/ui-form-control/)
}

function createAllowedOrdersActorResponse(accountId: string, tenantAccountId: string) {
  return {
    accountId,
    role: 'Contractor',
    accountKind: 'OrdersActor',
    ordersRole: 'Pracownik',
    tenantAccountId,
    companyName: 'Acme',
  }
}

async function ensureServiceWorkerControlsPage(page: import('@playwright/test').Page) {
  await page.waitForFunction(async () => {
    if (!('serviceWorker' in navigator)) {
      return false
    }

    const registrations = await navigator.serviceWorker.getRegistrations()
    return registrations.length > 0
  })
}

async function bootstrapStablePreviewPage(
  page: import('@playwright/test').Page,
  path: string,
  appState: Record<string, unknown> = {},
) {
  await page.goto(path)
  await ensureServiceWorkerControlsPage(page)

  const now = String(Date.now())
  await writeIndexedDbAppStateValues(page, {
    [PWA_APP_STATE_KEYS.pushDefaultDismissedAt]: now,
    [PWA_APP_STATE_KEYS.pushDeniedDismissedAt]: now,
    ...appState,
  })

  await page.reload()
}

function createAllowedOrdersActorSession(accountId: string, tenantAccountId: string) {
  return createAllowedOrdersActorResponse(accountId, tenantAccountId)
}

function createDraftForemanWorkflowResponse(orderId: string) {
  return {
    orderId,
    foremanWorkflowStatus: 'KROK_1_AKTYWNY',
    stepStatuses: {
      before: 'not_requested',
      during: 'locked',
      after: 'locked',
    },
    workflowProgress: {
      version: 1,
      currentStep: 'before',
      steps: [
        { stepId: 'before', status: 'in_progress', canOpen: true, availableActions: [] },
        { stepId: 'during', status: 'blocked', canOpen: false, availableActions: [] },
        { stepId: 'after', status: 'blocked', canOpen: false, availableActions: [] },
      ],
      availableActions: [],
    },
    beforeApproval: {
      state: 'not_requested',
      submittedAt: null,
      approvedByRole: null,
      approvedAt: null,
    },
    latestBeforeAttempt: null,
    beforeDraft: null,
    afterPartnerConfirmation: {
      status: 'not_sent',
      sentAt: null,
      confirmedAt: null,
      decisionNote: null,
      approvedByRole: null,
    },
    afterDraft: null,
    afterPhotos: [],
    latestAfterAttempt: null,
    duringObjects: [],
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
    additionalNotes: [],
    foremanCompletionState: 'not_done',
    nextAction: null,
  }
}

test('production preview loads the standalone PWA login screen without bootstrap runtime errors', async ({ page }) => {
  const pageErrors: string[] = []
  const consoleErrors: string[] = []
  const loginRequests: string[] = []
  const meRequests: string[] = []

  page.on('pageerror', (error) => {
    pageErrors.push(error.message)
  })

  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(message.text())
    }
  })

  page.on('request', (request) => {
    if (request.url().includes('/api/auth/login')) {
      loginRequests.push(request.url())
    }

    if (request.url().includes('/api/auth/me')) {
      meRequests.push(request.url())
    }
  })

  await page.goto('/')

  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByTestId('pwa-login-page')).toBeVisible()
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest')

  await page.waitForFunction(async () => {
    if (!('serviceWorker' in navigator)) {
      return false
    }

    const registrations = await navigator.serviceWorker.getRegistrations()
    return registrations.length > 0
  })

  expect(loginRequests).toEqual([])
  expect(meRequests).toEqual([])
  expect(pageErrors).toEqual([])
  expect(consoleErrors).toEqual([])
})

test('production preview opens direct PWA login without probing /api/auth/me', async ({ page }) => {
  const consoleErrors: string[] = []
  const meRequests: string[] = []

  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(message.text())
    }
  })

  page.on('request', (request) => {
    if (request.url().includes('/api/auth/me')) {
      meRequests.push(request.url())
    }
  })

  await page.goto('/login')

  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByTestId('pwa-login-page')).toBeVisible()
  expect(meRequests).toEqual([])
  expect(consoleErrors).toEqual([])
})

test('production preview switches the options screen to Ukrainian', async ({ page }) => {
  await page.goto('/options')

  await expect(page.getByTestId('pwa-options-page')).toBeVisible()
  await page.getByTestId('pwa-options-language-uk').click()

  await expect(page.locator('html')).toHaveAttribute('lang', 'uk')
  await expect(page.getByTestId('pwa-options-title')).toHaveText('Параметри')
  await expect(page.getByTestId('pwa-options-language-uk')).toHaveText('UA')
})

test('production preview keeps Ukrainian from options through login, task detail, and Start work workflow', async ({ page }) => {
  const orderId = 'order-uk-smoke'
  const pageErrors: string[] = []
  const consoleErrors: string[] = []
  const httpErrors: string[] = []
  let sawMockedRealtimeAuthFailure = false

  page.on('pageerror', (error) => {
    pageErrors.push(error.message)
  })
  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(message.text())
    }
  })
  page.on('response', (response) => {
    if (response.status() < 400) {
      return
    }

    const pathname = requestPathname(response.url())
    if (response.status() === 401 && pathname === '/hubs/orders-v2/negotiate') {
      sawMockedRealtimeAuthFailure = true
      return
    }

    httpErrors.push(`${response.status()} ${pathname ?? response.url()}`)
  })

  await page.route('**/api/auth/login', async (route) => {
    await route.fulfill(jsonResponse(createAllowedOrdersActorResponse('account-uk', 'tenant-uk')))
  })
  await page.route('**/api/auth/me', async (route) => {
    await route.fulfill(jsonResponse(createAllowedOrdersActorResponse('account-uk', 'tenant-uk')))
  })
  await page.route('**/api/pwa/foreman/tasks', async (route) => {
    await route.fulfill(jsonResponse([
      {
        orderId,
        orderNumber: 'ZL/UK/001',
        orderType: 'Demontaz',
        executionDate: '2026-04-10',
        location: 'Warszawa, ul. Testowa 1',
      },
    ]))
  })
  await page.route(`**/api/pwa/foreman/tasks/${orderId}`, async (route) => {
    await route.fulfill(jsonResponse({
      orderId,
      orderNumber: 'ZL/UK/001',
      orderType: 'Demontaz',
      executionDate: '2026-04-10',
      location: 'Warszawa, ul. Testowa 1',
      partnerName: 'Partner Test',
      partnerPhone: '+48 700 111 222',
    }))
  })
  await page.route(`**/api/orders-v2/orders/${orderId}/foreman-workflow`, async (route) => {
    await route.fulfill(jsonResponse(createDraftForemanWorkflowResponse(orderId)))
  })

  await bootstrapStablePreviewPage(page, '/options')
  await page.getByTestId('pwa-options-language-uk').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk')
  await expect
    .poll(() => readIndexedDbAppStateValue(page, PWA_APP_STATE_KEYS.language))
    .toBe('uk')

  await page.goto('/login')
  await page.getByTestId('pwa-login-login').fill('pracownik.uk@example.com')
  await page.getByTestId('pwa-login-password').fill('HASLO1')
  await page.getByTestId('pwa-login-submit').click()

  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk')
  await expect(page.getByTestId('pwa-tasks-page')).toContainText('Завдання')
  await expectNoHorizontalOverflow(page)

  await page.getByTestId('pwa-task-card').click()
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}$`))
  await expect(page.getByTestId('pwa-task-details-page')).toBeVisible()
  await expect(page.getByTestId('pwa-task-workflow-card')).toContainText('Хід робіт')

  await page.getByTestId('pwa-task-workflow-card').click()
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/start-work$`))
  await expect(page.getByTestId('pwa-start-work-page')).toBeVisible()
  await expect(page.getByTestId('pwa-start-work-page')).toContainText('Початок робіт')
  await expect(page.getByTestId('pwa-start-work-next-step')).toContainText('Місце роботи')
  await expectNoHorizontalOverflow(page)

  expect(pageErrors).toEqual([])
  expect(httpErrors).toEqual([])
  expect(consoleErrors.filter(
    (message) => !isMockedRealtimeAuthConsoleError(message, sawMockedRealtimeAuthFailure),
  )).toEqual([])
})

test('production preview restores remembered session and lands on the empty task list', async ({ page }) => {
  let meRequestUrl: string | null = null

  page.on('request', (request) => {
    if (request.url().includes('/api/auth/me')) {
      meRequestUrl = request.url()
    }
  })

  await page.route('**/api/auth/me', async (route) => {
    await route.fulfill(jsonResponse(createAllowedOrdersActorResponse('account-1', 'tenant-1')))
  })
  await page.route('**/api/pwa/foreman/tasks', async (route) => {
    await route.fulfill(jsonResponse([]))
  })

  await bootstrapStablePreviewPage(page, '/login', {
    [PWA_APP_STATE_KEYS.authSession]: createAllowedOrdersActorSession('account-1', 'tenant-1'),
  })
  await page.goto('/')

  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page.getByTestId('pwa-tasks-page')).toBeVisible()
  await expect(page.getByTestId('pwa-tasks-empty')).toBeVisible()
  await expect.poll(() => requestPathname(meRequestUrl)).toBe('/api/auth/me')
})

test('production preview keeps remembered session metadata and shows retry state when session verification fails', async ({ page }) => {
  await page.route('**/api/auth/me', async (route) => {
    await route.fulfill(
      jsonResponse(
        {
          code: 'SERVER_ERROR',
          message: 'Boom',
        },
        500,
      ),
    )
  })

  await bootstrapStablePreviewPage(page, '/login', {
    [PWA_APP_STATE_KEYS.authSession]: createAllowedOrdersActorSession('account-retry', 'tenant-retry'),
  })
  await page.goto('/')

  await expect(page.getByTestId('pwa-tasks-session-retry-card')).toBeVisible()
  await expect(page).toHaveURL(/\/tasks$/)
  await expect
    .poll(() => readIndexedDbAppStateValue(page, PWA_APP_STATE_KEYS.authSession))
    .toEqual(createAllowedOrdersActorSession('account-retry', 'tenant-retry'))
})

test('production preview service worker test hook shows a notification and exposes click diagnostics', async ({ context, page }) => {
  await bootstrapStablePreviewPage(page, '/login')
  await expect(page).toHaveURL(/\/login$/)

  const serviceWorker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker')
  await serviceWorker.evaluate(() => {
    const hooks = (self as typeof self & {
      __remodulPwaTestHooks: {
        installShowNotificationCapture: () => void
      }
    }).__remodulPwaTestHooks

    hooks.installShowNotificationCapture()
  })

  const notificationResult = await serviceWorker.evaluate(async () => {
    const hooks = (self as typeof self & {
      __remodulPwaTestHooks: {
        showRuntimeNotification: (payload: Record<string, unknown>) => Promise<unknown>
      }
    }).__remodulPwaTestHooks

    const notification = await hooks.showRuntimeNotification({
      title: 'Nowa wersja Remodul',
      body: 'Dotknij, aby otworzyć aktualną wersję aplikacji.',
      url: '/tasks',
      releaseId: 'release-smoke',
    })

    return {
      ok: true,
      notification,
    }
  })

  expect(notificationResult).toEqual({
    ok: true,
    notification: {
      title: 'Nowa wersja Remodul',
      options: {
        body: 'Dotknij, aby otworzyć aktualną wersję aplikacji.',
        tag: 'release-release-smoke',
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        data: {
          url: '/tasks',
          releaseId: 'release-smoke',
        },
      },
    },
  })

  const capturedNotification = await serviceWorker.evaluate(() => {
    const hooks = (self as typeof self & {
      __remodulPwaTestHooks: {
        getLastCapturedNotification: () => unknown
      }
    }).__remodulPwaTestHooks

    return hooks.getLastCapturedNotification()
  })

  expect(capturedNotification).toEqual((notificationResult as { notification: unknown }).notification)

  const focusResult = await serviceWorker.evaluate(async () => {
    const hooks = (self as typeof self & {
      __remodulPwaTestHooks: {
        focusOrOpenNotificationTarget: (
          clientsApi: {
            matchAll: (options: { type: 'window'; includeUncontrolled: boolean }) => Promise<Array<{ url: string; focus: () => Promise<void> }>>
            openWindow: (url: string) => Promise<unknown>
          },
          targetUrl: string,
        ) => Promise<{ action: 'focus' | 'open'; targetUrl: string; matchedClientUrl: string | null }>
      }
    }).__remodulPwaTestHooks

    const focusCalls: string[] = []
    const openCalls: string[] = []
    const result = await hooks.focusOrOpenNotificationTarget(
      {
        matchAll: async () => [
          {
            url: `${self.location.origin}/tasks`,
            focus: async () => {
              focusCalls.push('focus')
            },
          },
        ],
        openWindow: async (url: string) => {
          openCalls.push(url)
          return null
        },
      },
      '/tasks',
    )

    return { result, focusCalls, openCalls }
  })

  expect(focusResult.focusCalls).toEqual(['focus'])
  expect(focusResult.openCalls).toEqual([])
  expect(focusResult.result.action).toBe('focus')
  expect(focusResult.result.targetUrl).toBe('/tasks')
  expect(focusResult.result.matchedClientUrl).toMatch(/\/tasks$/)

  const openResult = await serviceWorker.evaluate(async () => {
    const hooks = (self as typeof self & {
      __remodulPwaTestHooks: {
        focusOrOpenNotificationTarget: (
          clientsApi: {
            matchAll: (options: { type: 'window'; includeUncontrolled: boolean }) => Promise<Array<{ url: string; focus: () => Promise<void> }>>
            openWindow: (url: string) => Promise<unknown>
          },
          targetUrl: string,
        ) => Promise<{ action: 'focus' | 'open'; targetUrl: string; matchedClientUrl: string | null }>
      }
    }).__remodulPwaTestHooks

    const focusCalls: string[] = []
    const openCalls: string[] = []
    const result = await hooks.focusOrOpenNotificationTarget(
      {
        matchAll: async () => [],
        openWindow: async (url: string) => {
          openCalls.push(url)
          return null
        },
      },
      '/tasks',
    )

    return { result, focusCalls, openCalls }
  })

  expect(openResult.focusCalls).toEqual([])
  expect(openResult.openCalls).toEqual(['/tasks'])
  expect(openResult.result.action).toBe('open')
  expect(openResult.result.targetUrl).toBe('/tasks')
  expect(openResult.result.matchedClientUrl).toBeNull()
})

test('production preview service worker tolerates malformed payloads and offline static cache misses', async ({ context, page }) => {
  const pageErrors: string[] = []
  const consoleErrors: string[] = []

  page.on('pageerror', (error) => {
    pageErrors.push(error.message)
  })

  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(message.text())
    }
  })

  await bootstrapStablePreviewPage(page, '/login')
  await expect(page).toHaveURL(/\/login$/)

  const serviceWorker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker')
  const result = await serviceWorker.evaluate(async () => {
    const hooks = (self as typeof self & {
      __remodulPwaTestHooks: {
        installShowNotificationCapture: () => void
        showRuntimeNotification: (payload: unknown) => Promise<unknown>
        parsePushPayloadForTest: (mode: 'missing' | 'malformed') => unknown
        handleStaticShellRequestForTest: (url: string, options: { failFetch: boolean }) => Promise<{ status: number; body: string }>
      }
    }).__remodulPwaTestHooks

    hooks.installShowNotificationCapture()
    const nullNotification = await hooks.showRuntimeNotification(null)
    const missingPayload = hooks.parsePushPayloadForTest('missing')
    const malformedPayload = hooks.parsePushPayloadForTest('malformed')
    const staticMiss = await hooks.handleStaticShellRequestForTest('/uncached-static-shell-test.js', {
      failFetch: true,
    })

    return {
      nullNotification,
      missingPayload,
      malformedPayload,
      staticMiss,
    }
  })

  expect(result).toEqual({
    nullNotification: {
      title: 'Remodul',
      options: {
        body: '',
        tag: 'remodul-release',
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        data: {
          url: '/login',
          releaseId: null,
        },
      },
    },
    missingPayload: {},
    malformedPayload: {},
    staticMiss: {
      status: 504,
      body: 'Offline',
    },
  })
  expect(pageErrors).toEqual([])
  expect(consoleErrors).toEqual([])
})

test('production preview signs in an allowed role and redirects to the empty task list', async ({ page }) => {
  let loginRequestUrl: string | null = null

  await page.route('**/api/auth/me', async (route) => {
    await route.fulfill(jsonResponse(createAllowedOrdersActorResponse('account-2', 'tenant-2')))
  })
  await page.route('**/api/pwa/foreman/tasks', async (route) => {
    await route.fulfill(jsonResponse([]))
  })
  page.on('request', (request) => {
    if (request.url().includes('/api/auth/login')) {
      loginRequestUrl = request.url()
    }
  })

  await page.route('**/api/auth/login', async (route) => {
    await route.fulfill(
      jsonResponse({
        ...createAllowedOrdersActorResponse('account-2', 'tenant-2'),
      }),
    )
  })

  await bootstrapStablePreviewPage(page, '/login')
  await page.getByTestId('pwa-login-login').fill('pracownik@example.com')
  await page.getByTestId('pwa-login-password').fill('HASLO1')
  await expect(page.getByTestId('pwa-login-submit')).toBeEnabled()
  await page.getByTestId('pwa-login-submit').click()

  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page.getByTestId('pwa-tasks-page')).toBeVisible()
  await expect
    .poll(() => readIndexedDbAppStateValue(page, PWA_APP_STATE_KEYS.authSession))
    .toEqual(createAllowedOrdersActorSession('account-2', 'tenant-2'))
  await expect.poll(() => requestPathname(loginRequestUrl)).toBe('/api/auth/login')
})

test('production preview rejects unsupported roles without persisting a session', async ({ page }) => {
  await page.route('**/api/auth/login', async (route) => {
    await route.fulfill(
      jsonResponse({
        accountId: 'account-3',
        role: 'Client',
        accountKind: 'OrdersActor',
        ordersRole: 'Specjalista',
        tenantAccountId: 'tenant-3',
        companyName: 'Acme',
      }),
    )
  })

  await bootstrapStablePreviewPage(page, '/login')
  await page.getByTestId('pwa-login-login').fill('specjalista@example.com')
  await page.getByTestId('pwa-login-password').fill('HASLO1')
  await expect(page.getByTestId('pwa-login-submit')).toBeEnabled()
  await page.getByTestId('pwa-login-submit').click()

  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByTestId('pwa-login-error')).toBeVisible()
  await expect.poll(() => readIndexedDbAppStateValue(page, PWA_APP_STATE_KEYS.authSession)).toBeNull()
})

test.describe('production preview mobile touch-safe login flow', () => {
  test.use({
    viewport: pixel7.viewport,
    userAgent: pixel7.userAgent,
    deviceScaleFactor: pixel7.deviceScaleFactor,
    isMobile: pixel7.isMobile,
    hasTouch: pixel7.hasTouch,
  })

  test('keeps shared login fields touch-safe and lands on the task list without horizontal overflow', async ({ page }) => {
    await page.route('**/api/auth/me', async (route) => {
      await route.fulfill(jsonResponse(createAllowedOrdersActorResponse('account-mobile-1', 'tenant-mobile-1')))
    })
    await page.route('**/api/pwa/foreman/tasks', async (route) => {
      await route.fulfill(jsonResponse([]))
    })
    await page.route('**/api/auth/login', async (route) => {
      await route.fulfill(
        jsonResponse({
          ...createAllowedOrdersActorResponse('account-mobile-1', 'tenant-mobile-1'),
        }),
      )
    })

    await bootstrapStablePreviewPage(page, '/login')

    await expectTouchSafeField(page, 'pwa-login-login')
    await expectTouchSafeField(page, 'pwa-login-password')
    await expectNoHorizontalOverflow(page)

    await page.getByTestId('pwa-login-login').fill('pracownik.mobile@example.com')
    await page.getByTestId('pwa-login-password').fill('HASLO1')
    await page.getByTestId('pwa-login-submit').click()

    await expect(page).toHaveURL(/\/tasks$/)
    await expect(page.getByTestId('pwa-tasks-page')).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })
})
