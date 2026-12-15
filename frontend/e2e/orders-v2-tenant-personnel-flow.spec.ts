import { type APIRequestContext, type Page, expect, test } from '@playwright/test'

const API_BASE_URL = process.env.E2E_API_BASE_URL ?? 'http://localhost:5130'

type TenantPersonnelFixture = {
  clientOwnerLogin: string
  clientOwnerPassword: string
  contractorOwnerLogin: string
  contractorOwnerPassword: string
}

async function resetDb(request: APIRequestContext) {
  const response = await request.post(`${API_BASE_URL}/api/test/reset`)
  expect(response.status()).toBe(204)
}

async function prepareFixture(request: APIRequestContext): Promise<TenantPersonnelFixture> {
  await resetDb(request)

  const suffix = Date.now().toString().slice(-6)
  const clientOwnerLogin = `client_owner_${suffix}`
  const contractorOwnerLogin = `contractor_owner_${suffix}`

  const seedResponse = await request.post(`${API_BASE_URL}/api/test/seed`, {
    data: {
      accounts: [
        {
          companyName: 'Klient Tenant',
          login: clientOwnerLogin,
          password: 'HASLO-CLIENT-OWNER',
          role: 'Client',
          status: 'Active',
        },
        {
          companyName: 'Wykonawca Tenant',
          login: contractorOwnerLogin,
          password: 'HASLO-CONTRACTOR-OWNER',
          role: 'Contractor',
          status: 'Active',
        },
      ],
    },
  })
  expect(seedResponse.status()).toBe(204)

  return {
    clientOwnerLogin,
    clientOwnerPassword: 'HASLO-CLIENT-OWNER',
    contractorOwnerLogin,
    contractorOwnerPassword: 'HASLO-CONTRACTOR-OWNER',
  }
}

async function loginUi(page: Page, login: string, password: string) {
  await page.goto('/login')
  await page.getByTestId('login-login').fill(login)
  await page.getByTestId('login-password').fill(password)
  await Promise.all([
    page.waitForResponse((response) => response.url().endsWith('/api/auth/login') && response.status() === 200),
    page.getByTestId('login-submit').click(),
  ])
  await expect(page.getByTestId('app-shell-role-chip')).toBeVisible()
}

test('Klient zarzadza specjalistami z sidebar i nowy specjalista loguje sie do flow v2', async ({ page, request }) => {
  const fixture = await prepareFixture(request)
  const suffix = Date.now().toString().slice(-6)
  const specialistLogin = `specialist_ui_${suffix}@example.com`

  await loginUi(page, fixture.clientOwnerLogin, fixture.clientOwnerPassword)
  await expect(page.getByTestId('app-shell-role-chip')).toHaveAttribute('data-role', 'Client')
  const clientNavOrder = await page.locator('[data-testid="app-shell-sidebar"] a[data-testid]').evaluateAll((nodes) =>
    nodes
      .map((node) => node.getAttribute('data-testid'))
      .filter((value): value is string => typeof value === 'string'),
  )
  expect(clientNavOrder.indexOf('nav-client-contracts')).toBeLessThan(clientNavOrder.indexOf('nav-orders-v2-client-specialists'))
  await page.getByTestId('nav-orders-v2-client-specialists').click()
  await expect(page).toHaveURL(/\/orders-v2\/client\/personnel\/specialists$/)
  await expect(page.getByTestId('orders-v2-specialists-page')).toBeVisible()
  await expect(page.getByText('Orders v2')).toHaveCount(0)
  await expect(page.getByTestId('orders-v2-specialists-password')).toHaveCount(0)

  await page.getByTestId('orders-v2-specialist-add').click()
  await page.getByTestId('orders-v2-specialist-first-name').fill('Anna')
  await page.getByTestId('orders-v2-specialist-last-name').fill('Specjalistka')
  await page.getByTestId('orders-v2-specialist-phone').fill('+48 700 100 100')
  await page.getByTestId('orders-v2-specialist-email').fill(specialistLogin)
  await page.getByTestId('orders-v2-specialist-submit').click()

  await expect(page.getByTestId('orders-v2-personnel-generated-password')).toBeVisible()
  await page.getByTestId('orders-v2-personnel-generated-password-toggle').click()
  const specialistPassword = (await page.getByTestId('orders-v2-personnel-generated-password-value').innerText()).trim()
  expect(specialistPassword.length).toBeGreaterThan(0)

  const specialistRow = page.getByTestId(`orders-v2-specialist-row-${specialistLogin}`)
  await expect(specialistRow).toBeVisible()

  await page.getByTestId('nav-logout').click()
  await loginUi(page, specialistLogin, specialistPassword)
  await page.goto('/orders-v2/specialist')
  await expect(page.getByTestId('orders-v2-dashboard-specialist')).toBeVisible()
})

test('Wykonawca zarzadza koordynatorami z sidebar i nowy koordynator loguje sie do flow v2', async ({ page, request }) => {
  const fixture = await prepareFixture(request)
  const suffix = Date.now().toString().slice(-6)
  const coordinatorLogin = `coordinator_ui_${suffix}@example.com`

  await loginUi(page, fixture.contractorOwnerLogin, fixture.contractorOwnerPassword)
  await expect(page.getByTestId('app-shell-role-chip')).toHaveAttribute('data-role', 'Contractor')
  const contractorNavOrder = await page.locator('[data-testid="app-shell-sidebar"] a[data-testid]').evaluateAll((nodes) =>
    nodes
      .map((node) => node.getAttribute('data-testid'))
      .filter((value): value is string => typeof value === 'string'),
  )
  expect(contractorNavOrder.indexOf('nav-contractor-foremen')).toBeLessThan(
    contractorNavOrder.indexOf('nav-orders-v2-contractor-coordinators'),
  )
  await page.getByTestId('nav-orders-v2-contractor-coordinators').click()
  await expect(page).toHaveURL(/\/orders-v2\/contractor\/personnel\/coordinators$/)
  await expect(page.getByTestId('orders-v2-coordinators-page')).toBeVisible()
  await expect(page.getByText('Orders v2')).toHaveCount(0)
  await expect(page.getByTestId('orders-v2-coordinators-password')).toHaveCount(0)

  await page.getByTestId('orders-v2-coordinator-add').click()
  await page.getByTestId('orders-v2-coordinator-first-name').fill('Konrad')
  await page.getByTestId('orders-v2-coordinator-last-name').fill('Koordynator')
  await page.getByTestId('orders-v2-coordinator-phone').fill('+48 700 100 101')
  await page.getByTestId('orders-v2-coordinator-email').fill(coordinatorLogin)
  await page.getByTestId('orders-v2-coordinator-submit').click()

  await expect(page.getByTestId('orders-v2-personnel-generated-password')).toBeVisible()
  await page.getByTestId('orders-v2-personnel-generated-password-toggle').click()
  const coordinatorPassword = (await page.getByTestId('orders-v2-personnel-generated-password-value').innerText()).trim()
  expect(coordinatorPassword.length).toBeGreaterThan(0)

  const coordinatorRow = page.getByTestId(`orders-v2-coordinator-row-${coordinatorLogin}`)
  await expect(coordinatorRow).toBeVisible()

  await page.getByTestId('nav-logout').click()
  await loginUi(page, coordinatorLogin, coordinatorPassword)
  await page.goto('/orders-v2/coordinator')
  await expect(page.getByTestId('orders-v2-dashboard-coordinator')).toBeVisible()
})
