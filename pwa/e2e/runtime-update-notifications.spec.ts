import { expect, test } from '@playwright/test'
import {
  expectDialogCentered,
  jsonResponse,
  readIndexedDbAppStateValue,
  requirePresent,
  signInAsAllowedPwaUser,
} from './helpers/runtimeNotifications'

test('shows the soft push-permission modal after sign-in without calling the native prompt automatically', async ({ page }) => {
  await page.route('**/api/notifications/web-push/public-key', async (route) => {
    await route.fulfill(jsonResponse({ publicKey: 'AQIDBA' }))
  })

  await page.addInitScript(() => {
    const globalState = {
      requestPermissionCalls: 0,
    }

    Object.defineProperty(window, '__remodulPwaTest', {
      configurable: true,
      value: globalState,
    })

    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: class NotificationMock {
        static permission = 'default'

        static async requestPermission() {
          globalState.requestPermissionCalls += 1
          return 'default'
        }
      },
    })
  })

  await signInAsAllowedPwaUser(page)

  await expectDialogCentered(page, 'pwa-push-permission-dialog')
  await expect(page.getByTestId('pwa-push-enable')).toBeVisible()

  const requestPermissionCalls = await page.evaluate(() => (window as typeof window & { __remodulPwaTest: { requestPermissionCalls: number } }).__remodulPwaTest.requestPermissionCalls)
  expect(requestPermissionCalls).toBe(0)
})

test('hides the soft push-permission prompt on foreman workflow routes', async ({ page }) => {
  await page.route('**/api/notifications/web-push/public-key', async (route) => {
    await route.fulfill(jsonResponse({ publicKey: 'AQIDBA' }))
  })

  await page.addInitScript(() => {
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: class NotificationMock {
        static permission = 'default'

        static async requestPermission() {
          return 'default'
        }
      },
    })
  })

  await signInAsAllowedPwaUser(page)

  await expect(page.getByTestId('pwa-push-permission-dialog')).toBeVisible()

  await page.evaluate(() => {
    window.history.pushState(null, '', '/tasks/order-1/workflow/during')
  })

  await expect(page.getByTestId('pwa-push-permission-dialog')).toBeHidden()

  await page.evaluate(() => {
    window.history.pushState(null, '', '/tasks')
  })

  await expect(page.getByTestId('pwa-push-permission-dialog')).toBeVisible()
})

test('enables push notifications only after explicit opt-in and syncs the installationId to the backend', async ({ page }) => {
  let publicKeyRequests = 0
  let subscriptionSyncRequest:
    | {
        url: string
        body: unknown
      }
    | null = null
  const claimRequests: Array<{
    url: string
    authorization: string | null
    csrfToken: string | null
  }> = []

  await page.route('**/api/notifications/web-push/public-key', async (route) => {
    publicKeyRequests += 1
    await route.fulfill(jsonResponse({ publicKey: 'AQIDBA' }))
  })

  await page.route('**/api/notifications/web-push/subscriptions/**', async (route) => {
    const request = route.request()
    if (request.method() === 'POST' && request.url().endsWith('/claim')) {
      claimRequests.push({
        url: request.url(),
        authorization: request.headers().authorization ?? null,
        csrfToken: request.headers()['x-csrf-token'] ?? null,
      })
    } else {
      subscriptionSyncRequest = {
        url: request.url(),
        body: request.postDataJSON(),
      }
    }

    await route.fulfill({
      status: 204,
      contentType: 'application/json',
      body: '',
    })
  })

  await page.addInitScript(() => {
    const globalState = {
      requestPermissionCalls: 0,
      subscribeCalls: 0,
      subscribeOptions: null as null | {
        userVisibleOnly: boolean
        applicationServerKey: number[]
      },
    }
    const serviceWorkerListeners = {
      controllerchange: new Set<() => void>(),
      updatefound: new Set<() => void>(),
    }
    const registration = {
      waiting: null,
      installing: null,
      update: async () => undefined,
      addEventListener(type: 'updatefound', listener: () => void) {
        serviceWorkerListeners[type].add(listener)
      },
      removeEventListener(type: 'updatefound', listener: () => void) {
        serviceWorkerListeners[type].delete(listener)
      },
    }

    Object.defineProperty(window, '__remodulPwaTest', {
      configurable: true,
      value: globalState,
    })

    Object.defineProperty(window, 'PushManager', {
      configurable: true,
      value: class PushManagerMock {},
    })

    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: class NotificationMock {
        static permission = 'default'

        static async requestPermission() {
          globalState.requestPermissionCalls += 1
          return 'granted'
        }
      },
    })

    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        controller: {},
        ready: Promise.resolve({
          pushManager: {
            getSubscription: async () => null,
            subscribe: async (options: { userVisibleOnly: boolean; applicationServerKey: Uint8Array }) => {
              globalState.subscribeCalls += 1
              globalState.subscribeOptions = {
                userVisibleOnly: options.userVisibleOnly,
                applicationServerKey: Array.from(options.applicationServerKey),
              }

              return {
                endpoint: 'https://push.example.test/browser',
                expirationTime: null,
                getKey: (name: 'p256dh' | 'auth') => {
                  if (name === 'p256dh') {
                    return Uint8Array.from([1, 2, 3, 4])
                  }

                  return Uint8Array.from([5, 6, 7, 8])
                },
              }
            },
          },
        }),
        register: async () => registration,
        addEventListener(type: 'controllerchange', listener: () => void) {
          serviceWorkerListeners[type].add(listener)
        },
        removeEventListener(type: 'controllerchange', listener: () => void) {
          serviceWorkerListeners[type].delete(listener)
        },
        getRegistrations: async () => [registration],
      },
    })
  })

  await signInAsAllowedPwaUser(page)

  await expectDialogCentered(page, 'pwa-push-permission-dialog')
  await page.getByTestId('pwa-push-enable').click()

  await expect(page.getByTestId('pwa-push-permission-dialog')).toBeHidden()

  await expect.poll(async () => {
    return await page.evaluate(() => (window as typeof window & {
      __remodulPwaTest: {
        requestPermissionCalls: number
        subscribeCalls: number
        subscribeOptions: {
          userVisibleOnly: boolean
          applicationServerKey: number[]
        } | null
      }
    }).__remodulPwaTest)
  }).toEqual({
    requestPermissionCalls: 1,
    subscribeCalls: 1,
    subscribeOptions: {
      userVisibleOnly: true,
      applicationServerKey: [1, 2, 3, 4],
    },
  })

  await expect.poll(() => publicKeyRequests).toBeGreaterThanOrEqual(2)
  await expect.poll(() => subscriptionSyncRequest).not.toBeNull()
  await expect.poll(() => claimRequests.length).toBe(1)

  const installationId = await readIndexedDbAppStateValue(page, 'remodul.pwa.installation-id')
  const syncedRequest = requirePresent<{
    url: string
    body: unknown
  }>(
    subscriptionSyncRequest,
    'Expected the subscription sync request to be captured after explicit opt-in.',
  )

  expect(typeof installationId).toBe('string')
  expect(installationId).not.toBe('')
  expect(syncedRequest.url).toContain(`/api/notifications/web-push/subscriptions/${installationId as string}`)
  const claimRequest = requirePresent(
    claimRequests[0],
    'Expected the subscription claim request to be captured after explicit opt-in.',
  )

  expect(claimRequest.url).toContain(`/api/notifications/web-push/subscriptions/${installationId as string}/claim`)
  expect(claimRequest.authorization).toBeNull()
  expect(claimRequest.csrfToken).toBe('csrf-runtime')
  expect(syncedRequest.body).toEqual({
    endpoint: 'https://push.example.test/browser',
    expirationTime: null,
    keys: {
      p256dh: 'AQIDBA',
      auth: 'BQYHCA',
    },
    channels: ['app_release', 'orders_foreman_actions'],
  })
})

test('silently refreshes an existing granted push subscription on authenticated reload without native prompt', async ({ page }) => {
  const subscriptionRequests: Array<{
    method: string
    url: string
    authorization: string | null
    csrfToken: string | null
    body: unknown
  }> = []

  await page.route('**/api/auth/me', async (route) => {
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
  await page.route('**/api/notifications/web-push/public-key', async (route) => {
    await route.fulfill(jsonResponse({ publicKey: 'AQIDBA' }))
  })
  await page.route('**/api/notifications/web-push/subscriptions/**', async (route) => {
    const request = route.request()
    subscriptionRequests.push({
      method: request.method(),
      url: request.url(),
      authorization: request.headers().authorization ?? null,
      csrfToken: request.headers()['x-csrf-token'] ?? null,
      body: request.postData() ? request.postDataJSON() : null,
    })

    await route.fulfill({
      status: 204,
      contentType: 'application/json',
      body: '',
    })
  })

  await page.addInitScript(() => {
    const globalState = {
      requestPermissionCalls: 0,
      getSubscriptionCalls: 0,
      subscribeCalls: 0,
    }

    Object.defineProperty(window, '__remodulPwaTest', {
      configurable: true,
      value: globalState,
    })
    Object.defineProperty(window, 'PushManager', {
      configurable: true,
      value: class PushManagerMock {},
    })
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: class NotificationMock {
        static permission = 'granted'

        static async requestPermission() {
          globalState.requestPermissionCalls += 1
          return 'granted'
        }
      },
    })
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        controller: {},
        ready: Promise.resolve({
          pushManager: {
            getSubscription: async () => {
              globalState.getSubscriptionCalls += 1
              return {
                endpoint: 'https://push.example.test/existing-browser',
                expirationTime: null,
                getKey: (name: 'p256dh' | 'auth') => {
                  if (name === 'p256dh') {
                    return Uint8Array.from([1, 2, 3, 4])
                  }

                  return Uint8Array.from([5, 6, 7, 8])
                },
              }
            },
            subscribe: async () => {
              globalState.subscribeCalls += 1
              return null
            },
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

  await signInAsAllowedPwaUser(page)

  await expect(page.getByTestId('pwa-push-permission-dialog')).toBeHidden()
  await expect.poll(() => subscriptionRequests.filter((request) => request.method === 'PUT').length).toBe(1)
  await expect.poll(() => subscriptionRequests.filter((request) => request.method === 'POST').length).toBe(1)

  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = window.indexedDB.open('remodul-pwa')
      request.onerror = () => reject(request.error ?? new Error('Unable to open IndexedDB'))
      request.onsuccess = () => {
        const database = request.result
        const transaction = database.transaction('appState', 'readwrite')
        transaction.objectStore('appState').delete('remodul.pwa.push.last-sync-at')
        transaction.oncomplete = () => {
          database.close()
          resolve()
        }
        transaction.onerror = () => {
          database.close()
          reject(transaction.error ?? new Error('Unable to clear last sync'))
        }
      }
    })
  })

  await page.reload()

  await expect.poll(() => subscriptionRequests.filter((request) => request.method === 'PUT').length).toBe(2)
  await expect.poll(() => subscriptionRequests.filter((request) => request.method === 'POST').length).toBe(2)

  const state = await page.evaluate(() => (window as typeof window & {
    __remodulPwaTest: {
      requestPermissionCalls: number
      getSubscriptionCalls: number
      subscribeCalls: number
    }
  }).__remodulPwaTest)

  expect(state.requestPermissionCalls).toBe(0)
  expect(state.getSubscriptionCalls).toBeGreaterThanOrEqual(1)
  expect(state.subscribeCalls).toBe(0)
  expect(subscriptionRequests.every((request) => request.authorization === null)).toBe(true)
  expect(subscriptionRequests.every((request) => !['POST', 'PUT'].includes(request.method) || request.csrfToken === 'csrf-runtime')).toBe(true)
})

test('shows a deterministic error when the public key endpoint fails after explicit opt-in', async ({ page }) => {
  let subscriptionSyncRequests = 0
  let publicKeyRequests = 0

  await page.route('**/api/notifications/web-push/public-key', async (route) => {
    publicKeyRequests += 1
    await route.fulfill(publicKeyRequests === 1
      ? jsonResponse({ publicKey: 'AQIDBA' })
      : jsonResponse({ code: 'PUSH_NOT_CONFIGURED' }, 503))
  })

  await page.route('**/api/notifications/web-push/subscriptions/*', async (route) => {
    subscriptionSyncRequests += 1
    await route.fulfill({
      status: 204,
      contentType: 'application/json',
      body: '',
    })
  })

  await page.addInitScript(() => {
    const globalState = {
      requestPermissionCalls: 0,
      subscribeCalls: 0,
    }
    const serviceWorkerListeners = {
      controllerchange: new Set<() => void>(),
      updatefound: new Set<() => void>(),
    }
    const registration = {
      waiting: null,
      installing: null,
      update: async () => undefined,
      addEventListener(type: 'updatefound', listener: () => void) {
        serviceWorkerListeners[type].add(listener)
      },
      removeEventListener(type: 'updatefound', listener: () => void) {
        serviceWorkerListeners[type].delete(listener)
      },
    }

    Object.defineProperty(window, '__remodulPwaTest', {
      configurable: true,
      value: globalState,
    })

    Object.defineProperty(window, 'PushManager', {
      configurable: true,
      value: class PushManagerMock {},
    })

    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: class NotificationMock {
        static permission = 'default'

        static async requestPermission() {
          globalState.requestPermissionCalls += 1
          return 'granted'
        }
      },
    })

    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        controller: {},
        ready: Promise.resolve({
          pushManager: {
            getSubscription: async () => null,
            subscribe: async () => {
              globalState.subscribeCalls += 1
              return {
                endpoint: 'https://push.example.test/browser',
                expirationTime: null,
                getKey: () => Uint8Array.from([1, 2, 3, 4]),
              }
            },
          },
        }),
        register: async () => registration,
        addEventListener(type: 'controllerchange', listener: () => void) {
          serviceWorkerListeners[type].add(listener)
        },
        removeEventListener(type: 'controllerchange', listener: () => void) {
          serviceWorkerListeners[type].delete(listener)
        },
        getRegistrations: async () => [registration],
      },
    })
  })

  await signInAsAllowedPwaUser(page)

  await expectDialogCentered(page, 'pwa-push-permission-dialog')
  await page.getByTestId('pwa-push-enable').click()

  await expect(page.getByTestId('pwa-push-permission-dialog')).toBeVisible()
  await expect(page.getByText('Nie udało się włączyć powiadomień. Spróbuj ponownie za chwilę.')).toBeVisible()

  const state = await page.evaluate(() => (window as typeof window & {
    __remodulPwaTest: {
      requestPermissionCalls: number
      subscribeCalls: number
    }
  }).__remodulPwaTest)

  expect(state.requestPermissionCalls).toBe(1)
  expect(state.subscribeCalls).toBe(0)
  expect(subscriptionSyncRequests).toBe(0)
})

test('shows a deterministic error when the subscription sync fails after explicit opt-in', async ({ page }) => {
  await page.route('**/api/notifications/web-push/public-key', async (route) => {
    await route.fulfill(jsonResponse({ publicKey: 'AQIDBA' }))
  })

  await page.route('**/api/notifications/web-push/subscriptions/*', async (route) => {
    await route.fulfill(jsonResponse({ code: 'SYNC_FAILED' }, 500))
  })

  await page.addInitScript(() => {
    const globalState = {
      requestPermissionCalls: 0,
      subscribeCalls: 0,
    }
    const serviceWorkerListeners = {
      controllerchange: new Set<() => void>(),
      updatefound: new Set<() => void>(),
    }
    const registration = {
      waiting: null,
      installing: null,
      update: async () => undefined,
      addEventListener(type: 'updatefound', listener: () => void) {
        serviceWorkerListeners[type].add(listener)
      },
      removeEventListener(type: 'updatefound', listener: () => void) {
        serviceWorkerListeners[type].delete(listener)
      },
    }

    Object.defineProperty(window, '__remodulPwaTest', {
      configurable: true,
      value: globalState,
    })

    Object.defineProperty(window, 'PushManager', {
      configurable: true,
      value: class PushManagerMock {},
    })

    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: class NotificationMock {
        static permission = 'default'

        static async requestPermission() {
          globalState.requestPermissionCalls += 1
          return 'granted'
        }
      },
    })

    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        controller: {},
        ready: Promise.resolve({
          pushManager: {
            getSubscription: async () => null,
            subscribe: async () => {
              globalState.subscribeCalls += 1
              return {
                endpoint: 'https://push.example.test/browser',
                expirationTime: null,
                getKey: (name: 'p256dh' | 'auth') => {
                  if (name === 'p256dh') {
                    return Uint8Array.from([1, 2, 3, 4])
                  }

                  return Uint8Array.from([5, 6, 7, 8])
                },
              }
            },
          },
        }),
        register: async () => registration,
        addEventListener(type: 'controllerchange', listener: () => void) {
          serviceWorkerListeners[type].add(listener)
        },
        removeEventListener(type: 'controllerchange', listener: () => void) {
          serviceWorkerListeners[type].delete(listener)
        },
        getRegistrations: async () => [registration],
      },
    })
  })

  await signInAsAllowedPwaUser(page)

  await expectDialogCentered(page, 'pwa-push-permission-dialog')
  await page.getByTestId('pwa-push-enable').click()

  await expect(page.getByTestId('pwa-push-permission-dialog')).toBeVisible()
  await expect(page.getByText('Nie udało się włączyć powiadomień. Spróbuj ponownie za chwilę.')).toBeVisible()

  const state = await page.evaluate(() => (window as typeof window & {
    __remodulPwaTest: {
      requestPermissionCalls: number
      subscribeCalls: number
    }
  }).__remodulPwaTest)

  expect(state.requestPermissionCalls).toBe(1)
  expect(state.subscribeCalls).toBe(1)
})

test('shows the update banner when a new waiting worker is detected and applies skip waiting from options', async ({ page }) => {
  await page.addInitScript(() => {
    const stateKey = '__remodulPwaTestState'
    const listeners = {
      controllerchange: new Set<() => void>(),
      updatefound: new Set<() => void>(),
      statechange: new Set<() => void>(),
    }

    const readState = () => {
      const serialized = window.sessionStorage.getItem(stateKey)
      if (!serialized) {
        return {
          skipWaitingMessages: [] as unknown[],
          reloadCalls: 0,
        }
      }

      return JSON.parse(serialized) as {
        skipWaitingMessages: unknown[]
        reloadCalls: number
      }
    }

    const writeState = (state: { skipWaitingMessages: unknown[]; reloadCalls: number }) => {
      window.sessionStorage.setItem(stateKey, JSON.stringify(state))
      ;(window as typeof window & { __remodulPwaTest: typeof state }).__remodulPwaTest = state
    }

    const globalState = readState()
    writeState(globalState)

    window.addEventListener('beforeunload', () => {
      const currentState = readState()
      writeState({
        ...currentState,
        reloadCalls: currentState.reloadCalls + 1,
      })
    })

    const recordSkipWaitingMessage = (message: unknown) => {
      const currentState = readState()
      writeState({
        ...currentState,
        skipWaitingMessages: [...currentState.skipWaitingMessages, message],
      })
    }

    const waitingWorker = {
      state: 'installed',
      postMessage(message: unknown) {
        recordSkipWaitingMessage(message)
        for (const listener of listeners.controllerchange) {
          listener()
        }
      },
      addEventListener(type: 'statechange', listener: () => void) {
        listeners[type].add(listener)
      },
      removeEventListener(type: 'statechange', listener: () => void) {
        listeners[type].delete(listener)
      },
    }

    const registration = {
      waiting: waitingWorker,
      installing: null,
      update: async () => undefined,
      addEventListener(type: 'updatefound', listener: () => void) {
        listeners[type].add(listener)
      },
      removeEventListener(type: 'updatefound', listener: () => void) {
        listeners[type].delete(listener)
      },
    }

    Object.defineProperty(window, 'PushManager', {
      configurable: true,
      value: class PushManagerMock {},
    })

    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: class NotificationMock {
        static permission = 'granted'
      },
    })

    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        controller: {},
        ready: Promise.resolve({
          pushManager: {
            subscribe: async () => ({
              endpoint: 'https://push.example.test/browser',
              expirationTime: null,
              keys: { p256dh: 'browser-p256dh', auth: 'browser-auth' },
            }),
          },
        }),
        register: async () => registration,
        addEventListener(type: 'controllerchange', listener: () => void) {
          listeners[type].add(listener)
        },
        removeEventListener(type: 'controllerchange', listener: () => void) {
          listeners[type].delete(listener)
        },
        getRegistrations: async () => [registration],
      },
    })
  })

  await signInAsAllowedPwaUser(page)

  await expect(page.getByTestId('pwa-update-banner')).toBeVisible()
  await page.getByTestId('pwa-update-banner-open-options').click()
  await expect(page).toHaveURL(/\/options$/)
  await expect(page.getByTestId('pwa-options-update-panel')).toBeVisible()
  await expect(page.getByTestId('pwa-update-status')).toBeVisible()

  await page.getByTestId('pwa-options-update-apply').click()

  await expect.poll(async () => {
    try {
      return await page.evaluate(() => (window as typeof window & { __remodulPwaTest: { skipWaitingMessages: unknown[] } }).__remodulPwaTest.skipWaitingMessages)
    } catch {
      return null
    }
  }).toEqual([{ type: 'SKIP_WAITING' }])

  await expect.poll(async () => {
    try {
      return await page.evaluate(() => (window as typeof window & { __remodulPwaTest: { reloadCalls: number } }).__remodulPwaTest.reloadCalls >= 1)
    } catch {
      return false
    }
  }).toBe(true)
})

test('shows the waiting-worker update in options without creating a self-returning banner target', async ({ page }) => {
  await page.addInitScript(() => {
    const registration = {
      waiting: {
        state: 'installed',
        postMessage: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      },
      installing: null,
      update: async () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }

    Object.defineProperty(window, 'PushManager', {
      configurable: true,
      value: class PushManagerMock {},
    })

    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: class NotificationMock {
        static permission = 'granted'
      },
    })

    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        controller: {},
        ready: Promise.resolve({
          pushManager: {
            subscribe: async () => ({
              endpoint: 'https://push.example.test/browser',
              expirationTime: null,
              keys: { p256dh: 'browser-p256dh', auth: 'browser-auth' },
            }),
          },
        }),
        register: async () => registration,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        getRegistrations: async () => [registration],
      },
    })
  })

  await signInAsAllowedPwaUser(page)
  await expect(page.getByTestId('pwa-update-banner')).toBeVisible()

  await page.getByTestId('pwa-update-banner-open-options').click()

  await expect(page).toHaveURL(/\/options$/)
  await expect(page.getByTestId('pwa-update-banner')).toBeVisible()
  await expect(page.getByTestId('pwa-options-update-panel')).toBeVisible()
  await expect(page.getByTestId('pwa-options-update-actions')).toBeVisible()

  await page.getByTestId('pwa-update-banner-open-options').click()

  await expect(page).toHaveURL(/\/options$/)
})
