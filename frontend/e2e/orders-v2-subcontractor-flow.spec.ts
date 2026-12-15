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

type SubcontractorFixture = {
  specialistLogin: string
  specialistPassword: string
  coordinatorLogin: string
  coordinatorPassword: string
  subcontractorLogin: string
  subcontractorPassword: string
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

async function prepareSubcontractorFixture(
  request: APIRequestContext,
  options?: { todayIsoDate?: string },
): Promise<SubcontractorFixture> {
  await resetDb(request)
  const todayIsoDate = options?.todayIsoDate ?? toIsoDate(new Date())
  await setClock(request, todayIsoDate)

  const suffix = Date.now().toString().slice(-6)
  const specialistLogin = `specialist_${suffix}`
  const coordinatorLogin = `coordinator_${suffix}`
  const subcontractorLogin = `subcontractor_${suffix}`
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
        {
          companyName: 'Wykonawca Tenant',
          login: subcontractorLogin,
          password: 'HASLO5',
          role: 'Contractor',
          status: 'Active',
        },
      ],
      partnerships: [{ clientLogin: clientOwnerLogin, contractorLogin: contractorOwnerLogin }],
      ordersV2Profiles: [
        { login: specialistLogin, ordersRole: 'Specjalista', tenantLogin: clientOwnerLogin },
        { login: coordinatorLogin, ordersRole: 'Koordynator', tenantLogin: contractorOwnerLogin },
        { login: subcontractorLogin, ordersRole: 'Podwykonawca', tenantLogin: contractorOwnerLogin },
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
    subcontractorLogin,
    subcontractorPassword: 'HASLO5',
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

async function createAndAssignOrder(request: APIRequestContext, fixture: SubcontractorFixture): Promise<string> {
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)

  const createResponse = await request.post(`${API_BASE_URL}/api/orders-v2/orders`, {
    headers: await apiAuthHeaders(specialistToken),
    data: {
      orderType: 'Demontaz',
      executorCompanyId: fixture.contractorTenantId,
      partnerId: fixture.partnerId,
      location: 'Lodz, ul. Delegowana 7',
      sapNumber: 'SAP-PODW-1',
      executionDate: isoDateFromOffset(fixture.todayIsoDate, 18),
    },
  })
  expect(createResponse.status()).toBe(201)
  const created = (await createResponse.json()) as { orderId: string }

  const submitResponse = await request.post(`${API_BASE_URL}/api/orders-v2/orders/${created.orderId}/transitions/SubmitMinimumData`, {
    headers: await apiAuthHeaders(specialistToken),
  })
  expect(submitResponse.status()).toBe(200)

  const technicalUpdateResponse = await request.put(
    `${API_BASE_URL}/api/orders-v2/orders/${created.orderId}/stages/ZbieranieInformacji`,
    {
      headers: await apiAuthHeaders(specialistToken),
      data: {
        activityDescription: 'Likwidacja',
        keysLocation: 'U ochrony',
        oldTechnologyPdf: 'https://example.test/old.pdf',
        newTechnologyPdf: 'https://example.test/new.pdf',
        workGuidelines: 'Maska FFP2',
        copperInstallationScope: 'Czesciowy demontaz pionu',
        aggregatesLocation: 'Dach, wysokosc ok. 4m',
        crewWorkLimitations: 'Praca tylko 08:00-16:00',
        itemsToTake: 'Rury miedziane',
        itemsToWarehouse: 'Agregat 1x',
        additionalInformation: 'Na miejscu bedzie kierownik lokalu',
      },
    },
  )
  expect(technicalUpdateResponse.status()).toBe(200)

  const markReadyResponse = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${created.orderId}/transitions/CompleteTechnicalDataBefore72h`,
    {
      headers: await apiAuthHeaders(specialistToken),
    },
  )
  expect(markReadyResponse.status()).toBe(200)

  const assignResponse = await request.post(`${API_BASE_URL}/api/orders-v2/orders/${created.orderId}/subcontractor-assignment`, {
    headers: await apiAuthHeaders(coordinatorToken),
    data: { subcontractorId: fixture.subcontractorId },
  })
  expect(assignResponse.status()).toBe(200)

  const coordinatorStageResponse = await request.put(
    `${API_BASE_URL}/api/orders-v2/orders/${created.orderId}/stages/ZbieranieInformacji`,
    {
      headers: await apiAuthHeaders(coordinatorToken),
      data: { estimatedAmount: '2500' },
    },
  )
  expect(coordinatorStageResponse.status()).toBe(200)

  return created.orderId
}

test('Podwykonawca: widzi przypisane zlecenie na dashboardzie', async ({ page, request }) => {
  const fixture = await prepareSubcontractorFixture(request)
  await createAndAssignOrder(request, fixture)

  await loginUi(page, fixture.subcontractorLogin, fixture.subcontractorPassword)
  await page.goto('/orders-v2/subcontractor')

  await expect(page.getByTestId('orders-v2-column-priority')).toHaveCount(0)
  await expect(page.getByRole('columnheader', { name: 'Braki' })).toHaveCount(0)
  await page.getByTestId('orders-v2-filter-requiresAction').click()
  await expect(page.getByTestId('orders-v2-row')).toHaveCount(1)
})

test('Podwykonawca: walidacja brakujacego brygadzisty i pracownikow', async ({ page, request }) => {
  const fixture = await prepareSubcontractorFixture(request)
  await createAndAssignOrder(request, fixture)

  await loginUi(page, fixture.subcontractorLogin, fixture.subcontractorPassword)
  await page.goto('/orders-v2/subcontractor')
  await page.getByTestId('orders-v2-open-details').click()

  await page.getByTestId('orders-v2-subcontractor-confirm-crew').click()
  await expect(page.getByTestId('orders-v2-subcontractor-crew-error')).toBeVisible()
})

test('Podwykonawca: uzupelnia obsade i zatwierdza komplet', async ({ page, request }) => {
  const fixture = await prepareSubcontractorFixture(request)
  const orderId = await createAndAssignOrder(request, fixture)

  await loginUi(page, fixture.subcontractorLogin, fixture.subcontractorPassword)
  await page.goto('/orders-v2/subcontractor/workers')
  await expect(page.getByTestId('orders-v2-subcontractor-workers-page')).toBeVisible()

  const worker1Email = `ala.${Date.now()}@example.com`
  const worker2Email = `ola.${Date.now()}@example.com`

  await page.getByTestId('orders-v2-worker-add').click()
  await page.getByTestId('orders-v2-worker-first-name').fill('Ala')
  await page.getByTestId('orders-v2-worker-last-name').fill('Monter')
  await page.getByTestId('orders-v2-worker-phone').fill('+48 700 111 222')
  await page.getByTestId('orders-v2-worker-email').fill(worker1Email)
  await page.getByTestId('orders-v2-worker-submit').click()
  await expect(page.getByTestId('orders-v2-personnel-generated-password')).toBeVisible()
  await expect(page.getByTestId(`orders-v2-worker-row-${worker1Email}`)).toBeVisible()

  await page.getByTestId('orders-v2-worker-add').click()
  await page.getByTestId('orders-v2-worker-first-name').fill('Ola')
  await page.getByTestId('orders-v2-worker-last-name').fill('Monter')
  await page.getByTestId('orders-v2-worker-phone').fill('+48 700 333 444')
  await page.getByTestId('orders-v2-worker-email').fill(worker2Email)
  await page.getByTestId('orders-v2-worker-submit').click()
  await expect(page.getByTestId(`orders-v2-worker-row-${worker2Email}`)).toBeVisible()

  await page.goto('/orders-v2/subcontractor')
  await page.getByTestId('orders-v2-open-details').click()

  await page.getByTestId('orders-v2-subcontractor-workers-toggle').click()
  const workerOptions = page.locator('[data-testid^="orders-v2-subcontractor-worker-option-"]')
  await expect(workerOptions).toHaveCount(2)
  await workerOptions.first().locator('input').check()
  await workerOptions.nth(1).locator('input').check()
  await page.getByTestId('orders-v2-subcontractor-foreman').selectOption({ label: 'Ala Monter' })
  await page.getByTestId('orders-v2-subcontractor-confirm-crew').click()

  await expect(page.getByTestId('orders-v2-subcontractor-crew-completed')).toBeVisible()

  await page.goto('/orders-v2/subcontractor')
  await page.getByTestId('orders-v2-filter-requiresAction').click()
  await expect(page.getByTestId('orders-v2-row')).toHaveCount(0)

  await page.getByRole('button', { name: 'Wyloguj' }).click()
  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto('/orders-v2/coordinator')
  await page.getByTestId('orders-v2-filter-requiresAction').click()
  const coordinatorRow = page.locator(`[data-testid="orders-v2-row"][data-order-id="${orderId}"]`)
  await expect(coordinatorRow).toBeVisible()
  await expect(coordinatorRow).toHaveAttribute('data-crew-summary', 'Podwykonawca - ekipa gotowa')
})
