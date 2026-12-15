import { type APIRequestContext, type Page, expect, test } from '@playwright/test'
import { apiAuthHeaders, loginApi } from './helpers/apiSession'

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
  partnerships?: Array<{
    id?: string
    clientLogin: string
    contractorLogin: string
  }>,
) {
  const resp = await request.post(`${API_BASE_URL}/api/test/seed`, {
    data: { accounts, partnerships },
  })
  expect(resp.status(), 'seed should succeed').toBe(204)
}

async function login(page: Page, userLogin: string, password: string) {
  await page.goto('/login')
  await page.getByTestId('login-login').fill(userLogin)
  await page.getByTestId('login-password').fill(password)
  await page.getByTestId('login-submit').click()
  await expect(page.getByTestId('nav-logout')).toBeVisible()
}

async function setupSeededPartnership(request: APIRequestContext) {
  const partnershipId = '4a6d8858-10c7-4c38-aefb-cf44f2a03201'

  await seedAccounts(
    request,
    [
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
    ],
    [{ id: partnershipId, clientLogin: 'klient_abc', contractorLogin: 'wykonawca_xyz' }],
  )

  return { partnershipId }
}

async function createContractAsClient(page: Page) {
  await page.goto('/client/partnerships')
  await expect(page.getByTestId('client-partnerships-page')).toBeVisible()

  const row = page.locator('[data-testid="client-partnership-row"]').first()
  await expect(row).toBeVisible()
  await row.getByTestId('client-create-contract').click()

  await expect(page.getByTestId('contract-page')).toBeVisible()
}

async function openContractAsClient(page: Page) {
  await page.goto('/client/partnerships')
  await expect(page.getByTestId('client-partnerships-page')).toBeVisible()

  const row = page.locator('[data-testid="client-partnership-row"]').first()
  await expect(row.getByTestId('client-open-contract')).toBeVisible()
  await row.getByTestId('client-open-contract').click()

  await expect(page.getByTestId('contract-page')).toBeVisible()
}

async function openContractAsContractor(page: Page) {
  await page.goto('/contractor/partnerships')
  await expect(page.getByTestId('contractor-partnerships-page')).toBeVisible()

  const row = page.locator('[data-testid="contractor-partnership-row"]').first()
  await expect(row.getByTestId('contractor-open-contract')).toBeVisible()
  await row.getByTestId('contractor-open-contract').click()

  await expect(page.getByTestId('contract-page')).toBeVisible()
}

async function sendDraftAsClient(page: Page) {
  await expect(page.getByTestId('contract-primary-action')).toBeVisible()
  await expect(page.getByTestId('contract-primary-action')).toContainText('Wyślij')
  await page.getByTestId('contract-primary-action').click()
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Waiting')
}

test('Utworzenie kontraktu "Demontaż" (pierwszy raz) w statusie "Draft"', async ({ page, request }) => {
  await resetDb(request)
  await setupSeededPartnership(request)

  await login(page, 'klient_abc', 'HASLO1')
  await createContractAsClient(page)

  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Draft')
  await expect(page.getByTestId('contract-primary-action')).toBeVisible()
  await expect(page.getByTestId('contract-primary-action')).toContainText('Wyślij')

  await expect(page.getByTestId('contract-template')).toHaveText('poniedziałek 07:00-08:00')
  await expect(page.getByTestId('contract-lead-time')).toHaveText('7 dni kalendarzowych')
  await expect(page.getByTestId('contract-lead-time-counting')).toHaveText('od dnia wysłania')
  await expect(page.getByTestId('contract-cancellation-free')).toHaveText('>= 3 dni')
  await expect(page.getByTestId('contract-deviations')).toHaveText('tak')
})

test('Blokada utworzenia drugiego kontraktu "Demontaż" dla tego partnerstwa', async ({ page, request }) => {
  await resetDb(request)
  await setupSeededPartnership(request)

  await login(page, 'klient_abc', 'HASLO1')
  await createContractAsClient(page)

  await page.goto('/client/partnerships')
  await expect(page.getByTestId('client-partnerships-page')).toBeVisible()

  const row = page.locator('[data-testid="client-partnership-row"]').first()
  await expect(row).toHaveAttribute('data-contract-status', 'Draft')
  await expect(row.getByTestId('client-open-contract')).toBeVisible()
  await expect(row.getByTestId('client-create-contract')).toHaveCount(0)
})

test('Wykonawca otrzymuje powiadomienie o kontrakcie do akceptacji', async ({ page, request }) => {
  await resetDb(request)
  await setupSeededPartnership(request)

  await login(page, 'klient_abc', 'HASLO1')
  await createContractAsClient(page)
  await sendDraftAsClient(page)

  await page.getByTestId('nav-logout').click()

  await login(page, 'wykonawca_xyz', 'HASLO2')
  await page.goto('/contractor/partnerships')
  await expect(page.getByTestId('contractor-partnerships-page')).toBeVisible()

  const row = page.locator('[data-testid="contractor-partnership-row"]').first()
  await expect(row).toHaveAttribute('data-contract-status', 'Waiting')
  await expect(row.getByTestId('contractor-open-contract')).toBeVisible()
})

test('Akceptacja kontraktu przełącza status na "Aktywny"', async ({ page, request }) => {
  await resetDb(request)
  await setupSeededPartnership(request)

  await login(page, 'klient_abc', 'HASLO1')
  await createContractAsClient(page)
  await sendDraftAsClient(page)
  await page.getByTestId('nav-logout').click()

  await login(page, 'wykonawca_xyz', 'HASLO2')
  await openContractAsContractor(page)

  await expect(page.getByTestId('contract-page')).toBeVisible()
  await expect(page.getByTestId('contract-primary-action')).toContainText('Akceptuj')
  await page.getByTestId('contract-primary-action').click()

  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Active')
  await expect(page.getByTestId('contract-status')).toHaveText('Aktywny')

  await page.getByTestId('nav-logout').click()

  await login(page, 'klient_abc', 'HASLO1')
  await openContractAsClient(page)
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Active')
})

test('Renegocjacja kontraktu - zmiana pól i powrót do "W negocjacji"', async ({ page, request }) => {
  await resetDb(request)
  await setupSeededPartnership(request)

  await login(page, 'klient_abc', 'HASLO1')
  await createContractAsClient(page)
  await sendDraftAsClient(page)
  await page.getByTestId('nav-logout').click()

  await login(page, 'wykonawca_xyz', 'HASLO2')
  await openContractAsContractor(page)

  await expect(page.getByTestId('contract-primary-action')).toContainText('Akceptuj')
  await page.getByTestId('contract-primary-action').click()
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Active')

  await expect(page.getByTestId('contract-primary-action')).toContainText('Renegocjuj')
  await page.getByTestId('contract-primary-action').click()
  await expect(page.getByTestId('contract-renegotiate-modal')).toBeVisible()
  await page.getByTestId('contract-renegotiate-templateDayOfWeek').selectOption('3')
  await page.getByTestId('contract-renegotiate-arrivalFrom').fill('09:00')
  await page.getByTestId('contract-renegotiate-arrivalTo').fill('10:30')
  await page.getByTestId('contract-renegotiate-leadTimeDays').fill('10')
  await page.getByTestId('contract-renegotiate-modal-send').click()
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Waiting')
  await expect(page.getByTestId('contract-status')).toHaveText('Oczekujace')
  await expect(page.getByTestId('contract-template')).toHaveText('środa 09:00-10:30')
  await expect(page.getByTestId('contract-lead-time')).toHaveText('10 dni kalendarzowych')
  await expect(page.getByTestId('contract-template')).toHaveAttribute('data-renegotiated', 'true')
  await expect(page.getByTestId('contract-arrival-window')).toHaveAttribute('data-renegotiated', 'true')
  await expect(page.getByTestId('contract-lead-time')).toHaveAttribute('data-renegotiated', 'true')

  const groupedChangeRow = page.locator('[data-testid="contract-history-row"][data-entry-type="FieldChanged"]').first()
  await expect(groupedChangeRow).toBeVisible()
  await expect(groupedChangeRow).toContainText('Dzień tygodnia: poniedziałek -> środa')
  await expect(groupedChangeRow).toContainText('Okno przyjazdu: 07:00 -> 09:00')
  await expect(groupedChangeRow).toContainText('Okno przyjazdu: 08:00 -> 10:30')
  await expect(groupedChangeRow).toContainText('Lead time (dni): 7 -> 10')

  await page.getByTestId('nav-logout').click()

  await login(page, 'klient_abc', 'HASLO1')
  await openContractAsClient(page)
  await expect(page.getByTestId('contract-primary-action')).toContainText('Akceptuj')
})

test('Renegocjacja 2 pol grupuje sie w jedna karte z dwoma wierszami zmian', async ({ page, request }) => {
  await resetDb(request)
  await setupSeededPartnership(request)

  await login(page, 'klient_abc', 'HASLO1')
  await createContractAsClient(page)
  await sendDraftAsClient(page)
  await page.getByTestId('nav-logout').click()

  await login(page, 'wykonawca_xyz', 'HASLO2')
  await openContractAsContractor(page)

  await expect(page.getByTestId('contract-primary-action')).toContainText('Akceptuj')
  await page.getByTestId('contract-primary-action').click()
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Active')

  await page.getByTestId('contract-primary-action').click()
  await expect(page.getByTestId('contract-renegotiate-modal')).toBeVisible()

  await page.getByTestId('contract-renegotiate-arrivalFrom').fill('06:30')
  await page.getByTestId('contract-renegotiate-leadTimeDays').fill('10')
  await page.getByTestId('contract-renegotiate-modal-send').click()

  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Waiting')
  await expect(page.locator('[data-testid="contract-history-row"][data-entry-type="FieldChanged"]')).toHaveCount(1)
  const groupedChangeRow = page.locator('[data-testid="contract-history-row"][data-entry-type="FieldChanged"]').first()
  await expect(groupedChangeRow).toContainText('Okno przyjazdu: 07:00 -> 06:30')
  await expect(groupedChangeRow).toContainText('Lead time (dni): 7 -> 10')
  await expect(groupedChangeRow).not.toContainText('Dzień tygodnia:')
  await expect(groupedChangeRow).not.toContainText('08:00 ->')
})

test('Renegocjacja kontraktu blokuje submit dla nieprawidlowego okna przyjazdu', async ({ page, request }) => {
  await resetDb(request)
  await setupSeededPartnership(request)

  await login(page, 'klient_abc', 'HASLO1')
  await createContractAsClient(page)
  await sendDraftAsClient(page)
  await page.getByTestId('nav-logout').click()

  await login(page, 'wykonawca_xyz', 'HASLO2')
  await openContractAsContractor(page)
  await expect(page.getByTestId('contract-primary-action')).toContainText('Akceptuj')
  await page.getByTestId('contract-primary-action').click()
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Active')

  await expect(page.getByTestId('contract-primary-action')).toContainText('Renegocjuj')
  await page.getByTestId('contract-primary-action').click()
  await expect(page.getByTestId('contract-renegotiate-modal')).toBeVisible()
  await page.getByTestId('contract-renegotiate-arrivalFrom').fill('11:00')
  await page.getByTestId('contract-renegotiate-arrivalTo').fill('10:00')
  await page.getByTestId('contract-renegotiate-modal-send').click()

  await expect(page.getByTestId('contract-error')).toBeVisible()
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Active')
})

test('Ponowna akceptacja renegocjowanego kontraktu', async ({ page, request }) => {
  await resetDb(request)
  await setupSeededPartnership(request)

  await login(page, 'klient_abc', 'HASLO1')
  await createContractAsClient(page)
  await sendDraftAsClient(page)
  await page.getByTestId('nav-logout').click()

  await login(page, 'wykonawca_xyz', 'HASLO2')
  await openContractAsContractor(page)
  await expect(page.getByTestId('contract-primary-action')).toContainText('Akceptuj')
  await page.getByTestId('contract-primary-action').click()
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Active')

  await expect(page.getByTestId('contract-primary-action')).toContainText('Renegocjuj')
  await page.getByTestId('contract-primary-action').click()
  await expect(page.getByTestId('contract-renegotiate-modal')).toBeVisible()
  await page.getByTestId('contract-renegotiate-templateDayOfWeek').selectOption('3')
  await page.getByTestId('contract-renegotiate-arrivalFrom').fill('09:00')
  await page.getByTestId('contract-renegotiate-arrivalTo').fill('10:30')
  await page.getByTestId('contract-renegotiate-leadTimeDays').fill('10')
  await page.getByTestId('contract-renegotiate-modal-send').click()
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Waiting')

  await page.getByTestId('nav-logout').click()

  await login(page, 'klient_abc', 'HASLO1')
  await openContractAsClient(page)

  await expect(page.getByTestId('contract-primary-action')).toContainText('Akceptuj')
  await page.getByTestId('contract-primary-action').click()
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Active')

  await expect(page.getByTestId('contract-primary-action')).toContainText('Renegocjuj')
  await page.getByTestId('contract-primary-action').click()
  await expect(page.getByTestId('contract-renegotiate-modal')).toBeVisible()
  await page.getByTestId('contract-renegotiate-templateDayOfWeek').selectOption('4')
  await page.getByTestId('contract-renegotiate-arrivalFrom').fill('11:00')
  await page.getByTestId('contract-renegotiate-arrivalTo').fill('12:00')
  await page.getByTestId('contract-renegotiate-leadTimeDays').fill('11')
  await page.getByTestId('contract-renegotiate-modal-send').click()
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Waiting')
  await expect(page.getByTestId('contract-pending')).toHaveText('Wykonawca')

  await page.getByTestId('nav-logout').click()

  await login(page, 'wykonawca_xyz', 'HASLO2')
  await openContractAsContractor(page)

  await expect(page.getByTestId('contract-primary-action')).toContainText('Akceptuj')
  await page.getByTestId('contract-primary-action').click()
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Active')
  await expect(page.getByTestId('contract-template')).toHaveText('czwartek 11:00-12:00')
  await expect(page.getByTestId('contract-lead-time')).toHaveText('11 dni kalendarzowych')
})

test('Zamknięcie kontraktu', async ({ page, request }) => {
  await resetDb(request)
  await setupSeededPartnership(request)

  await login(page, 'klient_abc', 'HASLO1')
  await createContractAsClient(page)
  await sendDraftAsClient(page)
  await page.getByTestId('nav-logout').click()

  await login(page, 'wykonawca_xyz', 'HASLO2')
  await openContractAsContractor(page)
  await expect(page.getByTestId('contract-primary-action')).toContainText('Akceptuj')
  await page.getByTestId('contract-primary-action').click()
  await page.getByTestId('nav-logout').click()

  await login(page, 'klient_abc', 'HASLO1')
  await openContractAsClient(page)

  await expect(page.getByTestId('contract-close-section')).toBeVisible()
  await page.getByTestId('contract-close').click()
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Closed')
  await expect(page.getByTestId('contract-status')).toHaveText('Zamknięty')
})

test('Po zamknieciu i ponownym utworzeniu kontraktu nie przenosi oznaczen renegocjacji', async ({ page, request }) => {
  await resetDb(request)
  const { partnershipId } = await setupSeededPartnership(request)

  await login(page, 'klient_abc', 'HASLO1')
  await createContractAsClient(page)
  await sendDraftAsClient(page)
  await page.getByTestId('nav-logout').click()

  await login(page, 'wykonawca_xyz', 'HASLO2')
  await openContractAsContractor(page)
  await expect(page.getByTestId('contract-primary-action')).toContainText('Akceptuj')
  await page.getByTestId('contract-primary-action').click()
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Active')
  const contractId = page.url().split('/').at(-1) ?? ''
  expect(contractId, 'contract id should be available in url').not.toBe('')

  const contractorToken = await loginApi(request, 'wykonawca_xyz', 'HASLO2')
  const draftResp = await request.post(`${API_BASE_URL}/api/contracts/${contractId}/request-renegotiation`, {
    headers: await apiAuthHeaders(contractorToken),
    data: { leadTimeDays: 10 },
  })
  expect(draftResp.status(), 'unsent draft renegotiation should succeed').toBe(204)
  await page.reload()
  await expect(page.getByTestId('contract-lead-time')).toHaveAttribute('data-renegotiated', 'true')

  await page.getByTestId('nav-logout').click()
  await login(page, 'klient_abc', 'HASLO1')
  await openContractAsClient(page)
  await page.getByTestId('contract-close').click()
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Closed')
  await expect(page.getByTestId('contract-lead-time')).toHaveAttribute('data-renegotiated', 'false')

  const clientToken = await loginApi(request, 'klient_abc', 'HASLO1')
  const recreate = await request.post(`${API_BASE_URL}/api/client/partnerships/${partnershipId}/contracts/demolition`, {
    headers: await apiAuthHeaders(clientToken),
    data: {
      templateDayOfWeek: 1,
      arrivalFrom: '07:00',
      arrivalTo: '08:00',
      leadTimeDays: 7,
    },
  })
  expect(recreate.status(), 'contract recreate should succeed').toBe(200)

  await openContractAsClient(page)
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Draft')
  await expect(page.getByTestId('contract-template')).toHaveAttribute('data-renegotiated', 'false')
  await expect(page.getByTestId('contract-arrival-window')).toHaveAttribute('data-renegotiated', 'false')
  await expect(page.getByTestId('contract-lead-time')).toHaveAttribute('data-renegotiated', 'false')
})

test('[safety-net] Akcje Send/Accept/Close utrzymuja lifecycle kontraktu i historie', async ({ page, request }) => {
  await resetDb(request)
  await setupSeededPartnership(request)

  await login(page, 'klient_abc', 'HASLO1')
  await createContractAsClient(page)
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Draft')

  await sendDraftAsClient(page)
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Waiting')

  await page.getByTestId('nav-logout').click()
  await login(page, 'wykonawca_xyz', 'HASLO2')
  await openContractAsContractor(page)
  await expect(page.getByTestId('contract-primary-action')).toContainText('Akceptuj')
  await page.getByTestId('contract-primary-action').click()
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Active')
  await expect(page.locator('[data-testid="contract-history-row"][data-entry-type="ContractAccepted"]')).toHaveCount(1)

  await page.getByTestId('nav-logout').click()
  await login(page, 'klient_abc', 'HASLO1')
  await expect(page.getByTestId('client-page')).toBeVisible()
  await page.goto('/client/partnerships')
  await expect(page.getByTestId('client-partnerships-page')).toBeVisible()
  await page.getByTestId('client-open-contract').click()

  await expect(page.getByTestId('contract-close-section')).toBeVisible()
  await page.getByTestId('contract-close').click()
  await expect(page.getByTestId('contract-status')).toHaveAttribute('data-status', 'Closed')
  await expect(page.locator('[data-testid="contract-history-row"][data-entry-type="ContractClosed"]')).toHaveCount(1)
})

test('Kontrakt w negocjacji blokuje wejscie do tworzenia zlecen i pokazuje CTA Dodaj kontrakt', async ({ page, request }) => {
  await resetDb(request)
  await setupSeededPartnership(request)

  await login(page, 'klient_abc', 'HASLO1')
  await createContractAsClient(page)

  await page.goto('/client')
  await expect(page.getByTestId('client-add-contract')).toBeVisible()
  await expect(page.getByTestId('client-create-order')).toHaveCount(0)
})
