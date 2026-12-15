import { type APIRequestContext, type Page, expect, test } from '@playwright/test'
import {
  configureCoordinatorCrewAndStartExecution,
  createOrderBySpecialist,
  seedCompleteForemanWorkDocumentationData,
  loginApi,
  prepareCoordinatorFixture,
  uploadSignedModernizationProtocolAsPartner,
} from '../../frontend/e2e/helpers/coordinator'
import { apiPost, type CookieApiSession } from '../../frontend/e2e/helpers/apiSession'
import { submitBeforePhotosForForeman } from '../../frontend/e2e/helpers/foremanWorkflow'

const reloadCounterKey = 'pwa-partner-e2e-reload-count'

async function dismissPushPromptIfVisible(page: Page) {
  const dialog = page.getByTestId('pwa-push-permission-dialog')
  if (!(await dialog.isVisible().catch(() => false))) {
    return
  }

  await page.getByTestId('pwa-push-dismiss').click()
  await expect(dialog).toBeHidden()
}

async function signInAsPartner(page: Page, login: string, password: string) {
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

  const listFetch = page.waitForResponse(
    (response) => response.url().includes('/api/pwa/partner/tasks') && response.status() === 200,
  )
  const realtimeNegotiate = page.waitForResponse(
    (response) => response.url().includes('/hubs/orders-v2/negotiate') && response.status() < 500,
    { timeout: 10_000 },
  ).catch(() => null)
  const realtimeCatchUp = page.waitForResponse(
    (response) => response.url().includes('/api/orders-v2/realtime/events') && response.status() < 500,
    { timeout: 10_000 },
  ).catch(() => null)
  const submit = page.getByTestId('pwa-login-submit')
  await expect(submit).toBeEnabled()
  await Promise.all([
    page.waitForResponse((response) => response.url().endsWith('/api/auth/login') && response.status() === 200),
    submit.click(),
  ])

  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page.getByTestId('pwa-partner-tasks-page')).toBeVisible()
  await listFetch
  await Promise.all([realtimeNegotiate, realtimeCatchUp])
  await dismissPushPromptIfVisible(page)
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

async function createOrderWithGeneratedModernizationProtocol(
  request: APIRequestContext,
  options: {
    specialistSession: CookieApiSession
    coordinatorSession: CookieApiSession
    contractorTenantId: string
    partnerId: string
    foremanWorkerId: string
    todayIsoDate: string
    suffix: string
  },
) {
  const orderId = await createOrderBySpecialist(
    request,
    options.specialistSession,
    options.contractorTenantId,
    options.partnerId,
    {
      executionDate: options.todayIsoDate,
      sapNumber: `SAP-PWA-PROTOCOL-RT-${options.suffix}`,
      location: `Warszawa, PWA protocol realtime ${options.suffix}`,
      completeTechnicalData: true,
    },
  )

  await configureCoordinatorCrewAndStartExecution(
    request,
    options.coordinatorSession,
    orderId,
    options.foremanWorkerId,
    [options.foremanWorkerId],
  )

  await seedCompleteForemanWorkDocumentationData(request, orderId)

  const generateWorkDocumentationPdf = await apiPost(
    options.coordinatorSession,
    `/api/orders-v2/orders/${orderId}/work-documentation/generated-pdf/generate`,
  )
  expect(generateWorkDocumentationPdf.status()).toBe(200)

  const approveWorkDocumentation = await apiPost(
    options.coordinatorSession,
    `/api/orders-v2/orders/${orderId}/work-documentation/coordinator-approval`,
  )
  expect(approveWorkDocumentation.status()).toBe(200)

  const generateProtocol = await apiPost(
    options.coordinatorSession,
    `/api/orders-v2/orders/${orderId}/modernization-protocol/generate`,
  )
  expect(generateProtocol.status()).toBe(200)

  return orderId
}

test.describe('PWA partner task list realtime', () => {
  test('shows a newly started assigned order and opens partner detail without page reload or foreman-only fields', async ({ page, request }) => {
    const fixture = await prepareCoordinatorFixture(request)
    const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
    const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
    const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)
    const orderAddress = 'Warszawa, PWA partner realtime LIST'
    const orderId = await createOrderBySpecialist(
      request,
      specialistToken,
      fixture.contractorTenantId,
      fixture.partnerId,
      {
        executionDate: fixture.todayIsoDate,
        sapNumber: 'SAP-PWA-PARTNER-RT-1',
        location: orderAddress,
        completeTechnicalData: true,
      },
    )

    await signInAsPartner(page, fixture.partnerLogin, fixture.partnerPassword)
    await expect(page.getByTestId('pwa-partner-tasks-empty')).toBeVisible()
    await startReloadCounter(page)

    const listRefresh = page.waitForResponse(
      (response) => response.url().includes('/api/pwa/partner/tasks') && response.status() === 200,
    )
    await configureCoordinatorCrewAndStartExecution(
      request,
      coordinatorToken,
      orderId,
      fixture.foremanWorkerId,
      [fixture.foremanWorkerId],
    )
    await listRefresh

    const card = page.getByTestId('pwa-partner-task-card')
    await expect(card).toBeVisible()
    await expect(page.getByTestId('pwa-partner-task-order-number')).toContainText(/^ZL/)
    await expect(page.getByTestId('pwa-partner-task-address')).toHaveText(orderAddress)
    await expect(card).not.toContainText('Demontaż')
    await expect(card).not.toContainText(fixture.todayIsoDate)
    const taskLink = page.getByRole('link', { name: /ZL/ })
    const taskUrlPattern = new RegExp(`/tasks/${orderId}(?:\\?.*)?$`)
    await expect(taskLink).toHaveAttribute('href', taskUrlPattern)

    const detailFetch = page.waitForResponse(
      (response) => response.url().includes(`/api/orders-v2/orders/${orderId}/partner-view`) && response.status() === 200,
    )
    await taskLink.click()
    await detailFetch

    await expect(page).toHaveURL(taskUrlPattern)
    await expect(page.getByTestId('pwa-partner-task-details-page')).toBeVisible()
    await expect(page.getByTestId('pwa-partner-foreman-contact-card')).toBeVisible()

    const pendingBeforeRefresh = page.waitForResponse(
      (response) => response.url().includes(`/api/orders-v2/orders/${orderId}/partner-view`) && response.status() === 200,
    )
    await submitBeforePhotosForForeman(request, {
      foremanToken,
      orderId,
      clientMediaIdPrefix: `pwa-partner-before-${Date.now()}`,
    })
    await pendingBeforeRefresh

    await expect(page.getByTestId('pwa-partner-review-card-before')).toBeVisible()
    await page.getByTestId('pwa-partner-review-card-before').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/review/before(?:\\?.*)?$`))
    await expect(page.getByTestId('pwa-partner-review-photo').first()).toBeVisible()

    const beforeDecision = page.waitForResponse(
      (response) => response.url().includes(`/api/orders-v2/orders/${orderId}/foreman-workflow/before/decision`) && response.status() === 200,
    )
    const approvedBeforeRefresh = page.waitForResponse(
      (response) => response.url().includes(`/api/orders-v2/orders/${orderId}/partner-view`) && response.status() === 200,
    )
    await page.getByTestId('pwa-partner-review-approve').click()
    await beforeDecision
    await approvedBeforeRefresh

    await expect(page).toHaveURL(taskUrlPattern)
    await expect(page.getByTestId('pwa-partner-approved-card-before')).toBeVisible()
    await expectNoPageReload(page)
  })

  test('hides signed protocol upload after coordinator approval realtime without reload', async ({ page, request }) => {
    test.setTimeout(120_000)

    const fixture = await prepareCoordinatorFixture(request)
    const specialistSession = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
    const coordinatorSession = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
    const orderId = await createOrderWithGeneratedModernizationProtocol(request, {
      specialistSession,
      coordinatorSession,
      contractorTenantId: fixture.contractorTenantId,
      partnerId: fixture.partnerId,
      foremanWorkerId: fixture.foremanWorkerId,
      todayIsoDate: fixture.todayIsoDate,
      suffix: Date.now().toString(36),
    })

    await signInAsPartner(page, fixture.partnerLogin, fixture.partnerPassword)
    await startReloadCounter(page)
    await expect(page.getByTestId('pwa-partner-task-card')).toBeVisible({ timeout: 20_000 })

    const detailFetch = page.waitForResponse(
      (response) => response.url().includes(`/api/orders-v2/orders/${orderId}/partner-view`) && response.status() === 200,
    )
    const taskLink = page.locator(`a[href*="/tasks/${orderId}"]`).first()
    await expect(taskLink).toBeVisible()
    await taskLink.click()
    await detailFetch

    const protocolSection = page.getByTestId('pwa-partner-modernization-protocol-section')
    await expect(protocolSection).toContainText('Do podpisu')
    await expect(page.getByTestId('pwa-partner-modernization-protocol-upload')).toBeVisible()

    await uploadSignedModernizationProtocolAsPartner(request, {
      orderId,
      partnerLogin: fixture.partnerLogin,
      partnerPassword: fixture.partnerPassword,
      files: [{
        buffer: Buffer.from('%PDF-1.4\n%%EOF'),
        fileName: `signed-protocol-${orderId}.pdf`,
        mimeType: 'application/pdf',
      }],
    })

    const approveProtocol = await apiPost(
      coordinatorSession,
      `/api/orders-v2/orders/${orderId}/modernization-protocol/approve`,
    )
    expect(approveProtocol.status()).toBe(200)

    await expect(protocolSection).toContainText('Zaakceptowano', { timeout: 30_000 })
    await expect(page.getByTestId('pwa-partner-modernization-protocol-upload')).toHaveCount(0)
    await expectNoPageReload(page)
  })
})
