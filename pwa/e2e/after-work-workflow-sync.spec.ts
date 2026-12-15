import { Buffer } from 'node:buffer'
import { expect, type Page, test } from '@playwright/test'
import {
  configureCoordinatorCrewAndStartExecution,
  createOrderBySpecialist,
  loginApi,
  prepareCoordinatorFixture,
} from '../../frontend/e2e/helpers/coordinator'
import {
  completeDuringStepForForeman,
  createDuringObjectForForeman,
  getForemanWorkflowReadModel,
  approveK3AfterEvidenceAsCoordinator,
  rejectK3AfterEvidenceAsCoordinator,
  unlockDuringStepForForeman,
} from '../../frontend/e2e/helpers/foremanWorkflow'

const testImage = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+XWZ0AAAAASUVORK5CYII=',
  'base64',
)
const reloadCounterKey = 'pwa-after-work-reload-count'

async function signInAsForeman(page: Page, login: string, password: string) {
  await page.goto('/login')
  const loginInput = page.getByTestId('pwa-login-login')
  const needsLogin = await loginInput.waitFor({ state: 'visible', timeout: 1500 })
    .then(() => true)
    .catch(() => false)
  if (!needsLogin) {
    await expect(page).toHaveURL(/\/tasks$/)
    await expect(page.getByTestId('pwa-task-card')).toBeVisible()
    await dismissPushPromptIfVisible(page)
    return
  }

  await page.getByTestId('pwa-login-login').click()
  await page.getByTestId('pwa-login-login').pressSequentially(login)
  await page.getByTestId('pwa-login-password').click()
  await page.getByTestId('pwa-login-password').pressSequentially(password)
  await expect(page.getByTestId('pwa-login-submit')).toBeEnabled()
  await page.getByTestId('pwa-login-submit').click()
  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page.getByTestId('pwa-task-card')).toBeVisible()
  await dismissPushPromptIfVisible(page)
}

async function dismissPushPromptIfVisible(page: Page) {
  const dialog = page.getByTestId('pwa-push-permission-dialog')
  if (!(await dialog.isVisible().catch(() => false))) {
    return
  }

  await page.getByTestId('pwa-push-dismiss').click()
  await expect(dialog).toBeHidden()
}

async function startReloadCounter(page: Page) {
  await page.evaluate((key) => {
    window.localStorage.setItem(key, '0')
    window.addEventListener('beforeunload', () => {
      const current = Number.parseInt(window.localStorage.getItem(key) ?? '0', 10)
      window.localStorage.setItem(key, String(current + 1))
    })
  }, reloadCounterKey)
}

async function resetReloadCounter(page: Page) {
  await page.evaluate((key) => {
    window.localStorage.setItem(key, '0')
  }, reloadCounterKey)
}

async function expectNoPageReload(page: Page) {
  await expect
    .poll(async () => await page.evaluate((key) => window.localStorage.getItem(key), reloadCounterKey))
    .toBe('0')
}

async function uploadAfterPhoto(page: Page, fileName: string, expectedConfirmLabel?: string) {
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
  if (expectedConfirmLabel) {
    await expect(page.getByTestId('pwa-after-work-review-confirm')).toHaveText(expectedConfirmLabel)
  }
  await page.getByTestId('pwa-after-work-review-confirm').click()
}

test('PWA submits after photos, shows rejection reason, resubmits, and finalizes from task details after coordinator approval', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)

  const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
    executionDate: fixture.todayIsoDate,
    sapNumber: 'SAP-PWA-AFTER-SYNC-1',
    location: 'Warszawa, PWA After Sync 1',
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
    clientMediaIdPrefix: `pwa-after-before-${Date.now()}`,
  })
  const duringObject = await createDuringObjectForForeman(request, {
    foremanToken,
    orderId,
    name: 'Agregat PWA after',
  })
  await completeDuringStepForForeman(request, {
    foremanToken,
    orderId,
    objects: [duringObject],
    mutationIdSuffix: `pwa-after-during-${Date.now()}`,
  })

  await signInAsForeman(page, fixture.foremanActorLogin, fixture.foremanActorPassword)
  await page.goto(`/tasks/${orderId}/workflow/after`)
  await expect(page.getByTestId('pwa-after-work-page')).toBeVisible()
  await dismissPushPromptIfVisible(page)
  await expect(page.getByText('0 z 2 zdjęcia gotowe')).toBeVisible()

  await page.getByTestId('pwa-after-work-primary-action').click()
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/after/slot/room-after-demolition$`))
  await expect(page.getByTestId('pwa-after-work-editor-page')).toBeVisible()
  await uploadAfterPhoto(page, 'after-room.png', 'Zapisz i przejdź dalej')

  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/after/slot/work-area-after$`))
  await uploadAfterPhoto(page, 'after-work-area.png')

  await expect(page.getByTestId('pwa-after-work-page')).toBeVisible()
  await expect(page.getByText('2 z 2 zdjęcia gotowe')).toBeVisible()
  await expect(page.getByTestId('pwa-after-work-primary-action')).toHaveText('Wyślij do akceptacji')
  await page.getByTestId('pwa-after-work-primary-action').click()
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}$`))
  await expect(page.getByTestId('pwa-task-details-page')).toBeVisible()
  await expect(page.getByTestId('pwa-task-workflow-action')).toHaveText('Oczekiwanie na akceptację')
  await expect(page.getByTestId('pwa-task-workflow-action')).toBeDisabled()
  await page.getByTestId('pwa-task-workflow-card').click()
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}$`))
  await startReloadCounter(page)

  await expect
    .poll(async () => {
      const workflow = await getForemanWorkflowReadModel(request, { foremanToken, orderId })
      return workflow.afterPartnerConfirmation?.status ?? null
    })
    .toBe('pending')

  const workflow = await getForemanWorkflowReadModel(request, { foremanToken, orderId })
  expect(workflow.latestAfterAttempt?.photos.map((photo) => photo.tagValue)).toEqual(
    expect.arrayContaining(['Lokal po demontażu', 'Miejsce po pracach']),
  )

  const rejectionRefresh = page.waitForResponse(
    (response) => response.url().includes(`/api/orders-v2/orders/${orderId}/foreman-workflow`) && response.status() === 200,
  )
  await rejectK3AfterEvidenceAsCoordinator(request, {
    coordinatorToken,
    orderId,
    note: 'Popraw zdjęcie miejsca po pracach.',
    mutationIdSuffix: `pwa-after-reject-${Date.now()}`,
  })
  await rejectionRefresh
  await expect(page.getByTestId('pwa-task-details-page')).toBeVisible()
  await expect(page.getByText('Popraw zdjęcie miejsca po pracach.')).toBeVisible()
  await expect(page.getByTestId('pwa-task-workflow-action')).toHaveText('Popraw')
  await expectNoPageReload(page)
  await page.goto(`/tasks/${orderId}/workflow/after`)
  await expect(page.getByTestId('pwa-after-work-page')).toBeVisible()
  await expect(page.getByTestId('pwa-after-work-primary-action')).toHaveText('Wyślij do akceptacji')

  await page.getByTestId('pwa-after-work-slot-work-area-after').click()
  await expect(page.getByTestId('pwa-after-work-review-page')).toBeVisible()
  await page.getByTestId('pwa-after-work-review-replace').click()
  const replacementResponse = page.waitForResponse(
    (response) => response.url().includes('/complete-replacement'),
  )
  await uploadAfterPhoto(page, 'after-work-area-fixed.png')
  await expect((await replacementResponse).status()).toBe(200)

  await expect(page.getByTestId('pwa-after-work-page')).toBeVisible()
  const resubmitResponse = page.waitForResponse(
    (response) => response.url().includes(`/api/orders-v2/orders/${orderId}/foreman-workflow/after/submit`),
  )
  await page.getByTestId('pwa-after-work-primary-action').click()
  await expect((await resubmitResponse).status()).toBe(200)
  await expect
    .poll(async () => {
      const refreshed = await getForemanWorkflowReadModel(request, { foremanToken, orderId })
      return refreshed.afterPartnerConfirmation?.status ?? null
    })
    .toBe('pending')
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}$`))
  await expect(page.getByTestId('pwa-task-workflow-action')).toHaveText('Oczekiwanie na akceptację')
  await resetReloadCounter(page)

  const approvalRefresh = page.waitForResponse(
    (response) => response.url().includes(`/api/orders-v2/orders/${orderId}/foreman-workflow`) && response.status() === 200,
  )
  await approveK3AfterEvidenceAsCoordinator(request, {
    coordinatorToken,
    orderId,
    note: 'Zdjęcia po demontażu zaakceptowane.',
    mutationIdSuffix: `pwa-after-approve-${Date.now()}`,
  })
  await approvalRefresh
  await expect(page.getByTestId('pwa-task-details-page')).toBeVisible()
  await expect(page.getByTestId('pwa-task-workflow-action')).toHaveText('Zakończ zlecenie')
  await expectNoPageReload(page)
  await page.getByTestId('pwa-task-workflow-card').click()
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/after$`))
  await expect(page.getByText('Krok 3 zaakceptowany', { exact: true })).toBeVisible()
  await expect(page.getByTestId('pwa-after-work-page')).toBeVisible()
  await expect(page.getByTestId('pwa-after-work-primary-action')).toHaveText('Zakończ zlecenie')
  await page.goto(`/tasks/${orderId}`)
  await expect(page.getByTestId('pwa-task-details-page')).toBeVisible()
  await page.getByTestId('pwa-task-workflow-action').click()
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/after/completed$`))
  await expect(page.getByTestId('pwa-after-work-completed-page')).toBeVisible()
  await expect(page.getByTestId('pwa-after-work-completed-title')).toHaveText('Gratulacje, zlecenie zakończone')
  await expect(page.getByTestId('pwa-after-work-completed-action')).toHaveText('Wróć do listy zadań')

  await page.goto(`/tasks/${orderId}`)
  await expect(page.getByTestId('pwa-task-details-page')).toBeVisible()
  await expect(page.getByTestId('pwa-task-workflow-card')).toContainText('Zlecenie zakończone')
  await expect(page.getByText('Zdjęcia zapisane na serwerze')).toHaveCount(0)

  await page.getByTestId('pwa-task-workflow-action').click()
  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page.getByTestId('pwa-tasks-page')).toBeVisible()
  await expect(page.getByText('SAP-PWA-AFTER-SYNC-1')).toHaveCount(0)

  await expect
    .poll(async () => {
      const finalized = await getForemanWorkflowReadModel(request, { foremanToken, orderId })
      return finalized.workflowProgress.currentStep
    })
    .toBe('done')
})
