import { type APIRequestContext, type Page, expect, test } from '@playwright/test'

test.setTimeout(120_000)

const API_BASE_URL = process.env.E2E_API_BASE_URL ?? 'http://localhost:5130'
const frontendBaseUrl =
  process.env.E2E_FRONTEND_BASE_URL
  ?? (process.env.E2E_FE_PORT ? `http://127.0.0.1:${process.env.E2E_FE_PORT}` : 'http://127.0.0.1:5173')
type ProvisioningFixture = {
  specialistLogin: string
  specialistPassword: string
  coordinatorLogin: string
  coordinatorPassword: string
}

type ProvisionedActor = {
  login: string
  password: string
}

async function resetDb(request: APIRequestContext) {
  const response = await request.post(`${API_BASE_URL}/api/test/reset`)
  expect(response.status()).toBe(204)
}

async function prepareProvisioningFixture(request: APIRequestContext): Promise<ProvisioningFixture> {
  await resetDb(request)

  const suffix = Date.now().toString().slice(-6)
  const clientOwnerLogin = `pwa_client_owner_${suffix}`
  const contractorOwnerLogin = `pwa_contractor_owner_${suffix}`
  const specialistLogin = `pwa_specialist_${suffix}`
  const coordinatorLogin = `pwa_coordinator_${suffix}`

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
          companyName: 'Klient Tenant',
          login: specialistLogin,
          password: 'HASLO-SPECIALIST',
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
        {
          companyName: 'Wykonawca Tenant',
          login: coordinatorLogin,
          password: 'HASLO-COORDINATOR',
          role: 'Contractor',
          status: 'Active',
        },
      ],
      partnerships: [{ clientLogin: clientOwnerLogin, contractorLogin: contractorOwnerLogin }],
      ordersV2Profiles: [
        { login: specialistLogin, ordersRole: 'Specjalista', tenantLogin: clientOwnerLogin },
        { login: coordinatorLogin, ordersRole: 'Koordynator', tenantLogin: contractorOwnerLogin },
      ],
    },
  })
  expect(seedResponse.status()).toBe(204)

  return {
    specialistLogin,
    specialistPassword: 'HASLO-SPECIALIST',
    coordinatorLogin,
    coordinatorPassword: 'HASLO-COORDINATOR',
  }
}

async function loginWeb(page: Page, login: string, password: string) {
  await page.goto(`${frontendBaseUrl}/login`)
  await page.getByTestId('login-login').fill(login)
  await page.getByTestId('login-password').fill(password)
  await Promise.all([
    page.waitForResponse((response) => response.url().endsWith('/api/auth/login') && response.status() === 200),
    page.getByTestId('login-submit').click(),
  ])
  await expect(page.getByTestId('app-shell-role-chip')).toBeVisible()
}

async function readGeneratedPassword(page: Page): Promise<string> {
  await expect(page.getByTestId('orders-v2-personnel-generated-password')).toBeVisible()
  await page.getByTestId('orders-v2-personnel-generated-password-toggle').click()
  const password = (await page.getByTestId('orders-v2-personnel-generated-password-value').innerText()).trim()
  expect(password.length).toBeGreaterThan(0)
  await page.getByTestId('orders-v2-personnel-generated-password-toggle').click()
  return password
}

async function createCoordinatorWorkerViaUi(page: Page, actorLogin: string): Promise<ProvisionedActor> {
  await page.goto(`${frontendBaseUrl}/orders-v2/coordinator/personnel/workers`)
  await expect(page.getByTestId('orders-v2-coordinator-workers-page')).toBeVisible()

  await page.getByTestId('orders-v2-worker-add').click()
  await page.getByTestId('orders-v2-worker-first-name').fill('Pwa')
  await page.getByTestId('orders-v2-worker-last-name').fill('Pracownik')
  await page.getByTestId('orders-v2-worker-phone').fill('+48 700 111 901')
  await page.getByTestId('orders-v2-worker-email').fill(actorLogin)
  await page.getByTestId('orders-v2-worker-submit').click()

  const password = await readGeneratedPassword(page)
  await expect(page.getByTestId(`orders-v2-worker-row-${actorLogin}`)).toBeVisible()
  return { login: actorLogin, password }
}

async function createPartnerViaUi(page: Page, actorLogin: string): Promise<ProvisionedActor> {
  await page.goto(`${frontendBaseUrl}/orders-v2/specialist/partners`)
  await expect(page.getByTestId('orders-v2-partners-page')).toBeVisible()

  await page.getByTestId('orders-v2-partner-add').click()
  await page.getByTestId('orders-v2-partner-first-name').fill('Pwa')
  await page.getByTestId('orders-v2-partner-last-name').fill('Partner')
  await page.getByTestId('orders-v2-partner-phone').fill('+48 700 111 902')
  await page.getByTestId('orders-v2-partner-email').fill(actorLogin)
  await page.getByTestId('orders-v2-partner-submit').click()

  const password = await readGeneratedPassword(page)
  await expect(page.getByTestId(`orders-v2-partner-row-${actorLogin}`)).toBeVisible()
  return { login: actorLogin, password }
}

async function createWarehousemanViaUi(page: Page, actorLogin: string): Promise<ProvisionedActor> {
  await page.goto(`${frontendBaseUrl}/orders-v2/specialist/warehousemen`)
  await expect(page.getByTestId('orders-v2-warehousemen-page')).toBeVisible()

  await page.getByTestId('orders-v2-warehouseman-add').click()
  await page.getByTestId('orders-v2-warehouseman-first-name').fill('Pwa')
  await page.getByTestId('orders-v2-warehouseman-last-name').fill('Magazynier')
  await page.getByTestId('orders-v2-warehouseman-phone').fill('+48 700 111 903')
  await page.getByTestId('orders-v2-warehouseman-email').fill(actorLogin)
  await page.getByTestId('orders-v2-warehouseman-submit').click()

  const password = await readGeneratedPassword(page)
  await expect(page.getByTestId(`orders-v2-warehouseman-row-${actorLogin}`)).toBeVisible()
  return { login: actorLogin, password }
}

async function dismissPushPromptIfVisible(page: Page) {
  const dialog = page.getByTestId('pwa-push-permission-dialog')
  await dialog.waitFor({ state: 'visible', timeout: 1000 }).catch(() => undefined)
  if (!(await dialog.isVisible().catch(() => false))) {
    return
  }

  await page.getByTestId('pwa-push-dismiss').click()
  await expect(dialog).toBeHidden()
}

async function expectPwaLogin(
  page: Page,
  actor: ProvisionedActor,
  expected: {
    role: 'Client' | 'Contractor'
    ordersRole: 'Pracownik' | 'Partner' | 'Magazynier'
    landingTestId: string
  },
) {
  await page.goto('/login')
  await expect(page.getByTestId('pwa-login-page')).toBeVisible()
  const loginInput = page.getByTestId('pwa-login-login')
  const passwordInput = page.getByTestId('pwa-login-password')

  await loginInput.fill(actor.login)
  await passwordInput.fill(actor.password)
  if ((await loginInput.inputValue()) !== actor.login) {
    await loginInput.fill(actor.login)
  }
  if ((await passwordInput.inputValue()) !== actor.password) {
    await passwordInput.fill(actor.password)
  }
  await expect(loginInput).toHaveValue(actor.login)
  await expect(passwordInput).toHaveValue(actor.password)
  await expect(page.getByTestId('pwa-login-submit')).toBeEnabled()
  const [loginResponse] = await Promise.all([
    page.waitForResponse((response) => response.url().endsWith('/api/auth/login')),
    page.getByTestId('pwa-login-submit').click(),
  ])
  if (loginResponse.status() !== 200) {
    throw new Error(`PWA login failed for ${expected.ordersRole}: ${loginResponse.status()} ${await loginResponse.text()}`)
  }

  const session = (await loginResponse.json()) as {
    accountKind: string
    role: string
    ordersRole?: string | null
  }

  expect(session.accountKind).toBe('OrdersActor')
  expect(session.role).toBe(expected.role)
  expect(session.ordersRole).toBe(expected.ordersRole)
  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page.getByTestId(expected.landingTestId)).toBeVisible({ timeout: 15_000 })
  await dismissPushPromptIfVisible(page)

  await page.goto('/options')
  await dismissPushPromptIfVisible(page)
  await page.getByTestId('pwa-options-logout').click()
  await expect(page.getByTestId('pwa-login-page')).toBeVisible()
}

test('role dodane formularzami web moga zalogowac sie do PWA', async ({ browser, page, request }) => {
  const fixture = await prepareProvisioningFixture(request)
  const suffix = Date.now().toString().slice(-6)
  const workerLogin = `pwa.worker.${suffix}@example.com`
  const partnerLogin = `pwa.partner.${suffix}@example.com`
  const warehousemanLogin = `pwa.warehouseman.${suffix}@example.com`

  const webContext = await browser.newContext()
  const webPage = await webContext.newPage()

  try {
    await loginWeb(webPage, fixture.coordinatorLogin, fixture.coordinatorPassword)
    const worker = await createCoordinatorWorkerViaUi(webPage, workerLogin)

    await webPage.getByTestId('nav-logout').click()
    await loginWeb(webPage, fixture.specialistLogin, fixture.specialistPassword)
    const partner = await createPartnerViaUi(webPage, partnerLogin)
    const warehouseman = await createWarehousemanViaUi(webPage, warehousemanLogin)

    await expectPwaLogin(page, worker, {
      role: 'Contractor',
      ordersRole: 'Pracownik',
      landingTestId: 'pwa-tasks-page',
    })
    await expectPwaLogin(page, partner, {
      role: 'Client',
      ordersRole: 'Partner',
      landingTestId: 'pwa-partner-tasks-page',
    })
    await expectPwaLogin(page, warehouseman, {
      role: 'Client',
      ordersRole: 'Magazynier',
      landingTestId: 'pwa-warehouseman-tasks-page',
    })
  } finally {
    await webContext.close()
  }
})
