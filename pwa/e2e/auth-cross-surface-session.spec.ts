import { expect, test } from '@playwright/test'
import { prepareCoordinatorFixture } from '../../frontend/e2e/helpers/coordinator'

const frontendBaseUrl =
  process.env.E2E_FRONTEND_BASE_URL
  ?? (process.env.E2E_FE_PORT ? `http://127.0.0.1:${process.env.E2E_FE_PORT}` : null)

async function signInWebCoordinator(
  page: import('@playwright/test').Page,
  baseUrl: string,
  login: string,
  password: string,
) {
  await page.goto(`${baseUrl}/login`)
  await page.getByTestId('login-login').fill(login)
  await page.getByTestId('login-password').fill(password)
  await Promise.all([
    page.waitForResponse((response) => response.url().endsWith('/api/auth/login') && response.status() === 200),
    page.getByTestId('login-submit').click(),
  ])
  await expect(page.getByTestId('app-shell-role-chip')).toHaveAttribute('data-role', 'Contractor')
  await expect(page).not.toHaveURL(/\/login$/)
}

async function signInPwaWorker(
  page: import('@playwright/test').Page,
  login: string,
  password: string,
) {
  await page.goto('/login')
  await page.getByTestId('pwa-login-login').fill(login)
  await page.getByTestId('pwa-login-password').fill(password)
  await Promise.all([
    page.waitForResponse((response) => response.url().endsWith('/api/auth/login') && response.status() === 200),
    page.getByTestId('pwa-login-submit').click(),
  ])
  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page.getByTestId('pwa-tasks-page')).toBeVisible()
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

test('web coordinator and PWA worker stay logged in on separate localhost ports', async ({ context, page, request }) => {
  expect(
    frontendBaseUrl,
    'E2E_FRONTEND_BASE_URL or E2E_FE_PORT must point to the web frontend for the cross-surface auth test.',
  ).toBeTruthy()

  const fixture = await prepareCoordinatorFixture(request)
  const webPage = await context.newPage()

  try {
    await signInWebCoordinator(webPage, frontendBaseUrl ?? '', fixture.coordinatorLogin, fixture.coordinatorPassword)
    await signInPwaWorker(page, fixture.foremanActorLogin, fixture.foremanActorPassword)

    await webPage.reload()
    await expect(webPage).not.toHaveURL(/\/login$/)
    await expect(webPage.getByTestId('app-shell-role-chip')).toHaveAttribute('data-role', 'Contractor')

    await page.reload()
    await expect(page).toHaveURL(/\/tasks$/)
    await expect(page.getByTestId('pwa-tasks-page')).toBeVisible()
  } finally {
    await webPage.close()
  }
})
