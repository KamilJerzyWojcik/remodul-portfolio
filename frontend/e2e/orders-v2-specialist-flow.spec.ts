import { type APIRequestContext, type Page, expect, test } from '@playwright/test'
import { apiAuthHeaders, loginApi, type CookieApiSession } from './helpers/apiSession'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  goToOrdersV2CreateDateStep,
  goToOrdersV2CreatePartnerStep,
  submitOrdersV2CreateWizard,
} from './helpers/ordersV2CreateWizard'

const API_BASE_URL = process.env.E2E_API_BASE_URL ?? 'http://localhost:5130'

function createPdfFixture(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), `remodul-${prefix}-`))
  const file = join(dir, `${prefix}.pdf`)
  writeFileSync(file, '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<<>>\n%%EOF')
  return file
}

function createJpegFixture(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), `remodul-${prefix}-`))
  const file = join(dir, `${prefix}.jpg`)
  writeFileSync(file, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]))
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

type SpecialistFixture = {
  specialistLogin: string
  specialistPassword: string
  clientOwnerLogin: string
  clientOwnerPassword: string
  contractorOwnerLogin: string
  contractorOwnerPassword: string
  coordinatorLogin: string
  coordinatorPassword: string
  contractorTenantId: string
  initialPartnerId: string
  todayIsoDate: string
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

async function prepareSpecialistFixture(
  request: APIRequestContext,
  options?: { todayIsoDate?: string; autoActivateContract?: boolean },
): Promise<SpecialistFixture> {
  await resetDb(request)
  const todayIsoDate = options?.todayIsoDate ?? toIsoDate(new Date())
  await setClock(request, todayIsoDate)

  const suffix = Date.now().toString().slice(-6)
  const specialistLogin = `specialist_${suffix}`
  const specialistPassword = 'HASLO2'
  const coordinatorLogin = `coordinator_${suffix}`
  const clientOwnerLogin = `client_owner_${suffix}`
  const contractorOwnerLogin = `contractor_owner_${suffix}`
  const initialPartnerId = '4a6d8858-10c7-4c38-aefb-cf44f2a03201'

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
          id: initialPartnerId,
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

  const fixture = {
    specialistLogin,
    specialistPassword,
    clientOwnerLogin,
    clientOwnerPassword: 'HASLO1',
    contractorOwnerLogin,
    contractorOwnerPassword: 'HASLO3',
    coordinatorLogin,
    coordinatorPassword: 'HASLO4',
    contractorTenantId,
    initialPartnerId,
    todayIsoDate,
  }

  if (options?.autoActivateContract !== false) {
    await ensureActiveContract(request, fixture, { templateDayOfWeek: 1, leadTimeDays: 7 })
  }

  return fixture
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

async function ensureActiveContract(
  request: APIRequestContext,
  fixture: SpecialistFixture,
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

  const partnershipsAfter = await loadClientPartnerships()
  const refreshed = partnershipsAfter.find((item) => item.partnershipId === partnership.partnershipId)
  expect(refreshed?.contract?.status).toBe('Active')
}

async function fillTechnicalStage(
  page: Page,
  options?: {
    activityDescription?: 'Likwidacja' | 'Remodeling'
    aggregatesLocationText?: string
    aggregatesLocationEvidence?: boolean
    additionalTechnicalAttachment?: boolean
    warehouseItems?: string
    warehousemanLabel?: string
  },
) {
  const activityDescription = options?.activityDescription ?? 'Likwidacja'
  const activityOption = page.getByTestId(
    `orders-v2-technical-activity-description-${activityDescription === 'Remodeling' ? 'remodeling' : 'liquidation'}`,
  )
  await activityOption.click()
  await expect(activityOption.getByRole('radio')).toBeChecked()
  await expect(page.getByTestId('orders-v2-technical-aggregate-to-remain')).toHaveCount(0)
  await page.getByTestId('orders-v2-technical-old-technology-file').setInputFiles(createPdfFixture('old-technology'))
  await expect(page.getByTestId('orders-v2-technical-old-technology-name')).toBeVisible()
  await page.getByTestId('orders-v2-technical-new-technology-file').setInputFiles(createPdfFixture('new-technology'))
  await expect(page.getByTestId('orders-v2-technical-new-technology-name')).toBeVisible()
  await ensureTechnicalSectionOpen(page, 'orders-v2-technical-keys-location', 'Lokalizacja i klucze')
  await page.getByTestId('orders-v2-technical-keys-location').fill('U ochrony')
  await page.getByTestId('orders-v2-technical-guidelines').fill('Maska FFP2')
  await ensureTechnicalSectionOpen(page, 'orders-v2-technical-copper-installation-scope', 'Instalacja miedziana')
  await page.getByTestId('orders-v2-technical-copper-installation-scope').fill('Czesciowy demontaz pionu')
  await ensureTechnicalSectionOpen(page, 'orders-v2-technical-aggregates-location', 'Instalacja miedziana')
  await page.getByTestId('orders-v2-technical-aggregates-location').fill(
    options?.aggregatesLocationText ?? 'Dach, wysokosc ok. 4m',
  )
  if (options?.aggregatesLocationEvidence) {
    await page
      .getByTestId('orders-v2-technical-aggregates-location-file')
      .setInputFiles(createJpegFixture('aggregates-location'))
    await expect(page.getByTestId('orders-v2-technical-aggregates-location-uploaded')).toContainText(
      'aggregates-location.jpg',
    )
  }
  await ensureTechnicalSectionOpen(page, 'orders-v2-technical-crew-work-limitations', 'Ograniczenia i materialy')
  await page.getByTestId('orders-v2-technical-crew-work-limitations').fill('Praca tylko 08:00-16:00')
  if (options?.warehouseItems && options?.warehousemanLabel) {
    // Po Slice 7: nie ma juz checkboxa warehouseTransportRequired - dodanie obiektu z katalogu
    // (default transportToWarehouse=true) auto-aktywuje warehouseman + transport notes section.
    await page.getByTestId('orders-v2-technical-warehouse-object-option-0').click()
    await expect(page.getByTestId('orders-v2-technical-warehouse-items-warehouseman-section')).toBeVisible()
    await page.getByTestId('orders-v2-technical-items-to-warehouse').fill(options.warehouseItems)
    await expect(page.getByTestId('orders-v2-technical-warehouseman-select')).toBeEnabled()
    await page.getByTestId('orders-v2-technical-warehouseman-select').selectOption({ label: options.warehousemanLabel })
  }
  await ensureTechnicalSectionOpen(page, 'orders-v2-technical-additional-information', 'Informacje dodatkowe')
  await page.getByTestId('orders-v2-technical-additional-information').fill('Na miejscu bedzie kierownik lokalu')
  if (options?.additionalTechnicalAttachment) {
    if (await page.getByTestId('orders-v2-technical-additional-files-input').count() === 0) {
      await page.getByTestId('orders-v2-technical-section-additionalFiles-toggle').click()
    }
    await expect(page.getByTestId('orders-v2-technical-additional-files')).toBeVisible()
    await page.getByTestId('orders-v2-technical-additional-files-input').setInputFiles(createPdfFixture('additional-technical'))
    await expect(page.getByTestId('orders-v2-technical-additional-files')).toContainText('additional-technical.pdf')
  }
  await page.getByTestId('orders-v2-technical-keys-location').fill('U ochrony')
  await expect(page.getByTestId('orders-v2-technical-keys-location')).toHaveValue('U ochrony')
}

async function ensureTechnicalSectionOpen(page: Page, fieldTestId: string, sectionName: string) {
  const field = page.getByTestId(fieldTestId)
  if (await field.count()) {
    return
  }

  await page.getByRole('button', { name: new RegExp(sectionName, 'i') }).click()
  await expect(field).toBeVisible()
}

async function expectAccordionProgress(page: Page, sectionName: string, progressLabel: string) {
  await expect(page.getByRole('button', { name: new RegExp(sectionName, 'i') })).toContainText(progressLabel)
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

async function createWarehouseman(
  request: APIRequestContext,
  specialistToken: CookieApiSession,
  payload: { firstName: string; lastName: string; phone: string; email: string },
): Promise<{ warehousemanId: string }> {
  const response = await request.post(`${API_BASE_URL}/api/orders-v2/warehousemen`, {
    headers: await apiAuthHeaders(specialistToken),
    data: payload,
  })
  expect(response.status()).toBe(201)
  return (await response.json()) as { warehousemanId: string }
}

test('Specjalista: inbox pokazuje status pracy, partnera, brygadziste i magazyniera', async ({ page, request }) => {
  const fixture = await prepareSpecialistFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const executionDateIso = isoDateFromOffset(fixture.todayIsoDate, 10)

  const warehouseman = await createWarehouseman(request, specialistToken, {
    firstName: 'Jan',
    lastName: 'Magazynier',
    phone: '+48 700 222 111',
    email: `inbox.warehouseman.${Date.now()}@example.com`,
  })
  const foreman = await createCoordinatorWorker(request, coordinatorToken, {
    firstName: 'Adam',
    lastName: 'Brygadzista',
    phone: '+48 700 222 555',
    email: `inbox.foreman.${Date.now()}@example.com`,
  })

  const createOrderResponse = await request.post(`${API_BASE_URL}/api/orders-v2/orders`, {
    headers: await apiAuthHeaders(specialistToken),
    data: {
      orderType: 'Demontaz',
      executorCompanyId: fixture.contractorTenantId,
      partnerId: fixture.initialPartnerId,
      location: 'Warszawa, ul. Inboxowa 5',
      sapNumber: 'SAP-INBOX-E2E-01',
      executionDate: executionDateIso,
    },
  })
  expect(createOrderResponse.status()).toBe(201)
  const createdOrder = (await createOrderResponse.json()) as { orderId: string }

  const submitMinimum = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${createdOrder.orderId}/transitions/SubmitMinimumData`,
    { headers: await apiAuthHeaders(specialistToken) },
  )
  expect(submitMinimum.status()).toBe(200)

  const technicalUpdate = await request.put(`${API_BASE_URL}/api/orders-v2/orders/${createdOrder.orderId}/stages/ZbieranieInformacji`, {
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
      warehouseTransportRequired: true,
      itemsToWarehouse: 'Agregat 1x',
      warehousemanId: warehouseman.warehousemanId,
      warehouseRequestedObjects: [{ name: 'Agregat', quantity: 1, transportToWarehouse: true }],
      additionalInformation: 'Na miejscu bedzie kierownik lokalu',
    },
  })
  expect(technicalUpdate.status()).toBe(200)

  const completeTechnical = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${createdOrder.orderId}/transitions/CompleteTechnicalDataBefore72h`,
    { headers: await apiAuthHeaders(specialistToken) },
  )
  expect(completeTechnical.status()).toBe(200)

  const saveWarehouseObjects = await request.put(`${API_BASE_URL}/api/orders-v2/orders/${createdOrder.orderId}/warehouse-delivery-objects`, {
    headers: await apiAuthHeaders(coordinatorToken),
    data: [{ name: 'Agregat' }],
  })
  expect(saveWarehouseObjects.status()).toBe(200)

  const coordinatorUpdate = await request.put(`${API_BASE_URL}/api/orders-v2/orders/${createdOrder.orderId}/stages/ZbieranieInformacji`, {
    headers: await apiAuthHeaders(coordinatorToken),
    data: {
      estimatedAmount: '2100',
      foremanWorkerId: foreman.workerId,
      workerIds: [foreman.workerId],
      subcontractorId: '',
    },
  })
  expect(coordinatorUpdate.status()).toBe(200)

  const startExecution = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${createdOrder.orderId}/transitions/StartExecution`,
    { headers: await apiAuthHeaders(coordinatorToken) },
  )
  expect(startExecution.status()).toBe(200)

  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)
  await page.goto('/orders-v2/specialist')

  await expect(page.getByTestId('orders-v2-specialist-work-inbox')).toBeVisible()
  const row = page.locator(
    `[data-testid="orders-v2-specialist-work-inbox-row"][data-order-id="${createdOrder.orderId}"]`,
  )
  await expect(row).toContainText('Do domkniecia dokumentacji')
  await expect(row).toContainText('Anna Partner')
  await expect(row).toContainText('Adam Brygadzista')
  await expect(row).toContainText('Jan Magazynier')
  await expect(row.getByTestId('orders-v2-specialist-open-details')).toBeVisible()

  await page.getByTestId('orders-v2-specialist-filter-documents').click()
  await expect(row).toBeVisible()
  await expect(page.getByTestId('nav-orders-v2-specialist-calendar')).toContainText(/Terminy|Dates/)
})

test('Specjalista: autouzupelnia typ/firme i waliduje wymagane pole Partner', async ({ page, request }) => {
  const fixture = await prepareSpecialistFixture(request)
  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)

  await page.goto('/orders-v2/specialist/new')
  await expect(page.getByTestId('orders-v2-specialist-create-page')).toBeVisible()

  await expect(page.getByTestId('orders-v2-create-order-type')).toHaveValue('Demontaz')
  await expect(page.getByTestId('orders-v2-create-contractor')).toHaveValue(fixture.contractorTenantId)
  await expect(page.getByTestId('orders-v2-create-contractor')).toBeDisabled()
  await expect(page.getByTestId('orders-v2-create-partner-search')).toHaveCount(0)
  await expect(page.getByTestId('orders-v2-create-open-partners')).toHaveCount(0)

  await goToOrdersV2CreatePartnerStep(page, {
    location: 'Warszawa, ul. Kwiatowa 2',
    sapNumber: 'SAP-001',
  })
  await page.getByTestId('orders-v2-create-wizard-next').click()

  await expect(page.getByText(/wymagane|required/i)).toHaveCount(1)
})

test('Specjalista: bez aktywnego kontraktu flow tworzenia jest zablokowany', async ({ page, request }) => {
  const fixture = await prepareSpecialistFixture(request, { autoActivateContract: false })
  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)

  await page.goto('/orders-v2/specialist/new')

  await expect(page.getByTestId('orders-v2-create-active-contract-required')).toBeVisible()
  await expect(page.getByTestId('orders-v2-create-contractor')).toHaveValue('')
  await expect(page.getByTestId('orders-v2-create-partner-search')).toHaveCount(0)
  await page.getByTestId('orders-v2-create-location').fill('Warszawa, ul. Kwiatowa 2')
  await page.getByTestId('orders-v2-create-sap-number').fill('SAP-NO-CONTRACT-01')
  await page.getByTestId('orders-v2-create-wizard-next').click()
  await expect(page.getByTestId('orders-v2-create-partner-search')).toHaveCount(0)
  await expect(page.getByTestId('orders-v2-create-active-contract-required')).toBeVisible()
})

test('Specjalista: zapisuje etap 1 i etap 2', async ({ page, request }) => {
  const fixture = await prepareSpecialistFixture(request)
  const executionDateIso = isoDateFromOffset(fixture.todayIsoDate, 10)
  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)

  await page.goto('/orders-v2/specialist/new')

  await submitOrdersV2CreateWizard(page, {
    partnerId: fixture.initialPartnerId,
    location: 'Warszawa, ul. Kwiatowa 2',
    sapNumber: 'SAP-002',
    executionDateIso,
  })

  await expect(page.getByTestId('orders-v2-details-page')).toBeVisible()
  await expect(page.getByTestId('orders-v2-details-form-stage')).toHaveText('Zbieranie informacji')
  await expect(page.getByTestId('orders-v2-stage-stepper')).toBeVisible()
  await expect(page.getByTestId('orders-v2-stage-step-data-collection')).toHaveAttribute('data-state', 'current')

  await fillTechnicalStage(page, {
    aggregatesLocationText: '',
    aggregatesLocationEvidence: true,
    additionalTechnicalAttachment: true,
  })
  await page.getByTestId('orders-v2-technical-save').click()

  await expect(page.getByTestId('orders-v2-details-business-status')).toHaveText('Do uruchomienia realizacji')
  await expect(page.getByTestId('orders-v2-stage2-panel-specialist-readonly')).toBeVisible()
  await expect(page.getByTestId('orders-v2-stage2-panel-specialist-readonly')).toContainText('Likwidacja')
  await expect(page.getByTestId('orders-v2-stage2-panel-specialist-readonly')).toContainText('aggregates-location.jpg')
  await expect(page.getByTestId('orders-v2-stage2-panel-specialist-readonly')).toContainText('additional-technical.pdf')
  await expect(page.getByTestId('orders-v2-technical-missing-summary')).toHaveCount(0)
  await expect(page.getByTestId('orders-v2-specialist-stage2-status-highlight')).toBeVisible()
})

test('Specjalista: harmonijka materialow liczy tylko aktywne pola', async ({ page, request }) => {
  const fixture = await prepareSpecialistFixture(request)
  const executionDateIso = isoDateFromOffset(fixture.todayIsoDate, 10)
  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)

  await page.goto('/orders-v2/specialist/new')
  await submitOrdersV2CreateWizard(page, {
    partnerId: fixture.initialPartnerId,
    location: 'Warszawa, ul. Licznikowa 3',
    sapNumber: 'SAP-COUNT-01',
    executionDateIso,
  })
  await expect(page.getByTestId('orders-v2-details-page')).toBeVisible()

  await page.getByRole('button', { name: /Ograniczenia i materialy/i }).click()
  // Po Slice 7: materials wymaga tylko crewWorkLimitations gdy lista pusta (1/1 po wypelnieniu).
  await expectAccordionProgress(page, 'Ograniczenia i materialy', '0/1')

  await page.getByTestId('orders-v2-technical-crew-work-limitations').fill('Praca tylko 08:00-16:00')
  await expectAccordionProgress(page, 'Ograniczenia i materialy', '1/1')

  // Dodanie obiektu warehouse-bound aktywuje warehousemanId jako required -> 1/2.
  await page.getByTestId('orders-v2-technical-warehouse-object-option-0').click()
  await expect(page.getByTestId('orders-v2-technical-items-to-warehouse')).toBeVisible()
  await expect(page.getByTestId('orders-v2-technical-warehouseman-select')).toBeVisible()
  await expectAccordionProgress(page, 'Ograniczenia i materialy', '1/2')
})

test('Specjalista: po reloadzie etapu 2 widzi readonly, edytuje i zapisuje ponownie', async ({ page, request }) => {
  const fixture = await prepareSpecialistFixture(request)
  const executionDateIso = isoDateFromOffset(fixture.todayIsoDate, 10)
  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)

  await page.goto('/orders-v2/specialist/new')
  await submitOrdersV2CreateWizard(page, {
    partnerId: fixture.initialPartnerId,
    location: 'Warszawa, ul. Trwala 12',
    sapNumber: 'SAP-RELOAD-01',
    executionDateIso,
  })
  await expect(page.getByTestId('orders-v2-details-page')).toBeVisible()

  await fillTechnicalStage(page)
  await page.getByTestId('orders-v2-technical-save').click()
  await expect(page.getByTestId('orders-v2-stage2-panel-specialist-readonly')).toBeVisible()
  await expect(page.getByTestId('orders-v2-stage2-panel-specialist-readonly')).toContainText('U ochrony')
  await expect(page.getByTestId('orders-v2-stage2-panel-specialist-readonly')).toContainText('Likwidacja')

  await page.reload()
  await expect(page.getByTestId('orders-v2-stage2-panel-specialist-readonly')).toBeVisible()
  await expect(page.getByTestId('orders-v2-stage2-panel-specialist-readonly')).toContainText('U ochrony')
  await expect(page.getByTestId('orders-v2-stage2-panel-specialist-readonly')).toContainText('Likwidacja')

  await page.getByTestId('orders-v2-stage2-edit').click()
  await expect(page.getByTestId('orders-v2-stage2-panel')).toBeVisible()
  await ensureTechnicalSectionOpen(page, 'orders-v2-technical-guidelines', 'Lokalizacja i klucze')
  await page.getByTestId('orders-v2-technical-guidelines').fill('Maska FFP3')
  await page.getByTestId('orders-v2-technical-save').click()
  await expect(page.getByTestId('orders-v2-stage2-panel-specialist-readonly')).toBeVisible()
  await expect(page.getByTestId('orders-v2-stage2-panel-specialist-readonly')).toContainText('Maska FFP3')
})

test('Specjalista i Koordynator: widza readonly magazynu z informacja czy/co/kto i lista obiektow', async ({ page, request, browser }) => {
  const fixture = await prepareSpecialistFixture(request)
  const executionDateIso = isoDateFromOffset(fixture.todayIsoDate, 10)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await createWarehouseman(request, specialistToken, {
    firstName: 'Jan',
    lastName: 'Magazynier',
    phone: '+48 700 222 111',
    email: `warehouseman.flow.${Date.now()}@example.com`,
  })

  const createOrderResponse = await request.post(`${API_BASE_URL}/api/orders-v2/orders`, {
    headers: await apiAuthHeaders(specialistToken),
    data: {
      orderType: 'Demontaz',
      executorCompanyId: fixture.contractorTenantId,
      partnerId: fixture.initialPartnerId,
      location: 'Warszawa, ul. Magazynowa 4',
      sapNumber: 'SAP-WAREHOUSE-E2E-01',
      executionDate: executionDateIso,
    },
  })
  expect(createOrderResponse.status()).toBe(201)
  const createdOrder = await createOrderResponse.json() as { orderId: string }
  expect(createdOrder.orderId).toBeTruthy()

  const submitMinimumDataResponse = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${createdOrder.orderId}/transitions/SubmitMinimumData`,
    {
      headers: await apiAuthHeaders(specialistToken),
    },
  )
  expect(submitMinimumDataResponse.status()).toBe(200)

  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)
  const orderId = createdOrder.orderId
  await page.goto(`/orders-v2/orders/${orderId}`)
  expect(orderId).toBeTruthy()

  await fillTechnicalStage(page, {
    warehouseItems: 'Agregat 1x, rury miedziane, wsporniki',
    warehousemanLabel: 'Jan Magazynier',
  })
  await expect(page.getByTestId('orders-v2-technical-warehouse-items-table')).toBeVisible()
  // 'Regały suche' jest na pozycji 19 w katalogu. fillTechnicalStage dodal juz Klimatyzacja (0).
  // Dodajemy 3x Regaly suche - count poszczegolnych pozycji rosnie.
  await page.getByTestId('orders-v2-technical-warehouse-object-option-19').click()
  await page.getByTestId('orders-v2-technical-warehouse-object-option-19').click()
  await page.getByTestId('orders-v2-technical-warehouse-object-option-19').click()
  // Klimatyzacja (z fillTechnicalStage) na pozycji 0, Regaly suche na pozycji 1 w liscie items.
  await expect(page.getByTestId('orders-v2-technical-warehouse-object-quantity-1')).toHaveValue('3')
  await page.getByTestId('orders-v2-technical-save').click()

  await expect(page.getByTestId('orders-v2-stage2-panel-specialist-readonly')).toBeVisible()
  await expect(page.getByTestId('orders-v2-technical-warehouseman-readonly')).toHaveText('Jan Magazynier')
  await expect(page.getByTestId('orders-v2-stage2-panel-specialist-readonly')).toContainText('Agregat 1x, rury miedziane, wsporniki')
  await expect(page.getByTestId('orders-v2-stage2-panel-specialist-readonly')).toContainText('Regały suche x3')

  await expect.poll(async () => {
    const response = await request.get(`${API_BASE_URL}/api/orders-v2/orders/${orderId}`, {
      headers: await apiAuthHeaders(coordinatorToken),
    })

    return response.status()
  }).toBe(200)

  const coordinatorContext = await browser.newContext()
  const coordinatorPage = await coordinatorContext.newPage()

  try {
    await loginUi(coordinatorPage, fixture.coordinatorLogin, fixture.coordinatorPassword)
    await coordinatorPage.goto(`/orders-v2/orders/${orderId}`)
    const openFullOrderLink = coordinatorPage.getByRole('link', { name: /Otworz pelne zlecenie/i })
    if (await openFullOrderLink.count()) {
      await openFullOrderLink.click()
    }

    await expect(coordinatorPage.getByTestId('coordinator-flow-page')).toBeVisible()
    await expect(coordinatorPage.getByTestId('orders-v2-coordinator-context-warehouse-transport-required')).toHaveCount(0)
    await expect(coordinatorPage.getByTestId('coordinator-flow-step-warehouse-objects')).toBeVisible()
    await expect(coordinatorPage.getByTestId('coordinator-flow-warehouse-specialist-context')).toContainText(
      'Agregat 1x, rury miedziane, wsporniki',
    )
    await expect(coordinatorPage.getByTestId('coordinator-flow-warehouse-specialist-context')).toContainText('Jan Magazynier')
    await expect(coordinatorPage.getByTestId('coordinator-flow-warehouse-specialist-requested')).toContainText('Regały suche')
    await expect(coordinatorPage.getByTestId('coordinator-flow-warehouse-specialist-requested')).toContainText('3')
    await expect(coordinatorPage.getByTestId('coordinator-flow-warehouse-specialist-requested')).toContainText('Do magazynu')
    await coordinatorPage.goto(`/orders-v2/orders/${orderId}/overview`)
    await expect(coordinatorPage.getByTestId('coordinator-overview-page')).toBeVisible()
    await expect(coordinatorPage.getByTestId('coordinator-overview-specialist')).toContainText('Opis czynności')
    await expect(coordinatorPage.getByTestId('coordinator-overview-specialist')).toContainText('Likwidacja')
  } finally {
    await coordinatorContext.close()
  }
})

test('Specjalista: etap 2 pozwala na zapis czesciowy i pokazuje brakujace dane', async ({ page, request }) => {
  const fixture = await prepareSpecialistFixture(request)
  const executionDateIso = isoDateFromOffset(fixture.todayIsoDate, 10)
  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)

  await page.goto('/orders-v2/specialist/new')
  await submitOrdersV2CreateWizard(page, {
    partnerId: fixture.initialPartnerId,
    location: 'Warszawa, ul. Kwiatowa 2',
    sapNumber: 'SAP-002A',
    executionDateIso,
  })
  await expect(page.getByTestId('orders-v2-details-page')).toBeVisible()

  await ensureTechnicalSectionOpen(page, 'orders-v2-technical-keys-location', 'Lokalizacja i klucze')
  await page.getByTestId('orders-v2-technical-keys-location').fill('U ochrony')
  await page.getByTestId('orders-v2-technical-guidelines').fill('Maska FFP2')

  const partialSaveResponse = page.waitForResponse((response) =>
    response.request().method() === 'PUT'
    && response.url().includes('/api/orders-v2/orders/')
    && response.url().includes('/stages/ZbieranieInformacji'),
  )
  await page.getByTestId('orders-v2-technical-save').click()
  expect((await partialSaveResponse).status()).toBe(200)

  await expect(page.getByTestId('orders-v2-stage2-panel')).toBeVisible()
  await expect(page.getByTestId('orders-v2-stage2-panel-specialist-readonly')).toHaveCount(0)
  await expect(page.getByTestId('orders-v2-technical-save-feedback')).toBeVisible()
  await expect(page.getByTestId('orders-v2-technical-missing-summary')).toBeVisible()
  await expect(page.getByTestId('orders-v2-technical-missing-summary-item-activityDescription')).toBeVisible()
  await expect(page.getByTestId('orders-v2-technical-missing-summary-item-oldTechnologyPdf')).toBeVisible()
  await expect(page.getByTestId('orders-v2-technical-missing-summary-item-newTechnologyPdf')).toBeVisible()
  await ensureTechnicalSectionOpen(page, 'orders-v2-technical-copper-installation-scope', 'Instalacja miedziana')
  await expect(page.getByTestId('orders-v2-technical-copper-installation-scope')).toHaveAttribute('aria-invalid', 'true')
  await ensureTechnicalSectionOpen(page, 'orders-v2-technical-crew-work-limitations', 'Ograniczenia i materialy')
  await expect(page.getByTestId('orders-v2-technical-crew-work-limitations')).toHaveAttribute('aria-invalid', 'true')

  await page.reload()
  await expect(page.getByTestId('orders-v2-stage2-panel')).toBeVisible()
  await ensureTechnicalSectionOpen(page, 'orders-v2-technical-keys-location', 'Lokalizacja i klucze')
  await expect(page.getByTestId('orders-v2-technical-keys-location')).toHaveValue('U ochrony')
  await expect(page.getByTestId('orders-v2-technical-guidelines')).toHaveValue('Maska FFP2')
  await expect(page.getByTestId('orders-v2-stage2-panel-specialist-readonly')).toHaveCount(0)
})

test('Specjalista: pobrany PDF technologii ma identyczne bajty jak uploadowany plik', async ({ page, request }, testInfo) => {
  const fixture = await prepareSpecialistFixture(request)
  const executionDateIso = isoDateFromOffset(fixture.todayIsoDate, 10)
  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)

  await page.goto('/orders-v2/specialist/new')
  await submitOrdersV2CreateWizard(page, {
    partnerId: fixture.initialPartnerId,
    location: 'Warszawa, ul. Pobieranie 7',
    sapNumber: 'SAP-DOWNLOAD-BYTES-01',
    executionDateIso,
  })
  await expect(page.getByTestId('orders-v2-details-page')).toBeVisible()

  const oldTechnologyPdfPath = createPdfFixture('old-technology-bytes')
  const uploadedBytes = readFileSync(oldTechnologyPdfPath)

  const activityOption = page.getByTestId('orders-v2-technical-activity-description-liquidation')
  await activityOption.click()
  await expect(activityOption.getByRole('radio')).toBeChecked()
  await page.getByTestId('orders-v2-technical-old-technology-file').setInputFiles(oldTechnologyPdfPath)
  await expect(page.getByTestId('orders-v2-technical-old-technology-name')).toBeVisible()
  await page.getByTestId('orders-v2-technical-new-technology-file').setInputFiles(createPdfFixture('new-technology-bytes'))
  await expect(page.getByTestId('orders-v2-technical-new-technology-name')).toBeVisible()
  await ensureTechnicalSectionOpen(page, 'orders-v2-technical-keys-location', 'Lokalizacja i klucze')
  await page.getByTestId('orders-v2-technical-keys-location').fill('U ochrony')
  await page.getByTestId('orders-v2-technical-guidelines').fill('Maska FFP2')
  await ensureTechnicalSectionOpen(page, 'orders-v2-technical-copper-installation-scope', 'Instalacja miedziana')
  await page.getByTestId('orders-v2-technical-copper-installation-scope').fill('Czesciowy demontaz pionu')
  await page.getByTestId('orders-v2-technical-aggregates-location').fill('Dach, wysokosc ok. 4m')
  await ensureTechnicalSectionOpen(page, 'orders-v2-technical-crew-work-limitations', 'Ograniczenia i materialy')
  await page.getByTestId('orders-v2-technical-crew-work-limitations').fill('Praca tylko 08:00-16:00')
  await ensureTechnicalSectionOpen(page, 'orders-v2-technical-additional-information', 'Informacje dodatkowe')
  await page.getByTestId('orders-v2-technical-additional-information').fill('Na miejscu bedzie kierownik lokalu')
  await page.getByTestId('orders-v2-technical-keys-location').fill('U ochrony')
  await expect(page.getByTestId('orders-v2-technical-keys-location')).toHaveValue('U ochrony')
  await page.getByTestId('orders-v2-technical-save').click()
  await expect(page.getByTestId('orders-v2-stage2-panel-specialist-readonly')).toBeVisible()

  const download = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('orders-v2-technical-old-technology-readonly-download').click(),
  ]).then((values) => values[0])

  const downloadedPath = testInfo.outputPath('old-technology-downloaded.pdf')
  await download.saveAs(downloadedPath)
  const downloadedBytes = readFileSync(downloadedPath)

  expect(downloadedBytes.equals(uploadedBytes)).toBeTruthy()
})

test('Specjalista: dla terminu < 7 dni pokazuje baner akceptacji i zapisuje bez uzasadnienia', async ({
  page,
  request,
}) => {
  const fixture = await prepareSpecialistFixture(request)
  const frontendTodayIso = fixture.todayIsoDate
  const frontendToday = fromIsoDate(frontendTodayIso)
  const nonExceptionDate = isoDateFromOffset(frontendTodayIso, 10)
  await ensureActiveContract(request, fixture, { templateDayOfWeek: 1, leadTimeDays: 7 })
  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)

  await page.goto('/orders-v2/specialist/new')

  await goToOrdersV2CreateDateStep(page, {
    partnerId: fixture.initialPartnerId,
    location: 'Warszawa, ul. Wyjatkowa 9',
    sapNumber: 'SAP-EX-01',
  })
  await expect(page.getByTestId(`orders-v2-create-calendar-day-${toIsoDate(addDays(frontendToday, -1))}`)).toHaveCount(0)

  await page.getByTestId(`orders-v2-create-calendar-day-${nonExceptionDate}`).click()
  await expect(page.getByTestId('orders-v2-create-exception-approval-banner')).toHaveCount(0)

  const leadTimeCandidates = Array.from({ length: 6 }, (_, idx) => toIsoDate(addDays(frontendToday, idx + 1)))
  let selectedLeadTimeDate: string | null = null
  for (const candidate of leadTimeCandidates) {
    if ((await page.getByTestId(`orders-v2-create-calendar-day-${candidate}`).count()) > 0) {
      selectedLeadTimeDate = candidate
      break
    }
  }
  if (!selectedLeadTimeDate) {
    throw new Error('Expected at least one lead-time date in the visible calendar range.')
  }

  await page.getByTestId(`orders-v2-create-calendar-day-${selectedLeadTimeDate}`).click()
  await expect(page.getByTestId('orders-v2-create-exception-approval-banner')).toBeVisible()
  await page.getByTestId('orders-v2-create-next').click()

  await expect(page.getByTestId('orders-v2-details-page')).toBeVisible()
  await expect(page.getByTestId('orders-v2-details-exception-pending')).toBeVisible()
})

test('Specjalista: kalendarz synchronizuje poczatek z backendowym today zamiast lokalnego zegara przegladarki', async ({
  page,
  request,
}) => {
  const fixture = await prepareSpecialistFixture(request)
  await ensureActiveContract(request, fixture, { templateDayOfWeek: 1, leadTimeDays: 7 })
  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)

  await page.goto('/orders-v2/specialist/new')
  await goToOrdersV2CreateDateStep(page, {
    partnerId: fixture.initialPartnerId,
    location: 'Warszawa, ul. Backend Today 1',
    sapNumber: 'SAP-CALENDAR-SYNC-01',
  })

  await expect(page.getByTestId(`orders-v2-create-calendar-day-${fixture.todayIsoDate}`)).toBeVisible()
  await expect(page.getByTestId(`orders-v2-create-calendar-day-${isoDateFromOffset(fixture.todayIsoDate, 6)}`)).toBeVisible()
  await expect(page.getByTestId(`orders-v2-create-calendar-day-${isoDateFromOffset(fixture.todayIsoDate, 7)}`)).toBeVisible()
})

test('Specjalista: moze przesunac kalendarz strzalka i wybrac dalszy termin', async ({ page, request }) => {
  const fixture = await prepareSpecialistFixture(request)
  const distantExecutionDateIso = isoDateFromOffset(fixture.todayIsoDate, 80)
  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)

  await page.goto('/orders-v2/specialist/new')

  await goToOrdersV2CreateDateStep(page, {
    partnerId: fixture.initialPartnerId,
    location: 'Warszawa, ul. Kalendarzowa 15',
    sapNumber: 'SAP-CALENDAR-ARROW-01',
  })
  const distantDateCell = page.getByTestId(`orders-v2-create-calendar-day-${distantExecutionDateIso}`)
  await expect(distantDateCell).toHaveCount(0)

  let monthNavigationClicks = 0
  let distantDateFound = false
  for (let attempt = 0; attempt < 6; attempt++) {
    await page.getByTestId('orders-v2-create-calendar-next-months').click()
    monthNavigationClicks += 1
    if ((await distantDateCell.count()) > 0) {
      distantDateFound = true
      break
    }
  }
  expect(monthNavigationClicks).toBeGreaterThan(0)
  expect(distantDateFound, `Expected ${distantExecutionDateIso} to be reachable after next-month navigation`).toBeTruthy()

  await expect(distantDateCell).toBeVisible()
  await distantDateCell.click()
  await expect(page.getByTestId('orders-v2-create-calendar')).toBeVisible()
  await expect(page.getByTestId('orders-v2-create-exception-approval-banner')).toHaveCount(0)

  await page.getByTestId('orders-v2-create-next').click()
  await expect(page.getByTestId('orders-v2-details-page')).toBeVisible()
})

test('Specjalista: modul Partnerzy dodaje/edytuje/dezaktywuje i ukrywa nieaktywnych w formularzu', async ({
  page,
  request,
}) => {
  const fixture = await prepareSpecialistFixture(request)
  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)

  await page.goto('/orders-v2/specialist/partners')
  await expect(page.getByTestId('orders-v2-partners-page')).toBeVisible()

  const createdEmail = `nowy.partner.${Date.now()}@example.com`

  await page.getByTestId('orders-v2-partner-add').click()
  await page.getByTestId('orders-v2-partner-first-name').fill('Nowy')
  await page.getByTestId('orders-v2-partner-last-name').fill('Partner')
  await page.getByTestId('orders-v2-partner-phone').fill('+48 700 100 200')
  await page.getByTestId('orders-v2-partner-email').fill(createdEmail)
  await expect(page.getByTestId('orders-v2-partner-password')).toHaveCount(0)
  await page.getByTestId('orders-v2-partner-submit').click()
  await expect(page.getByTestId('orders-v2-personnel-generated-password')).toBeVisible()
  await expect(page.getByTestId('orders-v2-personnel-generated-password-value')).not.toHaveText('')

  const createdRow = page.getByTestId(`orders-v2-partner-row-${createdEmail}`)
  await expect(createdRow).toBeVisible()

  await page.getByTestId(`orders-v2-partner-edit-${createdEmail}`).click()
  await page.getByTestId('orders-v2-partner-phone').fill('+48 700 999 888')
  await page.getByTestId('orders-v2-partner-submit').click()
  await expect(createdRow).toContainText('Nowy Partner')

  await page.getByTestId(`orders-v2-partner-deactivate-${createdEmail}`).click()
  await expect(createdRow).toHaveCount(0)
  await page.getByTestId('orders-v2-partner-filter-inactive').click()
  await expect(createdRow).toContainText('Nieaktywny')

  await page.goto('/orders-v2/specialist/new')
  await goToOrdersV2CreatePartnerStep(page, {
    location: 'Warszawa, ul. Partnerowa 10',
    sapNumber: 'SAP-PARTNER-INACTIVE-01',
  })
  await page.getByTestId('orders-v2-create-partner-search').fill('Nowy Partner')
  await expect(page.getByText('Nie znaleziono partnerow')).toBeVisible()
})

test('Specjalista: modul Magazynierzy dodaje/edytuje/dezaktywuje i pokazuje wygenerowane haslo', async ({
  page,
  request,
}) => {
  const fixture = await prepareSpecialistFixture(request)
  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)

  await page.goto('/orders-v2/specialist/warehousemen')
  await expect(page.getByTestId('orders-v2-warehousemen-page')).toBeVisible()

  const createdEmail = `nowy.magazynier.${Date.now()}@example.com`

  await page.getByTestId('orders-v2-warehouseman-add').click()
  await page.getByTestId('orders-v2-warehouseman-first-name').fill('Nowy')
  await page.getByTestId('orders-v2-warehouseman-last-name').fill('Magazynier')
  await page.getByTestId('orders-v2-warehouseman-phone').fill('+48 700 200 300')
  await page.getByTestId('orders-v2-warehouseman-email').fill(createdEmail)
  await expect(page.getByTestId('orders-v2-warehouseman-password')).toHaveCount(0)
  await page.getByTestId('orders-v2-warehouseman-submit').click()
  await expect(page.getByTestId('orders-v2-personnel-generated-password')).toBeVisible()
  await expect(page.getByTestId('orders-v2-personnel-generated-password-value')).not.toHaveText('')

  const createdRow = page.getByTestId(`orders-v2-warehouseman-row-${createdEmail}`)
  await expect(createdRow).toBeVisible()

  await page.getByTestId(`orders-v2-warehouseman-edit-${createdEmail}`).click()
  await page.getByTestId('orders-v2-warehouseman-phone').fill('+48 700 999 777')
  await page.getByTestId('orders-v2-warehouseman-submit').click()
  await expect(createdRow).toContainText('Nowy Magazynier')

  await page.getByTestId(`orders-v2-warehouseman-deactivate-${createdEmail}`).click()
  await expect(createdRow).toHaveCount(0)
  await page.getByTestId('orders-v2-warehouseman-filter-inactive').click()
  await expect(createdRow).toContainText('Nieaktywny')
})

test('Specjalista: kara 72h jest widoczna na dashboardzie po naliczeniu', async ({ page, request }) => {
  const fixture = await prepareSpecialistFixture(request)
  const executionDateIso = isoDateFromOffset(fixture.todayIsoDate, 9)
  const penaltyClockIso = isoDateFromOffset(fixture.todayIsoDate, 7)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)

  const createResponse = await request.post(`${API_BASE_URL}/api/orders-v2/orders`, {
    headers: await apiAuthHeaders(specialistToken),
    data: {
      orderType: 'Demontaz',
      executorCompanyId: fixture.contractorTenantId,
      partnerId: fixture.initialPartnerId,
      location: 'Warszawa, ul. Kara 72h',
      sapNumber: 'SAP-KARA-72',
      executionDate: executionDateIso,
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

  await setClock(request, penaltyClockIso)
  const penaltyResponse = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${created.orderId}/transitions/ApplyPenalty72h`,
    {
      headers: await apiAuthHeaders(specialistToken),
    },
  )
  expect(penaltyResponse.status()).toBe(200)

  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)
  await page.goto('/orders-v2/specialist')
  await page.getByTestId('orders-v2-specialist-filter-requiresAction').click()
  await expect(page.getByTestId('orders-v2-specialist-work-inbox-row').first()).toContainText('Kara 72h')
})

test('Specjalista: po zmianie jezyka orders-v2 uzywa i18n (PL/EN smoke)', async ({ page, request }) => {
  const fixture = await prepareSpecialistFixture(request)
  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)

  await page.goto('/orders-v2/specialist/new')
  await expect(page.getByRole('heading', { name: 'Nowe zlecenie Specjalisty' })).toBeVisible()

  await page.getByTestId('lang-en').click()
  await expect(page.getByRole('heading', { name: 'Specialist New Order' })).toBeVisible()
})

test('Specjalista: etap 3 jest read-only po uzupelnieniu przez Koordynatora', async ({ page, request }) => {
  const fixture = await prepareSpecialistFixture(request)
  const executionDateIso = isoDateFromOffset(fixture.todayIsoDate, 14)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const worker = await createCoordinatorWorker(request, coordinatorToken, {
    firstName: 'Read',
    lastName: 'Only',
    phone: '+48 530 000 111',
    email: `readonly.worker.${Date.now()}@example.com`,
  })

  const createResponse = await request.post(`${API_BASE_URL}/api/orders-v2/orders`, {
    headers: await apiAuthHeaders(specialistToken),
    data: {
      orderType: 'Demontaz',
      executorCompanyId: fixture.contractorTenantId,
      partnerId: fixture.initialPartnerId,
      location: 'Warszawa, ul. Etapowa 9',
      sapNumber: 'SAP-READONLY-01',
      executionDate: executionDateIso,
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

  const settlementUpdate = await request.put(
    `${API_BASE_URL}/api/orders-v2/orders/${created.orderId}/stages/WRealizacji`,
    {
      headers: await apiAuthHeaders(coordinatorToken),
      data: {
        demolitionAmount: '1500',
        workDocumentationPdf: 'https://example.test/work-documentation.pdf',
        invoiceIssued: 'Tak',
        foremanWorkerId: worker.workerId,
        workerIds: [worker.workerId],
      },
    },
  )
  expect(settlementUpdate.status()).toBe(200)

  await loginUi(page, fixture.specialistLogin, fixture.specialistPassword)
  await page.goto(`/orders-v2/orders/${created.orderId}`)

  await expect(page.getByTestId('orders-v2-stage-step-execution')).toHaveAttribute('data-state', 'current')
  await expect(page.getByTestId('orders-v2-stage3-panel-specialist-readonly')).toBeVisible()
  await expect(page.getByTestId('orders-v2-technical-save')).toHaveCount(0)
  await expect(page.getByTestId('orders-v2-specialist-stage3-work-documentation-name')).toBeVisible()
  await expect(page.getByTestId('orders-v2-specialist-stage3-work-documentation-download')).toBeVisible()
})
