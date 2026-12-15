import { expect, test } from '@playwright/test'
import {
  configureCoordinatorCrewAndStartExecution,
  createOrderBySpecialist,
  enableClientWarehouseTransport,
  loginApi,
  loginUi,
  prepareCoordinatorFixture,
  readFirstWarehouseObjectId,
  replaceWarehouseDeliveryObjects,
} from '../../frontend/e2e/helpers/coordinator'
import {
  getForemanWorkflowReadModel,
  unlockDuringStepForForeman,
} from '../../frontend/e2e/helpers/foremanWorkflow'
import {
  PWA_APP_STATE_KEYS,
  writeIndexedDbAppStateValues,
} from './helpers/pwaAppState'
import { authenticatePwaWorker } from './helpers/pwaAuth'

const frontendBaseUrl =
  process.env.E2E_FRONTEND_BASE_URL
  ?? (process.env.E2E_FE_PORT ? `http://127.0.0.1:${process.env.E2E_FE_PORT}` : null)

async function signInAsForeman(page: import('@playwright/test').Page, login: string, password: string) {
  const session = await authenticatePwaWorker(page.context().request, login, password)

  await page.goto('/login')
  const now = String(Date.now())
  await writeIndexedDbAppStateValues(page, {
    [PWA_APP_STATE_KEYS.authSession]: session,
    [PWA_APP_STATE_KEYS.pushDefaultDismissedAt]: now,
    [PWA_APP_STATE_KEYS.pushDeniedDismissedAt]: now,
  })

  await page.goto('/tasks')
  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page.getByTestId('pwa-task-card')).toBeVisible()
  await dismissPushPromptIfVisible(page)
}

async function dismissPushPromptIfVisible(page: import('@playwright/test').Page) {
  const dialog = page.getByTestId('pwa-push-permission-dialog')
  if (!(await dialog.isVisible().catch(() => false))) {
    return
  }

  await page.getByTestId('pwa-push-dismiss').click()
  await expect(dialog).toBeHidden()
}

function readObjectIdFromUrl(url: string): string {
  const match = url.match(/\/object\/([^/?]+)/)
  if (!match?.[1]) {
    throw new Error(`Could not read objectId from ${url}`)
  }

  return match[1]
}

test('client warehouse checkbox hides and restores the workDocumentation receipt section live across PWA and web', async ({ browser, page, request }) => {
  expect(
    frontendBaseUrl,
    'E2E_FRONTEND_BASE_URL or E2E_FE_PORT must point to the web frontend for the cross-surface test.',
  ).toBeTruthy()

  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)

  const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
    executionDate: fixture.todayIsoDate,
    sapNumber: 'SAP-PWA-DURING-WAREHOUSE-CROSS-1',
    location: 'Warszawa, PWA During Warehouse Cross Surface 1',
    completeTechnicalData: false,
  })

  await enableClientWarehouseTransport(request, specialistToken, orderId, 'Regal bialy')
  await replaceWarehouseDeliveryObjects(request, coordinatorToken, orderId, ['Regal bialy'])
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
    clientMediaIdPrefix: `pwa-during-warehouse-cross-${Date.now()}`,
  })

  const objectId = await readFirstWarehouseObjectId(request, coordinatorToken, orderId)

  const coordinatorContext = await browser.newContext({
    baseURL: frontendBaseUrl ?? undefined,
  })
  const coordinatorPage = await coordinatorContext.newPage()

  try {
    await loginUi(coordinatorPage, fixture.coordinatorLogin, fixture.coordinatorPassword)
    const realtimeNegotiated = coordinatorPage.waitForResponse(
      (response) => response.url().includes('/hubs/orders-v2/negotiate') && response.ok(),
    )
    await coordinatorPage.goto(`/orders-v2/orders/${orderId}/work-documentation`)
    await realtimeNegotiated

    const duringSection = coordinatorPage.getByTestId('orders-v2-work-documentation-during-section')
    const objectCard = duringSection.getByTestId('orders-v2-work-documentation-during-object')

    await expect(duringSection).toBeVisible()
    await expect(objectCard).toContainText('Magazyn klienta')
    await expect(objectCard).toContainText(/Kwit magazynowy/i)

    await signInAsForeman(page, fixture.foremanActorLogin, fixture.foremanActorPassword)
    await page.goto(`/tasks/${orderId}/workflow/during/object/${objectId}`)
    await expect(page.getByTestId('pwa-during-object-page')).toBeVisible()

    const warehouseCheckbox = page.getByTestId('pwa-during-object-client-warehouse').getByRole('checkbox')
    await expect(warehouseCheckbox).toBeChecked()

    await warehouseCheckbox.uncheck()
    await expect(warehouseCheckbox).not.toBeChecked()
    await expect(objectCard).not.toContainText('Magazyn klienta', { timeout: 15_000 })
    await expect(objectCard).not.toContainText(/Kwit magazynowy/i, { timeout: 15_000 })

    await warehouseCheckbox.check()
    await expect(warehouseCheckbox).toBeChecked()
    await expect(objectCard).toContainText('Magazyn klienta', { timeout: 15_000 })
    await expect(objectCard).toContainText(/Kwit magazynowy/i, { timeout: 15_000 })
  } finally {
    await coordinatorContext.close()
  }
})

test('foreman additional note appears as text in coordinator workDocumentation', async ({ browser, page, request }) => {
  expect(
    frontendBaseUrl,
    'E2E_FRONTEND_BASE_URL or E2E_FE_PORT must point to the web frontend for the cross-surface test.',
  ).toBeTruthy()

  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)

  const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
    executionDate: fixture.todayIsoDate,
    sapNumber: 'SAP-PWA-DURING-NOTE-CROSS-1',
    location: 'Warszawa, PWA During Note Cross Surface 1',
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
    clientMediaIdPrefix: `pwa-during-note-cross-${Date.now()}`,
  })

  const coordinatorContext = await browser.newContext({
    baseURL: frontendBaseUrl ?? undefined,
  })
  const coordinatorPage = await coordinatorContext.newPage()

  try {
    await loginUi(coordinatorPage, fixture.coordinatorLogin, fixture.coordinatorPassword)
    await coordinatorPage.goto(`/orders-v2/orders/${orderId}/work-documentation`)
    const notesBox = coordinatorPage.getByTestId('orders-v2-work-documentation-foreman-notes')
    await expect(notesBox).toBeVisible()
    await expect(notesBox).toContainText('Brak dodatkowych notatek.')

    await signInAsForeman(page, fixture.foremanActorLogin, fixture.foremanActorPassword)
    await page.goto(`/tasks/${orderId}/workflow/during`)
    await expect(page.getByTestId('pwa-during-workflow-page')).toBeVisible()
    await dismissPushPromptIfVisible(page)
    await page.getByTestId('pwa-during-add-note').click()
    await expect(page.getByTestId('pwa-during-note-page')).toBeVisible()
    await page.getByTestId('pwa-during-note-body').fill('<img src=x onerror=alert(1)>\nDrugi wiersz')
    await page.getByTestId('pwa-during-note-save').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/during$`))

    await expect(notesBox.getByTestId('orders-v2-work-documentation-foreman-note-body')).toContainText('<img src=x onerror=alert(1)>', {
      timeout: 15_000,
    })
    await expect(notesBox.getByTestId('orders-v2-work-documentation-foreman-note-body')).toContainText('Drugi wiersz')
    await expect(notesBox.locator('img')).toHaveCount(0)
  } finally {
    await coordinatorContext.close()
  }
})

test('missing-on-store checkbox completes object without photos and shows workDocumentation exception', async ({ browser, page, request }) => {
  expect(
    frontendBaseUrl,
    'E2E_FRONTEND_BASE_URL or E2E_FE_PORT must point to the web frontend for the cross-surface test.',
  ).toBeTruthy()

  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)

  const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
    executionDate: fixture.todayIsoDate,
    sapNumber: 'SAP-PWA-DURING-MISSING-CROSS-1',
    location: 'Warszawa, PWA During Missing Cross Surface 1',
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
    clientMediaIdPrefix: `pwa-during-missing-cross-${Date.now()}`,
  })

  const coordinatorContext = await browser.newContext({
    baseURL: frontendBaseUrl ?? undefined,
  })
  const coordinatorPage = await coordinatorContext.newPage()

  try {
    await signInAsForeman(page, fixture.foremanActorLogin, fixture.foremanActorPassword)
    await page.goto(`/tasks/${orderId}/workflow/during`)
    await expect(page.getByTestId('pwa-during-workflow-page')).toBeVisible()
    await dismissPushPromptIfVisible(page)

    await page.getByTestId('pwa-during-add-object').click()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/during/object/`))
    await page.getByLabel('Nazwa obiektu').fill('Agregat brak na sklepie')
    const objectId = readObjectIdFromUrl(page.url())

    const missingCheckbox = page.getByTestId('pwa-during-object-missing-on-store').getByRole('checkbox')
    await missingCheckbox.check()
    await expect(missingCheckbox).toBeChecked()
    await expect(page.getByTestId('pwa-during-object-missing-on-store-status')).toContainText('Obiektu nie ma na sklepie')
    await expect(page.getByTestId('pwa-during-object-primary-action')).toHaveCount(0)
    await expect(page.getByTestId('pwa-during-object-shot-front')).toHaveCount(0)

    await expect
      .poll(async () => {
        const workflow = await getForemanWorkflowReadModel(request, {
          foremanToken,
          orderId,
        })
        return workflow.duringObjects?.find((item) => item.objectId === objectId)?.isMissingOnStore ?? false
      })
      .toBe(true)

    await page.goto(`/tasks/${orderId}/workflow/during`)
    await expect(page.getByTestId('pwa-during-complete')).toBeEnabled()
    const completeResponse = await Promise.all([
      page.waitForResponse((response) =>
        response.request().method() === 'POST'
        && response.url().includes(`/api/orders-v2/orders/${orderId}/foreman-workflow/during/complete`),
      ),
      page.getByTestId('pwa-during-complete').click(),
    ]).then((values) => values[0])
    expect(completeResponse.ok()).toBeTruthy()

    await loginUi(coordinatorPage, fixture.coordinatorLogin, fixture.coordinatorPassword)
    await coordinatorPage.goto(`/orders-v2/orders/${orderId}/work-documentation`)

    const objectCard = coordinatorPage.getByTestId('orders-v2-work-documentation-during-object')
    await expect(objectCard).toContainText('Agregat brak na sklepie')
    await expect(objectCard).toContainText('Zaliczone wyjątkiem')
    await expect(objectCard).toContainText('Brak obiektu na sklepie')
    const missingWorkDocumentationStatus = coordinatorPage.getByTestId('orders-v2-work-documentation-object-missing-on-store')
    if (await missingWorkDocumentationStatus.count() === 0) {
      await objectCard.getByRole('button', { name: /Agregat brak na sklepie/ }).click()
    }
    await expect(missingWorkDocumentationStatus).toContainText('Obiektu nie ma na sklepie')
    await expect(objectCard).not.toContainText(/Brak ujec|Kwit magazynowy/i)
  } finally {
    await coordinatorContext.close()
  }
})
