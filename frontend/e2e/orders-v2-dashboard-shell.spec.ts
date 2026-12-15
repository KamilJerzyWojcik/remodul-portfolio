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

type PreparedOrdersV2Dashboards = {
  specialistLogin: string
  specialistPassword: string
  coordinatorLogin: string
  coordinatorPassword: string
  subcontractorLogin: string
  subcontractorPassword: string
  contractorTenantId: string
  partnerId: string
  orderId: string
  todayIsoDate: string
}

type PreparedOrdersV2Priority = {
  coordinatorLogin: string
  coordinatorPassword: string
  exceptionOrderId: string
  standardOrderId: string
}

async function resetDb(request: APIRequestContext) {
  const resp = await request.post(`${API_BASE_URL}/api/test/reset`)
  expect(resp.status(), 'reset should succeed').toBe(204)
}

async function setClock(request: APIRequestContext, today: string | null) {
  const resp = await request.post(`${API_BASE_URL}/api/test/clock`, { data: { today } })
  expect(resp.status(), 'clock should be configurable').toBe(204)
}

async function getAccountIdByLogin(request: APIRequestContext, adminToken: CookieApiSession, login: string): Promise<string> {
  const resp = await request.get(`${API_BASE_URL}/api/admin/accounts`, {
    headers: await apiAuthHeaders(adminToken),
  })
  expect(resp.status(), 'list accounts should succeed').toBe(200)
  const accounts = (await resp.json()) as Array<{ accountId: string; login: string }>
  const found = accounts.find((x) => x.login === login)
  expect(found, `account '${login}' should exist`).toBeTruthy()
  return found?.accountId ?? ''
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

async function createAndSubmitOrder(
  request: APIRequestContext,
  specialistToken: CookieApiSession,
  payload: {
    executorCompanyId: string
    partnerId: string
    location: string
    sapNumber: string
    executionDate: string
    exceptionJustification?: string
    completeTechnicalData?: boolean
  },
): Promise<string> {
  const createOrderResp = await request.post(`${API_BASE_URL}/api/orders-v2/orders`, {
    headers: await apiAuthHeaders(specialistToken),
    data: {
      orderType: 'Demontaz',
      executorCompanyId: payload.executorCompanyId,
      partnerId: payload.partnerId,
      location: payload.location,
      sapNumber: payload.sapNumber,
      executionDate: payload.executionDate,
      exceptionMode: Boolean(payload.exceptionJustification),
      exceptionJustification: payload.exceptionJustification,
    },
  })
  expect(createOrderResp.status(), 'create order should succeed').toBe(201)
  const created = (await createOrderResp.json()) as { orderId: string }
  expect(created.orderId).toBeTruthy()

  const submitResp = await request.post(`${API_BASE_URL}/api/orders-v2/orders/${created.orderId}/transitions/SubmitMinimumData`, {
    headers: await apiAuthHeaders(specialistToken),
  })
  expect(submitResp.status(), 'submit minimum should succeed').toBe(200)

  if (payload.completeTechnicalData) {
    const technicalUpdate = await request.put(`${API_BASE_URL}/api/orders-v2/orders/${created.orderId}/stages/ZbieranieInformacji`, {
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
    })
    expect(technicalUpdate.status(), 'technical update should succeed').toBe(200)

    const markReadyResp = await request.post(
      `${API_BASE_URL}/api/orders-v2/orders/${created.orderId}/transitions/CompleteTechnicalDataBefore72h`,
      {
        headers: await apiAuthHeaders(specialistToken),
      },
    )
    expect(markReadyResp.status(), 'complete technical data should succeed').toBe(200)
  }

  return created.orderId
}

async function createCoordinatorWorker(
  request: APIRequestContext,
  coordinatorToken: CookieApiSession,
  payload: { firstName: string; lastName: string; phone: string; email: string },
): Promise<{ workerId: string }> {
  const response = await request.post(`${API_BASE_URL}/api/orders-v2/workers`, {
    headers: await apiAuthHeaders(coordinatorToken),
    data: payload,
  })
  expect(response.status(), 'create coordinator worker should succeed').toBe(201)
  return (await response.json()) as { workerId: string }
}

async function prepareDashboardsFixture(
  request: APIRequestContext,
  options?: { todayIsoDate?: string },
): Promise<PreparedOrdersV2Dashboards> {
  await resetDb(request)
  const todayIsoDate = options?.todayIsoDate ?? toIsoDate(new Date())
  await setClock(request, todayIsoDate)

  const suffix = Date.now().toString().slice(-6)
  const specialistPassword = 'HASLO2'
  const coordinatorPassword = 'HASLO4'
  const subcontractorPassword = 'HASLO5'
  const specialistLogin = `specialist_${suffix}`
  const coordinatorLogin = `coordinator_${suffix}`
  const subcontractorLogin = `subcontractor_${suffix}`
  const clientOwnerLogin = `client_owner_${suffix}`
  const contractorOwnerLogin = `contractor_owner_${suffix}`
  const partnerId = '4a6d8858-10c7-4c38-aefb-cf44f2a03201'
  const subcontractorId = 'b2b5f2f1-e807-42fa-9b39-d63f6b5ae111'

  const seedResp = await request.post(`${API_BASE_URL}/api/test/seed`, {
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
          password: specialistPassword,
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
          password: coordinatorPassword,
          role: 'Contractor',
          status: 'Active',
        },
        {
          companyName: 'Wykonawca Tenant',
          login: subcontractorLogin,
          password: subcontractorPassword,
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
  expect(seedResp.status(), 'seed should succeed').toBe(204)

  await ensureActiveContract(request, clientOwnerLogin, contractorOwnerLogin)

  const adminToken = await loginApi(request, 'admin', 'admin')
  const contractorTenantId = await getAccountIdByLogin(request, adminToken, contractorOwnerLogin)

  const specialistToken = await loginApi(request, specialistLogin, specialistPassword)
  const coordinatorToken = await loginApi(request, coordinatorLogin, coordinatorPassword)

  const createdOrderId = await createAndSubmitOrder(request, specialistToken, {
    executorCompanyId: contractorTenantId,
    partnerId,
    location: 'Warszawa, ul. Kwiatowa 2',
    sapNumber: 'SAP-001',
    executionDate: isoDateFromOffset(todayIsoDate, 9),
    completeTechnicalData: true,
  })

  const assignResp = await request.post(`${API_BASE_URL}/api/orders-v2/orders/${createdOrderId}/subcontractor-assignment`, {
    headers: await apiAuthHeaders(coordinatorToken),
    data: { subcontractorId },
  })
  expect(assignResp.status(), 'assign subcontractor should succeed').toBe(200)

  const coordinatorStageResp = await request.put(
    `${API_BASE_URL}/api/orders-v2/orders/${createdOrderId}/stages/ZbieranieInformacji`,
    {
      headers: await apiAuthHeaders(coordinatorToken),
      data: { estimatedAmount: '2500' },
    },
  )
  expect(coordinatorStageResp.status(), 'coordinator stage update should succeed').toBe(200)

  const specialistList = await request.get(`${API_BASE_URL}/api/orders-v2/orders`, {
    headers: await apiAuthHeaders(specialistToken),
  })
  expect(specialistList.status(), 'specialist list should succeed').toBe(200)
  const specialistRows = (await specialistList.json()) as Array<{ orderId: string }>
  expect(specialistRows.some((row) => row.orderId === createdOrderId)).toBeTruthy()

  const coordinatorList = await request.get(`${API_BASE_URL}/api/orders-v2/orders`, {
    headers: await apiAuthHeaders(coordinatorToken),
  })
  expect(coordinatorList.status(), 'coordinator list should succeed').toBe(200)
  const coordinatorRows = (await coordinatorList.json()) as Array<{ orderId: string }>
  expect(coordinatorRows.some((row) => row.orderId === createdOrderId)).toBeTruthy()

  return {
    specialistLogin,
    specialistPassword,
    coordinatorLogin,
    coordinatorPassword,
    subcontractorLogin,
    subcontractorPassword,
    contractorTenantId,
    partnerId,
    orderId: createdOrderId,
    todayIsoDate,
  }
}

async function preparePriorityFixture(
  request: APIRequestContext,
  options?: { todayIsoDate?: string },
): Promise<PreparedOrdersV2Priority> {
  await resetDb(request)
  const todayIsoDate = options?.todayIsoDate ?? toIsoDate(new Date())
  await setClock(request, todayIsoDate)

  const suffix = Date.now().toString().slice(-6)
  const specialistLogin = `specialist_${suffix}`
  const coordinatorLogin = `coordinator_${suffix}`
  const clientOwnerLogin = `client_owner_${suffix}`
  const contractorOwnerLogin = `contractor_owner_${suffix}`
  const partnerId = '4a6d8858-10c7-4c38-aefb-cf44f2a03201'

  const seedResp = await request.post(`${API_BASE_URL}/api/test/seed`, {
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
    },
  })
  expect(seedResp.status(), 'seed should succeed').toBe(204)

  await ensureActiveContract(request, clientOwnerLogin, contractorOwnerLogin)

  const adminToken = await loginApi(request, 'admin', 'admin')
  const contractorTenantId = await getAccountIdByLogin(request, adminToken, contractorOwnerLogin)

  const specialistToken = await loginApi(request, specialistLogin, 'HASLO2')
  const exceptionOrderId = await createAndSubmitOrder(request, specialistToken, {
    executorCompanyId: contractorTenantId,
    partnerId,
    location: 'Warszawa, ul. Wyjatkowa 2',
    sapNumber: 'SAP-PRIO-EXCEPTION',
    executionDate: isoDateFromOffset(todayIsoDate, 2),
    exceptionJustification: 'Pilna obsluga awarii',
  })
  const standardOrderId = await createAndSubmitOrder(request, specialistToken, {
    executorCompanyId: contractorTenantId,
    partnerId,
    location: 'Warszawa, ul. Standardowa 9',
    sapNumber: 'SAP-PRIO-STANDARD',
    executionDate: isoDateFromOffset(todayIsoDate, 16),
  })

  return {
    coordinatorLogin,
    coordinatorPassword: 'HASLO4',
    exceptionOrderId,
    standardOrderId,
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

test('Specjalista dashboard shell: list, filter czeka na koordynatora i przejscie do detalu', async ({ page, request }) => {
  const fixture = await prepareDashboardsFixture(request)

  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)
  await page.goto('/orders-v2/specialist')

  await expect(page.getByTestId('orders-v2-dashboard-specialist')).toBeVisible()
  await page.getByTestId('orders-v2-specialist-filter-waitingCoordinator').click()
  await expect(page.getByTestId('orders-v2-specialist-work-inbox-row')).toHaveCount(1)
  await page.getByTestId('orders-v2-specialist-open-details').click()
  await expect(page.getByTestId('orders-v2-details-page')).toBeVisible()
})

test('Specjalista dashboard shell: widzi termin, SLA i obsluge brakow bez priorytetu i nastepnej akcji', async ({ page, request }) => {
  const fixture = await prepareDashboardsFixture(request)

  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)
  await page.goto('/orders-v2/specialist')
  await page.getByTestId('theme-toggle').click()

  await expect(page.getByTestId('orders-v2-specialist-column-date')).toBeVisible()
  await expect(page.getByTestId('orders-v2-specialist-column-missing')).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'Data dodania' })).toHaveCount(0)
  await expect(page.getByRole('columnheader', { name: 'Priorytet' })).toHaveCount(0)
  await expect(page.getByRole('columnheader', { name: 'Nastepna akcja' })).toHaveCount(0)
  await expect(page.getByTestId('orders-v2-column-priority')).toHaveCount(0)
  await expect(page.getByTestId('orders-v2-column-next-action')).toHaveCount(0)

  const row = page.getByTestId('orders-v2-specialist-work-inbox-row').first()
  await expect(row.getByTestId('orders-v2-specialist-sla-badge')).toBeVisible()
  await expect(row.getByTestId('orders-v2-priority-badge')).toHaveCount(0)
  await expect(row.getByTestId('orders-v2-next-action-label')).toHaveCount(0)
})

test('Specjalista dashboard shell: sidebar pokazuje Dashboard + Partnerzy + Magazynierzy', async ({ page, request }) => {
  const fixture = await prepareDashboardsFixture(request)

  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)
  await page.goto('/orders-v2/specialist')

  await expect(page.getByTestId('nav-orders-v2-specialist-dashboard')).toBeVisible()
  await expect(page.getByTestId('nav-orders-v2-specialist-calendar')).toBeVisible()
  await expect(page.getByTestId('nav-orders-v2-specialist-partners')).toBeVisible()
  await expect(page.getByTestId('nav-orders-v2-specialist-warehousemen')).toBeVisible()
  await expect(page.getByTestId('nav-client')).toHaveCount(0)
  await expect(page.getByTestId('nav-client-contracts')).toHaveCount(0)
  await expect(page.getByTestId('nav-orders-v2-client-specialists')).toHaveCount(0)
})

test('Magazynier po logowaniu trafia do przewidywalnego widoku bez dostepu', async ({ page, request }) => {
  const fixture = await prepareDashboardsFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const warehousemanEmail = `warehouseman_e2e_${Date.now()}@example.com`

  const createWarehouseman = await request.post(`${API_BASE_URL}/api/orders-v2/warehousemen`, {
    headers: await apiAuthHeaders(specialistToken),
    data: {
      firstName: 'E2E',
      lastName: 'Magazynier',
      phone: '+48 700 401 200',
      email: warehousemanEmail,
    },
  })
  expect(createWarehouseman.status()).toBe(201)
  const createdWarehouseman = (await createWarehouseman.json()) as { generatedPassword: string }
  expect(createdWarehouseman.generatedPassword).toBeTruthy()

  await loginUi(page, warehousemanEmail, createdWarehouseman.generatedPassword)

  await expect(page).toHaveURL(/\/orders-v2\/no-access$/)
  await expect(page.getByTestId('orders-v2-no-access-page')).toBeVisible()
  await expect(page.getByTestId('nav-orders-v2-specialist-dashboard')).toHaveCount(0)
  await expect(page.getByTestId('nav-client')).toHaveCount(0)
})

test('Specjalista dashboard shell: wejscie na /client czyści sesję aktora Orders i wraca do /login', async ({ page, request }) => {
  const fixture = await prepareDashboardsFixture(request)

  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)
  await page.goto('/client')

  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByTestId('login-submit')).toBeVisible()
})

test('Specjalista: kalendarz jest dostepny z sidebaru', async ({ page, request }) => {
  const fixture = await prepareDashboardsFixture(request)

  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)
  await page.goto('/orders-v2/specialist')
  await page.getByTestId('nav-orders-v2-specialist-calendar').click()

  await expect(page).toHaveURL(/\/orders-v2\/specialist\/calendar$/)
  await expect(page.getByTestId('orders-v2-planning-landing')).toBeVisible()
  await expect(page.getByTestId('orders-v2-planning-calendar')).toBeVisible()
})

test('Koordynator dashboard shell: list, filter i przejscie do detalu', async ({ page, request }) => {
  const fixture = await prepareDashboardsFixture(request)

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto('/orders-v2/coordinator')

  await expect(page.getByTestId('orders-v2-dashboard-coordinator')).toBeVisible()
  await page.getByTestId('orders-v2-filter-requiresAction').click()
  await expect(page.getByTestId('orders-v2-row')).toHaveCount(1)
  await page.getByTestId('orders-v2-row').first().getByTestId('orders-v2-open-details').click()
  await expect(page.getByTestId('coordinator-flow-page')).toBeVisible()
})

test('Koordynator dashboard shell: widzi blokery, ekipe i nastepny krok na liscie', async ({ page, request }) => {
  const fixture = await prepareDashboardsFixture(request)

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto('/orders-v2/coordinator')
  await page.getByTestId('theme-toggle').click()

  await expect(page.getByRole('heading', { name: 'Zlecenia koordynatora' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'Data dodania' })).toHaveCount(0)
  await expect(page.getByRole('columnheader', { name: 'Blokuje' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'Ekipa' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'Nastepna akcja' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'Braki' })).toHaveCount(0)
  await expect(page.getByRole('columnheader', { name: 'Priorytet' })).toHaveCount(0)
  await expect(page.getByTestId('orders-v2-column-priority')).toHaveCount(0)
  await expect(page.getByTestId('orders-v2-column-next-action')).toBeVisible()
  await expect(page.getByTestId('orders-v2-column-crew-status')).toHaveCount(0)
  const row = page.getByTestId('orders-v2-row').first()
  await expect(row.getByTestId('orders-v2-row-crew-status')).toHaveCount(0)
  await expect(row.getByTestId('orders-v2-priority-badge')).toHaveCount(0)
  await expect(row.getByTestId('orders-v2-next-action-label')).toBeVisible()
  await expect(row).toHaveAttribute('data-primary-status')
  await expect(row).toHaveAttribute('data-blocker')
  await expect(row).toHaveAttribute('data-crew-summary')
})

test('Koordynator dashboard shell: sortuje inbox wedlug operacyjnego priorytetu', async ({ page, request }) => {
  const fixture = await preparePriorityFixture(request)

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto('/orders-v2/coordinator')
  await page.getByTestId('orders-v2-filter-requiresAction').click()

  await expect(page.getByTestId('orders-v2-row')).toHaveCount(2)
  await expect(page.getByTestId('orders-v2-row').first()).toHaveAttribute('data-order-id', fixture.exceptionOrderId)
  await expect(page.getByTestId('orders-v2-row').nth(1)).toHaveAttribute('data-order-id', fixture.standardOrderId)
})

test('Koordynator dashboard shell: wejscie na /contractor czyści sesję aktora Orders i wraca do /login', async ({ page, request }) => {
  const fixture = await prepareDashboardsFixture(request)

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto('/contractor')

  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByTestId('login-submit')).toBeVisible()
})

test('Koordynator: po logowaniu laduje sie kalendarz jako pierwszy widok', async ({ page, request }) => {
  const fixture = await prepareDashboardsFixture(request)

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)

  await expect(page).toHaveURL(/\/orders-v2\/coordinator\/calendar$/)
  await expect(page.getByTestId('orders-v2-dispatch-board')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Radar koordynatora' })).toBeVisible()
  await expect(page.getByTestId('orders-v2-dispatch-reaction-strip')).toBeVisible()
})

test('Koordynator: kalendarz pokazuje operacyjna plansze z laneami i prawym panelem', async ({ page, request }) => {
  const fixture = await prepareDashboardsFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)

  const delegateOrderId = await createAndSubmitOrder(request, specialistToken, {
    executorCompanyId: fixture.contractorTenantId,
    partnerId: fixture.partnerId,
    location: 'Warszawa, ul. Delegowana 12',
    sapNumber: 'SAP-DELEGATE-01',
    executionDate: isoDateFromOffset(fixture.todayIsoDate, 10),
    completeTechnicalData: true,
  })

  const crewGapOrderId = await createAndSubmitOrder(request, specialistToken, {
    executorCompanyId: fixture.contractorTenantId,
    partnerId: fixture.partnerId,
    location: 'Warszawa, ul. Obsadowa 18',
    sapNumber: 'SAP-CREW-GAP-01',
    executionDate: isoDateFromOffset(fixture.todayIsoDate, 11),
    completeTechnicalData: true,
  })

  const assignResponse = await request.post(`${API_BASE_URL}/api/orders-v2/orders/${crewGapOrderId}/subcontractor-assignment`, {
    headers: await apiAuthHeaders(coordinatorToken),
    data: { subcontractorId: 'b2b5f2f1-e807-42fa-9b39-d63f6b5ae111' },
  })
  expect(assignResponse.status(), 'assign subcontractor for crew-gap order should succeed').toBe(200)

  const estimateResponse = await request.put(`${API_BASE_URL}/api/orders-v2/orders/${crewGapOrderId}/stages/ZbieranieInformacji`, {
    headers: await apiAuthHeaders(coordinatorToken),
    data: { estimatedAmount: '3200' },
  })
  expect(estimateResponse.status(), 'estimate-only update for delegated crew-gap order should succeed').toBe(200)

  const readyOrderId = await createAndSubmitOrder(request, specialistToken, {
    executorCompanyId: fixture.contractorTenantId,
    partnerId: fixture.partnerId,
    location: 'Warszawa, ul. Startowa 8',
    sapNumber: 'SAP-READY-01',
    executionDate: isoDateFromOffset(fixture.todayIsoDate, 12),
    completeTechnicalData: true,
  })

  const worker = await createCoordinatorWorker(request, coordinatorToken, {
    firstName: 'Jan',
    lastName: 'Gotowy',
    phone: '+48 600 111 222',
    email: `worker_ready_${Date.now()}@example.com`,
  })

  const readyForExecutionResponse = await request.put(
    `${API_BASE_URL}/api/orders-v2/orders/${readyOrderId}/stages/ZbieranieInformacji`,
    {
      headers: await apiAuthHeaders(coordinatorToken),
      data: {
        estimatedAmount: '4100',
        foremanWorkerId: worker.workerId,
        workerIds: [worker.workerId],
      },
    },
  )
  expect(readyForExecutionResponse.status(), 'save ready-for-execution coordinator data should succeed').toBe(200)

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)

  await expect(page).toHaveURL(/\/orders-v2\/coordinator\/calendar$/)
  await expect(page.getByTestId('orders-v2-dispatch-board')).toBeVisible()
  await expect(page.getByTestId('orders-v2-dispatch-reaction-unassigned')).toContainText('3')
  await expect(page.getByTestId('orders-v2-dispatch-reaction-missingData')).toContainText('3')
  await expect(page.getByTestId('orders-v2-dispatch-lane-unassigned')).toContainText('Nieobsadzone')
  await expect(page.getByTestId(`orders-v2-dispatch-lane-${worker.workerId}`)).toContainText('Jan Gotowy')
  await expect(page.getByTestId(`orders-v2-dispatch-card-${fixture.orderId}`)).toBeVisible()
  await expect(page.getByTestId(`orders-v2-dispatch-card-${delegateOrderId}`)).toBeVisible()
  await expect(page.getByTestId(`orders-v2-dispatch-card-${crewGapOrderId}`)).toBeVisible()
  await page.getByTestId(`orders-v2-dispatch-card-${readyOrderId}`).click()
  await expect(page.getByTestId('orders-v2-dispatch-order-panel')).toContainText('ZLV2-')
  await expect(page.getByTestId('orders-v2-dispatch-primary-cta')).toHaveAttribute(
    'href',
    `/orders-v2/orders/${readyOrderId}?returnTo=coordinator-calendar#coordinator-execution-start`,
  )
})

test('Podwykonawca dashboard shell: list, filter i przejscie do detalu', async ({ page, request }) => {
  const fixture = await prepareDashboardsFixture(request)

  await loginUi(page, fixture.subcontractorLogin, fixture.subcontractorPassword)
  await page.goto('/orders-v2/subcontractor')

  await expect(page.getByTestId('orders-v2-subcontractor-dashboard')).toBeVisible()
  await expect(page.getByTestId('nav-orders-v2-subcontractor-calendar')).toBeVisible()
  await expect(page.getByTestId('nav-contractor-contracts')).toHaveCount(0)
  await expect(page.getByTestId('nav-contractor-foremen')).toHaveCount(0)
  await page.getByTestId('orders-v2-filter-requiresAction').click()
  await expect(page.getByTestId('orders-v2-row')).toHaveCount(1)
  await page.getByTestId('orders-v2-open-details').click()
  await expect(page.getByTestId('orders-v2-details-page')).toBeVisible()
})

test('Podwykonawca dashboard shell: widzi status obsady na liscie', async ({ page, request }) => {
  const fixture = await prepareDashboardsFixture(request)

  await loginUi(page, fixture.subcontractorLogin, fixture.subcontractorPassword)
  await page.goto('/orders-v2/subcontractor')

  await expect(page.getByTestId('orders-v2-column-priority')).toHaveCount(0)
  await expect(page.getByRole('columnheader', { name: 'Braki' })).toHaveCount(0)
  await expect(page.getByTestId('orders-v2-column-crew-status')).toBeVisible()
  await expect(page.getByTestId('orders-v2-row').first().getByTestId('orders-v2-row-crew-status')).toBeVisible()
})

test('Podwykonawca dashboard shell: widzi tylko przypisane i traci widok natychmiast po odpieciu', async ({ page, request }) => {
  const fixture = await prepareDashboardsFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const subcontractorToken = await loginApi(request, fixture.subcontractorLogin, fixture.subcontractorPassword)

  const unassignedOrderId = await createAndSubmitOrder(request, specialistToken, {
    executorCompanyId: fixture.contractorTenantId,
    partnerId: fixture.partnerId,
    location: 'Warszawa, ul. Nieprzypisana 10',
    sapNumber: 'SAP-UNASSIGNED-01',
    executionDate: isoDateFromOffset(fixture.todayIsoDate, 10),
  })

  await loginUi(page, fixture.subcontractorLogin, fixture.subcontractorPassword)
  await page.goto('/orders-v2/subcontractor')
  await expect(page.getByTestId('orders-v2-row')).toHaveCount(1)
  await expect(page.getByTestId('orders-v2-row').first()).toHaveAttribute('data-order-id', fixture.orderId)

  const directOpen = await page.request.get(`${API_BASE_URL}/api/orders-v2/orders/${unassignedOrderId}`, {
    headers: await apiAuthHeaders(subcontractorToken),
  })
  expect(directOpen.status(), 'podwykonawca should not read unassigned order details').toBe(403)

  const revokeResponse = await request.post(`${API_BASE_URL}/api/orders-v2/orders/${fixture.orderId}/subcontractor-assignment/revoke`, {
    headers: await apiAuthHeaders(coordinatorToken),
  })
  expect(revokeResponse.status(), 'revoke subcontractor should succeed').toBe(200)

  await page.reload()
  await expect(page.getByTestId('orders-v2-row')).toHaveCount(0)
})

test('Podwykonawca dashboard shell: wejscie na /contractor czyści sesję aktora Orders i wraca do /login', async ({ page, request }) => {
  const fixture = await prepareDashboardsFixture(request)

  await loginUi(page, fixture.subcontractorLogin, fixture.subcontractorPassword)
  await page.goto('/contractor')

  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByTestId('login-submit')).toBeVisible()
})

test('Podwykonawca: kalendarz jest dostepny z sidebaru', async ({ page, request }) => {
  const fixture = await prepareDashboardsFixture(request)

  await loginUi(page, fixture.subcontractorLogin, fixture.subcontractorPassword)
  await page.goto('/orders-v2/subcontractor')
  await page.getByTestId('nav-orders-v2-subcontractor-calendar').click()

  await expect(page).toHaveURL(/\/orders-v2\/subcontractor\/calendar$/)
  await expect(page.getByTestId('orders-v2-planning-landing')).toBeVisible()
  await expect(page.getByTestId('orders-v2-planning-role')).toContainText('Podwykonawca')
})
