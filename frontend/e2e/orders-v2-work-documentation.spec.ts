import { expect, test } from '@playwright/test'
import {
  configureCoordinatorCrewAndStartExecution,
  createOrderBySpecialist,
  createJpgFixture,
  loginApi,
  loginUi,
  prepareCoordinatorFixture,
  submitDeferredForemanCroWorkDocumentationData,
} from './helpers/coordinator'
import {
  assertDuringShotVisibleInWorkflowReadModel,
  completeDuringStepForForeman,
  createDuringObjectForForeman,
  deferDuringCroToCoordinator,
  getForemanWorkflowReadModel,
  saveMeasuredDuringCroGasForForeman,
  savePartialDuringCroPhotoForForeman,
  resubmitK3AfterEvidenceForForeman,
  submitBeforePhotosForForeman,
  submitK3AfterEvidenceForForeman,
  uploadDuringExtraPhotoForForeman,
  unlockDuringStepForForeman,
} from './helpers/foremanWorkflow'

test('coordinator opens workDocumentation page from current flow even when field data is incomplete', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
    executionDate: fixture.todayIsoDate,
    sapNumber: 'SAP-WORK_DOCUMENTATION-1',
    location: 'Warszawa, Dokumentacja prac 1',
    completeTechnicalData: true,
  })

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto(`/orders-v2/orders/${orderId}`)
  await expect(page.getByTestId('coordinator-flow-page')).toBeVisible()

  await page.goto(`/orders-v2/orders/${orderId}/work-documentation`)

  await expect(page).toHaveURL(new RegExp(`/orders-v2/orders/${orderId}/work-documentation$`))
  await expect(page.getByTestId('orders-v2-work-documentation-page-title')).toBeVisible()
  await expect(page.getByTestId('orders-v2-work-documentation-banner')).toContainText(/Czekamy na dane od brygadzisty|Waiting for foreman data/)
  await expect(page.getByTestId('orders-v2-work-documentation-before-section-empty')).toBeVisible()
  await expect(page.getByTestId('orders-v2-work-documentation-during-section-empty')).toBeVisible()
  await expect(page.getByTestId('orders-v2-work-documentation-after-section-empty')).toBeVisible()

  await page.getByTestId('orders-v2-work-documentation-back-link').click()
  await expect(page).toHaveURL(new RegExp(`/orders-v2/orders/${orderId}$`))
  await expect(page.getByTestId('coordinator-flow-page')).toBeVisible()
})

test('workDocumentation page keeps toolbar visible and allows backend draft pdf generation', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
    executionDate: fixture.todayIsoDate,
    sapNumber: 'SAP-WORK_DOCUMENTATION-2',
    location: 'Warszawa, Dokumentacja prac 2',
    completeTechnicalData: true,
  })

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto(`/orders-v2/orders/${orderId}/work-documentation`)

  await expect(page.getByTestId('orders-v2-work-documentation-toolbar')).toBeVisible()
  await expect(page.getByTestId('orders-v2-work-documentation-pdf-root')).toHaveCount(0)
  await expect(page.getByTestId('orders-v2-work-documentation-generate-pdf')).toBeEnabled()
  await expect(page.getByTestId('orders-v2-work-documentation-generated-pdf-status')).toContainText(
    /Brak wygenerowanego PDF|No generated PDF yet/,
  )

  const generateResponse = await Promise.all([
    page.waitForResponse((response) =>
      response.request().method() === 'POST'
      && response.url().includes(`/api/orders-v2/orders/${orderId}/work-documentation/generated-pdf/generate`),
    ),
    page.getByTestId('orders-v2-work-documentation-generate-pdf').click(),
  ]).then((values) => values[0])

  expect(generateResponse.ok()).toBeTruthy()
  await expect(page.getByTestId('orders-v2-work-documentation-generated-pdf-status')).toContainText(
    /wersja robocza|saved as a draft/,
  )
})

test('workDocumentation loads before photos, lets coordinator confirm them, and details page no longer shows the old review section', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)

  const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
    executionDate: fixture.todayIsoDate,
    sapNumber: 'SAP-WORK_DOCUMENTATION-3',
    location: 'Warszawa, Dokumentacja prac 3',
    completeTechnicalData: true,
  })

  await configureCoordinatorCrewAndStartExecution(
    request,
    coordinatorToken,
    orderId,
    fixture.foremanWorkerId,
    [fixture.foremanWorkerId],
  )

  await submitBeforePhotosForForeman(request, {
    foremanToken,
    orderId,
    clientMediaIdPrefix: `work-documentation-before-${Date.now()}`,
  })
  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto(`/orders-v2/orders/${orderId}`)

  await expect(page.getByTestId('coordinator-flow-page')).toBeVisible()
  await expect(page.getByTestId('orders-v2-settlement-open-work-documentation')).toHaveCount(0)
  await expect(page.getByTestId('orders-v2-open-work-documentation-link')).toHaveCount(0)
  await expect(page.getByTestId('orders-v2-foreman-before-review')).toHaveCount(0)

  await page.getByTestId('coordinator-flow-open-work-documentation').click()
  await expect(page).toHaveURL(new RegExp(`/orders-v2/orders/${orderId}/work-documentation$`))
  await expect(page.getByTestId('orders-v2-work-documentation-confirm-before')).toBeVisible()
  await expect(page.getByTestId('orders-v2-work-documentation-before-approval')).toContainText(/oczekuje|pending/i)
  await expect(page.getByTestId('orders-v2-work-documentation-before-current-photo').first()).toBeVisible()

  await expect
    .poll(async () =>
      page
        .getByTestId('orders-v2-work-documentation-before-current-photo-image')
        .first()
        .evaluate((image) => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0),
    )
    .toBe(true)

  await page.getByTestId('orders-v2-work-documentation-confirm-before').click()
  await expect(page.getByTestId('orders-v2-work-documentation-before-approval')).toContainText(
    /potwierdzon|confirmed/i,
  )
  await expect(page.getByTestId('orders-v2-work-documentation-confirm-before')).toHaveCount(0)
})

test('workDocumentation lets coordinator reject resubmitted after photos and then approve them', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)

  const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
    executionDate: fixture.todayIsoDate,
    sapNumber: 'SAP-WORK_DOCUMENTATION-AFTER-REVIEW-1',
    location: 'Warszawa, Dokumentacja prac After Review 1',
    completeTechnicalData: true,
  })

  await configureCoordinatorCrewAndStartExecution(
    request,
    coordinatorToken,
    orderId,
    fixture.foremanWorkerId,
    [fixture.foremanWorkerId],
  )
  await unlockDuringStepForForeman(request, {
    foremanToken,
    coordinatorToken,
    orderId,
    clientMediaIdPrefix: `work-documentation-after-before-${Date.now()}`,
  })
  const duringObject = await createDuringObjectForForeman(request, {
    foremanToken,
    orderId,
    name: 'Agregat after review',
  })
  await completeDuringStepForForeman(request, {
    foremanToken,
    orderId,
    objects: [duringObject],
    mutationIdSuffix: `work-documentation-after-during-${Date.now()}`,
  })

  await submitK3AfterEvidenceForForeman(request, {
    foremanToken,
    orderId,
    clientMediaIdPrefix: `work-documentation-after-first-${Date.now()}`,
  })

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto(`/orders-v2/orders/${orderId}/work-documentation`)

  await expect(page.getByTestId('orders-v2-work-documentation-after-section')).toBeVisible()
  await expect(page.getByTestId('orders-v2-work-documentation-after-photo')).toHaveCount(2)
  await expect(page.getByTestId('orders-v2-work-documentation-confirm-after')).toBeVisible()
  await expect(page.getByTestId('orders-v2-work-documentation-reject-after')).toBeDisabled()

  await page.getByTestId('orders-v2-work-documentation-reject-after-note').fill('Brakuje zdjęcia miejsca po pracach.')
  await expect(page.getByTestId('orders-v2-work-documentation-reject-after')).toBeEnabled()
  const rejectResponse = await Promise.all([
    page.waitForResponse((response) =>
      response.request().method() === 'POST'
      && response.url().includes(`/api/orders-v2/orders/${orderId}/foreman-workflow/after/decision`),
    ),
    page.getByTestId('orders-v2-work-documentation-reject-after').click(),
  ]).then((values) => values[0])
  expect(rejectResponse.ok()).toBeTruthy()

  await expect(page.getByTestId('orders-v2-work-documentation-after-section')).toContainText('Brakuje zdjęcia miejsca po pracach.')
  await expect(page.getByTestId('orders-v2-work-documentation-confirm-after')).toHaveCount(0)

  await resubmitK3AfterEvidenceForForeman(request, {
    foremanToken,
    orderId,
    clientMediaIdPrefix: `work-documentation-after-resubmit-${Date.now()}`,
  })
  await page.reload()

  await expect(page.getByTestId('orders-v2-work-documentation-confirm-after')).toBeVisible()
  const approveResponse = await Promise.all([
    page.waitForResponse((response) =>
      response.request().method() === 'POST'
      && response.url().includes(`/api/orders-v2/orders/${orderId}/foreman-workflow/after/decision`),
    ),
    page.getByTestId('orders-v2-work-documentation-confirm-after').click(),
  ]).then((values) => values[0])
  expect(approveResponse.ok()).toBeTruthy()

  await expect(page.getByTestId('orders-v2-work-documentation-after-section')).toContainText(/potwierdzon|zaakceptowano|confirmed/i)
  await expect(page.getByTestId('orders-v2-work-documentation-confirm-after')).toHaveCount(0)
})

test('workDocumentation page updates live when before photos arrive after opening the page', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)

  const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
    executionDate: fixture.todayIsoDate,
    sapNumber: 'SAP-WORK_DOCUMENTATION-LIVE-1',
    location: 'Warszawa, Dokumentacja prac Live 1',
    completeTechnicalData: true,
  })

  await configureCoordinatorCrewAndStartExecution(
    request,
    coordinatorToken,
    orderId,
    fixture.foremanWorkerId,
    [fixture.foremanWorkerId],
  )

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto(`/orders-v2/orders/${orderId}/work-documentation`)
  await expect(page).toHaveURL(new RegExp(`/orders-v2/orders/${orderId}/work-documentation$`))
  await expect(page.getByTestId('orders-v2-work-documentation-before-section-empty')).toBeVisible()

  await submitBeforePhotosForForeman(request, {
    foremanToken,
    orderId,
    clientMediaIdPrefix: `work-documentation-live-${Date.now()}`,
  })

  await expect(page.getByTestId('orders-v2-work-documentation-confirm-before')).toBeVisible()
  await expect(page.getByTestId('orders-v2-work-documentation-before-current-photo').first()).toBeVisible()
})

test('workDocumentation page updates live when foreman adds a new during object after opening the page', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)

  const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
    executionDate: fixture.todayIsoDate,
    sapNumber: 'SAP-WORK_DOCUMENTATION-LIVE-OBJECT-1',
    location: 'Warszawa, Dokumentacja prac Live Object 1',
    completeTechnicalData: true,
  })

  await configureCoordinatorCrewAndStartExecution(
    request,
    coordinatorToken,
    orderId,
    fixture.foremanWorkerId,
    [fixture.foremanWorkerId],
  )

  await unlockDuringStepForForeman(request, {
    foremanToken,
    coordinatorToken,
    orderId,
    clientMediaIdPrefix: `work-documentation-live-object-before-${Date.now()}`,
  })

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto(`/orders-v2/orders/${orderId}/work-documentation`)
  await expect(page).toHaveURL(new RegExp(`/orders-v2/orders/${orderId}/work-documentation$`))
  await expect(page.getByTestId('orders-v2-work-documentation-during-section-empty')).toBeVisible()

  await createDuringObjectForForeman(request, {
    foremanToken,
    orderId,
    name: 'Agregat live',
  })

  const objectCard = page.getByTestId('orders-v2-work-documentation-during-object')
  await expect(objectCard).toContainText('Agregat live', { timeout: 15_000 })
  await expect(objectCard).toContainText(/4\/4/, { timeout: 15_000 })
})

test('workDocumentation renders confirmed required during shots from the backend read model', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)

  const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
    executionDate: fixture.todayIsoDate,
    sapNumber: 'SAP-WORK_DOCUMENTATION-DURING-READ-1',
    location: 'Warszawa, Dokumentacja prac During Read 1',
    completeTechnicalData: true,
  })

  await configureCoordinatorCrewAndStartExecution(
    request,
    coordinatorToken,
    orderId,
    fixture.foremanWorkerId,
    [fixture.foremanWorkerId],
  )

  await unlockDuringStepForForeman(request, {
    foremanToken,
    coordinatorToken,
    orderId,
    clientMediaIdPrefix: `work-documentation-during-read-${Date.now()}`,
  })

  const seededObject = await createDuringObjectForForeman(request, {
    foremanToken,
    orderId,
    name: 'Szafa read model',
    shotKeys: ['front'],
  })

  await assertDuringShotVisibleInWorkflowReadModel(request, {
    foremanToken,
    orderId,
    objectId: seededObject.objectId,
    shotKey: 'front',
  })

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto(`/orders-v2/orders/${orderId}/work-documentation`)

  const objectCard = page.getByTestId('orders-v2-work-documentation-during-object')
  await expect(objectCard).toContainText('Szafa read model')
  await expect(objectCard).toContainText(/1\/4/)
  await expect(objectCard.getByAltText('Front')).toBeVisible()
})

test('workDocumentation keeps extra photos separate from required progress for during objects', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)

  const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
    executionDate: fixture.todayIsoDate,
    sapNumber: 'SAP-WORK_DOCUMENTATION-DURING-EXTRA-1',
    location: 'Warszawa, Dokumentacja prac During Extra 1',
    completeTechnicalData: true,
  })

  await configureCoordinatorCrewAndStartExecution(
    request,
    coordinatorToken,
    orderId,
    fixture.foremanWorkerId,
    [fixture.foremanWorkerId],
  )

  await unlockDuringStepForForeman(request, {
    foremanToken,
    coordinatorToken,
    orderId,
    clientMediaIdPrefix: `work-documentation-during-extra-${Date.now()}`,
  })

  const seededObject = await createDuringObjectForForeman(request, {
    foremanToken,
    orderId,
    name: 'Skraplacz extra',
    shotKeys: [],
  })
  await uploadDuringExtraPhotoForForeman(request, {
    foremanToken,
    orderId,
    objectId: seededObject.objectId,
    clientMediaIdPrefix: 'work-documentation-during-extra-photo',
  })

  const workflow = await getForemanWorkflowReadModel(request, {
    foremanToken,
    orderId,
  })
  const workflowObject = workflow.duringObjects?.find((item) => item.objectId === seededObject.objectId)
  expect(workflowObject?.extraPhotos).toHaveLength(1)
  expect(workflowObject?.shots.front.status).toBe('missing')

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto(`/orders-v2/orders/${orderId}/work-documentation`)

  const objectCard = page.getByTestId('orders-v2-work-documentation-during-object')
  await expect(objectCard).toContainText('Skraplacz extra')
  await expect(objectCard).toContainText(/0\/4/)
  await expect(page.getByTestId('orders-v2-work-documentation-object-extra-photos')).toContainText(/Dodatkowe zdjecia \(1\)/)
  await expect(objectCard).not.toContainText(/Brak zdjec demontazowych dla tego obiektu|No demolition photos available for this object/i)
})

test('workDocumentation page updates CRO live when foreman delegates it and then fills it again', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)

  const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
    executionDate: fixture.todayIsoDate,
    sapNumber: 'SAP-WORK_DOCUMENTATION-LIVE-CRO-1',
    location: 'Warszawa, Dokumentacja prac Live CRO 1',
    completeTechnicalData: true,
  })

  await configureCoordinatorCrewAndStartExecution(
    request,
    coordinatorToken,
    orderId,
    fixture.foremanWorkerId,
    [fixture.foremanWorkerId],
    '2100',
    { collectGasForCro: true },
  )

  await unlockDuringStepForForeman(request, {
    foremanToken,
    coordinatorToken,
    orderId,
    clientMediaIdPrefix: `work-documentation-live-cro-before-${Date.now()}`,
  })

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto(`/orders-v2/orders/${orderId}/work-documentation`)
  await expect(page).toHaveURL(new RegExp(`/orders-v2/orders/${orderId}/work-documentation$`))
  await expect(page.getByTestId('orders-v2-work-documentation-cro-coordinator-state')).toContainText(
    /oczekuje|awaiting|czekamy jeszcze na dane od brygadzisty|still waiting for the foreman data/i,
  )
  await expect(page.locator('[data-testid="orders-v2-work-documentation-cro-confirm-input"]')).toHaveCount(0)

  await savePartialDuringCroPhotoForForeman(request, {
    foremanToken,
    orderId,
    shotKey: 'nameplate',
    clientMediaIdPrefix: `work-documentation-live-cro-partial-${Date.now()}`,
  })

  await expect(page.getByTestId('orders-v2-work-documentation-cro-photo-nameplate')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByTestId('orders-v2-work-documentation-cro-quantity')).toContainText('-', { timeout: 15_000 })
  await expect(page.getByTestId('orders-v2-work-documentation-cro-photo-slot-scaleWithCylinder')).toContainText(
    /brak|missing|zdjecie|photo/i,
  )
  await expect(page.getByTestId('orders-v2-work-documentation-cro-coordinator-state')).toContainText(
    /oczekuje|awaiting|czekamy jeszcze na dane od brygadzisty|still waiting for the foreman data/i,
  )

  await deferDuringCroToCoordinator(request, {
    foremanToken,
    orderId,
    mutationIdSuffix: `${Date.now()}`,
  })

  await expect(page.getByTestId('orders-v2-work-documentation-cro-confirm-input')).toBeVisible({ timeout: 15_000 })

  await saveMeasuredDuringCroGasForForeman(request, {
    foremanToken,
    orderId,
    quantityKg: '9.5',
    clientMediaIdPrefix: `work-documentation-live-cro-measured-${Date.now()}`,
  })

  await expect(page.getByTestId('orders-v2-work-documentation-cro-quantity')).toContainText('9.5 kg', { timeout: 15_000 })
  await expect(page.locator('[data-testid="orders-v2-work-documentation-cro-confirm-input"]')).toHaveCount(0)
})

test('coordinator completes deferred CRO from workDocumentation, generates draft pdf, and sees quantity on CRO board', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
    executionDate: fixture.todayIsoDate,
    sapNumber: 'SAP-WORK_DOCUMENTATION-CRO-1',
    location: 'Warszawa, CRO 1',
    completeTechnicalData: true,
  })

  await configureCoordinatorCrewAndStartExecution(
    request,
    coordinatorToken,
    orderId,
    fixture.foremanWorkerId,
    [fixture.foremanWorkerId],
    '2100',
    { collectGasForCro: true },
  )

  await submitDeferredForemanCroWorkDocumentationData(request, orderId, {
    coordinatorLogin: fixture.coordinatorLogin,
    coordinatorPassword: fixture.coordinatorPassword,
    foremanLogin: fixture.foremanActorLogin,
    foremanPassword: fixture.foremanActorPassword,
  })

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto(`/orders-v2/orders/${orderId}/work-documentation`)
  await expect(page.getByTestId('orders-v2-work-documentation-cro-section')).toBeVisible()
  await expect(page.getByTestId('orders-v2-work-documentation-cro-editor')).toBeVisible()
  await expect(page.getByTestId('orders-v2-work-documentation-cro-upload-status-nameplate')).toContainText(
    /dodaj zdjecie|add a photo/i,
  )
  await expect(page.getByTestId('orders-v2-work-documentation-cro-upload-status-scaleWithCylinder')).toContainText(
    /dodaj zdjecie|add a photo/i,
  )
  await expect(page.getByTestId('orders-v2-work-documentation-cro-confirm-submit')).toBeDisabled()

  const nameplateFile = createJpgFixture()
  const scaleFile = createJpgFixture()
  await page.getByTestId('orders-v2-work-documentation-cro-confirm-input').fill('12.5')
  await page.getByTestId('orders-v2-work-documentation-cro-confirm-nameplate-file').setInputFiles(nameplateFile)
  await page.getByTestId('orders-v2-work-documentation-cro-confirm-scale-file').setInputFiles(scaleFile)
  await page.getByTestId('orders-v2-work-documentation-cro-confirm-submit').click()

  await expect(page.getByTestId('orders-v2-work-documentation-cro-quantity')).toContainText('12.5 kg')
  await expect(page.getByTestId('orders-v2-work-documentation-cro-coordinator-state')).toContainText(
    /nie wymagaja uzupelnienia|does not require/i,
  )
  await expect(page.getByTestId('orders-v2-work-documentation-cro-photo-nameplate')).toBeVisible()
  await expect(page.getByTestId('orders-v2-work-documentation-cro-photo-scaleWithCylinder')).toBeVisible()

  const generateResponse = await Promise.all([
    page.waitForResponse((response) =>
      response.request().method() === 'POST'
      && response.url().includes(`/api/orders-v2/orders/${orderId}/work-documentation/generated-pdf/generate`),
    ),
    page.getByTestId('orders-v2-work-documentation-generate-pdf').click(),
  ]).then((values) => values[0])

  expect(generateResponse.ok()).toBeTruthy()
  await expect(page.getByTestId('orders-v2-work-documentation-generated-pdf-status')).toContainText(
    /wersja robocza|saved as a draft/i,
  )
  await expect(page.getByTestId('orders-v2-work-documentation-approve')).toBeDisabled()

  await page.getByTestId('nav-orders-v2-coordinator-cro').click()
  await expect(page).toHaveURL(/\/orders-v2\/coordinator\/cro$/)
  await expect(page.getByTestId(`orders-v2-coordinator-cro-row-${orderId}`)).toContainText('12.5')
  await expect(page.getByTestId('orders-v2-coordinator-cro-total')).toContainText('12.5')
})
