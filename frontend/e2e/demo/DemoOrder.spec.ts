import { type APIRequestContext, type Page, expect, test } from '@playwright/test'
import { apiAuthHeaders, loginApi, type CookieApiSession } from '../helpers/apiSession'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { submitOrdersV2CreateWizard } from '../helpers/ordersV2CreateWizard'

const API_BASE_URL = process.env.E2E_API_BASE_URL ?? 'http://localhost:5130'

type DemoFixture = {
  specialistLogin: string
  specialistPassword: string
  clientOwnerLogin: string
  clientOwnerPassword: string
  coordinatorLogin: string
  coordinatorPassword: string
  contractorOwnerLogin: string
  contractorOwnerPassword: string
  contractorTenantId: string
  partnerId: string
  todayIsoDate: string
}

function createPdfFixture(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), `remodul-${prefix}-`))
  const file = join(dir, `${prefix}.pdf`)
  writeFileSync(file, '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<<>>\n%%EOF')
  return file
}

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

async function resetDb(request: APIRequestContext) {
  const response = await request.post(`${API_BASE_URL}/api/test/reset`)
  expect(response.status(), 'reset should succeed').toBe(204)
}

async function setClock(request: APIRequestContext, today: string | null) {
  const response = await request.post(`${API_BASE_URL}/api/test/clock`, {
    data: { today },
  })
  expect(response.status(), 'clock should be configurable in test mode').toBe(204)
}

async function getAccountIdByLogin(request: APIRequestContext, adminToken: CookieApiSession, login: string): Promise<string> {
  const response = await request.get(`${API_BASE_URL}/api/admin/accounts`, {
    headers: await apiAuthHeaders(adminToken),
  })
  expect(response.status()).toBe(200)
  const accounts = (await response.json()) as Array<{ accountId: string; login: string }>
  const found = accounts.find((account) => account.login === login)
  expect(found, `account ${login} should exist`).toBeTruthy()
  return found?.accountId ?? ''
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
  expect(response.status()).toBe(201)
  return (await response.json()) as { workerId: string }
}

async function ensureActiveContract(
  request: APIRequestContext,
  fixture: DemoFixture,
  options: { templateDayOfWeek: number; leadTimeDays: number },
) {
  const clientOwnerToken = await loginApi(request, fixture.clientOwnerLogin, fixture.clientOwnerPassword)

  const loadClientPartnerships = async () => {
    const partnershipsResponse = await request.get(`${API_BASE_URL}/api/client/partnerships`, {
      headers: await apiAuthHeaders(clientOwnerToken),
    })
    expect(partnershipsResponse.status()).toBe(200)
    return (await partnershipsResponse.json()) as Array<{
      partnershipId: string
      contract: { contractId: string; status: 'Draft' | 'Waiting' | 'Active' | 'Closed' } | null
    }>
  }

  const partnershipsBefore = await loadClientPartnerships()
  expect(partnershipsBefore.length).toBeGreaterThan(0)
  const partnership = partnershipsBefore[0]

  let contractId = partnership.contract?.contractId
  let contractStatus = partnership.contract?.status ?? null

  if (!contractId) {
    const createResponse = await request.post(
      `${API_BASE_URL}/api/client/partnerships/${partnership.partnershipId}/contracts/demolition`,
      {
        headers: await apiAuthHeaders(clientOwnerToken),
        data: {
          templateDayOfWeek: options.templateDayOfWeek,
          arrivalFrom: '07:00',
          arrivalTo: '08:00',
          leadTimeDays: options.leadTimeDays,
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
    const contractorOwnerToken = await loginApi(request, fixture.contractorOwnerLogin, fixture.contractorOwnerPassword)
    const acceptResponse = await request.post(`${API_BASE_URL}/api/contracts/${contractId}/accept`, {
      headers: await apiAuthHeaders(contractorOwnerToken),
    })
    expect(acceptResponse.status()).toBe(204)
    contractStatus = 'Active'
  }

  expect(contractStatus).toBe('Active')
}

async function prepareFixture(
  request: APIRequestContext,
  options?: { todayIsoDate?: string },
): Promise<DemoFixture> {
  await resetDb(request)
  const todayIsoDate = options?.todayIsoDate ?? toIsoDate(new Date())
  await setClock(request, todayIsoDate)

  const suffix = Date.now().toString().slice(-6)
  const specialistLogin = `specialist_${suffix}`
  const coordinatorLogin = `coordinator_${suffix}`
  const clientOwnerLogin = `client_owner_${suffix}`
  const contractorOwnerLogin = `contractor_owner_${suffix}`
  const partnerId = '4a6d8858-10c7-4c38-aefb-cf44f2a03201'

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
    },
  })
  expect(seedResponse.status(), 'seed should succeed').toBe(204)

  const adminToken = await loginApi(request, 'admin', 'admin')
  const contractorTenantId = await getAccountIdByLogin(request, adminToken, contractorOwnerLogin)

  return {
    specialistLogin,
    specialistPassword: 'HASLO2',
    clientOwnerLogin,
    clientOwnerPassword: 'HASLO1',
    coordinatorLogin,
    coordinatorPassword: 'HASLO4',
    contractorOwnerLogin,
    contractorOwnerPassword: 'HASLO3',
    contractorTenantId,
    partnerId,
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

async function fillTechnicalStage(page: Page) {
  await page.getByTestId('orders-v2-technical-old-technology-file').setInputFiles(createPdfFixture('old-technology-demo'))
  await expect(page.getByTestId('orders-v2-technical-old-technology-name')).toBeVisible()

  await page.getByTestId('orders-v2-technical-new-technology-file').setInputFiles(createPdfFixture('new-technology-demo'))
  await expect(page.getByTestId('orders-v2-technical-new-technology-name')).toBeVisible()

  await page.getByTestId('orders-v2-technical-activity-description-liquidation').click()

  await ensureTechnicalSectionOpen(page, 'orders-v2-technical-keys-location', 'Lokalizacja i klucze')
  await typeLikeHuman(page, 'orders-v2-technical-keys-location', 'U ochrony')
  await typeLikeHuman(page, 'orders-v2-technical-guidelines', 'Maska FFP2')
  await ensureTechnicalSectionOpen(page, 'orders-v2-technical-copper-installation-scope', 'Instalacja miedziana')
  await typeLikeHuman(page, 'orders-v2-technical-copper-installation-scope', 'Czesciowy demontaz pionu')
  await typeLikeHuman(page, 'orders-v2-technical-aggregates-location', 'Dach, wysokosc ok. 4m')
  await ensureTechnicalSectionOpen(page, 'orders-v2-technical-crew-work-limitations', 'Ograniczenia i materialy')
  await typeLikeHuman(page, 'orders-v2-technical-crew-work-limitations', 'Praca tylko 08:00-16:00')
  await ensureTechnicalSectionOpen(page, 'orders-v2-technical-additional-information', 'Informacje dodatkowe')
  await typeLikeHuman(page, 'orders-v2-technical-additional-information', 'Na miejscu bedzie kierownik lokalu')
}

async function typeLikeHuman(page: Page, testId: string, text: string) {
  const field = page.getByTestId(testId)
  await field.click()
  await field.clear()
  await field.pressSequentially(text, { delay: 65 })
}

async function humanPause(page: Page, _ms = 550) {
  void _ms
  await page.waitForLoadState('domcontentloaded')
}

async function ensureTechnicalSectionOpen(page: Page, fieldTestId: string, sectionName: string) {
  const field = page.getByTestId(fieldTestId)
  if (await field.count()) {
    return
  }

  await page.getByRole('button', { name: new RegExp(sectionName, 'i') }).click()
  await expect(field).toBeVisible()
}

test('DemoOrder: specjalista i koordynator przechodza sciezke do startu realizacji', async ({ page, request }) => {
  test.setTimeout(180_000)

  const fixture = await prepareFixture(request)
  await ensureActiveContract(request, fixture, { templateDayOfWeek: 1, leadTimeDays: 7 })
  const executionDateIso = isoDateFromOffset(fixture.todayIsoDate, 10)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const worker = await createCoordinatorWorker(request, coordinatorToken, {
    firstName: 'Jan',
    lastName: 'Monter',
    phone: '+48 700 111 101',
    email: `demoorder_worker_${Date.now()}@example.com`,
  })

  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)
  await page.goto('/orders-v2/specialist/new')

  await submitOrdersV2CreateWizard(page, {
    partnerId: fixture.partnerId,
    location: 'Warszawa, ul. Kwiatowa 2',
    sapNumber: 'SAP-DEMO-ORDER',
    executionDateIso,
  })
  await humanPause(page, 700)
  await expect(page.getByTestId('orders-v2-details-page')).toBeVisible()
  const orderIdMatch = page.url().match(/\/orders-v2\/orders\/([^/?#]+)/)
  expect(orderIdMatch?.[1]).toBeTruthy()
  const orderId = orderIdMatch?.[1] ?? ''

  await fillTechnicalStage(page)
  await humanPause(page, 700)
  await page.getByTestId('orders-v2-technical-save').click()
  await expect(page.getByTestId('orders-v2-details-business-status')).toHaveText('Do uruchomienia realizacji')

  await humanPause(page, 900)
  await page.getByTestId('nav-logout').click()
  await humanPause(page, 700)
  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto('/orders-v2/coordinator')
  await page.getByTestId('orders-v2-row').first().getByTestId('orders-v2-open-details').click()

  await expect(page.getByTestId('coordinator-flow-page')).toBeVisible()
  const coordinatorStageResponse = await request.put(
    `${API_BASE_URL}/api/orders-v2/orders/${orderId}/stages/ZbieranieInformacji`,
    {
      headers: await apiAuthHeaders(coordinatorToken),
      data: {
        estimatedAmount: '2100',
        foremanWorkerId: worker.workerId,
        workerIds: [worker.workerId],
      },
    },
  )
  expect(coordinatorStageResponse.status()).toBe(200)
  await page.reload()

  await expect(page.getByTestId('coordinator-flow-start-execution')).toBeEnabled()
  await humanPause(page, 800)
  await page.getByTestId('coordinator-flow-start-execution').click()
  await expect(page.getByTestId('coordinator-flow-step-work-documentation-review')).toBeVisible()
})
