import { mkdir, rm } from 'node:fs/promises'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { type APIRequestContext, expect, test } from '@playwright/test'

const API_BASE_URL = process.env.E2E_API_BASE_URL ?? 'http://localhost:5130'
const THIS_DIR = path.dirname(fileURLToPath(import.meta.url))
const SCREENSHOT_ROOT = path.resolve(THIS_DIR, '..', '..', 'output', 'playwright', 'ux-screenshots', 'latest')

type Role = 'Admin' | 'Client' | 'Contractor'
type Language = 'pl' | 'en'
type Theme = 'light' | 'dark'
type ViewportName = 'desktop' | 'mobile'
type PageTestId = 'admin-page' | 'client-page' | 'contractor-page'

type UserScenario = {
  role: Role
  login: string
  password: string
  pageTestId: PageTestId
}

const USERS: UserScenario[] = [
  { role: 'Admin', login: 'admin_e2e', password: 'HASLO_ADMIN1', pageTestId: 'admin-page' },
  { role: 'Client', login: 'klient_abc', password: 'HASLO1', pageTestId: 'client-page' },
  { role: 'Contractor', login: 'wykonawca_xyz', password: 'HASLO2', pageTestId: 'contractor-page' },
]

const LANGUAGES: Language[] = ['pl', 'en']
const THEMES: Theme[] = ['light', 'dark']
const VIEWPORTS: Array<{ name: ViewportName; width: number; height: number }> = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
]

async function resetDb(request: APIRequestContext) {
  const response = await request.post(`${API_BASE_URL}/api/test/reset`)
  expect(response.status(), 'reset should succeed').toBe(204)
}

async function seedAccounts(request: APIRequestContext) {
  const response = await request.post(`${API_BASE_URL}/api/test/seed`, {
    data: {
      accounts: [
        {
          companyName: 'Admin E2E',
          login: 'admin_e2e',
          password: 'HASLO_ADMIN1',
          role: 'Admin',
          status: 'Active',
        },
        {
          companyName: 'Klient ABC',
          login: 'klient_abc',
          password: 'HASLO1',
          role: 'Client',
          status: 'Active',
        },
        {
          companyName: 'Wykonawca XYZ',
          login: 'wykonawca_xyz',
          password: 'HASLO2',
          role: 'Contractor',
          status: 'Active',
        },
      ],
    },
  })

  expect(response.status(), 'seed should succeed').toBe(204)
}

async function openLoginPageWithCleanSession(page: Parameters<typeof test>[0]['page']) {
  await page.context().clearCookies()
  await page.goto('/login')
  await page.evaluate(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
  })
  await page.goto('/login')
  await expect(page.getByTestId('login-page')).toBeVisible()
  await expect(page.getByTestId('app-shell')).toBeVisible()
}

async function setLanguage(page: Parameters<typeof test>[0]['page'], language: Language) {
  await page.getByTestId(language === 'pl' ? 'lang-pl' : 'lang-en').click()
  await expect(page.locator('html')).toHaveAttribute('lang', language)
  await expect(page.getByTestId('app-shell')).toHaveAttribute('data-language', language)
}

async function setTheme(page: Parameters<typeof test>[0]['page'], theme: Theme) {
  const shell = page.getByTestId('app-shell')
  const currentTheme = await shell.getAttribute('data-theme')

  if (currentTheme !== theme) {
    await page.getByTestId('theme-toggle').click()
  }

  await expect(shell).toHaveAttribute('data-theme', theme)
}

async function login(page: Parameters<typeof test>[0]['page'], user: UserScenario) {
  await page.getByTestId('login-login').fill(user.login)
  await page.getByTestId('login-password').fill(user.password)
  await page.getByTestId('login-submit').click()
  await expect(page.getByTestId(user.pageTestId)).toBeVisible()
}

test('Generuje macierz screenshotow UI/UX dla krytycznych ekranow', async ({ page, request }) => {
  test.setTimeout(5 * 60 * 1000)

  await rm(SCREENSHOT_ROOT, { recursive: true, force: true })
  await mkdir(SCREENSHOT_ROOT, { recursive: true })

  for (const viewport of VIEWPORTS) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })

    for (const language of LANGUAGES) {
      for (const theme of THEMES) {
        for (const user of USERS) {
          await resetDb(request)
          await seedAccounts(request)

          await openLoginPageWithCleanSession(page)
          await setLanguage(page, language)
          await setTheme(page, theme)
          await login(page, user)

          const screenshotPath = path.join(
            SCREENSHOT_ROOT,
            user.role.toLowerCase(),
            theme,
            language,
            `${viewport.name}.png`,
          )

          await mkdir(path.dirname(screenshotPath), { recursive: true })
          await page.screenshot({ path: screenshotPath, fullPage: true })
        }
      }
    }
  }
})
