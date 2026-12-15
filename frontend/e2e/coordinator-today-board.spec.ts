import { expect, test, type Page } from '@playwright/test'
import { apiAuthHeaders } from './helpers/apiSession'
import {
  API_BASE_URL,
  configureCoordinatorCrewAndStartExecution,
  createCoordinatorWorker,
  createOrderBySpecialist,
  forceOrderBusinessStatus,
  isoDateFromOffset,
  loginApi,
  loginUi,
  prepareCoordinatorFixture,
} from './helpers/coordinator'
import { submitBeforePhotosForForeman } from './helpers/foremanWorkflow'

test('Koordynator: dispatch board otwiera drawer i prowadzi do aktywnej sekcji dokumentacji prac', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const pageIssues = collectPageIssues(page)

  const missingEstimateOrderId = await createOrderBySpecialist(
    request,
    specialistToken,
    fixture.contractorTenantId,
    fixture.partnerId,
    {
      executionDate: isoDateFromOffset(fixture.todayIsoDate, 4),
      sapNumber: 'SAP-DISPATCH-MISSING-01',
      location: 'Warszawa, ul. Braki 7',
      completeTechnicalData: true,
    },
  )

  const workDocumentationOrderId = await createOrderBySpecialist(
    request,
    specialistToken,
    fixture.contractorTenantId,
    fixture.partnerId,
    {
      executionDate: isoDateFromOffset(fixture.todayIsoDate, 7),
      sapNumber: 'SAP-DISPATCH-WORK_DOCUMENTATION-01',
      location: 'Krakow, Rynek 1',
      completeTechnicalData: true,
    },
  )

  const completedOrderId = await createOrderBySpecialist(
    request,
    specialistToken,
    fixture.contractorTenantId,
    fixture.partnerId,
    {
      executionDate: isoDateFromOffset(fixture.todayIsoDate, 3),
      sapNumber: 'SAP-DISPATCH-COMPLETED-01',
      location: 'Poznan, Zakonczona 1',
      completeTechnicalData: true,
    },
  )

  const worker = await createCoordinatorWorker(request, coordinatorToken, {
    firstName: 'Jan',
    lastName: 'Radar',
    phone: '+48 600 111 333',
    email: `worker_dispatch_${Date.now()}@example.com`,
  })

  const configureWorkDocumentationOrder = await request.put(
    `${API_BASE_URL}/api/orders-v2/orders/${workDocumentationOrderId}/stages/ZbieranieInformacji`,
    {
      headers: await apiAuthHeaders(coordinatorToken),
      data: {
        estimatedAmount: '4100',
        foremanWorkerId: worker.workerId,
        workerIds: [worker.workerId],
      },
    },
  )
  expect(configureWorkDocumentationOrder.status()).toBe(200)

  const startExecution = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${workDocumentationOrderId}/transitions/StartExecution`,
    { headers: await apiAuthHeaders(coordinatorToken) },
  )
  expect(startExecution.status()).toBe(200)

  const configureCompletedOrder = await request.put(
    `${API_BASE_URL}/api/orders-v2/orders/${completedOrderId}/stages/ZbieranieInformacji`,
    {
      headers: await apiAuthHeaders(coordinatorToken),
      data: {
        estimatedAmount: '2900',
        foremanWorkerId: worker.workerId,
        workerIds: [worker.workerId],
      },
    },
  )
  expect(configureCompletedOrder.status()).toBe(200)
  await forceOrderBusinessStatus(request, completedOrderId, 'Zamkniete', 'WystawianieFaktury')

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto('/orders-v2/coordinator/calendar')

  await expect(page).toHaveURL(/\/orders-v2\/coordinator\/calendar$/)
  await expect(page.getByTestId('orders-v2-dispatch-board')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Radar koordynatora' })).toBeVisible()
  await expect(page.locator('[data-testid^="orders-v2-dispatch-day-"]')).toHaveCount(14)
  await expect(page.getByTestId('orders-v2-dispatch-reaction-strip')).toContainText('Braki danych')
  await expect(page.getByTestId('orders-v2-dispatch-reaction-strip')).toContainText('Do dokumentacji prac')
  await expect(page.getByTestId('orders-v2-dispatch-reaction-completed')).toContainText('Zakonczone')
  await expect(page.getByTestId('orders-v2-dispatch-reaction-completed')).toContainText('1')
  await expect(page.getByTestId('orders-v2-dispatch-reaction-strip')).not.toContainText('Do faktury')
  await expect(page.locator('body')).not.toContainText('Brak zlecenia')
  await expect(page.locator('body')).not.toContainText('ordersV2.')
  await expect(page.getByTestId(`orders-v2-dispatch-card-${missingEstimateOrderId}`)).toBeVisible()
  await expect(page.getByTestId(`orders-v2-dispatch-card-${workDocumentationOrderId}`)).toBeVisible()
  await expect(page.getByTestId(`orders-v2-dispatch-card-${completedOrderId}`)).toBeVisible()
  const missingEstimateNumber = page.getByTestId(`orders-v2-dispatch-card-number-${missingEstimateOrderId}`)
  const missingEstimateLocation = page.getByTestId(`orders-v2-dispatch-card-location-${missingEstimateOrderId}`)
  await expect(missingEstimateNumber).toBeVisible()
  await expect(missingEstimateNumber).toHaveCSS('text-overflow', 'clip')
  await expect(missingEstimateNumber).toHaveCSS('overflow', 'visible')
  await expect(missingEstimateNumber).toHaveCSS('white-space', 'normal')
  await expect(missingEstimateLocation).toBeVisible()
  await expect(missingEstimateLocation).toContainText('Warszawa, ul. Braki 7')
  await expect(missingEstimateLocation).toHaveCSS('text-overflow', 'clip')
  await expect(missingEstimateLocation).toHaveCSS('overflow', 'visible')
  await expect(missingEstimateLocation).toHaveCSS('white-space', 'normal')
  await test.info().attach('dispatch-board-desktop-light', {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  })

  await page.getByTestId('theme-toggle').click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(page.getByTestId('orders-v2-dispatch-board')).toBeVisible()
  await test.info().attach('dispatch-board-desktop-dark', {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  })
  await page.getByTestId('theme-toggle').click()
  await expect(page.locator('html')).not.toHaveClass(/dark/)

  await page.getByTestId(`orders-v2-dispatch-card-${workDocumentationOrderId}`).click()
  const panel = page.getByTestId('orders-v2-dispatch-order-panel')
  await expect(panel).toBeVisible()
  await expect(panel).toHaveAttribute('data-mode', 'desktop')
  await expect(panel).toContainText('Nastepny krok')
  await expect(panel).toContainText('Dokumentacja prac')
  await expect(panel).toContainText('Status aktywnego kroku')
  await expect(panel.getByTestId('orders-v2-dispatch-primary-cta')).toHaveAttribute(
    'href',
    `/orders-v2/orders/${workDocumentationOrderId}?returnTo=coordinator-calendar#coordinator-work-documentation`,
  )
  await expect(panel.getByTestId('orders-v2-dispatch-secondary-cta')).toHaveCount(0)

  await panel.getByTestId('orders-v2-dispatch-primary-cta').click()
  await expect(page).toHaveURL(new RegExp(`/orders-v2/orders/${workDocumentationOrderId}\\?returnTo=coordinator-calendar#coordinator-work-documentation$`))
  await expect(page.getByTestId('coordinator-flow-page')).toBeVisible()
  await expect(page.locator('#coordinator-work-documentation')).toBeVisible()
  await page.getByTestId('coordinator-flow-back-to-return').click()
  await expect(page).toHaveURL(/\/orders-v2\/coordinator\/calendar$/)
  await expect(page.getByTestId('orders-v2-dispatch-board')).toBeVisible()
  await expect(page.locator('body')).not.toContainText('ordersV2.')
  expect(pageIssues).toEqual([])
})

test('Koordynator: dispatch board odswieza otwarty drawer po zmianie workflow bez reloadu', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)
  const pageIssues = collectPageIssues(page)

  const orderId = await createOrderBySpecialist(
    request,
    specialistToken,
    fixture.contractorTenantId,
    fixture.partnerId,
    {
      executionDate: isoDateFromOffset(fixture.todayIsoDate, 6),
      sapNumber: 'SAP-DISPATCH-LIVE-01',
      location: 'Poznan, ul. Live 4',
      completeTechnicalData: true,
    },
  )

  await configureCoordinatorCrewAndStartExecution(
    request,
    coordinatorToken,
    orderId,
    fixture.foremanWorkerId,
    [fixture.foremanWorkerId],
    '3300',
  )

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto('/orders-v2/coordinator/calendar')

  await expect(page.getByTestId('orders-v2-dispatch-board')).toBeVisible()
  await expect(page.getByTestId(`orders-v2-dispatch-card-${orderId}`)).toBeVisible()
  await page.getByTestId(`orders-v2-dispatch-card-${orderId}`).click()
  const panel = page.getByTestId('orders-v2-dispatch-order-panel')
  await expect(panel).toBeVisible()
  await expect(panel).toContainText('Czeka na start prac od brygadzisty.')

  const boardRefresh = page.waitForResponse((response) =>
    response.url().includes('/api/orders-v2/planning/coordinator-board') && response.status() === 200,
  )
  const timelineRefresh = page.waitForResponse((response) =>
    response.url().includes(`/api/orders-v2/orders/${orderId}/coordinator-timeline`) && response.status() === 200,
  )

  await submitBeforePhotosForForeman(request, {
    foremanToken,
    orderId,
    clientMediaIdPrefix: `dispatch-live-k1-${Date.now()}`,
  })
  await boardRefresh
  await timelineRefresh

  await expect(panel).toBeVisible()
  await expect(panel).toContainText('Sprawdz start prac od brygadzisty.', { timeout: 15_000 })
  await expect(panel).not.toContainText('Czeka na start prac od brygadzisty.')
  expect(pageIssues).toEqual([])
})

test('Koordynator: dispatch board na mobile otwiera pelnoekranowy sheet i zachowuje czytelnosc zakresu', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 760 })

  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const pageIssues = collectPageIssues(page)
  const targetIso = isoDateFromOffset(fixture.todayIsoDate, 13)

  const targetOrderId = await createOrderBySpecialist(
    request,
    specialistToken,
    fixture.contractorTenantId,
    fixture.partnerId,
    {
      executionDate: targetIso,
      sapNumber: 'SAP-DISPATCH-MOBILE-01',
      location: 'Gdansk, ul. Mobilna 4',
      completeTechnicalData: true,
    },
  )

  const worker = await createCoordinatorWorker(request, coordinatorToken, {
    firstName: 'Ola',
    lastName: 'Mobile',
    phone: '+48 600 555 333',
    email: `worker_dispatch_mobile_${Date.now()}@example.com`,
  })

  const configureOrder = await request.put(
    `${API_BASE_URL}/api/orders-v2/orders/${targetOrderId}/stages/ZbieranieInformacji`,
    {
      headers: await apiAuthHeaders(coordinatorToken),
      data: {
        estimatedAmount: '2500',
        foremanWorkerId: worker.workerId,
        workerIds: [worker.workerId],
      },
    },
  )
  expect(configureOrder.status()).toBe(200)

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto('/orders-v2/coordinator/calendar')

  await expect(page.getByTestId('orders-v2-dispatch-board')).toBeVisible()
  await expect(page.locator('[data-testid^="orders-v2-dispatch-day-"]')).toHaveCount(14)
  await page.getByTestId(`orders-v2-dispatch-day-${targetIso}`).click()
  await expect(page.getByTestId(`orders-v2-dispatch-card-${targetOrderId}`)).toBeVisible()
  await test.info().attach('dispatch-board-mobile-light', {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  })

  await page.getByTestId('theme-toggle').click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await test.info().attach('dispatch-board-mobile-dark', {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  })

  await page.getByTestId(`orders-v2-dispatch-card-${targetOrderId}`).click()
  const panel = page.getByTestId('orders-v2-dispatch-order-panel')
  await expect(panel).toBeVisible()
  await expect(panel).toHaveAttribute('data-mode', 'mobile')
  await expect(panel.getByTestId('orders-v2-dispatch-secondary-cta')).toHaveCount(0)
  await expect(page.getByTestId('orders-v2-dispatch-board')).toBeVisible()
  await expect(page.locator('body')).not.toContainText('ordersV2.')
  expect(pageIssues).toEqual([])
})

function collectPageIssues(page: Page): string[] {
  const issues: string[] = []
  page.on('pageerror', (error) => {
    issues.push(`pageerror: ${error.message}`)
  })
  page.on('console', (message) => {
    if (message.type() === 'error' && !isIgnoredConsoleError(message.text())) {
      issues.push(`console: ${message.text()}`)
    }
  })
  page.on('requestfailed', (request) => {
    const failureText = request.failure()?.errorText ?? ''
    if (isIgnoredRequestFailure(request.url(), failureText)) {
      return
    }

    issues.push(`requestfailed: ${request.method()} ${request.url()} ${failureText}`)
  })
  page.on('response', (response) => {
    if (response.status() >= 400 && !isIgnoredPageResponse(response.url(), response.status())) {
      issues.push(`response: ${response.status()} ${response.url()}`)
    }
  })
  return issues
}

function isIgnoredRequestFailure(url: string, errorText: string): boolean {
  return errorText.includes('net::ERR_ABORTED') && (
    url.includes('/api/orders-v2/workers')
    || url.includes('/api/orders-v2/planning/coordinator-board')
    || url.includes('/hubs/orders-v2')
  )
}

function isIgnoredConsoleError(text: string): boolean {
  return text === 'Failed to load resource: the server responded with a status of 404 (Not Found)'
}

function isIgnoredPageResponse(url: string, status: number): boolean {
  if (status === 401 && url.endsWith('/api/auth/me')) return true
  if (status === 404 && url.includes('/hubs/orders-v2')) return true
  return status === 404 && url.endsWith('/favicon.ico')
}
