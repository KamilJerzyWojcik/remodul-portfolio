import { type APIRequestContext, type Page, expect } from '@playwright/test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { submitBeforePhotosForForeman } from './foremanWorkflow'
import {
  API_BASE_URL,
  apiGet,
  apiPost,
  apiPut,
  createCookieApiSession,
  type CookieApiSession,
} from './apiSession'

const JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])

export { API_BASE_URL }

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

export function isoDateFromOffset(baseIsoDate: string, days: number): string {
  return toIsoDate(addDays(fromIsoDate(baseIsoDate), days))
}

export function createPdfFixture(): string {
  const dir = mkdtempSync(join(tmpdir(), 'remodul-work-documentation-'))
  const file = join(dir, 'work-documentation.pdf')
  writeFileSync(file, '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<<>>\n%%EOF')
  return file
}

export function createJpgFixture(): string {
  const dir = mkdtempSync(join(tmpdir(), 'remodul-signed-modernization-protocol-'))
  const file = join(dir, 'signed-modernization-protocol.jpg')
  const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01])
  writeFileSync(file, jpegBytes)
  return file
}

export type CoordinatorFixture = {
  clientOwnerLogin: string
  contractorOwnerLogin: string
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
  subcontractorEmail: string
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

export async function loginApi(_request: APIRequestContext, login: string, password: string): Promise<CookieApiSession> {
  return await createCookieApiSession(login, password)
}

async function getAccountIdByLogin(_request: APIRequestContext, adminSession: CookieApiSession, login: string): Promise<string> {
  const response = await apiGet(adminSession, '/api/admin/accounts')
  expect(response.status()).toBe(200)
  const accounts = (await response.json()) as Array<{ accountId: string; login: string }>
  const account = accounts.find((item) => item.login === login)
  expect(account).toBeTruthy()
  return account?.accountId ?? ''
}

async function ensureActiveContract(
  request: APIRequestContext,
  clientOwnerLogin: string,
  contractorOwnerLogin: string,
  leadTimeDays = 7,
) {
  const clientOwnerSession = await loginApi(request, clientOwnerLogin, 'HASLO1')
  const partnershipsResponse = await apiGet(clientOwnerSession, '/api/client/partnerships')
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
    const createResponse = await apiPost(
      clientOwnerSession,
      `/api/client/partnerships/${partnership?.partnershipId}/contracts/demolition`,
      {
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
    const sendResponse = await apiPost(clientOwnerSession, `/api/contracts/${contractId}/send`)
    expect(sendResponse.status()).toBe(204)
    contractStatus = 'Waiting'
  }

  if (contractStatus === 'Waiting') {
    const contractorOwnerSession = await loginApi(request, contractorOwnerLogin, 'HASLO3')
    const acceptResponse = await apiPost(contractorOwnerSession, `/api/contracts/${contractId}/accept`)
    expect(acceptResponse.status()).toBe(204)
  }
}

export async function prepareCoordinatorFixture(
  request: APIRequestContext,
  options?: { todayIsoDate?: string },
): Promise<CoordinatorFixture> {
  await resetDb(request)
  const todayIsoDate = options?.todayIsoDate ?? toIsoDate(new Date())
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
  const subcontractorEmail = `podwykonawca_${suffix}@example.com`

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
          login: foremanActorLogin,
          password: 'HASLO5',
          role: 'Contractor',
          status: 'Active',
        },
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
          email: subcontractorEmail,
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
    clientOwnerLogin,
    contractorOwnerLogin,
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
    subcontractorEmail,
    todayIsoDate,
  }
}

export async function uploadSignedModernizationProtocolAsPartner(
  request: APIRequestContext,
  options: {
    orderId: string
    partnerLogin: string
    partnerPassword: string
    files?: Array<{
      buffer: Buffer
      fileName: string
      mimeType: string
    }>
  },
) {
  const partnerSession = await loginApi(request, options.partnerLogin, options.partnerPassword)
  const files = options.files ?? [{
    buffer: Buffer.from('%PDF-1.4\n%%EOF'),
    fileName: 'signed-modernization-protocol.pdf',
    mimeType: 'application/pdf',
  }]
  const multipart = new FormData()
  for (const file of files) {
    const bytes = new Uint8Array(file.buffer.byteLength)
    bytes.set(file.buffer)
    multipart.append('files', new Blob([bytes], { type: file.mimeType }), file.fileName)
  }

  const response = await apiPost(partnerSession, `/api/orders-v2/orders/${options.orderId}/modernization-protocol/upload-signed`, {
    multipart,
  })
  expect(response.status()).toBe(200)
}

export async function seedCompleteForemanWorkDocumentationData(
  request: APIRequestContext,
  orderId: string,
) {
  const response = await request.post(`${API_BASE_URL}/api/test/orders-v2/orders/${orderId}/seed-complete-foreman-work-documentation`)
  expect(response.status()).toBe(204)
}

export async function seedPendingForemanBeforeWorkDocumentationData(
  request: APIRequestContext,
  orderId: string,
) {
  const response = await request.post(`${API_BASE_URL}/api/test/orders-v2/orders/${orderId}/seed-pending-foreman-before-work-documentation`)
  expect(response.status()).toBe(204)
}

export async function seedDeferredForemanCroWorkDocumentationData(
  request: APIRequestContext,
  orderId: string,
) {
  const response = await request.post(`${API_BASE_URL}/api/test/orders-v2/orders/${orderId}/seed-deferred-foreman-cro-work-documentation`)
  expect(response.status()).toBe(204)
}

export async function forceOrderBusinessStatus(
  request: APIRequestContext,
  orderId: string,
  businessStatus: string,
  formStage?: string,
) {
  const response = await request.post(`${API_BASE_URL}/api/test/orders-v2/orders/${orderId}/force-status`, {
    data: {
      businessStatus,
      formStage: formStage ?? null,
    },
  })
  expect(response.status()).toBe(204)
}

type UploadedForemanMedia = {
  mediaId: string
  clientMediaId: string
}

type DuringObjectSnapshotPayload = {
  objectId: string
  front: { clientPhotoId: string; mediaId: string }
  left: { clientPhotoId: string; mediaId: string }
  right: { clientPhotoId: string; mediaId: string }
  back: { clientPhotoId: string; mediaId: string }
}

async function uploadCompletedForemanMedia(
  _request: APIRequestContext,
  session: CookieApiSession,
  orderId: string,
  context: string,
  clientMediaId: string,
  options?: {
    objectId?: string
    shotKey?: string
  },
): Promise<UploadedForemanMedia> {
  const initResponse = await apiPost(session, `/api/orders-v2/orders/${orderId}/foreman-media/init`, {
    data: {
      clientMediaId,
      context,
      objectId: options?.objectId ?? null,
      shotKey: options?.shotKey ?? null,
      mime: 'image/jpeg',
      size: 6,
      sha256: null,
      mutationId: `init-${clientMediaId}`,
    },
  })
  if (initResponse.status() !== 200) {
    const body = await initResponse.text()
    expect(initResponse.status(), `foreman media init failed for ${session.login}: ${body}`).toBe(200)
  }

  const initPayload = (await initResponse.json()) as { mediaId: string }
  expect(initPayload.mediaId).toBeTruthy()

  const uploadResponse = await apiPut(session, `/api/orders-v2/orders/${orderId}/foreman-media/${initPayload.mediaId}/content`, {
    headers: {
      'Content-Type': 'image/jpeg',
    },
    data: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
  })
  expect(uploadResponse.status()).toBe(200)

  const completeResponse = await apiPost(
    session,
    `/api/orders-v2/orders/${orderId}/foreman-media/${initPayload.mediaId}/complete`,
    {
      data: {
        mutationId: `complete-${clientMediaId}`,
        tagKind: null,
        tagValue: null,
        additionalTags: [],
      },
    },
  )
  expect(completeResponse.status()).toBe(200)

  return {
    mediaId: initPayload.mediaId,
    clientMediaId,
  }
}

async function unlockDuringStepForForeman(
  request: APIRequestContext,
  coordinatorSession: CookieApiSession,
  foremanSession: CookieApiSession,
  orderId: string,
) {
  await submitBeforePhotosForForeman(request, {
    foremanToken: foremanSession,
    orderId,
    clientMediaIdPrefix: `before-cro-${Date.now()}`,
  })

  const approveBefore = await apiPost(coordinatorSession, `/api/orders-v2/orders/${orderId}/foreman-workflow/before/decision`, {
    data: {
      decision: 'approved',
      note: 'Koordynator odblokowuje krok W_TRAKCIE dla CRO',
      mutationId: `mut-before-approved-cro-${Date.now()}`,
    },
  })
  expect(approveBefore.status()).toBe(200)
}

async function createDuringObjectSnapshot(
  request: APIRequestContext,
  foremanSession: CookieApiSession,
  orderId: string,
  objectId: string,
): Promise<DuringObjectSnapshotPayload> {
  const objectCreate = await apiPost(foremanSession, `/api/orders-v2/orders/${orderId}/foreman-workflow/during/objects`, {
    data: {
      objectId,
      name: `Obiekt ${objectId}`,
      mutationId: `mut-object-${objectId}-${Date.now()}`,
    },
  })
  expect(objectCreate.status()).toBe(200)

  const frontPhoto = await uploadCompletedForemanMedia(request, foremanSession, orderId, 'during', `front-${objectId}-${Date.now()}`, {
    objectId,
    shotKey: 'front',
  })
  const leftPhoto = await uploadCompletedForemanMedia(request, foremanSession, orderId, 'during', `left-${objectId}-${Date.now()}`, {
    objectId,
    shotKey: 'left',
  })
  const rightPhoto = await uploadCompletedForemanMedia(request, foremanSession, orderId, 'during', `right-${objectId}-${Date.now()}`, {
    objectId,
    shotKey: 'right',
  })
  const backPhoto = await uploadCompletedForemanMedia(request, foremanSession, orderId, 'during', `back-${objectId}-${Date.now()}`, {
    objectId,
    shotKey: 'back',
  })

  for (const item of [
    { shotKey: 'front', photo: frontPhoto },
    { shotKey: 'left', photo: leftPhoto },
    { shotKey: 'right', photo: rightPhoto },
    { shotKey: 'back', photo: backPhoto },
  ]) {
    const shotSubmit = await apiPut(
      foremanSession,
      `/api/orders-v2/orders/${orderId}/foreman-workflow/during/objects/${objectId}/shots/${item.shotKey}`,
      {
        data: {
          clientPhotoId: item.photo.clientMediaId,
          mediaId: item.photo.mediaId,
          mutationId: `mut-shot-${item.shotKey}-${objectId}-${Date.now()}`,
        },
      },
    )
    expect(shotSubmit.status()).toBe(200)
  }

  return {
    objectId,
    front: { clientPhotoId: frontPhoto.clientMediaId, mediaId: frontPhoto.mediaId },
    left: { clientPhotoId: leftPhoto.clientMediaId, mediaId: leftPhoto.mediaId },
    right: { clientPhotoId: rightPhoto.clientMediaId, mediaId: rightPhoto.mediaId },
    back: { clientPhotoId: backPhoto.clientMediaId, mediaId: backPhoto.mediaId },
  }
}

export async function submitDeferredForemanCroWorkDocumentationData(
  request: APIRequestContext,
  orderId: string,
  credentials: {
    coordinatorLogin: string
    coordinatorPassword: string
    foremanLogin: string
    foremanPassword: string
  },
) {
  const coordinatorSession = await loginApi(request, credentials.coordinatorLogin, credentials.coordinatorPassword)
  const foremanSession = await loginApi(request, credentials.foremanLogin, credentials.foremanPassword)

  await unlockDuringStepForForeman(request, coordinatorSession, foremanSession, orderId)
  const duringObject = await createDuringObjectSnapshot(request, foremanSession, orderId, `cro-obj-deferred-${Date.now()}`)

  const completeDuring = await apiPost(foremanSession, `/api/orders-v2/orders/${orderId}/foreman-workflow/during/complete`, {
    data: {
      objects: [
        {
          objectId: duringObject.objectId,
          front: duringObject.front,
          left: duringObject.left,
          right: duringObject.right,
          back: duringObject.back,
          extraPhotos: [],
        },
      ],
      croGas: {
        mode: 'deferred_to_coordinator',
        quantityKg: null,
      },
      mutationId: `mut-cro-deferred-${Date.now()}`,
    },
  })
  expect(completeDuring.status()).toBe(200)

  const afterPhotos = [
    await uploadCompletedForemanMedia(request, foremanSession, orderId, 'after', `after-cro-1-${Date.now()}`),
    await uploadCompletedForemanMedia(request, foremanSession, orderId, 'after', `after-cro-2-${Date.now()}`),
  ]
  const submitAfter = await apiPost(foremanSession, `/api/orders-v2/orders/${orderId}/foreman-workflow/after/submit`, {
    data: {
      activeClientMediaIds: afterPhotos.map((photo) => photo.clientMediaId),
      mutationId: `mut-after-submit-cro-${Date.now()}`,
    },
  })
  expect(submitAfter.status()).toBe(200)
}

export async function loginUi(page: Page, login: string, password: string) {
  await page.goto('/login')
  await page.getByTestId('login-login').fill(login)
  await page.getByTestId('login-password').fill(password)
  await Promise.all([
    page.waitForResponse((response) => response.url().endsWith('/api/auth/login') && response.status() === 200),
    page.getByTestId('login-submit').click(),
  ])
  await expect(page.getByTestId('app-shell-role-chip')).toBeVisible()
}

export async function createOrderBySpecialist(
  _request: APIRequestContext,
  specialistSession: CookieApiSession,
  contractorTenantId: string,
  partnerId: string,
  payload: {
    executionDate: string
    sapNumber: string
    location: string
    exceptionJustification?: string
    completeTechnicalData?: boolean
  },
): Promise<string> {
  const createResponse = await apiPost(specialistSession, '/api/orders-v2/orders', {
    data: {
      orderType: 'Demontaz',
      executorCompanyId: contractorTenantId,
      partnerId,
      executionDate: payload.executionDate,
      sapNumber: payload.sapNumber,
      location: payload.location,
      exceptionMode: Boolean(payload.exceptionJustification),
      exceptionJustification: payload.exceptionJustification,
    },
  })
  expect(createResponse.status()).toBe(201)
  const created = (await createResponse.json()) as { orderId: string }

  const submitResponse = await apiPost(
    specialistSession,
    `/api/orders-v2/orders/${created.orderId}/transitions/SubmitMinimumData`,
  )
  expect(submitResponse.status()).toBe(200)

  if (payload.completeTechnicalData) {
    const technicalUpdate = await apiPut(
      specialistSession,
      `/api/orders-v2/orders/${created.orderId}/stages/ZbieranieInformacji`,
      {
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
    expect(technicalUpdate.status()).toBe(200)

    const markReady = await apiPost(
      specialistSession,
      `/api/orders-v2/orders/${created.orderId}/transitions/CompleteTechnicalDataBefore72h`,
    )
    expect(markReady.status()).toBe(200)
  }

  return created.orderId
}

export async function createCoordinatorWorker(
  _request: APIRequestContext,
  coordinatorSession: CookieApiSession,
  payload: { firstName: string; lastName: string; phone: string; email: string },
): Promise<{ workerId: string; firstName: string; lastName: string }> {
  const response = await apiPost(coordinatorSession, '/api/orders-v2/workers', {
    data: payload,
  })
  expect(response.status()).toBe(201)
  return (await response.json()) as { workerId: string; firstName: string; lastName: string }
}

export async function enableClientWarehouseTransport(
  _request: APIRequestContext,
  specialistSession: CookieApiSession,
  orderId: string,
  itemsToWarehouse: string,
) {
  const warehousemanEmail = `warehouseman_e2e_${Date.now()}@example.com`
  const createWarehousemanResponse = await apiPost(specialistSession, '/api/orders-v2/warehousemen', {
    data: {
      firstName: 'Jan',
      lastName: 'Magazynier',
      phone: '+48 700 222 101',
      email: warehousemanEmail,
    },
  })
  expect(createWarehousemanResponse.status()).toBe(201)
  const warehouseman = (await createWarehousemanResponse.json()) as {
    warehousemanId: string
    email: string
    generatedPassword: string
  }

  const updateTechnical = await apiPut(specialistSession, `/api/orders-v2/orders/${orderId}/stages/ZbieranieInformacji`, {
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
      itemsToWarehouse,
      warehousemanId: warehouseman.warehousemanId,
      additionalInformation: 'Na miejscu bedzie kierownik lokalu',
    },
  })
  expect(updateTechnical.status()).toBe(200)

  return {
    warehousemanId: warehouseman.warehousemanId,
    warehousemanLogin: warehouseman.email,
    warehousemanPassword: warehouseman.generatedPassword,
  }
}

export async function readFirstWarehouseObjectId(
  _request: APIRequestContext,
  session: CookieApiSession,
  orderId: string,
): Promise<string> {
  const response = await apiGet(session, `/api/orders-v2/orders/${orderId}`)
  expect(response.status()).toBe(200)
  const payload = (await response.json()) as {
    stageData?: {
      dataCollection?: {
        warehouseDeliveryObjects?: Array<{ objectId: string }>
      }
    }
  }
  const objectId = payload.stageData?.dataCollection?.warehouseDeliveryObjects?.[0]?.objectId ?? null
  expect(objectId).toBeTruthy()
  return objectId ?? ''
}

export async function seedForemanDuringShotsForExistingObject(
  request: APIRequestContext,
  coordinatorSession: CookieApiSession,
  foremanSession: CookieApiSession,
  orderId: string,
  objectId: string,
  shotKeys: Array<'front' | 'left' | 'right' | 'back'>,
) {
  await unlockDuringStepForForeman(request, coordinatorSession, foremanSession, orderId)
  const uploadedShots: Partial<Record<'front' | 'left' | 'right' | 'back', UploadedForemanMedia>> = {}

  for (const shotKey of shotKeys) {
    const photo = await uploadCompletedForemanMedia(
      request,
      foremanSession,
      orderId,
      'during',
      `${shotKey}-${objectId}-${Date.now()}`,
      {
        objectId,
        shotKey,
      },
    )

    const shotSubmit = await apiPut(
      foremanSession,
      `/api/orders-v2/orders/${orderId}/foreman-workflow/during/objects/${objectId}/shots/${shotKey}`,
      {
        data: {
          clientPhotoId: photo.clientMediaId,
          mediaId: photo.mediaId,
          mutationId: `mut-shot-${shotKey}-${objectId}-${Date.now()}`,
        },
      },
    )
    expect(shotSubmit.status()).toBe(200)
    uploadedShots[shotKey] = photo
  }

  return {
    objectId,
    shotKeys,
    uploadedShots,
  }
}

export async function saveWarehousemanReceiptSlot(
  _request: APIRequestContext,
  warehousemanSession: CookieApiSession,
  orderId: string,
  objectId: string,
  slotKey: 'front' | 'left' | 'right' | 'back' | 'nameplate',
) {
  const response = await apiPut(
    warehousemanSession,
    `/api/orders-v2/orders/${orderId}/warehouseman-objects/${objectId}/receipt-slots/${slotKey}/content`,
    {
      headers: {
        'Content-Type': 'image/jpeg',
      },
      data: JPEG_BYTES,
    },
  )
  expect(response.status()).toBe(200)
}

export async function replaceWarehouseDeliveryObjects(
  _request: APIRequestContext,
  coordinatorSession: CookieApiSession,
  orderId: string,
  objects: Array<string | { name: string; quantity?: number }>,
) {
  const response = await apiPut(coordinatorSession, `/api/orders-v2/orders/${orderId}/warehouse-delivery-objects`, {
    data: objects.map((item) => typeof item === 'string' ? { name: item } : item),
  })
  expect(response.status()).toBe(200)
}

export async function configureCoordinatorCrewAndStartExecution(
  _request: APIRequestContext,
  coordinatorSession: CookieApiSession,
  orderId: string,
  foremanWorkerId: string,
  workerIds: string[],
  estimatedAmount = '2100',
  options?: { collectGasForCro?: boolean },
) {
  const updateCoordinator = await apiPut(coordinatorSession, `/api/orders-v2/orders/${orderId}/stages/ZbieranieInformacji`, {
    data: {
      estimatedAmount,
      collectGasForCro: options?.collectGasForCro,
      foremanWorkerId,
      workerIds,
    },
  })
  expect(updateCoordinator.status()).toBe(200)

  const startExecution = await apiPost(coordinatorSession, `/api/orders-v2/orders/${orderId}/transitions/StartExecution`)
  expect(startExecution.status()).toBe(200)
}
