import { expect, test } from '@playwright/test'

test('production preview loads the login page without bootstrap runtime errors', async ({ page }) => {
  const pageErrors: string[] = []
  const consoleErrors: string[] = []
  const meRequests: string[] = []

  page.on('pageerror', (error) => {
    pageErrors.push(error.message)
  })

  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(message.text())
    }
  })

  page.on('request', (request) => {
    if (request.url().includes('/api/auth/me')) {
      meRequests.push(request.url())
    }
  })

  await page.goto('/login')

  await expect(page.getByTestId('login-page')).toBeVisible()
  await expect(page).toHaveURL(/\/login$/)
  expect(meRequests).toEqual([])
  expect(pageErrors).toEqual([])
  expect(consoleErrors).toEqual([])
})
