import { expect, test } from '@playwright/test'
import {
  PWA_APP_STATE_KEYS,
  readIndexedDbAppStateValue,
  writeIndexedDbAppStateValues,
} from './helpers/pwaAppState'
import { authenticatePwaWorker } from './helpers/pwaAuth'

const seededWorkerLogin = process.env.PWA_LOCAL_AUTH_LOGIN ?? 'seed.worker@local.test'
const seededWorkerPassword = process.env.PWA_LOCAL_AUTH_PASSWORD ?? 'HASLO6'

async function signInAsSeededWorker(
  page: import('@playwright/test').Page,
) {
  const session = await authenticatePwaWorker(page.context().request, seededWorkerLogin, seededWorkerPassword)

  await page.goto('/login')
  const now = String(Date.now())
  await writeIndexedDbAppStateValues(page, {
    [PWA_APP_STATE_KEYS.authSession]: session,
    [PWA_APP_STATE_KEYS.pushDefaultDismissedAt]: now,
    [PWA_APP_STATE_KEYS.pushDeniedDismissedAt]: now,
  })

  await page.goto('/tasks')
}

async function waitForSyncedTasks(page: import('@playwright/test').Page) {
  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page.getByTestId('pwa-tasks-page')).toBeVisible()
  await expect(page.getByTestId('pwa-task-card')).toBeVisible()
  await expect(page.getByTestId('pwa-sync-status-banner')).toHaveCount(0)
}

async function expectOfflineWorkNotice(page: import('@playwright/test').Page) {
  await expect(page.getByTestId('pwa-sync-status-banner')).toContainText('Jesteś offline')
  await expect(page.getByTestId('pwa-sync-status-banner')).toContainText(
    'Możesz kontynuować pracę. Wyślemy dane po odzyskaniu połączenia.',
  )
}

async function ensureServiceWorkerControlsPage(page: import('@playwright/test').Page) {
  await page.reload()
  await waitForSyncedTasks(page)
  await expect
    .poll(async () => {
      return page.evaluate(() => Boolean(navigator.serviceWorker?.controller))
    })
    .toBe(true)
}

test('local preview keeps the task list and detail available after a full offline reload', async ({ context, page }) => {
  await signInAsSeededWorker(page)
  await waitForSyncedTasks(page)
  await ensureServiceWorkerControlsPage(page)

  await context.setOffline(true)
  await page.reload()

  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page.getByTestId('pwa-tasks-page')).toBeVisible()
  await expectOfflineWorkNotice(page)
  await expect(page.getByTestId('pwa-task-card')).toBeVisible()

  await page.getByTestId('pwa-task-card').click()

  await expect(page).toHaveURL(/\/tasks\/.+/)
  await expect(page.getByTestId('pwa-task-details-page')).toBeVisible()
  await expectOfflineWorkNotice(page)
  await expect(page.getByTestId('pwa-task-workflow-action')).toBeVisible()
  await expect(page.getByTestId('pwa-task-call-action')).toBeVisible()
})

test('local preview redirects to login with reconnect explanation only after confirmed session loss', async ({ context, page }) => {
  await signInAsSeededWorker(page)
  await waitForSyncedTasks(page)
  await ensureServiceWorkerControlsPage(page)

  const currentSession = await readIndexedDbAppStateValue(page, PWA_APP_STATE_KEYS.authSession)
  expect(currentSession).not.toBeNull()
  await context.clearCookies()

  await context.setOffline(true)
  await page.reload()

  await expect(page).toHaveURL(/\/tasks$/)
  await expectOfflineWorkNotice(page)
  await expect(page.getByTestId('pwa-task-card')).toBeVisible()

  await context.setOffline(false)
  await page.evaluate(() => {
    window.dispatchEvent(new Event('online'))
  })

  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByTestId('pwa-login-page')).toBeVisible()
  await expect(page.getByText('Sesja wygasła')).toBeVisible()
  await expect(page.getByText('Zaloguj się ponownie, zapisane dane robocze zostaną wysłane po odzyskaniu sesji.')).toBeVisible()
})
