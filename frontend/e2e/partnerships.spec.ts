import { type APIRequestContext, type Page, expect, test } from '@playwright/test'
import { apiAuthHeaders, loginApi, type CookieApiSession } from './helpers/apiSession'

const API_BASE_URL = process.env.E2E_API_BASE_URL ?? 'http://localhost:5130'

async function resetDb(request: APIRequestContext) {
  const resp = await request.post(`${API_BASE_URL}/api/test/reset`)
  expect(resp.status(), 'reset should succeed').toBe(204)
}

async function seedAccounts(
  request: APIRequestContext,
  accounts: Array<{
    companyName: string
    login: string
    password: string
    role: 'Client' | 'Contractor'
    status: 'Active' | 'Deactivated'
  }>,
) {
  const resp = await request.post(`${API_BASE_URL}/api/test/seed`, {
    data: { accounts },
  })
  expect(resp.status(), 'seed should succeed').toBe(204)
}

async function login(page: Page, userLogin: string, password: string) {
  await page.goto('/login')
  await page.getByTestId('login-login').fill(userLogin)
  await page.getByTestId('login-password').fill(password)
  await page.getByTestId('login-submit').click()
}

async function getAccountIdByLoginApi(request: APIRequestContext, adminToken: CookieApiSession, login: string): Promise<string> {
  const resp = await request.get(`${API_BASE_URL}/api/admin/accounts`, {
    headers: await apiAuthHeaders(adminToken),
  })
  expect(resp.status(), 'list accounts should succeed').toBe(200)
  const accounts = (await resp.json()) as Array<{ accountId: string; login: string }>
  const found = accounts.find((x) => x.login === login)
  expect(found, `account '${login}' should exist`).toBeTruthy()
  return found?.accountId ?? ''
}

async function createPartnershipApi(
  request: APIRequestContext,
  adminToken: CookieApiSession,
  clientAccountId: string,
  contractorAccountId: string,
): Promise<string> {
  const resp = await request.post(`${API_BASE_URL}/api/admin/partnerships`, {
    headers: await apiAuthHeaders(adminToken),
    data: { clientAccountId, contractorAccountId },
  })
  expect(resp.status(), 'create partnership should succeed').toBe(200)
  const payload = (await resp.json()) as { partnershipId: string }
  expect(payload.partnershipId, 'partnershipId should be present').toBeTruthy()
  return payload.partnershipId
}

async function getAccountIdByLogin(page: Page, login: string): Promise<string> {
  const row = page.locator(`[data-testid="admin-account-row"][data-account-login="${login}"]`)
  await expect(row).toBeVisible()

  const accountId = await row.getAttribute('data-account-id')
  expect(accountId, 'account row should contain data-account-id').toBeTruthy()

  return accountId ?? ''
}

async function createPartnership(page: Page, clientLogin: string, contractorLogin: string) {
  const clientId = await getAccountIdByLogin(page, clientLogin)
  const contractorId = await getAccountIdByLogin(page, contractorLogin)

  await page.getByTestId('admin-partnership-client').selectOption({ value: clientId })
  await page.getByTestId('admin-partnership-contractor').selectOption({ value: contractorId })
  await page.getByTestId('admin-partnership-create').click()

  const row = page.locator(
    `[data-testid="admin-partnership-row"][data-client-account-id="${clientId}"][data-contractor-account-id="${contractorId}"]`,
  )
  await expect(row).toBeVisible()

  return { row, clientId, contractorId }
}

test('Admin tworzy partnerstwo miedzy Klientem a Wykonawca', async ({ page, request }) => {
  await resetDb(request)
  await seedAccounts(request, [
    {
      companyName: 'Klient ABC',
      login: 'klient_abc',
      password: 'HASLO1',
      role: 'Client',
      status: 'Active',
    },
    {
      companyName: 'Wykonawca XYZ',
      login: 'wykonawca_xyz',
      password: 'HASLO2',
      role: 'Contractor',
      status: 'Active',
    },
  ])

  await login(page, 'admin', 'admin')
  await expect(page.getByTestId('admin-page')).toBeVisible()

  const { row } = await createPartnership(page, 'klient_abc', 'wykonawca_xyz')

  await expect(row).toHaveAttribute('data-is-archived', 'false')
})

test('Admin archiwizuje partnerstwo (ukrycie/niewybieralnosc kontraktu)', async ({ page, request }) => {
  await resetDb(request)
  await seedAccounts(request, [
    {
      companyName: 'Klient ABC',
      login: 'klient_abc',
      password: 'HASLO1',
      role: 'Client',
      status: 'Active',
    },
    {
      companyName: 'Wykonawca XYZ',
      login: 'wykonawca_xyz',
      password: 'HASLO2',
      role: 'Contractor',
      status: 'Active',
    },
  ])

  await login(page, 'admin', 'admin')
  await expect(page.getByTestId('admin-page')).toBeVisible()

  const { row } = await createPartnership(page, 'klient_abc', 'wykonawca_xyz')

  await row.getByTestId('admin-partnership-archive').click()

  await expect(row).toHaveAttribute('data-is-archived', 'true')
  await expect(row.getByTestId('admin-partnership-restore')).toBeVisible()
})

test('Admin przywraca partnerstwo (ponowne pokazanie kontraktu)', async ({ page, request }) => {
  await resetDb(request)
  await seedAccounts(request, [
    {
      companyName: 'Klient ABC',
      login: 'klient_abc',
      password: 'HASLO1',
      role: 'Client',
      status: 'Active',
    },
    {
      companyName: 'Wykonawca XYZ',
      login: 'wykonawca_xyz',
      password: 'HASLO2',
      role: 'Contractor',
      status: 'Active',
    },
  ])

  await login(page, 'admin', 'admin')
  await expect(page.getByTestId('admin-page')).toBeVisible()

  const { row } = await createPartnership(page, 'klient_abc', 'wykonawca_xyz')

  await row.getByTestId('admin-partnership-archive').click()
  await expect(row).toHaveAttribute('data-is-archived', 'true')

  await row.getByTestId('admin-partnership-restore').click()
  await expect(row).toHaveAttribute('data-is-archived', 'false')
  await expect(row.getByTestId('admin-partnership-archive')).toBeVisible()
})

test('Client i Contractor pobierają ujednolicony read model partnerstw z contract slotem', async ({ request }) => {
  await resetDb(request)
  await seedAccounts(request, [
    {
      companyName: 'Klient ABC',
      login: 'klient_abc',
      password: 'HASLO1',
      role: 'Client',
      status: 'Active',
    },
    {
      companyName: 'Wykonawca XYZ',
      login: 'wykonawca_xyz',
      password: 'HASLO2',
      role: 'Contractor',
      status: 'Active',
    },
  ])

  const adminToken = await loginApi(request, 'admin', 'admin')
  const clientAccountId = await getAccountIdByLoginApi(request, adminToken, 'klient_abc')
  const contractorAccountId = await getAccountIdByLoginApi(request, adminToken, 'wykonawca_xyz')
  const partnershipId = await createPartnershipApi(request, adminToken, clientAccountId, contractorAccountId)

  const clientToken = await loginApi(request, 'klient_abc', 'HASLO1')
  const contractorToken = await loginApi(request, 'wykonawca_xyz', 'HASLO2')

  const createContractResp = await request.post(`${API_BASE_URL}/api/client/partnerships/${partnershipId}/contracts/demolition`, {
    headers: await apiAuthHeaders(clientToken),
    data: {
      templateDayOfWeek: 1,
      arrivalFrom: '07:00',
      arrivalTo: '08:00',
      leadTimeDays: 7,
    },
  })
  expect(createContractResp.status(), 'create contract should succeed').toBe(200)
  const createdContract = (await createContractResp.json()) as { contractId: string }

  const clientListResp = await request.get(`${API_BASE_URL}/api/client/partnerships`, {
    headers: await apiAuthHeaders(clientToken),
  })
  expect(clientListResp.status(), 'client partnerships should succeed').toBe(200)
  const clientList = (await clientListResp.json()) as Array<{
    partnershipId: string
    contract: { contractId: string; status: string; pendingAcceptanceByRole: string } | null
  }>
  const clientItem = clientList.find((x) => x.partnershipId === partnershipId)
  expect(clientItem, 'client partnership item should exist').toBeTruthy()
  expect(clientItem?.contract?.contractId).toBe(createdContract.contractId)
  expect(clientItem?.contract?.status).toBe('Draft')
  expect(clientItem?.contract?.pendingAcceptanceByRole).toBe('None')

  const contractorListResp = await request.get(`${API_BASE_URL}/api/contractor/partnerships`, {
    headers: await apiAuthHeaders(contractorToken),
  })
  expect(contractorListResp.status(), 'contractor partnerships should succeed').toBe(200)
  const contractorList = (await contractorListResp.json()) as Array<{
    partnershipId: string
    contract: { contractId: string; status: string; pendingAcceptanceByRole: string } | null
  }>
  const contractorItem = contractorList.find((x) => x.partnershipId === partnershipId)
  expect(contractorItem, 'contractor partnership item should exist').toBeTruthy()
  expect(contractorItem?.contract?.contractId).toBe(createdContract.contractId)
  expect(contractorItem?.contract?.status).toBe('Draft')
  expect(contractorItem?.contract?.pendingAcceptanceByRole).toBe('None')
})

test('Klient na /client/partnerships ma flow Dodaj i Otwórz kontrakt', async ({ page, request }) => {
  await resetDb(request)
  await seedAccounts(request, [
    {
      companyName: 'Klient ABC',
      login: 'klient_abc',
      password: 'HASLO1',
      role: 'Client',
      status: 'Active',
    },
    {
      companyName: 'Wykonawca XYZ',
      login: 'wykonawca_xyz',
      password: 'HASLO2',
      role: 'Contractor',
      status: 'Active',
    },
  ])

  const adminToken = await loginApi(request, 'admin', 'admin')
  const clientAccountId = await getAccountIdByLoginApi(request, adminToken, 'klient_abc')
  const contractorAccountId = await getAccountIdByLoginApi(request, adminToken, 'wykonawca_xyz')
  await createPartnershipApi(request, adminToken, clientAccountId, contractorAccountId)

  await login(page, 'klient_abc', 'HASLO1')
  await expect(page.getByTestId('client-page')).toBeVisible()

  await page.goto('/client/partnerships')
  await expect(page.getByTestId('client-partnerships-page')).toBeVisible()

  const row = page.getByTestId('client-partnership-row').first()
  await expect(row.getByTestId('client-create-contract')).toBeVisible()
  await row.getByTestId('client-create-contract').click()

  await expect(page.getByTestId('contract-page')).toBeVisible()
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Draft')

  await page.getByTestId('contract-breadcrumb-list').click()
  await expect(page.getByTestId('client-partnerships-page')).toBeVisible()

  const rowAfterCreate = page.getByTestId('client-partnership-row').first()
  await expect(rowAfterCreate.getByTestId('client-open-contract')).toBeVisible()
  await expect(rowAfterCreate.getByTestId('client-open-contract')).toContainText('Demontaż')
  await rowAfterCreate.getByTestId('client-open-contract').click()

  await expect(page.getByTestId('contract-page')).toBeVisible()
})

test('Wykonawca na /contractor/partnerships widzi informację przy braku kontraktu', async ({ page, request }) => {
  await resetDb(request)
  await seedAccounts(request, [
    {
      companyName: 'Klient ABC',
      login: 'klient_abc',
      password: 'HASLO1',
      role: 'Client',
      status: 'Active',
    },
    {
      companyName: 'Wykonawca XYZ',
      login: 'wykonawca_xyz',
      password: 'HASLO2',
      role: 'Contractor',
      status: 'Active',
    },
  ])

  const adminToken = await loginApi(request, 'admin', 'admin')
  const clientAccountId = await getAccountIdByLoginApi(request, adminToken, 'klient_abc')
  const contractorAccountId = await getAccountIdByLoginApi(request, adminToken, 'wykonawca_xyz')
  await createPartnershipApi(request, adminToken, clientAccountId, contractorAccountId)

  await login(page, 'wykonawca_xyz', 'HASLO2')
  await expect(page.getByTestId('contractor-page')).toBeVisible()

  await page.goto('/contractor/partnerships')
  await expect(page.getByTestId('contractor-partnerships-page')).toBeVisible()

  const row = page.getByTestId('contractor-partnership-row').first()
  await expect(row.getByTestId('contractor-no-contract-info')).toBeVisible()
  await expect(row.getByTestId('contractor-open-contract')).toHaveCount(0)
})

test('Wykonawca na /contractor/partnerships otwiera istniejący kontrakt', async ({ page, request }) => {
  await resetDb(request)
  await seedAccounts(request, [
    {
      companyName: 'Klient ABC',
      login: 'klient_abc',
      password: 'HASLO1',
      role: 'Client',
      status: 'Active',
    },
    {
      companyName: 'Wykonawca XYZ',
      login: 'wykonawca_xyz',
      password: 'HASLO2',
      role: 'Contractor',
      status: 'Active',
    },
  ])

  const adminToken = await loginApi(request, 'admin', 'admin')
  const clientAccountId = await getAccountIdByLoginApi(request, adminToken, 'klient_abc')
  const contractorAccountId = await getAccountIdByLoginApi(request, adminToken, 'wykonawca_xyz')
  const partnershipId = await createPartnershipApi(request, adminToken, clientAccountId, contractorAccountId)

  const clientToken = await loginApi(request, 'klient_abc', 'HASLO1')
  const createContractResp = await request.post(`${API_BASE_URL}/api/client/partnerships/${partnershipId}/contracts/demolition`, {
    headers: await apiAuthHeaders(clientToken),
    data: {
      templateDayOfWeek: 1,
      arrivalFrom: '07:00',
      arrivalTo: '08:00',
      leadTimeDays: 7,
    },
  })
  expect(createContractResp.status(), 'create contract should succeed').toBe(200)

  await login(page, 'wykonawca_xyz', 'HASLO2')
  await expect(page.getByTestId('contractor-page')).toBeVisible()

  await page.goto('/contractor/partnerships')
  await expect(page.getByTestId('contractor-partnerships-page')).toBeVisible()

  const row = page.getByTestId('contractor-partnership-row').first()
  await expect(row.getByTestId('contractor-open-contract')).toBeVisible()
  await expect(row.getByTestId('contractor-open-contract')).toContainText('Demontaż')
  await row.getByTestId('contractor-open-contract').click()
  await expect(page.getByTestId('contract-page')).toBeVisible()
})
