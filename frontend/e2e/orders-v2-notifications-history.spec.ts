import { type APIRequestContext, type Page, expect, test } from '@playwright/test'
import { apiAuthHeaders, loginApi, type CookieApiSession } from './helpers/apiSession'

const API_BASE_URL = process.env.E2E_API_BASE_URL ?? 'http://localhost:5130'

function fromIsoDate(isoDate: string): Date {
  const [yearRaw, monthRaw, dayRaw] = isoDate.split('-')
  const year = Number(yearRaw)
  const month = Number(monthRaw)
  const day = Number(dayRaw)
  return new Date(year, month - 1, day)
}

function toIsoDate(value: Date): string {
  const year = value.getFullYear()
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function addDays(value: Date, days: number): Date {
  const next = new Date(value)
  next.setDate(next.getDate() + days)
  return next
}

function isoDateFromOffset(baseIsoDate: string, days: number): string {
  return toIsoDate(addDays(fromIsoDate(baseIsoDate), days))
}

type NotificationsFixture = {
  specialistLogin: string
  specialistPassword: string
  coordinatorLogin: string
  coordinatorPassword: string
  contractorTenantId: string
  partnerId: string
  subcontractorId: string
  todayIsoDate: string
}

async function resetDb(request: APIRequestContext) {
  const response = await request.post(`${API_BASE_URL}/api/test/reset`)
  expect(response.status()).toBe(204)
}

async function setClock(request: APIRequestContext, today: string | null) {
  const response = await request.post(`${API_BASE_URL}/api/test/clock`, { data: { today } })
  expect(response.status()).toBe(204)
}

async function getAccountIdByLogin(request: APIRequestContext, adminToken: CookieApiSession, login: string): Promise<string> {
  const response = await request.get(`${API_BASE_URL}/api/admin/accounts`, {
    headers: await apiAuthHeaders(adminToken),
  })
  expect(response.status()).toBe(200)
  const accounts = (await response.json()) as Array<{ accountId: string; login: string }>
  const account = accounts.find((x) => x.login === login)
  expect(account).toBeTruthy()
  return account?.accountId ?? ''
}

async function ensureActiveContract(
  request: APIRequestContext,
  clientOwnerLogin: string,
  contractorOwnerLogin: string,
  leadTimeDays = 7,
) {
  const clientOwnerToken = await loginApi(request, clientOwnerLogin, 'HASLO1')
  const partnershipsResponse = await request.get(`${API_BASE_URL}/api/client/partnerships`, {
    headers: await apiAuthHeaders(clientOwnerToken),
  })
  expect(partnershipsResponse.status()).toBe(200)
  const partnerships = (await partnershipsResponse.json()) as Array<{
    partnershipId: string
    contract: { contractId: string; status: 'Draft' | 'Waiting' | 'Active' | 'Closed' } | null
  }>
  const partnership = partnerships[0]
  expect(partnership).toBeTruthy()

  let contractId = partnership?.contract?.contractId
  let contractStatus = partnership?.contract?.status ?? null

  if (!contractId) {
    const createResponse = await request.post(
      `${API_BASE_URL}/api/client/partnerships/${partnership?.partnershipId}/contracts/demolition`,
      {
        headers: await apiAuthHeaders(clientOwnerToken),
        data: {
          templateDayOfWeek: 1,
          arrivalFrom: '07:00',
          arrivalTo: '08:00',
          leadTimeDays,
        },
      },
    )
    expect(createResponse.status()).toBe(200)
    const created = (await createResponse.json()) as { contractId: string }
    contractId = created.contractId
    contractStatus = 'Draft'
  }

  if (contractStatus === 'Draft') {
    const sendResponse = await request.post(`${API_BASE_URL}/api/contracts/${contractId}/send`, {
      headers: await apiAuthHeaders(clientOwnerToken),
    })
    expect(sendResponse.status()).toBe(204)
    contractStatus = 'Waiting'
  }

  if (contractStatus === 'Waiting') {
    const contractorOwnerToken = await loginApi(request, contractorOwnerLogin, 'HASLO3')
    const acceptResponse = await request.post(`${API_BASE_URL}/api/contracts/${contractId}/accept`, {
      headers: await apiAuthHeaders(contractorOwnerToken),
    })
    expect(acceptResponse.status()).toBe(204)
  }
}

async function prepareNotificationsFixture(
  request: APIRequestContext,
  options?: { todayIsoDate?: string },
): Promise<NotificationsFixture> {
  await resetDb(request)
  const todayIsoDate = options?.todayIsoDate ?? toIsoDate(new Date())
  await setClock(request, todayIsoDate)

  const suffix = Date.now().toString().slice(-6)
  const specialistLogin = `specialist_${suffix}`
  const coordinatorLogin = `coordinator_${suffix}`
  const clientOwnerLogin = `client_owner_${suffix}`
  const contractorOwnerLogin = `contractor_owner_${suffix}`
  const partnerId = '4a6d8858-10c7-4c38-aefb-cf44f2a03201'
  const subcontractorId = 'b2b5f2f1-e807-42fa-9b39-d63f6b5ae111'

  const seedResponse = await request.post(`${API_BASE_URL}/api/test/seed`, {
    data: {
      accounts: [
        {
          companyName: 'Klient Tenant',
          login: clientOwnerLogin,
          password: 'HASLO1',
          role: 'Client',
          status: 'Active',
        },
        {
          companyName: 'Klient Tenant',
          login: specialistLogin,
          password: 'HASLO2',
          role: 'Client',
          status: 'Active',
        },
        {
          companyName: 'Wykonawca Tenant',
          login: contractorOwnerLogin,
          password: 'HASLO3',
          role: 'Contractor',
          status: 'Active',
        },
        {
          companyName: 'Wykonawca Tenant',
          login: coordinatorLogin,
          password: 'HASLO4',
          role: 'Contractor',
          status: 'Active',
        },
      ],
      partnerships: [{ clientLogin: clientOwnerLogin, contractorLogin: contractorOwnerLogin }],
      ordersV2Profiles: [
        { login: specialistLogin, ordersRole: 'Specjalista', tenantLogin: clientOwnerLogin },
        { login: coordinatorLogin, ordersRole: 'Koordynator', tenantLogin: contractorOwnerLogin },
      ],
      ordersV2Partners: [
        {
          id: partnerId,
          clientLogin: clientOwnerLogin,
          firstName: 'Anna',
          lastName: 'Partner',
          phone: '+48 500 400 300',
          email: `partner_${suffix}@example.com`,
          password: 'HASLO-PARTNER',
          isActive: true,
        },
      ],
      ordersV2Subcontractors: [
        {
          id: subcontractorId,
          contractorLogin: contractorOwnerLogin,
          firstName: 'Piotr',
          lastName: 'Podwykonawca',
          phone: '+48 600 300 200',
          email: `podwykonawca_${suffix}@example.com`,
          password: 'HASLO-PODW',
          isActive: true,
        },
      ],
    },
  })
  expect(seedResponse.status()).toBe(204)

  await ensureActiveContract(request, clientOwnerLogin, contractorOwnerLogin)

  const adminToken = await loginApi(request, 'admin', 'admin')
  const contractorTenantId = await getAccountIdByLogin(request, adminToken, contractorOwnerLogin)

  return {
    specialistLogin,
    specialistPassword: 'HASLO2',
    coordinatorLogin,
    coordinatorPassword: 'HASLO4',
    contractorTenantId,
    partnerId,
    subcontractorId,
    todayIsoDate,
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

async function createOrderAndSubmitMinimumData(request: APIRequestContext, fixture: NotificationsFixture): Promise<string> {
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)

  const createResponse = await request.post(`${API_BASE_URL}/api/orders-v2/orders`, {
    headers: await apiAuthHeaders(specialistToken),
    data: {
      orderType: 'Demontaz',
      executorCompanyId: fixture.contractorTenantId,
      partnerId: fixture.partnerId,
      location: 'Opole, ul. Powiadomieniowa 2',
      sapNumber: 'SAP-NOTIFY-E2E-1',
      executionDate: isoDateFromOffset(fixture.todayIsoDate, 20),
    },
  })
  expect(createResponse.status()).toBe(201)
  const created = (await createResponse.json()) as { orderId: string }

  const submitResponse = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${created.orderId}/transitions/SubmitMinimumData`,
    {
      headers: await apiAuthHeaders(specialistToken),
    },
  )
  expect(submitResponse.status()).toBe(200)

  return created.orderId
}

async function createExceptionOrderAndSubmitMinimumData(request: APIRequestContext, fixture: NotificationsFixture): Promise<string> {
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)

  const createResponse = await request.post(`${API_BASE_URL}/api/orders-v2/orders`, {
    headers: await apiAuthHeaders(specialistToken),
    data: {
      orderType: 'Demontaz',
      executorCompanyId: fixture.contractorTenantId,
      partnerId: fixture.partnerId,
      location: 'Opole, ul. Wyjatkowa 7',
      sapNumber: 'SAP-NOTIFY-E2E-EX-1',
      executionDate: isoDateFromOffset(fixture.todayIsoDate, 3),
      exceptionMode: true,
      exceptionJustification: 'Pilna obsluga awarii',
    },
  })
  expect(createResponse.status()).toBe(201)
  const created = (await createResponse.json()) as { orderId: string }

  const submitResponse = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${created.orderId}/transitions/SubmitMinimumData`,
    {
      headers: await apiAuthHeaders(specialistToken),
    },
  )
  expect(submitResponse.status()).toBe(200)

  return created.orderId
}

async function cancelOrderBySpecialist(request: APIRequestContext, fixture: NotificationsFixture, orderId: string) {
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const cancelResponse = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${orderId}/transitions/CancelOrder`,
    {
      headers: await apiAuthHeaders(specialistToken),
    },
  )
  expect(cancelResponse.status()).toBe(200)
}

test('Koordynator: dashboard pokazuje rekord po wyslaniu zlecenia', async ({ page, request }) => {
  const fixture = await prepareNotificationsFixture(request)
  await createOrderAndSubmitMinimumData(request, fixture)

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto('/orders-v2/coordinator')

  await expect(page.getByTestId('orders-v2-row')).toHaveCount(1)
})

test('Koordynator: otwiera zlecenie z tabeli dashboardu', async ({ page, request }) => {
  const fixture = await prepareNotificationsFixture(request)
  const orderId = await createOrderAndSubmitMinimumData(request, fixture)

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto('/orders-v2/coordinator')

  await page.getByTestId('orders-v2-row').first().getByTestId('orders-v2-open-details').click()

  await expect(page.getByTestId('coordinator-flow-page')).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/orders-v2/orders/${orderId}`))
})

test('Koordynator: dla zlecenia wyjatkowego widzi rekord na dashboardzie', async ({ page, request }) => {
  const fixture = await prepareNotificationsFixture(request)
  await createExceptionOrderAndSubmitMinimumData(request, fixture)

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto('/orders-v2/coordinator')

  await expect(page.getByTestId('orders-v2-row')).toHaveCount(1)
})

test('Timeline: pokazuje zdarzenia w kolejnosci od najnowszego', async ({ page, request }) => {
  const fixture = await prepareNotificationsFixture(request)
  const orderId = await createOrderAndSubmitMinimumData(request, fixture)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)

  const assignResponse = await request.post(`${API_BASE_URL}/api/orders-v2/orders/${orderId}/subcontractor-assignment`, {
    headers: await apiAuthHeaders(coordinatorToken),
    data: { subcontractorId: fixture.subcontractorId },
  })
  expect(assignResponse.status()).toBe(200)

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto(`/orders-v2/orders/${orderId}`)

  await expect(page.getByTestId('coordinator-flow-page')).toBeVisible()
  await expect(page.getByTestId('orders-v2-coordinator-action-feed')).toHaveCount(0)

  await page.getByTestId('nav-logout').click()
  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)
  await page.goto(`/orders-v2/orders/${orderId}`)
  const history = page.getByTestId('orders-v2-details-history-section')
  await expect(history).toBeVisible()
  await expect(history).toContainText('Zaktualizowano dane etapu 2 po stronie Koordynatora.')
  await expect(history).toContainText('Koordynator przypisal podwykonawce.')
  await expect(history).toContainText('Przekazano minimum danych.')

  const historyText = (await history.textContent()) ?? ''
  expect(historyText.indexOf('Zaktualizowano dane etapu 2 po stronie Koordynatora.')).toBeLessThan(
    historyText.indexOf('Koordynator przypisal podwykonawce.'),
  )
  expect(historyText.indexOf('Koordynator przypisal podwykonawce.')).toBeLessThan(
    historyText.indexOf('Przekazano minimum danych.'),
  )
})

test('Koordynator: anulowane zlecenie nie widnieje na dashboardzie requiresAction', async ({ page, request }) => {
  const fixture = await prepareNotificationsFixture(request)
  const orderId = await createOrderAndSubmitMinimumData(request, fixture)
  await cancelOrderBySpecialist(request, fixture, orderId)

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto('/orders-v2/coordinator')

  const orderRows = page.locator(`[data-testid="orders-v2-row"][data-order-id="${orderId}"]`)
  await expect(orderRows).toHaveCount(0)
})
