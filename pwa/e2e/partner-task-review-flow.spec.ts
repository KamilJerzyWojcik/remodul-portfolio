import { type APIRequestContext, type Page, type TestInfo, expect, test } from '@playwright/test'
import {
  configureCoordinatorCrewAndStartExecution,
  createOrderBySpecialist,
  loginApi,
  prepareCoordinatorFixture,
} from '../../frontend/e2e/helpers/coordinator'
import { apiAuthHeaders, type CookieApiSession } from '../../frontend/e2e/helpers/apiSession'
import {
  completeDuringStepForForeman,
  createDuringObjectForForeman,
  submitAfterPhotosForForeman,
  submitBeforePhotosForForeman,
} from '../../frontend/e2e/helpers/foremanWorkflow'

const API_BASE_URL = process.env.E2E_API_BASE_URL ?? 'http://localhost:5130'
const reloadCounterKey = 'pwa-partner-manual-reload-count'

type PartnerViewPhoto = {
  mediaId: string
}

type PartnerViewResponse = {
  beforePhotos: PartnerViewPhoto[]
  afterPhotos: PartnerViewPhoto[]
}

async function dismissPushPromptIfVisible(page: Page) {
  const dialog = page.getByTestId('pwa-push-permission-dialog')
  if (!(await dialog.isVisible().catch(() => false))) {
    return
  }

  await page.getByTestId('pwa-push-dismiss').click()
  await expect(dialog).toBeHidden()
}

async function signInAsPartner(page: Page, login: string, password: string) {
  await page.goto('/login')
  await expect(page.getByTestId('pwa-login-title')).toBeVisible()

  const loginInput = page.getByTestId('pwa-login-login')
  const passwordInput = page.getByTestId('pwa-login-password')
  await loginInput.click()
  await loginInput.pressSequentially(login)
  await passwordInput.click()
  await passwordInput.pressSequentially(password)
  await expect(page.getByTestId('pwa-login-submit')).toBeEnabled()

  const listFetch = page.waitForResponse(
    (response) => response.url().includes('/api/pwa/partner/tasks') && response.status() === 200,
  )
  await page.getByTestId('pwa-login-submit').click()

  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page.getByTestId('pwa-partner-tasks-page')).toBeVisible()
  await listFetch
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

async function openPartnerOrderDetail(page: Page, orderId: string) {
  const listRefresh = page.waitForResponse(
    (response) => response.url().includes('/api/pwa/partner/tasks') && response.status() === 200,
  )
  await listRefresh

  const card = page.getByTestId('pwa-partner-task-card')
  await expect(card).toBeVisible()
  const taskLink = page.locator(`a[href="/tasks/${orderId}?fromTab=active"]`)
  await expect(taskLink).toHaveCount(1)

  const detailFetch = page.waitForResponse(
    (response) => response.url().includes(`/api/orders-v2/orders/${orderId}/partner-view`) && response.status() === 200,
  )
  await taskLink.click()
  await detailFetch
  await expect(page.getByTestId('pwa-partner-task-details-page')).toBeVisible()
}

async function openReview(page: Page, orderId: string, flow: 'before' | 'after') {
  const reviewCard = page.getByTestId(`pwa-partner-review-card-${flow}`)
  await expect(reviewCard).toBeVisible()
  await reviewCard.click()
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/review/${flow}(\\?fromTab=active)?$`))
  await expect(page.getByTestId('pwa-partner-review-page')).toBeVisible()
}

async function rejectCurrentReview(page: Page, testInfo: TestInfo, orderId: string, flow: 'before' | 'after', note: string) {
  await page.getByTestId('pwa-partner-review-reject').click()
  await expect(page.getByTestId('pwa-partner-review-approve')).toHaveCount(0)
  await expect(page.getByTestId('pwa-partner-review-cancel-reject')).toBeVisible()
  await expect(page.getByTestId('pwa-partner-review-submit-reject')).toBeDisabled()
  await expect(page.getByTestId('pwa-partner-review-reject-note')).toBeFocused()
  await testInfo.attach(`pwa-partner-review-${flow}-rejection-reason`, {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  })
  await page.getByTestId('pwa-partner-review-reject-note').fill(note)
  await expect(page.getByTestId('pwa-partner-review-submit-reject')).toBeEnabled()

  const decision = page.waitForResponse(
    (response) => response.url().includes(`/api/orders-v2/orders/${orderId}/foreman-workflow/${flow}/decision`) && response.status() === 200,
  )
  const detailRefresh = page.waitForResponse(
    (response) => response.url().includes(`/api/orders-v2/orders/${orderId}/partner-view`) && response.status() === 200,
  )
  await page.getByTestId('pwa-partner-review-submit-reject').click()
  await decision
  await detailRefresh
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}(\\?fromTab=active)?$`))
}

async function approveCurrentReview(page: Page, orderId: string, flow: 'before' | 'after') {
  const decision = page.waitForResponse(
    (response) => response.url().includes(`/api/orders-v2/orders/${orderId}/foreman-workflow/${flow}/decision`) && response.status() === 200,
  )
  const detailRefresh = page.waitForResponse(
    (response) => response.url().includes(`/api/orders-v2/orders/${orderId}/partner-view`) && response.status() === 200,
  )
  await page.getByTestId('pwa-partner-review-approve').click()
  await decision
  await detailRefresh
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}(\\?fromTab=active)?$`))
}

async function getPartnerView(request: APIRequestContext, partnerToken: CookieApiSession, orderId: string): Promise<PartnerViewResponse> {
  const response = await request.get(`${API_BASE_URL}/api/orders-v2/orders/${orderId}/partner-view`, {
    headers: await apiAuthHeaders(partnerToken),
  })
  expect(response.status()).toBe(200)
  return await response.json() as PartnerViewResponse
}

async function archivePhotos(
  request: APIRequestContext,
  foremanToken: CookieApiSession,
  orderId: string,
  photos: PartnerViewPhoto[],
  mutationPrefix: string,
) {
  for (const photo of photos) {
    const response = await request.post(`${API_BASE_URL}/api/orders-v2/orders/${orderId}/foreman-media/${photo.mediaId}/archive`, {
      headers: await apiAuthHeaders(foremanToken),
      data: {
        reason: 'deleted',
        replacementMediaId: null,
        mutationId: `${mutationPrefix}-${photo.mediaId}`,
      },
    })
    expect(response.status()).toBe(200)
  }
}

test('Partner reviews K1 and K3 live without reload', async ({ page, request }, testInfo) => {
  test.setTimeout(120_000)

  const consoleErrors: string[] = []
  const failedRequests: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(message.text())
    }
  })
  page.on('requestfailed', (requestFailure) => {
    const url = requestFailure.url()
    const errorText = requestFailure.failure()?.errorText ?? ''
    const isExpectedPreviewAbort = url.includes('/foreman-media/') && url.includes('/preview') && errorText.includes('net::ERR_ABORTED')
    const isExpectedLoginNavigationAbort =
      requestFailure.method() === 'GET' &&
      requestFailure.resourceType() === 'document' &&
      url.endsWith('/login') &&
      errorText.includes('net::ERR_ABORTED')
    if (!url.includes('/favicon') && !isExpectedPreviewAbort && !isExpectedLoginNavigationAbort) {
      failedRequests.push(`${requestFailure.method()} ${url} ${errorText}`.trim())
    }
  })

  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)
  const partnerToken = await loginApi(request, fixture.partnerLogin, fixture.partnerPassword)
  const orderAddress = 'Warszawa, manual partner start prac i stan po demontażu'
  const orderId = await createOrderBySpecialist(
    request,
    specialistToken,
    fixture.contractorTenantId,
    fixture.partnerId,
    {
      executionDate: fixture.todayIsoDate,
      sapNumber: 'SAP-PWA-PARTNER-MANUAL',
      location: orderAddress,
      completeTechnicalData: true,
    },
  )

  await signInAsPartner(page, fixture.partnerLogin, fixture.partnerPassword)
  await startReloadCounter(page)

  const initialListRefresh = page.waitForResponse(
    (response) => response.url().includes('/api/pwa/partner/tasks') && response.status() === 200,
  )
  await configureCoordinatorCrewAndStartExecution(
    request,
    coordinatorToken,
    orderId,
    fixture.foremanWorkerId,
    [fixture.foremanWorkerId],
  )
  await initialListRefresh
  await openPartnerOrderDetail(page, orderId)
  await expect(page.getByText('Czekamy, aż brygadzista wyśle zdjęcia z etapu Start prac.')).toBeVisible()
  await testInfo.attach('01-partner-waiting-k1', {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  })

  const firstK1Refresh = page.waitForResponse(
    (response) => response.url().includes(`/api/orders-v2/orders/${orderId}/partner-view`) && response.status() === 200,
  )
  await submitBeforePhotosForForeman(request, {
    foremanToken,
    orderId,
    clientMediaIdPrefix: `manual-k1-reject-${Date.now()}`,
    photoCount: 3,
  })
  await firstK1Refresh
  await openReview(page, orderId, 'before')
  await expect(page.getByTestId('pwa-partner-review-photo')).toHaveCount(3)
  await expect(page.getByTestId('pwa-partner-review-photo-image')).toHaveCount(3)
  await rejectCurrentReview(page, testInfo, orderId, 'before', 'Zdjęcia z etapu Start prac wymagają poprawy')
  await expect(page.getByText('Odrzucono zdjęcia z etapu Start prac. Czekamy na poprawki od brygadzisty.')).toBeVisible()
  await archivePhotos(
    request,
    foremanToken,
    orderId,
    (await getPartnerView(request, partnerToken, orderId)).beforePhotos,
    `manual-k1-archive-${Date.now()}`,
  )
  await testInfo.attach('02-partner-k1-rejected', {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  })

  const secondK1Refresh = page.waitForResponse(
    (response) => response.url().includes(`/api/orders-v2/orders/${orderId}/partner-view`) && response.status() === 200,
  )
  await submitBeforePhotosForForeman(request, {
    foremanToken,
    orderId,
    clientMediaIdPrefix: `manual-k1-approve-${Date.now()}`,
    photoCount: 4,
  })
  await secondK1Refresh
  await openReview(page, orderId, 'before')
  await expect(page.getByTestId('pwa-partner-review-photo')).toHaveCount(4)
  await expect(page.getByTestId('pwa-partner-review-photo-image')).toHaveCount(4)
  await approveCurrentReview(page, orderId, 'before')
  await expect(page.getByTestId('pwa-partner-approved-card-before')).toBeVisible()
  await expect(page.getByTestId('pwa-partner-approved-card-before')).toContainText('Zatwierdzono: Start prac')
  await expect(page.getByText('Czekamy, aż brygadzista zakończy demontaż i wyśle zdjęcia stanu po demontażu.')).toBeVisible()

  await page.getByTestId('pwa-partner-approved-card-before').click()
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/review/before(\\?fromTab=active)?$`))
  await expect(page.getByTestId('pwa-partner-review-photo')).toHaveCount(4)
  await expect(page.getByTestId('pwa-partner-review-photo-image')).toHaveCount(4)
  await expect(page.getByTestId('pwa-partner-review-approve')).toHaveCount(0)
  await expect(page.getByTestId('pwa-partner-review-reject')).toHaveCount(0)
  await testInfo.attach('03-partner-approved-k1-readonly', {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  })
  await page.getByTestId('pwa-shell-back').click()
  await expect(page.getByTestId('pwa-partner-task-details-page')).toBeVisible()

  const object = await createDuringObjectForForeman(request, {
    foremanToken,
    orderId,
    name: 'Jednostka testowa',
  })
  await completeDuringStepForForeman(request, {
    foremanToken,
    orderId,
    objects: [object],
    mutationIdSuffix: `manual-k2-${Date.now()}`,
  })

  const firstK3Refresh = page.waitForResponse(
    (response) => response.url().includes(`/api/orders-v2/orders/${orderId}/partner-view`) && response.status() === 200,
  )
  await submitAfterPhotosForForeman(request, {
    foremanToken,
    orderId,
    clientMediaIdPrefix: `manual-k3-reject-${Date.now()}`,
    photoCount: 2,
  })
  await firstK3Refresh
  await openReview(page, orderId, 'after')
  await expect(page.getByTestId('pwa-partner-review-photo')).toHaveCount(2)
  await expect(page.getByTestId('pwa-partner-review-photo-image')).toHaveCount(2)
  await rejectCurrentReview(page, testInfo, orderId, 'after', 'Zdjęcia stanu po demontażu wymagają poprawy')
  await expect(page.getByText('Odrzucono zdjęcia stanu po demontażu. Czekamy na poprawki od brygadzisty.')).toBeVisible()
  await expect(page.getByTestId('pwa-partner-approved-card-before')).toBeVisible()
  await archivePhotos(
    request,
    foremanToken,
    orderId,
    (await getPartnerView(request, partnerToken, orderId)).afterPhotos,
    `manual-k3-archive-${Date.now()}`,
  )

  const secondK3Refresh = page.waitForResponse(
    (response) => response.url().includes(`/api/orders-v2/orders/${orderId}/partner-view`) && response.status() === 200,
  )
  await submitAfterPhotosForForeman(request, {
    foremanToken,
    orderId,
    clientMediaIdPrefix: `manual-k3-approve-${Date.now()}`,
    photoCount: 3,
  })
  await secondK3Refresh
  await openReview(page, orderId, 'after')
  await expect(page.getByTestId('pwa-partner-review-photo')).toHaveCount(3)
  await expect(page.getByTestId('pwa-partner-review-photo-image')).toHaveCount(3)
  await approveCurrentReview(page, orderId, 'after')
  await expect(page.getByTestId('pwa-partner-task-details-page')).toBeVisible()
  await expect(page.getByText('Zdjęcia stanu po demontażu zostały zatwierdzone.')).toBeVisible()
  await expect(page.getByTestId('pwa-partner-approved-card-before')).toBeVisible()
  await expect(page.getByTestId('pwa-partner-approved-card-after')).toBeVisible()
  await expect(page.getByTestId('pwa-partner-approved-card-after')).toContainText('Zatwierdzono: Stan po demontażu')
  await testInfo.attach('04-partner-approved-after-detail', {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  })

  await page.getByTestId('pwa-partner-approved-card-after').click()
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/review/after(\\?fromTab=active)?$`))
  await expect(page.getByRole('heading', { name: 'Stan po demontażu' })).toBeVisible()
  await expect(page.getByTestId('pwa-partner-review-photo')).toHaveCount(3)
  await expect(page.getByTestId('pwa-partner-review-photo-image')).toHaveCount(3)
  await expect(page.getByTestId('pwa-partner-review-approve')).toHaveCount(0)
  await expect(page.getByTestId('pwa-partner-review-reject')).toHaveCount(0)
  await testInfo.attach('06-partner-approved-after-readonly', {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  })

  await expectNoPageReload(page)
  expect(consoleErrors).toEqual([])
  expect(failedRequests).toEqual([])
})
