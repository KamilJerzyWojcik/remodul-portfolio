import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import {
  configureCoordinatorCrewAndStartExecution,
  createOrderBySpecialist,
  enableClientWarehouseTransport,
  forceOrderBusinessStatus,
  isoDateFromOffset,
  loginApi,
  loginUi,
  prepareCoordinatorFixture,
  readFirstWarehouseObjectId,
  replaceWarehouseDeliveryObjects,
  saveWarehousemanReceiptSlot,
  seedForemanDuringShotsForExistingObject,
} from '../../frontend/e2e/helpers/coordinator'
import { apiPost, type CookieApiSession } from '../../frontend/e2e/helpers/apiSession'
import {
  approveK3AfterEvidenceAsCoordinator,
  completeDuringStepForForeman,
  submitK3AfterEvidenceForForeman,
} from '../../frontend/e2e/helpers/foremanWorkflow'

const frontendBaseUrl =
  process.env.E2E_FRONTEND_BASE_URL
  ?? (process.env.E2E_FE_PORT ? `http://127.0.0.1:${process.env.E2E_FE_PORT}` : null)

type ClosedWarehousemanOrder = {
  orderId: string
  objectId: string
  objectName: string
  warehousemanLogin: string
  warehousemanPassword: string
  warehousemanSession: CookieApiSession
  foremanSession: CookieApiSession
}

async function dismissPushPromptIfVisible(page: Page) {
  const dialog = page.getByTestId('pwa-push-permission-dialog')
  if (!(await dialog.isVisible().catch(() => false))) {
    return
  }

  await page.getByTestId('pwa-push-dismiss').click()
  await expect(dialog).toBeHidden()
}

async function signInAsWarehouseman(page: Page, login: string, password: string) {
  await page.context().clearCookies()
  const listFetch = page.waitForResponse(
    (response) => response.url().includes('/api/pwa/warehouseman/tasks') && response.status() === 200,
  )

  await page.goto('/login', { waitUntil: 'networkidle' })
  await expect(page.getByTestId('pwa-login-page')).toBeVisible()
  const loginInput = page.getByTestId('pwa-login-login')
  const passwordInput = page.getByTestId('pwa-login-password')
  await expect(loginInput).toBeEditable()
  await expect(passwordInput).toBeEditable()
  await loginInput.click()
  await loginInput.pressSequentially(login)
  await expect(loginInput).toHaveValue(login)
  await passwordInput.click()
  await passwordInput.pressSequentially(password)
  await expect(passwordInput).toHaveValue(password)
  const submit = page.getByTestId('pwa-login-submit')
  await expect(submit).toBeEnabled()
  await Promise.all([
    page.waitForResponse((response) => response.url().endsWith('/api/auth/login') && response.status() === 200),
    submit.click(),
  ])
  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page.getByTestId('pwa-warehouseman-tasks-page')).toBeVisible()
  await listFetch
  await dismissPushPromptIfVisible(page)
}

async function prepareClosedWarehousemanOrder(
  request: APIRequestContext,
  fixture: Awaited<ReturnType<typeof prepareCoordinatorFixture>>,
  suffix: string,
  options: { seedWarehouseReceiptGate: boolean; forceClosed?: boolean },
): Promise<ClosedWarehousemanOrder> {
  const specialistSession = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorSession = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const foremanSession = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)

  const orderId = await createOrderBySpecialist(
    request,
    specialistSession,
    fixture.contractorTenantId,
    fixture.partnerId,
    {
      executionDate: isoDateFromOffset(fixture.todayIsoDate, 7),
      sapNumber: `SAP-WH-LIFECYCLE-${suffix}-${Date.now()}`,
      location: `Warszawa, magazyn lifecycle ${suffix}`,
      completeTechnicalData: false,
    },
  )

  const objectName = `Regał lifecycle ${suffix}`
  const warehouseman = await enableClientWarehouseTransport(
    request,
    specialistSession,
    orderId,
    objectName,
  )
  await replaceWarehouseDeliveryObjects(request, coordinatorSession, orderId, [objectName])

  const markReady = await apiPost(specialistSession, `/api/orders-v2/orders/${orderId}/transitions/CompleteTechnicalDataBefore72h`)
  expect(markReady.status()).toBe(200)

  await configureCoordinatorCrewAndStartExecution(
    request,
    coordinatorSession,
    orderId,
    fixture.foremanWorkerId,
    [fixture.foremanWorkerId],
  )

  const objectId = await readFirstWarehouseObjectId(request, coordinatorSession, orderId)
  if (options.seedWarehouseReceiptGate) {
    const warehouseObject = await seedForemanDuringShotsForExistingObject(
      request,
      coordinatorSession,
      foremanSession,
      orderId,
      objectId,
      ['front', 'left', 'right', 'back'],
    )
    await completeDuringStepForForeman(request, {
      foremanToken: foremanSession,
      orderId,
      objects: [warehouseObject],
      mutationIdSuffix: `warehouse-lifecycle-${suffix}-${Date.now()}`,
    })
    await submitK3AfterEvidenceForForeman(request, {
      foremanToken: foremanSession,
      orderId,
      clientMediaIdPrefix: `warehouse-lifecycle-after-${suffix}-${Date.now()}`,
    })
    await approveK3AfterEvidenceAsCoordinator(request, {
      coordinatorToken: coordinatorSession,
      orderId,
      note: 'K3 zaakceptowany do testu lifecycle magazyniera.',
      mutationIdSuffix: `warehouse-lifecycle-${suffix}-${Date.now()}`,
    })
  }

  if (options.forceClosed ?? true) {
    await forceOrderBusinessStatus(request, orderId, 'Zamkniete')
  }

  const warehousemanSession = await loginApi(request, warehouseman.warehousemanLogin, warehouseman.warehousemanPassword)

  return {
    orderId,
    objectId,
    objectName,
    warehousemanLogin: warehouseman.warehousemanLogin,
    warehousemanPassword: warehouseman.warehousemanPassword,
    warehousemanSession,
    foremanSession,
  }
}

async function markWarehouseObjectMissingOnStore(
  foremanSession: CookieApiSession,
  orderId: string,
  objectId: string,
  objectName: string,
) {
  const response = await apiPost(
    foremanSession,
    `/api/orders-v2/orders/${orderId}/foreman-workflow/during/objects`,
    {
      data: {
        objectId,
        name: objectName,
        isClientWarehouse: true,
        isMissingOnStore: true,
        mutationId: `mut-warehouseman-missing-on-store-${Date.now()}`,
      },
    },
  )
  expect(response.status()).toBe(200)
}

async function expectWarehousemanTaskVisible(page: Page, orderId: string) {
  const link = page.locator(`a[href*="/tasks/${orderId}"]`)
  await page.getByTestId('pwa-warehouseman-tasks-tab-ready').click()
  if (await link.waitFor({ state: 'visible', timeout: 2500 }).then(() => true).catch(() => false)) {
    return
  }

  await page.getByTestId('pwa-warehouseman-tasks-tab-waiting').click()
  await expect(link).toBeVisible()
}

async function expectWarehousemanTaskHidden(page: Page, orderId: string) {
  const link = page.locator(`a[href*="/tasks/${orderId}"]`)
  await page.getByTestId('pwa-warehouseman-tasks-tab-ready').click()
  await expect(link).toHaveCount(0)
  await page.getByTestId('pwa-warehouseman-tasks-tab-waiting').click()
  await expect(link).toHaveCount(0)
}

test('warehouseman task stays after order close until cancellation or warehouseman completion', async ({ browser, page, request }) => {
  test.setTimeout(600_000)
  expect(
    frontendBaseUrl,
    'E2E_FRONTEND_BASE_URL or E2E_FE_PORT must point to the web frontend for the cross-surface test.',
  ).toBeTruthy()

  const fixture = await prepareCoordinatorFixture(request)
  const cancelledOrder = await prepareClosedWarehousemanOrder(request, fixture, 'cancel', {
    seedWarehouseReceiptGate: false,
  })

  await signInAsWarehouseman(page, cancelledOrder.warehousemanLogin, cancelledOrder.warehousemanPassword)
  await expectWarehousemanTaskVisible(page, cancelledOrder.orderId)

  const coordinatorContext = await browser.newContext({
    baseURL: frontendBaseUrl ?? undefined,
  })
  const coordinatorPage = await coordinatorContext.newPage()

  try {
    await loginUi(coordinatorPage, fixture.coordinatorLogin, fixture.coordinatorPassword)
    await coordinatorPage.goto(`/orders-v2/orders/${cancelledOrder.orderId}`)
    await expect(coordinatorPage.getByTestId('coordinator-flow-completed-screen')).toBeVisible()
    await expect(coordinatorPage.getByTestId('coordinator-flow-completed-warehouseman-status')).toContainText('Czekamy na magazyniera')
    await expect(coordinatorPage.getByTestId('coordinator-flow-cancel-warehouseman-task')).toBeVisible()

    await Promise.all([
      coordinatorPage.waitForResponse(
        (response) =>
          response.url().includes(`/api/orders-v2/orders/${cancelledOrder.orderId}/warehouseman-task/cancel`)
          && response.status() < 300,
      ),
      coordinatorPage.getByTestId('coordinator-flow-cancel-warehouseman-task').click(),
    ])
    await expect(coordinatorPage.getByTestId('coordinator-flow-completed-warehouseman-status')).toContainText('Anulowane ręcznie')
    await expect(coordinatorPage.getByTestId('coordinator-flow-cancel-warehouseman-task')).toHaveCount(0)
  } finally {
    await coordinatorContext.close()
  }

  await page.goto('/tasks')
  await page.reload()
  await expect(page.getByTestId('pwa-warehouseman-tasks-page')).toBeVisible()
  await expectWarehousemanTaskHidden(page, cancelledOrder.orderId)

  const completedOrder = await prepareClosedWarehousemanOrder(request, fixture, 'complete', {
    seedWarehouseReceiptGate: true,
  })

  for (const slotKey of ['front', 'left', 'right', 'back', 'nameplate'] as const) {
    await saveWarehousemanReceiptSlot(request, completedOrder.warehousemanSession, completedOrder.orderId, completedOrder.objectId, slotKey)
  }

  await signInAsWarehouseman(page, completedOrder.warehousemanLogin, completedOrder.warehousemanPassword)
  await expectWarehousemanTaskVisible(page, completedOrder.orderId)
  await page.locator(`a[href*="/tasks/${completedOrder.orderId}"]`).click()
  await expect(page.getByTestId('pwa-warehouseman-task-details-page')).toBeVisible()
  await expect(page.getByTestId('pwa-warehouseman-task-complete-cta')).toBeVisible()

  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes(`/api/orders-v2/orders/${completedOrder.orderId}/warehouseman-task/complete`)
        && response.status() < 300,
    ),
    page.getByTestId('pwa-warehouseman-task-complete-cta').click(),
  ])
  await expect(page.getByTestId('pwa-warehouseman-task-completed-page')).toBeVisible()

  const completedCoordinatorContext = await browser.newContext({
    baseURL: frontendBaseUrl ?? undefined,
  })
  const completedCoordinatorPage = await completedCoordinatorContext.newPage()

  try {
    await loginUi(completedCoordinatorPage, fixture.coordinatorLogin, fixture.coordinatorPassword)
    await completedCoordinatorPage.goto(`/orders-v2/orders/${completedOrder.orderId}`)
    await expect(completedCoordinatorPage.getByTestId('coordinator-flow-completed-screen')).toBeVisible()
    await expect(completedCoordinatorPage.getByTestId('coordinator-flow-completed-warehouseman-status')).toContainText('Zaliczony')
    await expect(completedCoordinatorPage.getByTestId('coordinator-flow-cancel-warehouseman-task')).toHaveCount(0)
  } finally {
    await completedCoordinatorContext.close()
  }
})

test('warehouseman task disappears live when foreman marks the only warehouse object missing on store', async ({ page, request }) => {
  test.setTimeout(600_000)
  expect(
    frontendBaseUrl,
    'E2E_FRONTEND_BASE_URL or E2E_FE_PORT must point to the web frontend for the cross-surface test.',
  ).toBeTruthy()

  const fixture = await prepareCoordinatorFixture(request)
  const missingOrder = await prepareClosedWarehousemanOrder(request, fixture, 'missing', {
    seedWarehouseReceiptGate: false,
    forceClosed: false,
  })

  await signInAsWarehouseman(page, missingOrder.warehousemanLogin, missingOrder.warehousemanPassword)
  await expectWarehousemanTaskVisible(page, missingOrder.orderId)
  await page.locator(`a[href*="/tasks/${missingOrder.orderId}"]`).click()
  await expect(page.getByTestId('pwa-warehouseman-task-details-page')).toBeVisible()
  await page.getByTestId('pwa-warehouseman-objects-segment-blocked').click()
  await expect(page.getByTestId('pwa-warehouseman-object-row')).toContainText(missingOrder.objectName)

  await markWarehouseObjectMissingOnStore(
    missingOrder.foremanSession,
    missingOrder.orderId,
    missingOrder.objectId,
    missingOrder.objectName,
  )

  await expect(page.getByTestId('pwa-warehouseman-task-detail-unavailable')).toBeVisible({ timeout: 15_000 })
  await page.goto('/tasks')
  await expect(page.getByTestId('pwa-warehouseman-tasks-page')).toBeVisible()
  await expectWarehousemanTaskHidden(page, missingOrder.orderId)
})
