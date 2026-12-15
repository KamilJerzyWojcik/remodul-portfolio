import { expect, type Page } from '@playwright/test'

export function jsonResponse(body: unknown, status = 200) {
  return {
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  }
}

export async function signInAsAllowedPwaUser(page: Page) {
  await page.addInitScript(() => {
    if (Object.prototype.hasOwnProperty.call(navigator, 'serviceWorker')) {
      return
    }

    if (!('PushManager' in window)) {
      Object.defineProperty(window, 'PushManager', {
        configurable: true,
        value: class PushManagerMock {},
      })
    }

    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        controller: {},
        ready: Promise.resolve({
          pushManager: {
            getSubscription: async () => null,
          },
        }),
        register: async () => ({
          waiting: null,
          installing: null,
          update: async () => undefined,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }),
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        getRegistrations: async () => [],
      },
    })
  })

  await page.route('**/api/auth/csrf', async (route) => {
    await route.fulfill(jsonResponse({ csrfToken: 'csrf-runtime' }))
  })
  await page.route('**/api/auth/login', async (route) => {
    await route.fulfill(
      jsonResponse({
        accountId: 'account-runtime',
        role: 'Contractor',
        accountKind: 'OrdersActor',
        ordersRole: 'Pracownik',
        tenantAccountId: 'tenant-runtime',
        companyName: 'Acme',
      }),
    )
  })
  await page.route('**/api/pwa/foreman/tasks', async (route) => {
    await route.fulfill(jsonResponse([]))
  })

  await page.goto('/login')
  const loginInput = page.getByTestId('pwa-login-login')
  const passwordInput = page.getByTestId('pwa-login-password')
  const submitButton = page.getByTestId('pwa-login-submit')

  await expect(page.getByTestId('pwa-bootstrap-loading')).toBeHidden()
  await loginInput.fill('pracownik@example.com')
  await passwordInput.fill('HASLO1')
  await expect(loginInput).toHaveValue('pracownik@example.com')
  await expect(passwordInput).toHaveValue('HASLO1')
  await expect(submitButton).toBeEnabled()
  await submitButton.click()
  await expect(page).toHaveURL(/\/tasks$/)
}

export async function readIndexedDbAppStateValue(page: Page, key: string) {
  return await page.evaluate(async (storageKey) => {
    return await new Promise<unknown | null>((resolve, reject) => {
      const request = window.indexedDB.open('remodul-pwa')

      request.onerror = () => reject(request.error ?? new Error('Unable to open IndexedDB'))
      request.onsuccess = () => {
        const database = request.result
        const transaction = database.transaction('appState', 'readonly')
        const objectStore = transaction.objectStore('appState')
        const getRequest = objectStore.get(storageKey)

        getRequest.onerror = () => {
          database.close()
          reject(getRequest.error ?? new Error('Unable to read app state from IndexedDB'))
        }

        getRequest.onsuccess = () => {
          const record = getRequest.result as { key: string; value: unknown } | undefined
          database.close()
          resolve(record?.value ?? null)
        }
      }
    })
  }, key)
}

export function requirePresent<T>(value: T | null | undefined, message: string): T {
  if (value === null || value === undefined) {
    throw new Error(message)
  }

  return value
}

export async function expectDialogCentered(
  page: Page,
  testId: 'pwa-push-permission-dialog' | 'pwa-update-dialog',
) {
  const dialog = page.getByTestId(testId)

  await expect(dialog).toBeVisible()

  const box = await dialog.boundingBox()
  const viewport = page.viewportSize()

  expect(box).not.toBeNull()
  expect(viewport).not.toBeNull()

  if (!box || !viewport) {
    return
  }

  const dialogCenterX = box.x + box.width / 2
  const dialogCenterY = box.y + box.height / 2
  const bottomGap = viewport.height - (box.y + box.height)

  expect(Math.abs(dialogCenterX - viewport.width / 2)).toBeLessThan(48)

  if (testId === 'pwa-update-dialog') {
    expect(Math.abs(dialogCenterY - viewport.height / 2)).toBeLessThan(48)
    expect(bottomGap).toBeGreaterThan(24)
  } else {
    expect(bottomGap).toBeGreaterThanOrEqual(16)
  }
}
