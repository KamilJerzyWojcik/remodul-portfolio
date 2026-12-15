import { Buffer } from 'node:buffer'
import { expect, test } from '@playwright/test'
import {
  configureCoordinatorCrewAndStartExecution,
  createOrderBySpecialist,
  loginApi,
  prepareCoordinatorFixture,
} from '../../frontend/e2e/helpers/coordinator'
import {
  createDuringObjectForForeman,
  getForemanWorkflowReadModel,
  unlockDuringStepForForeman,
} from '../../frontend/e2e/helpers/foremanWorkflow'

const testImage = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+XWZ0AAAAASUVORK5CYII=',
  'base64',
)

async function signInAsForeman(page: import('@playwright/test').Page, login: string, password: string) {
  await page.goto('/login')
  await expect(page.getByTestId('pwa-login-title')).toBeVisible()
  const loginInput = page.getByTestId('pwa-login-login')
  const passwordInput = page.getByTestId('pwa-login-password')
  const submitButton = page.getByTestId('pwa-login-submit')
  await loginInput.click()
  await loginInput.pressSequentially(login)
  await passwordInput.click()
  await passwordInput.pressSequentially(password)
  await expect(submitButton).toBeEnabled()
  await submitButton.click()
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

async function openDuringOverview(page: import('@playwright/test').Page, orderId: string) {
  await dismissPushPromptIfVisible(page)
  await page.getByTestId('pwa-task-card').click()
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}$`))
  await page.getByRole('link', { name: 'Kontynuuj' }).click()
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/during$`))
  await expect(page.getByTestId('pwa-during-workflow-page')).toBeVisible()
  await dismissPushPromptIfVisible(page)
}

async function addDuringObject(page: import('@playwright/test').Page, orderId: string, name: string) {
  await page.getByTestId('pwa-during-add-object').click()
  await expect(page.getByTestId('pwa-during-add-object-sheet')).toBeVisible()
  await page.getByLabel('Nazwa obiektu').fill(name)
  await page.getByTestId('pwa-during-add-object-confirm').click()
  await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}/workflow/during/object/`))

  return readObjectIdFromUrl(page.url())
}

async function uploadTestPhoto(page: import('@playwright/test').Page, inputTestId: string, fileName: string) {
  await page.getByTestId(inputTestId).setInputFiles({
    name: fileName,
    mimeType: 'image/png',
    buffer: testImage,
  })
}

function getExtraPhotoRows(page: import('@playwright/test').Page) {
  return page.locator('[data-testid^="pwa-during-object-extra-photo-"]')
}

function getExtraPhotoHeader(page: import('@playwright/test').Page) {
  return page.getByRole('heading', { name: 'Dodatkowe zdjęcia' }).locator('xpath=..')
}

async function captureCroShot(page: import('@playwright/test').Page, label: string, fileName: string) {
  await page.getByRole('button', { name: new RegExp(label) }).click()
  await expect(page.getByTestId('pwa-during-cro-capture-card')).toBeVisible()
  await uploadTestPhoto(page, 'pwa-during-cro-file-input', fileName)
  await expect(page.getByTestId('pwa-during-cro-review-page')).toBeVisible()
  await page.getByTestId('pwa-during-cro-confirm').click()
  await expect(page.getByTestId('pwa-during-cro-page')).toBeVisible()
}

function readObjectIdFromUrl(url: string): string {
  const match = url.match(/\/object\/([^/?]+)/)
  if (!match?.[1]) {
    throw new Error(`Could not read objectId from ${url}`)
  }

  return match[1]
}

test.describe('PWA During workflow sync', () => {
  test('saving first required shot persists it to the foreman workflow read model', async ({ page, request }) => {
    const fixture = await prepareCoordinatorFixture(request)
    const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
    const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
    const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)

    const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
      executionDate: fixture.todayIsoDate,
      sapNumber: 'SAP-PWA-DURING-SYNC-1',
      location: 'Warszawa, PWA During Sync 1',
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
      clientMediaIdPrefix: `pwa-during-sync-${Date.now()}`,
    })

    await signInAsForeman(page, fixture.foremanActorLogin, fixture.foremanActorPassword)
    await openDuringOverview(page, orderId)

    const objectId = await addDuringObject(page, orderId, 'Skraplacz sync')

    await page.getByTestId('pwa-during-object-primary-action').click()
    await expect(page.getByTestId('pwa-during-shot-capture-card')).toBeVisible()
    await uploadTestPhoto(page, 'pwa-during-shot-file-input', 'required-front.png')
    await expect(page.getByTestId('pwa-during-shot-review-page')).toBeVisible()
    await page.getByTestId('pwa-during-shot-confirm').click()
    await expect(page.getByText('Dodaj Prawy bok obiektu')).toBeVisible()

    await expect
      .poll(async () => {
        const workflow = await getForemanWorkflowReadModel(request, {
          foremanToken,
          orderId,
        })
        return workflow.duringObjects?.find((item) => item.objectId === objectId)?.shots.front.status ?? 'missing'
      })
      .toBe('done')

    await expect
      .poll(async () => {
        const workflow = await getForemanWorkflowReadModel(request, {
          foremanToken,
          orderId,
        })
        return workflow.duringObjects?.find((item) => item.objectId === objectId)?.shots.front.mediaId ?? null
      })
      .not.toBeNull()
  })

  test('queues a required shot captured offline and syncs it to the foreman workflow read model after reconnect', async ({ page, request }) => {
    const fixture = await prepareCoordinatorFixture(request)
    const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
    const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
    const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)

    const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
      executionDate: fixture.todayIsoDate,
      sapNumber: 'SAP-PWA-DURING-SYNC-ERR-1',
      location: 'Warszawa, PWA During Sync Error 1',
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
      clientMediaIdPrefix: `pwa-during-sync-error-${Date.now()}`,
    })

    await signInAsForeman(page, fixture.foremanActorLogin, fixture.foremanActorPassword)
    await openDuringOverview(page, orderId)

    const objectId = await addDuringObject(page, orderId, 'Skraplacz offline')

    await page.getByTestId('pwa-during-object-primary-action').click()
    await expect(page.getByTestId('pwa-during-shot-capture-card')).toBeVisible()
    await uploadTestPhoto(page, 'pwa-during-shot-file-input', 'required-front-offline.png')
    await expect(page.getByTestId('pwa-during-shot-review-page')).toBeVisible()

    await page.context().setOffline(true)
    await page.getByTestId('pwa-during-shot-confirm').click()

    await expect(page.getByText('Dodaj Prawy bok obiektu')).toBeVisible()
    await expect(page.getByText('Nie udało się zapisać zdjęcia. Spróbuj ponownie.')).not.toBeVisible()

    await expect
      .poll(async () => {
        const workflow = await getForemanWorkflowReadModel(request, {
          foremanToken,
          orderId,
        })
        const object = workflow.duringObjects?.find((item) => item.objectId === objectId)
        return object?.shots.front.status ?? 'missing'
      })
      .toBe('missing')

    await page.context().setOffline(false)
    await page.evaluate(() => {
      window.dispatchEvent(new Event('online'))
    })

    await expect
      .poll(async () => {
        const workflow = await getForemanWorkflowReadModel(request, {
          foremanToken,
          orderId,
        })
        const object = workflow.duringObjects?.find((item) => item.objectId === objectId)
        return object?.shots.front.status ?? 'missing'
      })
      .toBe('done')

    await expect
      .poll(async () => {
        const workflow = await getForemanWorkflowReadModel(request, {
          foremanToken,
          orderId,
        })
        const object = workflow.duringObjects?.find((item) => item.objectId === objectId)
        return object?.shots.front.mediaId ?? null
      })
      .not.toBeNull()
  })

  test('saving an extra photo persists it only as an extra photo', async ({ page, request }) => {
    const fixture = await prepareCoordinatorFixture(request)
    const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
    const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
    const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)

    const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
      executionDate: fixture.todayIsoDate,
      sapNumber: 'SAP-PWA-DURING-SYNC-EXTRA-1',
      location: 'Warszawa, PWA During Sync Extra 1',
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
      clientMediaIdPrefix: `pwa-during-sync-extra-${Date.now()}`,
    })

    const seededObject = await createDuringObjectForForeman(request, {
      foremanToken,
      orderId,
      name: 'Skraplacz extra sync',
    })

    await signInAsForeman(page, fixture.foremanActorLogin, fixture.foremanActorPassword)
    await page.goto(`/tasks/${orderId}/workflow/during/object/${seededObject.objectId}`)
    await expect(page.getByTestId('pwa-during-object-page')).toBeVisible()
    await dismissPushPromptIfVisible(page)
    await expect(page.getByTestId('pwa-during-object-primary-action')).toBeVisible()

    await page.getByTestId('pwa-during-object-primary-action').click()
    await expect(page.getByTestId('pwa-during-object-extra-capture-card')).toBeVisible()
    await uploadTestPhoto(page, 'pwa-during-object-extra-file-input', 'object-extra-sync.png')
    await expect(page.getByTestId('pwa-during-object-extra-review-page')).toBeVisible()
    await page.getByTestId('pwa-during-object-extra-confirm').click()
    await expect(page.getByTestId('pwa-during-object-page')).toBeVisible()

    await expect
      .poll(async () => {
        const workflow = await getForemanWorkflowReadModel(request, {
          foremanToken,
          orderId,
        })
        const object = workflow.duringObjects?.find((item) => item.objectId === seededObject.objectId)
        return {
          front: object?.shots.front.status ?? 'missing',
          extraCount: object?.extraPhotos?.length ?? 0,
        }
      })
      .toEqual({
        front: 'done',
        extraCount: 1,
      })
  })

  test('adding one extra photo keeps exactly one extra photo after backend sync and reload', async ({ page, request }) => {
    const fixture = await prepareCoordinatorFixture(request)
    const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
    const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
    const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)

    const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
      executionDate: fixture.todayIsoDate,
      sapNumber: 'SAP-PWA-DURING-SYNC-EXTRA-COUNT-1',
      location: 'Warszawa, PWA During Sync Extra Count 1',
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
      clientMediaIdPrefix: `pwa-during-sync-extra-count-${Date.now()}`,
    })

    const seededObject = await createDuringObjectForForeman(request, {
      foremanToken,
      orderId,
      name: 'Skraplacz extra count sync',
      shotKeys: ['front', 'right', 'left', 'back'],
    })

    await signInAsForeman(page, fixture.foremanActorLogin, fixture.foremanActorPassword)
    await page.goto(`/tasks/${orderId}/workflow/during/object/${seededObject.objectId}`)
    await expect(page.getByTestId('pwa-during-object-page')).toBeVisible()
    await dismissPushPromptIfVisible(page)

    const extraPhotoRows = getExtraPhotoRows(page)
    const extraPhotoHeader = getExtraPhotoHeader(page)

    await expect(extraPhotoRows).toHaveCount(0)
    await expect(extraPhotoHeader.getByText(/^0$/)).toBeVisible()

    await page.getByTestId('pwa-during-object-primary-action').click()
    await expect(page.getByTestId('pwa-during-object-extra-capture-card')).toBeVisible()
    await uploadTestPhoto(page, 'pwa-during-object-extra-file-input', 'object-extra-count-sync.png')
    await expect(page.getByTestId('pwa-during-object-extra-review-page')).toBeVisible()
    await page.getByTestId('pwa-during-object-extra-confirm').click()
    await expect(page.getByTestId('pwa-during-object-page')).toBeVisible()

    await expect
      .poll(async () => {
        const workflow = await getForemanWorkflowReadModel(request, {
          foremanToken,
          orderId,
        })
        const object = workflow.duringObjects?.find((item) => item.objectId === seededObject.objectId)
        return {
          requiredDone: [
            object?.shots.front.status,
            object?.shots.right.status,
            object?.shots.left.status,
            object?.shots.back.status,
          ].filter((status) => status === 'done').length,
          extraCount: object?.extraPhotos?.length ?? 0,
        }
      })
      .toEqual({
        requiredDone: 4,
        extraCount: 1,
      })

    await page.reload()
    await expect(page.getByTestId('pwa-during-object-page')).toBeVisible()
    await expect(extraPhotoRows).toHaveCount(1)
    await expect(extraPhotoHeader.getByText(/^1$/)).toBeVisible()

    await page.getByTestId('pwa-during-object-back-to-list').click()
    await expect(page.getByTestId('pwa-during-workflow-page')).toBeVisible()
    await page.locator('button').filter({ hasText: 'Skraplacz extra count sync' }).click()

    await expect(page.getByTestId('pwa-during-object-page')).toBeVisible()
    await expect(extraPhotoRows).toHaveCount(1)
    await expect(extraPhotoHeader.getByText(/^1$/)).toBeVisible()
  })

  test('CRO required by coordinator blocks K2 completion until the foreman records gas data', async ({ page, request }) => {
    test.setTimeout(60_000)
    const fixture = await prepareCoordinatorFixture(request)
    const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
    const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
    const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)

    const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
      executionDate: fixture.todayIsoDate,
      sapNumber: 'SAP-PWA-DURING-SYNC-CRO-1',
      location: 'Warszawa, PWA During Sync CRO 1',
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
      clientMediaIdPrefix: `pwa-during-sync-cro-${Date.now()}`,
    })

    await createDuringObjectForForeman(request, {
      foremanToken,
      orderId,
      name: 'Skraplacz CRO sync',
      shotKeys: ['front', 'right', 'left', 'back'],
    })

    await signInAsForeman(page, fixture.foremanActorLogin, fixture.foremanActorPassword)
    await openDuringOverview(page, orderId)

    await expect(page.getByTestId('pwa-during-cro-card')).toBeVisible()
    await expect(page.getByTestId('pwa-during-complete')).toBeDisabled()

    await page.getByTestId('pwa-during-cro-blocker-action').click()
    await expect(page.getByTestId('pwa-during-cro-page')).toBeVisible()

    await captureCroShot(page, 'Tabliczka znamionowa', 'cro-nameplate-sync.png')
    await captureCroShot(page, 'Waga z butlą', 'cro-scale-sync.png')
    await page.getByTestId('pwa-during-cro-quantity').fill('12.4')
    await page.getByTestId('pwa-during-cro-quantity').blur()
    await expect(page.getByTestId('pwa-during-cro-back-to-overview')).toBeVisible()
    await page.getByTestId('pwa-during-cro-back-to-overview').click()

    await expect(page.getByTestId('pwa-during-complete')).toBeEnabled()
    const completeResponse = await Promise.all([
      page.waitForResponse((response) =>
        response.request().method() === 'POST'
        && response.url().includes(`/api/orders-v2/orders/${orderId}/foreman-workflow/during/complete`),
      ),
      page.getByTestId('pwa-during-complete').click(),
    ]).then(([response]) => response)
    expect(completeResponse.ok()).toBeTruthy()
    await expect(page).toHaveURL(new RegExp(`/tasks/${orderId}$`))
  })
})
