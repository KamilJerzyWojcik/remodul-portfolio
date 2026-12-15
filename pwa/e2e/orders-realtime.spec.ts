import { type APIRequestContext, type Locator, type Page, type Response, expect, test } from '@playwright/test'
import {
  configureCoordinatorCrewAndStartExecution,
  createOrderBySpecialist,
  loginApi,
  prepareCoordinatorFixture,
} from '../../frontend/e2e/helpers/coordinator'
import { apiAuthHeaders, type CookieApiSession } from '../../frontend/e2e/helpers/apiSession'
import { submitBeforePhotosForForeman } from '../../frontend/e2e/helpers/foremanWorkflow'

const API_BASE_URL = process.env.E2E_API_BASE_URL ?? 'http://localhost:5130'
const reloadCounterKey = 'pwa-e2e-reload-count'

async function fillStable(locator: Locator, value: string) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await locator.fill(value)
    try {
      await expect(locator).toHaveValue(value, { timeout: 1000 })
      return
    } catch {
      // React StrictMode can remount the login form in Vite dev before the final tree is stable.
    }
  }

  await expect(locator).toHaveValue(value)
}

async function fillLoginForm(page: Page, login: string, password: string) {
  const loginInput = page.getByTestId('pwa-login-login')
  const passwordInput = page.getByTestId('pwa-login-password')
  const submitButton = page.getByTestId('pwa-login-submit')

  for (let attempt = 0; attempt < 5; attempt += 1) {
    await fillStable(loginInput, login)
    await fillStable(passwordInput, password)

    try {
      await expect(loginInput).toHaveValue(login, { timeout: 1000 })
      await expect(passwordInput).toHaveValue(password, { timeout: 1000 })
      await expect(submitButton).toBeEnabled({ timeout: 1000 })
      return submitButton
    } catch {
      // The Vite dev tree may remount the controlled login form during startup.
    }
  }

  await expect(loginInput).toHaveValue(login)
  await expect(passwordInput).toHaveValue(password)
  await expect(submitButton).toBeEnabled()
  return submitButton
}

async function signInAsForeman(page: Page, login: string, password: string, options: {
  waitForRealtime?: boolean
} = {}) {
  const waitForRealtime = options.waitForRealtime ?? true
  const realtimeNegotiate = waitForRealtime
    ? page.waitForResponse(
      (response) => response.url().includes('/hubs/orders-v2/negotiate') && response.status() < 500,
      { timeout: 5000 },
    ).catch(() => null)
    : Promise.resolve(null)
  const realtimeCatchUp = waitForRealtime
    ? page.waitForResponse(
      (response) => response.url().includes('/api/orders-v2/realtime/events') && response.status() < 500,
      { timeout: 5000 },
    ).catch(() => null)
    : Promise.resolve(null)

  await page.goto('/login')
  await expect(page.getByTestId('pwa-login-page')).toBeVisible()
  const submitButton = await fillLoginForm(page, login, password)
  await submitButton.click()

  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page.getByTestId('pwa-tasks-page')).toBeVisible()
  await Promise.all([realtimeNegotiate, realtimeCatchUp])
  await dismissPushPromptIfVisible(page)
}

async function dismissPushPromptIfVisible(page: Page) {
  const dialog = page.getByTestId('pwa-push-permission-dialog')
  if (!(await dialog.isVisible().catch(() => false))) {
    return
  }

  await page.getByTestId('pwa-push-dismiss').click()
  await expect(dialog).toBeHidden()
}

async function startReloadCounter(page: Page) {
  await page.evaluate((key) => {
    window.localStorage.setItem(key, '0')
    window.addEventListener('beforeunload', () => {
      const current = Number.parseInt(window.localStorage.getItem(key) ?? '0', 10)
      window.localStorage.setItem(key, String(current + 1))
    })
  }, reloadCounterKey)
}

async function expectNoPageReload(page: Page) {
  await expect
    .poll(async () => await page.evaluate((key) => window.localStorage.getItem(key), reloadCounterKey))
    .toBe('0')
}

function responsePath(response: Response) {
  return new URL(response.url()).pathname
}

async function createReadyOrderForForeman(
  request: APIRequestContext,
  specialistToken: CookieApiSession,
  contractorTenantId: string,
  partnerId: string,
  executionDate: string,
  suffix: string,
) {
  return await createOrderBySpecialist(request, specialistToken, contractorTenantId, partnerId, {
    executionDate,
    sapNumber: `SAP-PWA-RT-${suffix}`,
    location: `Warszawa, PWA realtime ${suffix}`,
    completeTechnicalData: true,
  })
}

async function approveStartWorkAsCoordinator(request: APIRequestContext, coordinatorToken: CookieApiSession, orderId: string) {
  const response = await request.post(`${API_BASE_URL}/api/orders-v2/orders/${orderId}/foreman-workflow/before/decision`, {
    headers: await apiAuthHeaders(coordinatorToken),
    data: {
      decision: 'approved',
      note: 'Koordynator zatwierdza Start prac w teście realtime',
      mutationId: `mut-pwa-realtime-before-approved-${Date.now()}`,
    },
  })
  expect(response.status()).toBe(200)
}

test.describe('PWA orders realtime', () => {
  test('shows a newly started execution on the task list without page reload', async ({ page, request }) => {
    const fixture = await prepareCoordinatorFixture(request)
    const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
    const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
    const orderId = await createReadyOrderForForeman(
      request,
      specialistToken,
      fixture.contractorTenantId,
      fixture.partnerId,
      fixture.todayIsoDate,
      'LIST',
    )

    await signInAsForeman(page, fixture.foremanActorLogin, fixture.foremanActorPassword)
    await expect(page.getByTestId('pwa-tasks-empty')).toBeVisible()
    await startReloadCounter(page)

    const listRefresh = page.waitForResponse(
      (response) => response.url().includes('/api/pwa/foreman/tasks') && response.status() === 200,
    )
    await configureCoordinatorCrewAndStartExecution(
      request,
      coordinatorToken,
      orderId,
      fixture.foremanWorkerId,
      [fixture.foremanWorkerId],
    )
    await listRefresh

    await expect(page.getByTestId(`pwa-task-card-${orderId}`)).toBeVisible()
    await expect(page.getByTestId(`pwa-task-card-${orderId}`)).toContainText('PWA realtime LIST')
    await expectNoPageReload(page)
  })

  test('manually refreshes the task list without page reload when realtime is unavailable', async ({ page, request }) => {
    await page.route('**/hubs/orders-v2**', async (route) => {
      await route.abort()
    })
    const fixture = await prepareCoordinatorFixture(request)
    const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
    const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
    const orderId = await createReadyOrderForForeman(
      request,
      specialistToken,
      fixture.contractorTenantId,
      fixture.partnerId,
      fixture.todayIsoDate,
      'MANUAL',
    )

    await signInAsForeman(page, fixture.foremanActorLogin, fixture.foremanActorPassword, { waitForRealtime: false })
    await expect(page.getByTestId('pwa-tasks-empty')).toBeVisible()
    await expect(page.getByTestId('pwa-header-refresh')).toBeVisible()
    await startReloadCounter(page)

    await configureCoordinatorCrewAndStartExecution(
      request,
      coordinatorToken,
      orderId,
      fixture.foremanWorkerId,
      [fixture.foremanWorkerId],
    )

    const manualListRefresh = page.waitForResponse(
      (response) => response.url().includes('/api/pwa/foreman/tasks') && response.status() === 200,
    )
    await page.getByTestId('pwa-header-refresh').click()
    await manualListRefresh

    await expect(page.getByTestId(`pwa-task-card-${orderId}`)).toBeVisible()
    await expect(page.getByTestId(`pwa-task-card-${orderId}`)).toContainText('PWA realtime MANUAL')
    await expectNoPageReload(page)
  })

  test('updates Start prac approval state on the open task detail without page reload', async ({ page, request }) => {
    const fixture = await prepareCoordinatorFixture(request)
    const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
    const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
    const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)
    const orderId = await createReadyOrderForForeman(
      request,
      specialistToken,
      fixture.contractorTenantId,
      fixture.partnerId,
      fixture.todayIsoDate,
      'START',
    )

    await configureCoordinatorCrewAndStartExecution(
      request,
      coordinatorToken,
      orderId,
      fixture.foremanWorkerId,
      [fixture.foremanWorkerId],
    )
    await submitBeforePhotosForForeman(request, {
      foremanToken,
      orderId,
      clientMediaIdPrefix: `pwa-realtime-start-${Date.now()}`,
    })

    await signInAsForeman(page, fixture.foremanActorLogin, fixture.foremanActorPassword)
    await expect(page.getByTestId(`pwa-task-card-${orderId}`)).toBeVisible()
    let taskListScreenEnterRefreshes = 0
    await page.route('**/api/pwa/foreman/tasks', async (route) => {
      if (route.request().method() === 'GET') {
        taskListScreenEnterRefreshes += 1
      }
      await route.continue()
    })
    const detailScreenEnterRefresh = Promise.all([
      page.waitForResponse(
        (response) => responsePath(response) === '/api/pwa/foreman/tasks' && response.status() === 200,
      ),
      page.waitForResponse(
        (response) => responsePath(response) === `/api/pwa/foreman/tasks/${orderId}` && response.status() === 200,
      ),
      page.waitForResponse(
        (response) => responsePath(response) === `/api/orders-v2/orders/${orderId}/foreman-workflow` && response.status() === 200,
      ),
    ])
    await page.getByTestId(`pwa-task-card-${orderId}`).click()
    await detailScreenEnterRefresh
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}$`))
    expect(taskListScreenEnterRefreshes).toBeGreaterThanOrEqual(1)
    await expect(page.getByTestId('pwa-task-workflow-action')).toHaveText('Oczekiwanie na akceptację')
    await expect(page.getByTestId('pwa-task-workflow-action')).toBeDisabled()
    await startReloadCounter(page)

    const workflowRefresh = page.waitForResponse(
      (response) => response.url().includes(`/api/orders-v2/orders/${orderId}/foreman-workflow`) && response.status() === 200,
    )
    await approveStartWorkAsCoordinator(request, coordinatorToken, orderId)
    await workflowRefresh

    await expect(page.getByTestId('pwa-task-workflow-action')).toHaveText('Kontynuuj')
    await expect(page.getByTestId('pwa-task-workflow-action')).toHaveAttribute('href', new RegExp(`/tasks/${orderId}/workflow/during$`))
    await page.getByTestId('pwa-task-workflow-action').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/during$`))
    await expect(page.getByTestId('pwa-during-workflow-page')).toBeVisible()
    await expectNoPageReload(page)
  })
})
