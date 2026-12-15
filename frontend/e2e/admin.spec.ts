import { type APIRequestContext, type Page, expect, test } from '@playwright/test'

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
) {
  const resp = await request.post(`${API_BASE_URL}/api/test/seed`, {
    data: { accounts },
  })
  expect(resp.status(), 'seed should succeed').toBe(204)
}

async function login(page: Page, userLogin: string, password: string) {
  await page.context().clearCookies()
  await page.goto('/login')
  if (await page.getByTestId('login-login').count() === 0) {
    await page.evaluate(() => {
      window.sessionStorage.clear()
    })
    await page.goto('/login')
  }
  await expect(page.getByTestId('login-login')).toBeVisible()
  await page.getByTestId('login-login').fill(userLogin)
  await page.getByTestId('login-password').fill(password)
  await page.getByTestId('login-submit').click()
}

test('Admin tworzy konto Klienta z hasłem', async ({ page, request }) => {
  await resetDb(request)

  await login(page, 'admin', 'admin')
  await expect(page.getByTestId('admin-page')).toBeVisible()

  await page.getByTestId('admin-create-companyName').fill('Klient ABC')
  await page.getByTestId('admin-create-login').fill('klient_abc')
  await page.getByTestId('admin-create-role-client').click()
  await page.getByTestId('admin-create-submit').click()

  await expect(page.getByTestId('admin-generated-password')).toBeVisible()
  await page.getByTestId('admin-generated-password-copy').click()

  const generatedPassword = (await page.getByTestId('admin-generated-password-value').innerText()).trim()
  expect(generatedPassword.length).toBeGreaterThan(0)

  const row = page.locator('[data-testid="admin-account-row"][data-account-login="klient_abc"]')
  await expect(row).toBeVisible()

  await page.getByTestId('nav-logout').click()

  await login(page, 'klient_abc', generatedPassword)
  await expect(page.getByTestId('client-page')).toBeVisible()

  await page.goto('/admin')
  await expect(page.getByTestId('client-page')).toBeVisible()
})

test('Admin tworzy konto Wykonawcy z hasłem', async ({ page, request }) => {
  await resetDb(request)

  await login(page, 'admin', 'admin')
  await expect(page.getByTestId('admin-page')).toBeVisible()

  await page.getByTestId('admin-create-companyName').fill('Wykonawca XYZ')
  await page.getByTestId('admin-create-login').fill('wykonawca_xyz')
  await page.getByTestId('admin-create-role-contractor').click()
  await page.getByTestId('admin-create-submit').click()

  await expect(page.getByTestId('admin-generated-password')).toBeVisible()
  const generatedPassword = (await page.getByTestId('admin-generated-password-value').innerText()).trim()

  const row = page.locator('[data-testid="admin-account-row"][data-account-login="wykonawca_xyz"]')
  await expect(row).toBeVisible()

  await page.getByTestId('nav-logout').click()

  await login(page, 'wykonawca_xyz', generatedPassword)
  await expect(page.getByTestId('contractor-page')).toBeVisible()

  await page.goto('/admin')
  await expect(page.getByTestId('contractor-page')).toBeVisible()
})

test('Admin resetuje hasło konta', async ({ page, request }) => {
  await resetDb(request)
  await seedAccounts(request, [
    {
      companyName: 'Klient ABC',
      login: 'klient_abc',
      password: 'HASLO_OLD',
      role: 'Client',
      status: 'Active',
    },
  ])

  await login(page, 'admin', 'admin')
  await expect(page.getByTestId('admin-page')).toBeVisible()

  const row = page.locator('[data-testid="admin-account-row"][data-account-login="klient_abc"]')
  await expect(row).toBeVisible()
  await row.getByTestId('admin-account-reset').click()

  await expect(page.getByTestId('admin-generated-password')).toBeVisible()
  const newPassword = (await page.getByTestId('admin-generated-password-value').innerText()).trim()

  await page.getByTestId('nav-logout').click()

  await login(page, 'klient_abc', 'HASLO_OLD')
  await expect(page.getByTestId('login-error')).toBeVisible()

  await login(page, 'klient_abc', newPassword)
  await expect(page.getByTestId('client-page')).toBeVisible()
})

test('Admin dezaktywuje konto firmy', async ({ page, request }) => {
  await resetDb(request)
  await seedAccounts(request, [
    {
      companyName: 'Wykonawca XYZ',
      login: 'wykonawca_xyz',
      password: 'HASLO2',
      role: 'Contractor',
      status: 'Active',
    },
  ])

  await login(page, 'admin', 'admin')
  await expect(page.getByTestId('admin-page')).toBeVisible()

  const row = page.locator('[data-testid="admin-account-row"][data-account-login="wykonawca_xyz"]')
  await expect(row).toBeVisible()
  await row.getByTestId('admin-account-deactivate').click()

  const updatedRow = page.locator('[data-testid="admin-account-row"][data-account-login="wykonawca_xyz"]')
  await expect(updatedRow).toHaveAttribute('data-account-status', 'Deactivated')

  await page.getByTestId('nav-logout').click()

  await login(page, 'wykonawca_xyz', 'HASLO2')
  await expect(page.getByTestId('login-error')).toBeVisible()
})
