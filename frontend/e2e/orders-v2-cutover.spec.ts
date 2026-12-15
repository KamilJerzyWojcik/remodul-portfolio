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

type CutoverFixture = {
  specialistLogin: string
  specialistPassword: string
  contractorTenantId: string
  partnerId: string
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

async function prepareCutoverFixture(
  request: APIRequestContext,
  options?: { todayIsoDate?: string },
): Promise<CutoverFixture> {
  await resetDb(request)
  const todayIsoDate = options?.todayIsoDate ?? toIsoDate(new Date())
  await setClock(request, todayIsoDate)

  const suffix = Date.now().toString().slice(-6)
  const specialistLogin = `specialist_${suffix}`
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
      ],
      partnerships: [{ clientLogin: clientOwnerLogin, contractorLogin: contractorOwnerLogin }],
      ordersV2Profiles: [{ login: specialistLogin, ordersRole: 'Specjalista', tenantLogin: clientOwnerLogin }],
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
  expect(seedResponse.status()).toBe(204)

  await ensureActiveContract(request, clientOwnerLogin, contractorOwnerLogin)

  const adminToken = await loginApi(request, 'admin', 'admin')
  const contractorTenantId = await getAccountIdByLogin(request, adminToken, contractorOwnerLogin)

  return {
    specialistLogin,
    specialistPassword: 'HASLO2',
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

test('Cutover: specjalista nie wejdzie do legacy create path', async ({ request }) => {
  const fixture = await prepareCutoverFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)

  const legacyCreate = await request.post(`${API_BASE_URL}/api/client/orders`, {
    headers: await apiAuthHeaders(specialistToken),
    data: {
      partnershipId: '00000000-0000-0000-0000-000000000000',
      contractType: 'Demolition',
      buildingId: '00000000-0000-0000-0000-000000000000',
      scheduledDate: isoDateFromOffset(fixture.todayIsoDate, 9),
      deviationRequested: false,
      deviationJustification: null,
    },
  })

  expect(legacyCreate.status(), 'legacy create api should be removed after cutover cleanup').toBe(404)
})

test('Cutover: specjalista tworzy zlecenie tylko przez orders-v2 create path', async ({ page, request }) => {
  const fixture = await prepareCutoverFixture(request)
  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)

  await page.goto('/orders-v2/specialist/new')
  await expect(page.getByTestId('orders-v2-specialist-create-page')).toBeVisible()
  await expect(page.getByTestId('orders-v2-create-contractor')).toHaveValue(fixture.contractorTenantId)
  await expect(page.getByTestId('orders-v2-create-partner-search')).toHaveCount(0)
  await expect(page.getByTestId('orders-v2-create-wizard-next')).toBeVisible()
})
