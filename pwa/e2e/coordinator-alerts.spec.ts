import { type APIRequestContext, type Page, expect, test } from '@playwright/test'
import {
  createOrderBySpecialist,
  loginApi,
  prepareCoordinatorFixture,
} from '../../frontend/e2e/helpers/coordinator'
import { apiAuthHeaders, type CookieApiSession } from '../../frontend/e2e/helpers/apiSession'

async function dismissPushPromptIfVisible(page: Page) {
  const dialog = page.getByTestId('pwa-push-permission-dialog')
  if (!(await dialog.isVisible().catch(() => false))) {
    return
  }

  await page.getByTestId('pwa-push-dismiss').click()
  await expect(dialog).toBeHidden()
}

async function signInAsCoordinator(page: Page, login: string, password: string) {
  await page.goto('/login')
  await page.getByTestId('pwa-login-login').fill(login)
  await page.getByTestId('pwa-login-password').fill(password)
  await page.getByTestId('pwa-login-submit').click()

  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page.getByTestId('pwa-coordinator-tasks-page')).toBeVisible()
  await dismissPushPromptIfVisible(page)
}

async function createSubmittedOrder(
  request: APIRequestContext,
  specialistSession: CookieApiSession,
  contractorTenantId: string,
  partnerId: string,
  executionDate: string,
  suffix: string,
) {
  const sapNumber = `SAP-PWA-COORD-${suffix}`
  const location = `Warszawa, ul. Koordynatorska ${suffix}`
  const orderId = await createOrderBySpecialist(
    request,
    specialistSession,
    contractorTenantId,
    partnerId,
    {
      executionDate,
      sapNumber,
      location,
    },
  )

  return { orderId, sapNumber, location }
}

async function cancelOrderBySpecialist(
  specialistSession: CookieApiSession,
  orderId: string,
) {
  const response = await specialistSession.request.post(`/api/orders-v2/orders/${orderId}/transitions/CancelOrder`, {
    headers: await apiAuthHeaders(specialistSession),
  })

  expect(response.status()).toBe(200)
}

test.describe('PWA coordinator alerts', () => {
  test('shows the new-order alert, active list, alert click, and notification deep link as read-only detail', async ({ page, request }) => {
    const fixture = await prepareCoordinatorFixture(request)
    const specialistSession = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
    const order = await createSubmittedOrder(
      request,
      specialistSession,
      fixture.contractorTenantId,
      fixture.partnerId,
      fixture.todayIsoDate,
      'NEW',
    )

    await signInAsCoordinator(page, fixture.coordinatorLogin, fixture.coordinatorPassword)

    await expect(page.getByRole('heading', { name: 'Alerty zleceń' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Aktywne zlecenia' })).toBeVisible()

    await page.getByTestId('pwa-options-open').click()
    await expect(page.getByTestId('pwa-options-page')).toBeVisible()
    await page.getByTestId('pwa-options-theme-dark').click()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await page.getByTestId('pwa-options-theme-light').click()
    await expect(page.locator('html')).not.toHaveClass(/dark/)
    await page.getByTestId('pwa-shell-back').click()
    await expect(page.getByTestId('pwa-coordinator-tasks-page')).toBeVisible()

    const alertRow = page.getByTestId('pwa-coordinator-alert-row').first()
    await expect(alertRow).toContainText('Nowe zlecenie')
    await expect(alertRow).toContainText(/ZLV2-/)
    await expect(alertRow).toContainText(order.location)

    const activeRow = page.getByTestId('pwa-coordinator-active-row').first()
    await expect(activeRow).toContainText(/ZLV2-/)
    await expect(activeRow).toContainText(order.location)

    await alertRow.click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${order.orderId}\\?event=new-order$`))
    await expect(page.getByTestId('pwa-coordinator-task-details-page')).toBeVisible()
    await expect(page.getByTestId('pwa-coordinator-detail-event-banner')).toContainText('Nowe zlecenie')
    await expect(page.getByTestId('pwa-coordinator-detail-order-number')).toContainText(/ZLV2-/)
    await expect(page.getByTestId('pwa-coordinator-detail-location')).toContainText(order.location)
    await expect(page.getByText(/otwórz w web/i)).toHaveCount(0)
    await expect(page.locator('body')).not.toContainText(fixture.specialistLogin)

    await page.goto(`/tasks/${order.orderId}?event=new-order`)
    await expect(page.getByTestId('pwa-coordinator-task-details-page')).toBeVisible()
    await expect(page.getByTestId('pwa-coordinator-detail-event-banner')).toContainText('Nowe zlecenie')
  })

  test('keeps specialist resignation in alerts but removes the cancelled order from active list', async ({ page, request }) => {
    const fixture = await prepareCoordinatorFixture(request)
    const specialistSession = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
    const order = await createSubmittedOrder(
      request,
      specialistSession,
      fixture.contractorTenantId,
      fixture.partnerId,
      fixture.todayIsoDate,
      'RESIGN',
    )
    await cancelOrderBySpecialist(specialistSession, order.orderId)

    await signInAsCoordinator(page, fixture.coordinatorLogin, fixture.coordinatorPassword)

    const alertRow = page.getByTestId('pwa-coordinator-alert-row').first()
    await expect(alertRow).toContainText('Rezygnacja z zlecenia przez specjaliste')
    await expect(alertRow).toContainText(/ZLV2-/)
    await expect(page.getByTestId('pwa-coordinator-active-empty')).toBeVisible()
    await expect(page.getByTestId('pwa-coordinator-active-row')).toHaveCount(0)

    await alertRow.click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${order.orderId}\\?event=specialist-resigned$`))
    await expect(page.getByTestId('pwa-coordinator-task-details-page')).toBeVisible()
    await expect(page.getByTestId('pwa-coordinator-detail-event-banner')).toContainText(
      'Rezygnacja z zlecenia przez specjaliste',
    )
    await expect(page.getByText(/otwórz w web/i)).toHaveCount(0)
    await expect(page.locator('body')).not.toContainText(fixture.specialistLogin)
  })
})
