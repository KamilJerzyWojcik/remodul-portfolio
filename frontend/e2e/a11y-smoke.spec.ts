import { type APIRequestContext, expect, test } from '@playwright/test'

const API_BASE_URL = process.env.E2E_API_BASE_URL ?? 'http://localhost:5130'

async function resetDb(request: APIRequestContext) {
  const resp = await request.post(`${API_BASE_URL}/api/test/reset`)
  expect(resp.status(), 'reset should succeed').toBe(204)
}

test('A11y smoke: keyboard obsluguje global toggles i formularz logowania', async ({ page, request }) => {
  await resetDb(request)

  await page.goto('/login')

  await expect(page.getByTestId('app-shell')).toBeVisible()

  await page.getByTestId('lang-en').focus()
  await expect(page.getByTestId('lang-en')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')

  await page.getByTestId('theme-toggle').focus()
  await expect(page.getByTestId('theme-toggle')).toBeFocused()
  await page.keyboard.press('Enter')

  const htmlClass = await page.locator('html').getAttribute('class')
  expect((htmlClass ?? '').split(' '), 'html should include dark class after keyboard toggle').toContain('dark')

  const loginInput = page.getByTestId('login-login')
  const passwordInput = page.getByTestId('login-password')
  const submitButton = page.getByTestId('login-submit')

  await loginInput.focus()
  await expect(loginInput).toBeFocused()

  await page.keyboard.press('Tab')
  await expect(passwordInput).toBeFocused()

  await page.keyboard.press('Tab')
  await expect(submitButton).toBeFocused()
})