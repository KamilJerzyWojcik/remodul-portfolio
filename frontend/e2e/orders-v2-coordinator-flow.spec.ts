import { type APIRequestContext, type Page, expect, test } from '@playwright/test'
import { apiAuthHeaders, loginApi, type CookieApiSession } from './helpers/apiSession'
import { uploadSignedModernizationProtocolAsPartner } from './helpers/coordinator'
import {
  completeDuringStepForForeman,
  createDuringObjectForForeman,
  submitBeforePhotosForForeman,
  submitK3AfterEvidenceForForeman,
} from './helpers/foremanWorkflow'

const API_BASE_URL = process.env.E2E_API_BASE_URL ?? 'http://localhost:5130'

type CoordinatorFixture = {
  specialistLogin: string
  specialistPassword: string
  coordinatorLogin: string
  coordinatorPassword: string
  partnerLogin: string
  partnerPassword: string
  foremanActorLogin: string
  foremanActorPassword: string
  foremanWorkerId: string
  contractorTenantId: string
  partnerId: string
  subcontractorId: string
  todayIsoDate: string
}

function fromIsoDate(isoDate: string): Date {
  const [yearRaw, monthRaw, dayRaw] = isoDate.split('-')
  return new Date(Number(yearRaw), Number(monthRaw) - 1, Number(dayRaw))
}

function toIsoDate(value: Date): string {
  const year = value.getFullYear()
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function isoDateFromOffset(baseIsoDate: string, days: number): string {
  const next = fromIsoDate(baseIsoDate)
  next.setDate(next.getDate() + days)
  return toIsoDate(next)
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

async function prepareCoordinatorFixture(request: APIRequestContext): Promise<CoordinatorFixture> {
  await resetDb(request)
  const todayIsoDate = toIsoDate(new Date())
  await setClock(request, todayIsoDate)

  const suffix = Date.now().toString().slice(-6)
  const specialistLogin = `specialist_${suffix}`
  const coordinatorLogin = `coordinator_${suffix}`
  const foremanActorLogin = `worker_actor_${suffix}@example.com`
  const clientOwnerLogin = `client_owner_${suffix}`
  const contractorOwnerLogin = `contractor_owner_${suffix}`
  const partnerId = '4a6d8858-10c7-4c38-aefb-cf44f2a03201'
  const partnerLogin = `partner_${suffix}@example.com`
  const subcontractorId = 'b2b5f2f1-e807-42fa-9b39-d63f6b5ae111'
  const foremanWorkerId = '11111111-1111-1111-1111-111111111111'

  const seedResponse = await request.post(`${API_BASE_URL}/api/test/seed`, {
    data: {
      accounts: [
        { companyName: 'Klient Tenant', login: clientOwnerLogin, password: 'HASLO1', role: 'Client', status: 'Active' },
        { companyName: 'Klient Tenant', login: specialistLogin, password: 'HASLO2', role: 'Client', status: 'Active' },
        { companyName: 'Wykonawca Tenant', login: contractorOwnerLogin, password: 'HASLO3', role: 'Contractor', status: 'Active' },
        { companyName: 'Wykonawca Tenant', login: coordinatorLogin, password: 'HASLO4', role: 'Contractor', status: 'Active' },
        { companyName: 'Wykonawca Tenant', login: foremanActorLogin, password: 'HASLO5', role: 'Contractor', status: 'Active' },
      ],
      partnerships: [{ clientLogin: clientOwnerLogin, contractorLogin: contractorOwnerLogin }],
      ordersV2Profiles: [
        { login: specialistLogin, ordersRole: 'Specjalista', tenantLogin: clientOwnerLogin },
        { login: coordinatorLogin, ordersRole: 'Koordynator', tenantLogin: contractorOwnerLogin },
        { login: foremanActorLogin, ordersRole: 'Pracownik', tenantLogin: contractorOwnerLogin },
      ],
      ordersV2Partners: [
        {
          id: partnerId,
          clientLogin: clientOwnerLogin,
          firstName: 'Anna',
          lastName: 'Partner',
          phone: '+48 500 400 300',
          email: partnerLogin,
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
      ordersV2Workers: [
        {
          id: foremanWorkerId,
          contractorLogin: contractorOwnerLogin,
          firstName: 'Jan',
          lastName: 'Monter',
          phone: '+48 700 111 001',
          email: foremanActorLogin,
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
    partnerLogin,
    partnerPassword: 'HASLO-PARTNER',
    foremanActorLogin,
    foremanActorPassword: 'HASLO5',
    foremanWorkerId,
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

async function createOrderBySpecialist(
  request: APIRequestContext,
  specialistToken: CookieApiSession,
  fixture: CoordinatorFixture,
  payload: {
    executionDate: string
    sapNumber: string
    location: string
    exceptionJustification?: string
    completeTechnicalData?: boolean
  },
): Promise<string> {
  const createResponse = await request.post(`${API_BASE_URL}/api/orders-v2/orders`, {
    headers: await apiAuthHeaders(specialistToken),
    data: {
      orderType: 'Demontaz',
      executorCompanyId: fixture.contractorTenantId,
      partnerId: fixture.partnerId,
      executionDate: payload.executionDate,
      sapNumber: payload.sapNumber,
      location: payload.location,
      exceptionMode: Boolean(payload.exceptionJustification),
      exceptionJustification: payload.exceptionJustification,
    },
  })
  expect(createResponse.status()).toBe(201)
  const created = (await createResponse.json()) as { orderId: string }

  const submitResponse = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${created.orderId}/transitions/SubmitMinimumData`,
    { headers: await apiAuthHeaders(specialistToken) },
  )
  expect(submitResponse.status()).toBe(200)

  if (payload.completeTechnicalData) {
    await updateSpecialistTechnicalData(request, specialistToken, created.orderId)
    const markReady = await request.post(
      `${API_BASE_URL}/api/orders-v2/orders/${created.orderId}/transitions/CompleteTechnicalDataBefore72h`,
      { headers: await apiAuthHeaders(specialistToken) },
    )
    expect(markReady.status()).toBe(200)
  }

  return created.orderId
}

async function updateSpecialistTechnicalData(
  request: APIRequestContext,
  specialistToken: CookieApiSession,
  orderId: string,
  overrides: Record<string, unknown> = {},
) {
  const updateResponse = await request.put(`${API_BASE_URL}/api/orders-v2/orders/${orderId}/stages/ZbieranieInformacji`, {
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
      warehouseTransportRequired: false,
      itemsToWarehouse: 'Agregat 1x',
      additionalInformation: 'Na miejscu bedzie kierownik lokalu',
      ...overrides,
    },
  })
  expect(updateResponse.status()).toBe(200)
}

async function uploadSpecialistTechnicalPdf(
  request: APIRequestContext,
  specialistToken: CookieApiSession,
  orderId: string,
  technology: 'old' | 'new',
  fileName: string,
) {
  const response = await request.post(`${API_BASE_URL}/api/orders-v2/orders/${orderId}/technical-pdf/${technology}`, {
    headers: await apiAuthHeaders(specialistToken),
    multipart: {
      file: {
        name: fileName,
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4\n%%EOF'),
      },
    },
  })
  expect(response.status()).toBe(200)
}

async function enableClientWarehouseTransport(
  request: APIRequestContext,
  specialistToken: CookieApiSession,
  orderId: string,
) {
  const createWarehousemanResponse = await request.post(`${API_BASE_URL}/api/orders-v2/warehousemen`, {
    headers: await apiAuthHeaders(specialistToken),
    data: {
      firstName: 'Jan',
      lastName: 'Magazynier',
      phone: '+48 700 222 101',
      email: `warehouseman_e2e_${Date.now()}@example.com`,
    },
  })
  expect(createWarehousemanResponse.status()).toBe(201)
  const warehouseman = (await createWarehousemanResponse.json()) as { warehousemanId: string }

  await updateSpecialistTechnicalData(request, specialistToken, orderId, {
    warehouseTransportRequired: true,
    itemsToWarehouse: '2 regaly biale, lada, komplet wieszakow do strefy A',
    warehousemanId: warehouseman.warehousemanId,
    warehouseRequestedObjects: [
      { name: 'Regały suche', quantity: 3 },
    ],
  })

  const markReady = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${orderId}/transitions/CompleteTechnicalDataBefore72h`,
    { headers: await apiAuthHeaders(specialistToken) },
  )
  expect(markReady.status()).toBe(200)
}

async function createCoordinatorWorker(
  request: APIRequestContext,
  coordinatorToken: CookieApiSession,
  payload: { firstName: string; lastName: string; phone: string; email: string },
): Promise<{ workerId: string; firstName: string; lastName: string }> {
  const response = await request.post(`${API_BASE_URL}/api/orders-v2/workers`, {
    headers: await apiAuthHeaders(coordinatorToken),
    data: payload,
  })
  expect(response.status()).toBe(201)
  return (await response.json()) as { workerId: string; firstName: string; lastName: string }
}

async function openCoordinatorOrder(page: Page, fixture: CoordinatorFixture) {
  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto('/orders-v2/coordinator')
  const visibleDetailsAction = page.locator('[data-testid="orders-v2-open-details"]:visible').first()
  await expect(visibleDetailsAction).toBeVisible()
  await visibleDetailsAction.click()
  await expect(page.getByTestId('coordinator-flow-page')).toBeVisible()
  await expect(page.locator('body')).not.toContainText('ordersV2.coordinatorFlow.')
}

function waitForCoordinatorTimelineRefresh(page: Page, orderId: string) {
  return page.waitForResponse((response) =>
    response.url().includes(`/api/orders-v2/orders/${orderId}/coordinator-timeline`) && response.status() === 200,
  )
}

function collectCoordinatorPageIssues(page: Page): string[] {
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

function createJpgFixture(fileName: string) {
  return {
    name: fileName,
    mimeType: 'image/jpeg',
    buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0xff, 0xd9]),
  }
}

function isIgnoredRequestFailure(url: string, errorText: string): boolean {
  return errorText.includes('net::ERR_ABORTED') && (
    url.includes('/foreman-workflow')
    || url.includes('/hubs/orders-v2')
    || url.includes('/foreman-media/')
    || (url.includes('/work-documentation/cro-gas/') && url.endsWith('/preview'))
    || /\/api\/orders-v2\/orders\/[0-9a-f-]+$/i.test(url)
  )
}

function isIgnoredConsoleError(text: string): boolean {
  return text === 'Failed to load resource: the server responded with a status of 404 (Not Found)'
}

function isIgnoredPageResponse(url: string, status: number): boolean {
  if (status === 401 && url.endsWith('/api/auth/me')) {
    return true
  }

  if (status === 404 && url.includes('/hubs/orders-v2')) {
    return true
  }

  return status === 404 && url.endsWith('/favicon.ico')
}

async function saveEstimateAndOwnCrew(
  page: Page,
  foremanWorkerId: string,
  workers: Array<{ workerId: string; search: string }>,
  estimatedAmount = '2100',
  options?: { collectGasForCro?: boolean },
) {
  await expect(page.getByTestId('coordinator-flow-step-estimate')).toBeVisible()
  await page.getByTestId('coordinator-flow-estimated-amount').fill(estimatedAmount)
  if (options?.collectGasForCro) {
    await page.getByTestId('coordinator-flow-collect-gas-for-cro').click()
  }
  await page.getByTestId('coordinator-flow-estimate-save').click()

  await expect(page.getByTestId('coordinator-flow-step-crew-assignment')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-foreman-select')).toHaveCount(0)
  await expect(page.getByTestId('coordinator-flow-worker-search')).toHaveCount(0)
  await page.getByTestId('coordinator-flow-crew-edit-open').click()
  await expect(page.getByTestId('coordinator-flow-worker-search')).toBeVisible()
  for (const worker of workers) {
    await page.getByTestId('coordinator-flow-worker-search').fill(worker.search)
    const workerId = worker.workerId
    await expect(page.getByTestId(`coordinator-flow-worker-card-${workerId}`)).toBeVisible()
    await page.getByTestId(`coordinator-flow-worker-toggle-${workerId}`).click()
    await expect(page.getByTestId(`coordinator-flow-selected-worker-${workerId}`)).toBeVisible()
  }
  const foremanBadge = page.getByTestId(`coordinator-flow-worker-foreman-badge-${foremanWorkerId}`)
  if (!(await foremanBadge.isVisible())) {
    await page.getByTestId(`coordinator-flow-foreman-choice-${foremanWorkerId}`).click()
  }
  await expect(foremanBadge).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-crew-summary')).toContainText('Brygadzista')
  await page.getByTestId('coordinator-flow-crew-edit-done').click()
  await page.getByTestId('coordinator-flow-crew-save').click()
}

test('Koordynator: zapisuje obiekty magazynowe i utylizacyjne i pokazuje oba w podsumowaniu', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const orderId = await createOrderBySpecialist(request, specialistToken, fixture, {
    executionDate: isoDateFromOffset(fixture.todayIsoDate, 15),
    sapNumber: 'SAP-WAREHOUSE-OBJECTS-E2E-1',
    location: 'Warszawa, ul. Magazynowa 21',
  })
  await enableClientWarehouseTransport(request, specialistToken, orderId)

  const pageIssues = collectCoordinatorPageIssues(page)
  await openCoordinatorOrder(page, fixture)

  await expect(page.getByTestId('coordinator-flow-step-warehouse-objects')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-warehouse-specialist-context')).toContainText(
    '2 regaly biale, lada, komplet wieszakow do strefy A',
  )
  await expect(page.getByTestId('coordinator-flow-warehouse-specialist-requested')).toContainText('Regały suche')
  await expect(page.getByTestId('coordinator-flow-warehouse-specialist-requested')).toContainText('3')
  await expect(page.getByTestId('coordinator-flow-warehouse-object-0')).toHaveValue('Regały suche')
  await expect(page.getByTestId('coordinator-flow-warehouse-object-quantity-0')).toHaveValue('3')
  await expect(page.getByTestId('orders-v2-warehouse-delivery-objects-section')).toHaveCount(0)
  await expect(page.getByTestId('orders-v2-stage2-panel-coordinator-edit')).toHaveCount(0)

  await page.getByTestId('coordinator-flow-warehouse-object-quantity-increment-0').click()
  await expect(page.getByTestId('coordinator-flow-warehouse-object-quantity-0')).toHaveValue('4')
  await expect(page.getByTestId('coordinator-flow-warehouse-generated-count')).toContainText('4')
  await page.getByTestId('coordinator-flow-warehouse-add-disposal').click()
  await page.getByTestId('coordinator-flow-warehouse-object-1').fill('Stare kasetony')
  await page.getByTestId('coordinator-flow-warehouse-object-quantity-increment-1').click()

  await page.getByTestId('coordinator-flow-warehouse-save').click()
  await expect(page.getByTestId('coordinator-flow-step-estimate')).toBeVisible()

  await page.getByTestId('coordinator-flow-overview-link').click()
  await expect(page.getByTestId('coordinator-overview-page')).toBeVisible()
  await expect(page.getByTestId('coordinator-overview-specialist')).toContainText('2 regaly biale')
  await expect(page.getByTestId('coordinator-overview-warehouse-objects')).toContainText('Regały suche 1/4')
  await expect(page.getByTestId('coordinator-overview-warehouse-objects')).toContainText('Regały suche 4/4')
  await expect(page.getByTestId('coordinator-overview-warehouse-objects')).toContainText('Do wysyłki (magazyn klienta)')
  await expect(page.getByTestId('coordinator-overview-warehouse-objects')).toContainText('Stare kasetony 1/2')
  await expect(page.getByTestId('coordinator-overview-warehouse-objects')).toContainText('Stare kasetony 2/2')
  await expect(page.getByTestId('coordinator-overview-warehouse-objects')).toContainText('Do utylizacji')
  await page.getByTestId('coordinator-overview-back').click()
  await expect(page.getByTestId('coordinator-flow-step-estimate')).toBeVisible()
  expect(pageIssues).toEqual([])
})

test('Koordynator: obsluguje decyzje wyjatku w nowym kroku', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  await createOrderBySpecialist(request, specialistToken, fixture, {
    executionDate: isoDateFromOffset(fixture.todayIsoDate, 3),
    sapNumber: 'SAP-EX-COORD-1',
    location: 'Warszawa, ul. Wyjatkowa 8',
    exceptionJustification: 'Pilne zamkniecie lokalu',
  })

  const pageIssues = collectCoordinatorPageIssues(page)
  await openCoordinatorOrder(page, fixture)

  await expect(page.getByTestId('coordinator-flow-step-exception')).toBeVisible()
  await expect(page.getByTestId('orders-v2-details-exception-panel')).toHaveCount(0)
  await page.getByTestId('coordinator-flow-exception-approve').click()
  await expect(page.getByTestId('coordinator-flow-step-waiting')).toBeVisible()
  expect(pageIssues).toEqual([])
})

test('Koordynator: Dokumenty otwieraja osobna liste plikow do pobrania', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const orderId = await createOrderBySpecialist(request, specialistToken, fixture, {
    executionDate: isoDateFromOffset(fixture.todayIsoDate, 14),
    sapNumber: 'SAP-COORD-DOCS-1',
    location: 'Warszawa, ul. Dokumentowa 77',
  })

  await updateSpecialistTechnicalData(request, specialistToken, orderId)
  await uploadSpecialistTechnicalPdf(request, specialistToken, orderId, 'old', 'old-tech.pdf')
  await uploadSpecialistTechnicalPdf(request, specialistToken, orderId, 'new', 'new-tech.pdf')
  const markReady = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${orderId}/transitions/CompleteTechnicalDataBefore72h`,
    { headers: await apiAuthHeaders(specialistToken) },
  )
  expect(markReady.status()).toBe(200)

  const worker = await createCoordinatorWorker(request, coordinatorToken, {
    firstName: 'Jan',
    lastName: 'Dokumentowy',
    phone: '+48 700 111 104',
    email: `coordinator_docs_${Date.now()}@example.com`,
  })
  const coordinatorUpdate = await request.put(`${API_BASE_URL}/api/orders-v2/orders/${orderId}/stages/ZbieranieInformacji`, {
    headers: await apiAuthHeaders(coordinatorToken),
    data: {
      estimatedAmount: '2500',
      foremanWorkerId: worker.workerId,
      workerIds: [worker.workerId],
      subcontractorId: '',
    },
  })
  expect(coordinatorUpdate.status()).toBe(200)
  const startExecution = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${orderId}/transitions/StartExecution`,
    { headers: await apiAuthHeaders(coordinatorToken) },
  )
  expect(startExecution.status()).toBe(200)
  const seedWorkDocumentation = await request.post(`${API_BASE_URL}/api/test/orders-v2/orders/${orderId}/seed-complete-foreman-work-documentation`)
  expect(seedWorkDocumentation.status()).toBe(204)
  const generateWorkDocumentation = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${orderId}/work-documentation/generated-pdf/generate`,
    { headers: await apiAuthHeaders(coordinatorToken) },
  )
  expect(generateWorkDocumentation.status()).toBe(200)
  const approveWorkDocumentation = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${orderId}/work-documentation/coordinator-approval`,
    { headers: await apiAuthHeaders(coordinatorToken) },
  )
  expect(approveWorkDocumentation.status()).toBe(200)
  const generateProtocol = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${orderId}/modernization-protocol/generate`,
    { headers: await apiAuthHeaders(coordinatorToken) },
  )
  expect(generateProtocol.status()).toBe(200)
  await uploadSignedModernizationProtocolAsPartner(request, {
    orderId,
    partnerLogin: fixture.partnerLogin,
    partnerPassword: fixture.partnerPassword,
  })
  const approveProtocol = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${orderId}/modernization-protocol/approve`,
    { headers: await apiAuthHeaders(coordinatorToken) },
  )
  expect(approveProtocol.status()).toBe(200)
  const markDone = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${orderId}/transitions/MarkExecutionDone`,
    { headers: await apiAuthHeaders(coordinatorToken) },
  )
  expect(markDone.status()).toBe(200)

  const pageIssues = collectCoordinatorPageIssues(page)
  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto(`/orders-v2/orders/${orderId}`)
  await expect(page.getByTestId('coordinator-flow-page')).toBeVisible()
  await page.getByTestId('coordinator-flow-documents-link').click()

  await expect(page).toHaveURL(new RegExp(`/orders-v2/orders/${orderId}/documents$`))
  await expect(page.getByTestId('coordinator-documents-page')).toBeVisible()
  await expect(page.getByTestId('coordinator-documents-section-specialist')).toContainText('old-tech.pdf')
  await expect(page.getByTestId('coordinator-documents-section-specialist')).toContainText('new-tech.pdf')
  await expect(page.getByTestId('coordinator-documents-section-work-documentation')).toContainText('PDF')
  await expect(page.getByTestId('coordinator-documents-section-modernization-protocol')).toContainText('signed-modernization-protocol.pdf')
  await expect(page.getByTestId('coordinator-documents-work-documentation-link')).toHaveAttribute(
    'href',
    `/orders-v2/orders/${orderId}/work-documentation`,
  )
  expect(pageIssues).toEqual([])
})

test('Koordynator: wyszukuje pracownikow w duzej liscie i wyraznie ustawia brygadziste', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const suffix = Date.now().toString().slice(-6)

  for (let index = 1; index <= 55; index += 1) {
    await createCoordinatorWorker(request, coordinatorToken, {
      firstName: `Skala${index}`,
      lastName: 'Worker',
      phone: `+48 700 222 ${String(index).padStart(3, '0')}`,
      email: `crew_scale_${suffix}_${index}@example.com`,
    })
  }

  const workerTarget = await createCoordinatorWorker(request, coordinatorToken, {
    firstName: 'Ola',
    lastName: 'Szybka',
    phone: '+48 501 222 333',
    email: `crew_scale_target_${suffix}@example.com`,
  })
  const orderId = await createOrderBySpecialist(request, specialistToken, fixture, {
    executionDate: isoDateFromOffset(fixture.todayIsoDate, 14),
    sapNumber: 'SAP-CREW-SCALE-1',
    location: 'Poznan, ul. Skalowalna 12',
    completeTechnicalData: true,
  })

  const pageIssues = collectCoordinatorPageIssues(page)
  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto(`/orders-v2/orders/${orderId}`)
  await expect(page.getByTestId('coordinator-flow-page')).toBeVisible()
  await page.getByTestId('coordinator-flow-estimated-amount').fill('2300')
  await page.getByTestId('coordinator-flow-estimate-save').click()

  await expect(page.getByTestId('coordinator-flow-step-crew-assignment')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-worker-search')).toHaveCount(0)
  await page.getByTestId('theme-toggle').click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.getByTestId('theme-toggle').click()
  await expect(page.locator('html')).not.toHaveClass(/dark/)

  await page.getByTestId('coordinator-flow-crew-edit-open').click()
  await expect(page.getByTestId('coordinator-flow-worker-search')).toBeVisible()
  await page.getByTestId('coordinator-flow-worker-search').fill('501 222')
  await expect(page.getByTestId('coordinator-flow-worker-card-' + workerTarget.workerId)).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-worker-results-count')).toContainText('1')
  await page.getByTestId('coordinator-flow-worker-toggle-' + workerTarget.workerId).click()
  await expect(page.getByTestId('coordinator-flow-selected-worker-' + workerTarget.workerId)).toBeVisible()

  await page.getByTestId('coordinator-flow-worker-search').fill(fixture.foremanActorLogin)
  await expect(page.getByTestId('coordinator-flow-worker-card-' + fixture.foremanWorkerId)).toBeVisible()
  await page.getByTestId('coordinator-flow-foreman-choice-' + fixture.foremanWorkerId).click()
  await expect(page.getByTestId('coordinator-flow-selected-worker-' + fixture.foremanWorkerId)).toBeVisible()

  await expect(page.getByTestId('coordinator-flow-selected-crew-panel')).toContainText('Jan Monter')
  await expect(page.getByTestId('coordinator-flow-foreman-slot')).toContainText('Jan Monter')
  await expect(page.getByTestId('coordinator-flow-worker-foreman-badge-' + fixture.foremanWorkerId)).toBeVisible()
  await page.getByTestId('coordinator-flow-crew-edit-done').click()
  await page.getByTestId('coordinator-flow-crew-save').click()

  await expect(page.getByTestId('coordinator-flow-step-execution-handoff')).toBeVisible()
  expect(pageIssues).toEqual([])
})

test('Koordynator: przechodzi pelny flow od wyceny do ekranu koncowego i overview', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const suffix = Date.now().toString().slice(-6)
  const workerB = await createCoordinatorWorker(request, coordinatorToken, {
    firstName: 'Ola',
    lastName: 'Monter',
    phone: '+48 700 111 102',
    email: `coordinator_flow_b_${suffix}@example.com`,
  })
  const orderId = await createOrderBySpecialist(request, specialistToken, fixture, {
    executionDate: isoDateFromOffset(fixture.todayIsoDate, 13),
    sapNumber: 'SAP-COORD-FLOW-1',
    location: 'Gdansk, ul. Morska 9',
    completeTechnicalData: true,
  })

  const pageIssues = collectCoordinatorPageIssues(page)
  await openCoordinatorOrder(page, fixture)
  await expect(page.getByTestId('orders-v2-stage2-panel-coordinator-edit')).toHaveCount(0)

  await page.getByTestId('coordinator-flow-estimate-save').click()
  await expect(page.getByText('Podaj kwote wyceny.')).toBeVisible()
  await saveEstimateAndOwnCrew(page, fixture.foremanWorkerId, [
    { workerId: workerB.workerId, search: workerB.firstName },
    { workerId: fixture.foremanWorkerId, search: fixture.foremanActorLogin },
  ])

  await expect(page.getByTestId('coordinator-flow-step-execution-handoff')).toBeVisible()
  await page.getByTestId('coordinator-flow-start-execution').click()

  await expect(page.getByTestId('coordinator-flow-step-work-documentation-review')).toBeVisible()
  await expect(page.getByText('Czekamy na start prac od brygadzisty.')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-generate-work-documentation')).toBeDisabled()
  await expect(page.getByTestId('coordinator-flow-approve-work-documentation')).toBeDisabled()
  await expect(page.getByTestId('coordinator-flow-mark-execution-done')).toBeDisabled()
  await expect(page.locator('body')).not.toContainText('ordersV2.coordinatorFlow.')
  await expect(page.locator('body')).not.toContainText('K1')
  await expect(page.locator('body')).not.toContainText('K2')
  await expect(page.locator('body')).not.toContainText('K3')

  const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)
  const beforeRefresh = waitForCoordinatorTimelineRefresh(page, orderId)
  await submitBeforePhotosForForeman(request, {
    foremanToken,
    orderId,
    clientMediaIdPrefix: `coordinator-flow-k1-${Date.now()}`,
  })
  await beforeRefresh
  await expect(page.getByTestId('coordinator-flow-step-work-documentation-review')).toBeVisible()
  const activeDecisionPanel = page.getByTestId('coordinator-flow-active-decision-panel')
  await expect(activeDecisionPanel).toBeVisible()
  await expect(activeDecisionPanel.getByTestId('coordinator-flow-foreman-before-card')).toBeVisible()
  await expect(activeDecisionPanel.getByTestId('coordinator-flow-foreman-during-card')).toHaveCount(0)
  await expect(activeDecisionPanel.getByTestId('coordinator-flow-foreman-after-card')).toHaveCount(0)
  await expect(page.getByTestId('coordinator-flow-foreman-before-approve')).toBeEnabled()
  await page.getByTestId('coordinator-flow-foreman-before-approve').click()
  await expect(page.getByText('Czekamy na dane prac demontazowych, obiekty i CRO.')).toBeVisible()

  const duringObject = await createDuringObjectForForeman(request, {
    foremanToken,
    orderId,
    name: 'Agregat dachowy A',
  })
  const duringRefresh = waitForCoordinatorTimelineRefresh(page, orderId)
  await completeDuringStepForForeman(request, {
    foremanToken,
    orderId,
    objects: [duringObject],
    mutationIdSuffix: `coordinator-flow-k2-${Date.now()}`,
    croGas: {
      mode: 'measured',
      quantityKg: '12.50',
    },
  })
  await duringRefresh
  await expect(page.getByText('Czekamy na stan po demontazu od brygadzisty.')).toBeVisible()

  const afterRefresh = waitForCoordinatorTimelineRefresh(page, orderId)
  await submitK3AfterEvidenceForForeman(request, {
    foremanToken,
    orderId,
    clientMediaIdPrefix: `coordinator-flow-k3-${Date.now()}`,
  })
  await afterRefresh
  await expect(page.getByTestId('coordinator-flow-foreman-after-approve')).toBeEnabled()
  await page.getByTestId('coordinator-flow-foreman-after-approve').click()
  await expect(page.getByTestId('coordinator-flow-step-work-documentation-review')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-generate-work-documentation')).toBeEnabled()
  await page.getByTestId('coordinator-flow-generate-work-documentation').click()
  await expect(page.getByTestId('coordinator-flow-step-work-documentation-review')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-download-current-pdf')).toBeVisible()
  const currentPdfDownload = page.waitForEvent('download')
  await page.getByTestId('coordinator-flow-download-current-pdf').click()
  await currentPdfDownload
  await page.getByTestId('coordinator-flow-approve-work-documentation').click()
  await expect(page.getByTestId('coordinator-flow-step-work-documentation-review')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-mark-execution-done')).toBeDisabled()

  await expect(page.getByTestId('coordinator-flow-step-work-documentation-review')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-modernization-protocol-section')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-modernization-protocol-generate')).toBeEnabled()
  await page.getByTestId('coordinator-flow-modernization-protocol-generate').click()
  await expect(page.getByTestId('coordinator-flow-modernization-protocol-download-generated')).toBeVisible()

  const signedRefresh = waitForCoordinatorTimelineRefresh(page, orderId)
  await uploadSignedModernizationProtocolAsPartner(request, {
    orderId,
    partnerLogin: fixture.partnerLogin,
    partnerPassword: fixture.partnerPassword,
    files: [
      {
        buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
        fileName: 'signed-modernization-protocol-1.jpg',
        mimeType: 'image/jpeg',
      },
      {
        buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
        fileName: 'signed-modernization-protocol-2.jpg',
        mimeType: 'image/jpeg',
      },
    ],
  })
  await signedRefresh
  await expect(page.getByTestId('coordinator-flow-step-work-documentation-review')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-modernization-protocol-download-signed')).toBeVisible()
  const signedProtocolDownload = page.waitForEvent('download')
  await page.getByTestId('coordinator-flow-modernization-protocol-download-signed').click()
  await signedProtocolDownload
  await page.getByTestId('theme-toggle').click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.getByTestId('theme-toggle').click()
  await expect(page.locator('html')).not.toHaveClass(/dark/)
  await expect(page.getByTestId('coordinator-flow-modernization-protocol-approve')).toBeEnabled()
  await page.getByTestId('coordinator-flow-modernization-protocol-request-revision').click()
  await expect(page.getByTestId('coordinator-flow-modernization-protocol-revision-form')).toBeVisible()
  await page.getByTestId('coordinator-flow-modernization-protocol-revision-textarea').fill('Brakuje podpisu na drugiej stronie.')
  await page.getByTestId('coordinator-flow-modernization-protocol-revision-submit').click()
  await expect(page.getByTestId('coordinator-flow-modernization-protocol-section')).toContainText('Czekamy na poprawe podpisu')
  await expect(page.getByTestId('coordinator-flow-modernization-protocol-approve')).toHaveCount(0)

  const correctedSignedRefresh = waitForCoordinatorTimelineRefresh(page, orderId)
  await uploadSignedModernizationProtocolAsPartner(request, {
    orderId,
    partnerLogin: fixture.partnerLogin,
    partnerPassword: fixture.partnerPassword,
  })
  await correctedSignedRefresh
  await expect(page.getByTestId('coordinator-flow-modernization-protocol-download-signed')).toBeVisible()
  await page.getByTestId('coordinator-flow-modernization-protocol-approve').click()

  await expect(page.getByTestId('coordinator-flow-mark-execution-done')).toBeEnabled()
  const markExecutionDoneResponse = await Promise.all([
    page.waitForResponse((response) =>
      response.request().method() === 'POST'
      && response.url().includes(`/api/orders-v2/orders/${orderId}/transitions/MarkExecutionDone`),
    ),
    page.getByTestId('coordinator-flow-mark-execution-done').click(),
  ]).then((values) => values[0])
  expect(markExecutionDoneResponse.ok()).toBeTruthy()
  await expect(page.getByTestId('coordinator-flow-step-invoice')).toBeVisible()
  await page.getByTestId('coordinator-flow-mark-invoice-issued').click()
  await expect(page.getByTestId('coordinator-flow-step-payment-close')).toBeVisible()
  await page.getByTestId('coordinator-flow-close-order').click()

  await expect(page.getByTestId('coordinator-flow-completed-screen')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-completed-screen')).toContainText('PLN')
  await expect(page.locator('body')).not.toContainText('sealed')
  await expect(page.locator('body')).not.toContainText('ordersV2.coordinatorFlow.')
  await expect(page.getByTestId('coordinator-flow-stepper')).toHaveCount(0)
  await page.getByTestId('coordinator-flow-completed-overview').click()
  await expect(page.getByTestId('coordinator-overview-page')).toBeVisible()
  await expect(page.locator('body')).not.toContainText('ordersV2.coordinatorFlow.')
  await expect(page.getByTestId('coordinator-overview-invoice')).toContainText('tak')
  expect(pageIssues).toEqual([])
})

test('Koordynator: CRO przekazane do koordynatora blokuje PDF, akceptacje i protokol do czasu uzupelnienia', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const orderId = await createOrderBySpecialist(request, specialistToken, fixture, {
    executionDate: isoDateFromOffset(fixture.todayIsoDate, 17),
    sapNumber: 'SAP-COORD-CRO-BLOCK-1',
    location: 'Gdansk, ul. CRO 8',
    completeTechnicalData: true,
  })

  const pageIssues = collectCoordinatorPageIssues(page)
  await openCoordinatorOrder(page, fixture)
  await saveEstimateAndOwnCrew(
    page,
    fixture.foremanWorkerId,
    [{ workerId: fixture.foremanWorkerId, search: fixture.foremanActorLogin }],
    '2100',
    { collectGasForCro: true },
  )

  await expect(page.getByTestId('coordinator-flow-step-execution-handoff')).toBeVisible()
  await page.getByTestId('coordinator-flow-start-execution').click()

  const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)
  const beforeRefresh = waitForCoordinatorTimelineRefresh(page, orderId)
  await submitBeforePhotosForForeman(request, {
    foremanToken,
    orderId,
    clientMediaIdPrefix: `coordinator-flow-cro-before-${Date.now()}`,
  })
  await beforeRefresh
  const approveBefore = await Promise.all([
    page.waitForResponse((response) =>
      response.request().method() === 'POST'
      && response.url().includes(`/api/orders-v2/orders/${orderId}/foreman-workflow/before/decision`),
    ),
    page.getByTestId('coordinator-flow-foreman-before-approve').click(),
  ]).then((values) => values[0])
  expect(approveBefore.ok()).toBeTruthy()

  const duringObject = await createDuringObjectForForeman(request, {
    foremanToken,
    orderId,
    name: 'Agregat CRO przekazany',
  })
  const duringRefresh = waitForCoordinatorTimelineRefresh(page, orderId)
  await completeDuringStepForForeman(request, {
    foremanToken,
    orderId,
    objects: [duringObject],
    mutationIdSuffix: `coordinator-flow-cro-deferred-${Date.now()}`,
    croGas: {
      mode: 'deferred_to_coordinator',
      quantityKg: null,
    },
  })
  await duringRefresh

  const afterRefresh = waitForCoordinatorTimelineRefresh(page, orderId)
  await submitK3AfterEvidenceForForeman(request, {
    foremanToken,
    orderId,
    clientMediaIdPrefix: `coordinator-flow-cro-after-${Date.now()}`,
  })
  await afterRefresh
  const approveAfter = await Promise.all([
    page.waitForResponse((response) =>
      response.request().method() === 'POST'
      && response.url().includes(`/api/orders-v2/orders/${orderId}/foreman-workflow/after/decision`),
    ),
    page.getByTestId('coordinator-flow-foreman-after-approve').click(),
  ]).then((values) => values[0])
  expect(approveAfter.ok()).toBeTruthy()

  await expect(page.getByTestId('coordinator-flow-cro-action-callout')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-cro-action-link')).toHaveAttribute(
    'href',
    `/orders-v2/orders/${orderId}/work-documentation#cro`,
  )
  await expect(page.getByTestId('coordinator-flow-generate-work-documentation')).toBeDisabled()
  await expect(page.getByTestId('coordinator-flow-approve-work-documentation')).toBeDisabled()
  await expect(page.getByTestId('coordinator-flow-modernization-protocol-generate')).toBeDisabled()
  await expect(page.getByTestId('coordinator-flow-mark-execution-done')).toBeDisabled()

  const directGenerate = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${orderId}/work-documentation/generated-pdf/generate`,
    { headers: await apiAuthHeaders(coordinatorToken) },
  )
  expect(directGenerate.status()).toBe(409)
  expect(await directGenerate.json()).toMatchObject({
    code: 'VALIDATION_WORK_DOCUMENTATION_CRO_GAS_REQUIRED',
  })

  await page.getByTestId('coordinator-flow-cro-action-link').click()
  await expect(page).toHaveURL(new RegExp(`/orders-v2/orders/${orderId}/work-documentation#cro$`))
  await expect(page.getByTestId('orders-v2-work-documentation-cro-editor')).toBeVisible()
  await page.getByTestId('orders-v2-work-documentation-cro-confirm-input').fill('12.5')
  await page
    .getByTestId('orders-v2-work-documentation-cro-confirm-nameplate-file')
    .setInputFiles(createJpgFixture('cro-nameplate.jpg'))
  await page
    .getByTestId('orders-v2-work-documentation-cro-confirm-scale-file')
    .setInputFiles(createJpgFixture('cro-scale.jpg'))
  await page.getByTestId('orders-v2-work-documentation-cro-confirm-submit').click()
  await expect(page.getByTestId('orders-v2-work-documentation-cro-quantity')).toContainText('12.5 kg')

  await page.goto(`/orders-v2/orders/${orderId}#coordinator-work-documentation`)
  await expect(page.getByTestId('coordinator-flow-step-work-documentation-review')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-cro-action-callout')).toHaveCount(0)
  await expect(page.getByTestId('coordinator-flow-generate-work-documentation')).toBeEnabled()

  const generateWorkDocumentation = await Promise.all([
    page.waitForResponse((response) =>
      response.request().method() === 'POST'
      && response.url().includes(`/api/orders-v2/orders/${orderId}/work-documentation/generated-pdf/generate`),
    ),
    page.getByTestId('coordinator-flow-generate-work-documentation').click(),
  ]).then((values) => values[0])
  expect(generateWorkDocumentation.ok()).toBeTruthy()

  await expect(page.getByTestId('coordinator-flow-approve-work-documentation')).toBeEnabled()
  const approveWorkDocumentation = await Promise.all([
    page.waitForResponse((response) =>
      response.request().method() === 'POST'
      && response.url().includes(`/api/orders-v2/orders/${orderId}/work-documentation/coordinator-approval`),
    ),
    page.getByTestId('coordinator-flow-approve-work-documentation').click(),
  ]).then((values) => values[0])
  expect(approveWorkDocumentation.ok()).toBeTruthy()
  await expect(page.getByTestId('coordinator-flow-modernization-protocol-generate')).toBeEnabled()

  const generateProtocol = await Promise.all([
    page.waitForResponse((response) =>
      response.request().method() === 'POST'
      && response.url().includes(`/api/orders-v2/orders/${orderId}/modernization-protocol/generate`),
    ),
    page.getByTestId('coordinator-flow-modernization-protocol-generate').click(),
  ]).then((values) => values[0])
  expect(generateProtocol.ok()).toBeTruthy()
  await expect(page.getByTestId('coordinator-flow-modernization-protocol-download-generated')).toBeVisible()
  expect(pageIssues).toEqual([])
})

test('Koordynator: tryb podwykonawcy pokazuje tylko pola delegacji w kroku ekipy', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  await createOrderBySpecialist(request, specialistToken, fixture, {
    executionDate: isoDateFromOffset(fixture.todayIsoDate, 16),
    sapNumber: 'SAP-DELEGATION-COORD-1',
    location: 'Poznan, ul. Rzemieslnicza 4',
    completeTechnicalData: true,
  })

  const pageIssues = collectCoordinatorPageIssues(page)
  await openCoordinatorOrder(page, fixture)
  await page.getByTestId('coordinator-flow-estimated-amount').fill('2400')
  await page.getByTestId('coordinator-flow-estimate-save').click()

  await expect(page.getByTestId('coordinator-flow-step-crew-assignment')).toBeVisible()
  await page.getByTestId('coordinator-flow-crew-mode-subcontractor').click()
  await expect(page.getByTestId('coordinator-flow-subcontractor-select')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-worker-list')).toHaveCount(0)
  await expect(page.getByTestId('coordinator-flow-foreman-select')).toHaveCount(0)

  await page.getByTestId('coordinator-flow-crew-save').click()
  await expect(page.getByText('Wybierz podwykonawce.')).toBeVisible()
  await page.getByTestId('coordinator-flow-subcontractor-select').selectOption(fixture.subcontractorId)
  await page.getByTestId('coordinator-flow-crew-save').click()
  await expect(page.getByTestId('coordinator-flow-step-crew-assignment')).toBeVisible()
  expect(pageIssues).toEqual([])
})
