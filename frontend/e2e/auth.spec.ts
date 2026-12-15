import { type APIRequestContext, expect, test } from '@playwright/test'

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

async function seedAccountsWithOrdersRoles(
  request: APIRequestContext,
  accounts: Array<{
    companyName: string
    login: string
    password: string
    role: 'Client' | 'Contractor'
    status: 'Active' | 'Deactivated'
  }>,
  ordersV2Profiles: Array<{
    login: string
    ordersRole: 'Klient' | 'Specjalista' | 'Koordynator' | 'Podwykonawca' | 'Wykonawca' | 'Magazynier' | 'Pracownik'
    tenantLogin: string
    isActive?: boolean
  }>,
) {
  const resp = await request.post(`${API_BASE_URL}/api/test/seed`, {
    data: { accounts, ordersV2Profiles },
  })
  expect(resp.status(), 'seed should succeed').toBe(204)
}

test('Admin widzi tylko funkcje administracyjne', async ({ page, request }) => {
  await resetDb(request)

  await page.goto('/login')
  await page.getByTestId('login-login').fill('admin')
  await page.getByTestId('login-password').fill('admin')
  await page.getByTestId('login-submit').click()

  await expect(page.getByTestId('admin-page')).toBeVisible()
  await expect(page.getByTestId('app-shell-topbar')).toBeVisible()
  await expect(page.getByTestId('app-shell-sidebar')).toBeVisible()
  await expect(page.getByTestId('app-shell-brand')).toBeVisible()
  await expect(page.getByTestId('app-shell-role-chip')).toHaveAttribute('data-role', 'Admin')

  await expect(page.getByTestId('nav-admin')).toBeVisible()
  await expect(page.getByTestId('nav-client')).toHaveCount(0)
  await expect(page.getByTestId('nav-contractor')).toHaveCount(0)

  await page.goto('/client')
  await expect(page).toHaveURL(/\/admin$/)
  await expect(page.getByTestId('admin-page')).toBeVisible()
  await expect(page.getByTestId('app-shell-sidebar')).toBeVisible()

  await page.goto('/contractor')
  await expect(page).toHaveURL(/\/admin$/)
  await expect(page.getByTestId('admin-page')).toBeVisible()
  await expect(page.getByTestId('app-shell-sidebar')).toBeVisible()
})

test('Klient loguje się do dashboardu Klienta', async ({ page, request }) => {
  await resetDb(request)
  await seedAccounts(request, [
    {
      companyName: 'Klient ABC',
      login: 'klient_abc',
      password: 'HASLO1',
      role: 'Client',
      status: 'Active',
    },
  ])

  await page.goto('/login')
  await page.getByTestId('login-login').fill('klient_abc')
  await page.getByTestId('login-password').fill('HASLO1')
  await page.getByTestId('login-submit').click()

  await expect(page.getByTestId('client-page')).toBeVisible()
  await expect(page.getByTestId('app-shell-topbar')).toBeVisible()
  await expect(page.getByTestId('app-shell-sidebar')).toBeVisible()
  await expect(page.getByTestId('app-shell-brand')).toBeVisible()
  await expect(page.getByTestId('app-shell-role-chip')).toHaveAttribute('data-role', 'Client')

  await expect(page.getByTestId('nav-client')).toBeVisible()
  await expect(page.getByTestId('nav-admin')).toHaveCount(0)
  await expect(page.getByTestId('nav-contractor')).toHaveCount(0)

  await page.goto('/admin')
  await expect(page).toHaveURL(/\/client$/)
  await expect(page.getByTestId('client-page')).toBeVisible()
  await expect(page.getByTestId('app-shell-sidebar')).toBeVisible()
})

test('Wykonawca loguje się do dashboardu Wykonawcy', async ({ page, request }) => {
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

  await page.goto('/login')
  await page.getByTestId('login-login').fill('wykonawca_xyz')
  await page.getByTestId('login-password').fill('HASLO2')
  await page.getByTestId('login-submit').click()

  await expect(page.getByTestId('contractor-page')).toBeVisible()
  await expect(page.getByTestId('app-shell-topbar')).toBeVisible()
  await expect(page.getByTestId('app-shell-sidebar')).toBeVisible()
  await expect(page.getByTestId('app-shell-brand')).toBeVisible()
  await expect(page.getByTestId('app-shell-role-chip')).toHaveAttribute('data-role', 'Contractor')

  await expect(page.getByTestId('nav-contractor')).toBeVisible()
  await expect(page.getByTestId('nav-admin')).toHaveCount(0)
  await expect(page.getByTestId('nav-client')).toHaveCount(0)

  await page.goto('/admin')
  await expect(page).toHaveURL(/\/contractor$/)
  await expect(page.getByTestId('contractor-page')).toBeVisible()
  await expect(page.getByTestId('app-shell-sidebar')).toBeVisible()
})

test('Aktywna sesja wraca na login po odpowiedzi 401 z chronionego API', async ({ page, request }) => {
  await resetDb(request)
  await seedAccounts(request, [
    {
      companyName: 'Klient ABC',
      login: 'klient_abc',
      password: 'HASLO1',
      role: 'Client',
      status: 'Active',
    },
  ])

  await page.goto('/login')
  await page.getByTestId('login-login').fill('klient_abc')
  await page.getByTestId('login-password').fill('HASLO1')
  await page.getByTestId('login-submit').click()

  await expect(page.getByTestId('client-page')).toBeVisible()

  await page.route('**/api/client/partnerships', async (route) => {
    await route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({ code: 'TOKEN_EXPIRED', message: 'Session expired' }),
    })
  })

  await page.getByTestId('nav-client-contracts').click()

  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByTestId('login-page')).toBeVisible()
  await expect(page.getByTestId('app-shell-sidebar')).toHaveCount(0)
})

test('Aktywna sesja specjalisty wraca na login po odpowiedzi 401 z chronionego API', async ({ page, request }) => {
  await resetDb(request)
  await seedAccountsWithOrdersRoles(
    request,
    [
      {
        companyName: 'Klient Specjalista',
        login: 'specjalista_klient',
        password: 'HASLO1',
        role: 'Client',
        status: 'Active',
      },
    ],
    [
      {
        login: 'specjalista_klient',
        ordersRole: 'Specjalista',
        tenantLogin: 'specjalista_klient',
      },
    ],
  )

  await page.goto('/login')
  await page.getByTestId('login-login').fill('specjalista_klient')
  await page.getByTestId('login-password').fill('HASLO1')
  await page.getByTestId('login-submit').click()

  await expect(page.getByTestId('orders-v2-dashboard-specialist')).toBeVisible()

  await page.route('**/api/orders-v2/orders**', async (route) => {
    await route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({ code: 'TOKEN_EXPIRED', message: 'Session expired' }),
    })
  })

  await page.reload()

  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByTestId('login-page')).toBeVisible()
  await expect(page.getByTestId('app-shell-sidebar')).toHaveCount(0)
})

test('Aktywna sesja wraca na wlasny dashboard gdy orders role nie pasuje do chronionego ekranu', async ({ page, request }) => {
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

  await page.goto('/login')
  await page.getByTestId('login-login').fill('wykonawca_xyz')
  await page.getByTestId('login-password').fill('HASLO2')
  await page.getByTestId('login-submit').click()

  await expect(page.getByTestId('contractor-page')).toBeVisible()

  await page.goto('/orders-v2/coordinator/calendar')

  await expect(page).toHaveURL(/\/contractor$/)
  await expect(page.getByTestId('contractor-page')).toBeVisible()
  await expect(page.getByTestId('app-shell-sidebar')).toBeVisible()
})

test('Koordynator po wejsciu na tenantowy dashboard wykonawcy wraca na login zamiast na fallback w gore', async ({ page, request }) => {
  await resetDb(request)
  await seedAccountsWithOrdersRoles(
    request,
    [
      {
        companyName: 'Koordynator XYZ',
        login: 'koordynator_xyz',
        password: 'HASLO2',
        role: 'Contractor',
        status: 'Active',
      },
    ],
    [
      {
        login: 'koordynator_xyz',
        ordersRole: 'Koordynator',
        tenantLogin: 'koordynator_xyz',
      },
    ],
  )

  await page.goto('/login')
  await page.getByTestId('login-login').fill('koordynator_xyz')
  await page.getByTestId('login-password').fill('HASLO2')
  await page.getByTestId('login-submit').click()

  await expect(page).toHaveURL(/\/orders-v2\/coordinator\/calendar$/)

  await page.goto('/contractor')

  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByTestId('login-page')).toBeVisible()
})

test('Specjalista po wejsciu na tenantowy dashboard klienta wraca na login zamiast na fallback w gore', async ({ page, request }) => {
  await resetDb(request)
  await seedAccountsWithOrdersRoles(
    request,
    [
      {
        companyName: 'Specjalista ABC',
        login: 'specjalista_abc',
        password: 'HASLO1',
        role: 'Client',
        status: 'Active',
      },
    ],
    [
      {
        login: 'specjalista_abc',
        ordersRole: 'Specjalista',
        tenantLogin: 'specjalista_abc',
      },
    ],
  )

  await page.goto('/login')
  await page.getByTestId('login-login').fill('specjalista_abc')
  await page.getByTestId('login-password').fill('HASLO1')
  await page.getByTestId('login-submit').click()

  await expect(page).toHaveURL(/\/orders-v2\/specialist$/)

  await page.goto('/client')

  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByTestId('login-page')).toBeVisible()
})

test('Magazynier po poprawnym loginie trafia na dedykowany ekran no-access', async ({ page, request }) => {
  await resetDb(request)
  await seedAccountsWithOrdersRoles(
    request,
    [
      {
        companyName: 'Magazynier ABC',
        login: 'magazynier_abc',
        password: 'HASLO1',
        role: 'Client',
        status: 'Active',
      },
    ],
    [
      {
        login: 'magazynier_abc',
        ordersRole: 'Magazynier',
        tenantLogin: 'magazynier_abc',
      },
    ],
  )

  await page.goto('/login')
  await page.getByTestId('login-login').fill('magazynier_abc')
  await page.getByTestId('login-password').fill('HASLO1')
  await page.getByTestId('login-submit').click()

  await expect(page).toHaveURL(/\/orders-v2\/no-access$/)
  await expect(page.getByTestId('orders-v2-no-access-page')).toBeVisible()
})

test('Bootstrap sesji pokazuje retry state zamiast logowania przy chwilowym bledzie /api/auth/me', async ({ page, request }) => {
  await resetDb(request)
  await seedAccounts(request, [
    {
      companyName: 'Klient ABC',
      login: 'klient_abc',
      password: 'HASLO1',
      role: 'Client',
      status: 'Active',
    },
  ])

  await page.goto('/login')
  await page.getByTestId('login-login').fill('klient_abc')
  await page.getByTestId('login-password').fill('HASLO1')
  await page.getByTestId('login-submit').click()

  await expect(page.getByTestId('client-page')).toBeVisible()

  await page.route('**/api/auth/me', async (route) => {
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ code: 'SERVER_ERROR', message: 'Temporary outage' }),
    })
  })

  await page.reload()

  await expect(page).not.toHaveURL(/\/login$/)
  await expect(page.getByTestId('auth-session-check-error')).toBeVisible()
  await expect(page.getByTestId('auth-session-check-error-action')).toBeVisible()
})
