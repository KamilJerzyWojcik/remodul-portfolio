import { Buffer } from 'node:buffer'
import { expect, test } from '@playwright/test'
import {
  configureCoordinatorCrewAndStartExecution,
  createOrderBySpecialist,
  loginApi,
  loginUi,
  prepareCoordinatorFixture,
} from '../../frontend/e2e/helpers/coordinator'
import {
  completeDuringStepForForeman,
  createDuringObjectForForeman,
  getForemanWorkflowReadModel,
  unlockDuringStepForForeman,
} from '../../frontend/e2e/helpers/foremanWorkflow'
import type { CookieApiSession } from '../../frontend/e2e/helpers/apiSession'

const testImage = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+XWZ0AAAAASUVORK5CYII=',
  'base64',
)

const frontendBaseUrl =
  process.env.E2E_FRONTEND_BASE_URL
  ?? (process.env.E2E_FE_PORT ? `http://127.0.0.1:${process.env.E2E_FE_PORT}` : null)

async function signInAsForeman(page: import('@playwright/test').Page, login: string, password: string) {
  await page.goto('/login')
  await page.getByTestId('pwa-login-login').fill(login)
  await page.getByTestId('pwa-login-password').fill(password)
  await page.getByTestId('pwa-login-submit').click()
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

async function uploadAfterPhoto(page: import('@playwright/test').Page, fileName: string) {
  const filePayload = {
    name: fileName,
    mimeType: 'image/png',
    buffer: testImage,
  }
  const cameraFallback = page.getByTestId('pwa-workflow-camera-fallback')
  const shouldUseCameraFallback = await cameraFallback.waitFor({ state: 'visible', timeout: 1500 })
    .then(() => true)
    .catch(() => false)

  if (shouldUseCameraFallback) {
    const fileChooser = await Promise.all([
      page.waitForEvent('filechooser'),
      cameraFallback.click(),
    ]).then((values) => values[0])
    await fileChooser.setFiles(filePayload)
  } else {
    await page.getByTestId('pwa-after-work-editor-file-input').setInputFiles(filePayload)
  }

  await expect(page.getByTestId('pwa-after-work-review-page')).toBeVisible()
  await page.getByTestId('pwa-after-work-review-confirm').click()
}

async function expectCoordinatorAfterDecisionAvailable(
  request: import('@playwright/test').APIRequestContext,
  coordinatorToken: CookieApiSession,
  orderId: string,
) {
  await expect.poll(async () => {
    const workflow = await getForemanWorkflowReadModel(request, {
      foremanToken: coordinatorToken,
      orderId,
    })

    return {
      status: workflow.afterPartnerConfirmation?.status ?? 'not_sent',
      actions: workflow.workflowProgress.availableActions,
    }
  }, {
    message: 'after workflow should become pending for coordinator after PWA submit',
  }).toMatchObject({
    status: 'pending',
    actions: expect.arrayContaining(['confirm_after', 'reject_after']),
  })
}

test('K3 handoff works across PWA foreman flow and web coordinator workDocumentation', async ({ browser, page, request }) => {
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
    sapNumber: 'SAP-PWA-AFTER-CROSS-1',
    location: 'Warszawa, PWA After Cross Surface 1',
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
    clientMediaIdPrefix: `pwa-after-cross-before-${Date.now()}`,
  })
  const duringObject = await createDuringObjectForForeman(request, {
    foremanToken,
    orderId,
    name: 'Agregat PWA cross surface',
  })
  await completeDuringStepForForeman(request, {
    foremanToken,
    orderId,
    objects: [duringObject],
    mutationIdSuffix: `pwa-after-cross-during-${Date.now()}`,
  })

  await signInAsForeman(page, fixture.foremanActorLogin, fixture.foremanActorPassword)
  await page.goto(`/tasks/${orderId}/workflow/after`)
  await expect(page.getByTestId('pwa-after-work-page')).toBeVisible()
  await dismissPushPromptIfVisible(page)
  await expect(page.getByText('0 z 2 zdjęcia gotowe')).toBeVisible()

  await page.getByTestId('pwa-after-work-primary-action').click()
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/after/slot/room-after-demolition$`))
  await expect(page.getByTestId('pwa-after-work-editor-page')).toBeVisible()
  await uploadAfterPhoto(page, 'after-room-cross.png')

  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/after/slot/work-area-after$`))
  await uploadAfterPhoto(page, 'after-work-area-cross.png')

  await expect(page.getByTestId('pwa-after-work-page')).toBeVisible()
  await expect(page.getByText('2 z 2 zdjęcia gotowe')).toBeVisible()
  await expect(page.getByTestId('pwa-after-work-primary-action')).toHaveText('Wyślij do akceptacji')
  await page.getByTestId('pwa-after-work-primary-action').click()
  await expectCoordinatorAfterDecisionAvailable(request, coordinatorToken, orderId)

  const coordinatorContext = await browser.newContext({
    baseURL: frontendBaseUrl ?? undefined,
  })
  const coordinatorPage = await coordinatorContext.newPage()

  try {
    await loginUi(coordinatorPage, fixture.coordinatorLogin, fixture.coordinatorPassword)
    await coordinatorPage.goto(`/orders-v2/orders/${orderId}/work-documentation`)

    await expect(coordinatorPage.getByTestId('orders-v2-work-documentation-after-section')).toBeVisible()
    await expect(coordinatorPage.getByTestId('orders-v2-work-documentation-after-photo')).toHaveCount(2)
    await expect(coordinatorPage.getByTestId('orders-v2-work-documentation-confirm-after')).toBeVisible()
    await expect(coordinatorPage.getByTestId('orders-v2-work-documentation-reject-after')).toBeDisabled()

    await coordinatorPage.getByTestId('orders-v2-work-documentation-reject-after-note').fill('Brakuje zdjęcia miejsca po pracach.')
    await expect(coordinatorPage.getByTestId('orders-v2-work-documentation-reject-after')).toBeEnabled()
    await coordinatorPage.getByTestId('orders-v2-work-documentation-reject-after').click()
    await expect(coordinatorPage.getByTestId('orders-v2-work-documentation-after-section')).toContainText('Brakuje zdjęcia miejsca po pracach.')
    await expect(coordinatorPage.getByTestId('orders-v2-work-documentation-confirm-after')).toHaveCount(0)

    await page.reload()
    await expect(page.getByTestId('pwa-after-work-page')).toBeVisible()
    await expect(page.getByText('Brakuje zdjęcia miejsca po pracach.')).toBeVisible()
    await expect(page.getByTestId('pwa-after-work-primary-action')).toHaveText('Wyślij do akceptacji')

    await page.getByTestId('pwa-after-work-slot-work-area-after').click()
    await expect(page.getByTestId('pwa-after-work-review-page')).toBeVisible()
    await page.getByTestId('pwa-after-work-review-replace').click()
    await uploadAfterPhoto(page, 'after-work-area-cross-fixed.png')

    await expect(page.getByTestId('pwa-after-work-page')).toBeVisible()
    await page.getByTestId('pwa-after-work-primary-action').click()
    await expectCoordinatorAfterDecisionAvailable(request, coordinatorToken, orderId)

    await coordinatorPage.reload()
    await expect(coordinatorPage.getByTestId('orders-v2-work-documentation-after-section')).toBeVisible()
    await expect(coordinatorPage.getByTestId('orders-v2-work-documentation-confirm-after')).toBeVisible()
    await expect(coordinatorPage.getByTestId('orders-v2-work-documentation-after-attempts')).toContainText(/próba|proba|attempt/i)
    await coordinatorPage.getByTestId('orders-v2-work-documentation-confirm-after').click()
    await expect(coordinatorPage.getByTestId('orders-v2-work-documentation-after-section')).toContainText(/potwierdzon|zaakceptowano|confirmed/i)

    await page.reload()
    await expect(page.getByTestId('pwa-after-work-page')).toBeVisible()
    await expect(page.getByTestId('pwa-after-work-approved-panel')).toContainText('Krok 3 zaakceptowany')
    await expect(page.getByTestId('pwa-after-work-approved-panel')).toContainText('To ostatni krok. Możesz zakończyć zlecenie.')
    await expect(page.getByText('Możesz zakończyć zlecenie')).toBeVisible()
    await expect(page.getByTestId('pwa-after-work-primary-action')).toHaveText('Zakończ zlecenie')
  } finally {
    await coordinatorContext.close()
  }
})
