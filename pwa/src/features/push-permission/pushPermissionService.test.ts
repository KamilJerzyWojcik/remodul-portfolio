import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  checkWebPushAvailability,
  getOrCreateInstallationId,
  getPushChannelsForOrdersRole,
  requestPushPermissionAndSubscribe,
  syncExistingPushSubscriptionSilently,
} from './pushPermissionService'
import { PWA_STORAGE_KEYS, removePwaStateValue } from '../../shared/pwaStorage'

type FetchCall = {
  url: string
  init: RequestInit | undefined
}

function createSubscription(endpoint = 'https://push.example.test/browser'): PushSubscription {
  return {
    endpoint,
    expirationTime: null,
    getKey: (name: 'p256dh' | 'auth') => {
      if (name === 'p256dh') {
        return Uint8Array.from([1, 2, 3, 4])
      }

      return Uint8Array.from([5, 6, 7, 8])
    },
  } as unknown as PushSubscription
}

function createFetchRecorder(options: {
  publicKeyStatus?: number
  publicKeyBody?: unknown
  rejectPublicKey?: boolean
  subscriptionStatus?: number
  claimStatus?: number
} = {}) {
  const calls: FetchCall[] = []
  const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: url.toString(), init })

    if (url.toString().endsWith('/api/notifications/web-push/public-key')) {
      if (options.rejectPublicKey) {
        throw new Error('network down')
      }

      return new Response(JSON.stringify(options.publicKeyBody ?? { publicKey: 'AQIDBA' }), {
        status: options.publicKeyStatus ?? 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    if (init?.method === 'PUT' && url.toString().includes('/api/notifications/web-push/subscriptions/')) {
      return new Response(null, { status: options.subscriptionStatus ?? 204 })
    }

    if (init?.method === 'POST' && url.toString().includes('/api/notifications/web-push/subscriptions/')) {
      return new Response(null, { status: options.claimStatus ?? 204 })
    }

    return new Response(null, { status: 204 })
  }) as unknown as typeof fetch

  return { calls, fetchImpl }
}

function installWebPushMocks(options: {
  permission?: NotificationPermission
  requestPermission?: () => Promise<NotificationPermission>
  existingSubscription?: PushSubscription | null
} = {}) {
  const requestPermissionMock = vi.fn(options.requestPermission ?? (async () => 'granted' as NotificationPermission))
  const getSubscriptionMock = vi.fn(async () => options.existingSubscription ?? null)
  const subscribeMock = vi.fn(async () => createSubscription())

  Object.defineProperty(window, 'PushManager', {
    configurable: true,
    value: class PushManagerMock {},
  })
  Object.defineProperty(window, 'Notification', {
    configurable: true,
    value: class NotificationMock {
      static permission = options.permission ?? 'default'
      static requestPermission = requestPermissionMock
    },
  })
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      ready: Promise.resolve({
        pushManager: {
          getSubscription: getSubscriptionMock,
          subscribe: subscribeMock,
        },
      }),
    },
  })

  return { requestPermissionMock, getSubscriptionMock, subscribeMock }
}

beforeEach(async () => {
  window.localStorage.clear()
  window.sessionStorage.clear()
  await removePwaStateValue(PWA_STORAGE_KEYS.installationId)
  await removePwaStateValue(PWA_STORAGE_KEYS.pushLastSyncedAt)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('pushPermissionService', () => {
  test('maps orders roles to Web Push channels', () => {
    expect(getPushChannelsForOrdersRole('Partner')).toEqual(['app_release', 'orders_partner_actions'])
    expect(getPushChannelsForOrdersRole('Magazynier')).toEqual(['app_release', 'orders_warehouseman_actions'])
    expect(getPushChannelsForOrdersRole('Pracownik')).toEqual(['app_release', 'orders_foreman_actions'])
    expect(getPushChannelsForOrdersRole('Koordynator')).toEqual(['app_release', 'orders_coordinator_alerts'])
    expect(getPushChannelsForOrdersRole(null)).toEqual(['app_release'])
    expect(getPushChannelsForOrdersRole('Specjalista')).toEqual(['app_release'])
  })

  test('maps Web Push availability from the public key endpoint', async () => {
    await expect(checkWebPushAvailability({
      fetchImpl: createFetchRecorder().fetchImpl,
    })).resolves.toEqual({ kind: 'available' })

    await expect(checkWebPushAvailability({
      fetchImpl: createFetchRecorder({
        publicKeyStatus: 503,
        publicKeyBody: { code: 'PUSH_NOT_CONFIGURED' },
      }).fetchImpl,
    })).resolves.toEqual({ kind: 'not-configured' })

    await expect(checkWebPushAvailability({
      fetchImpl: createFetchRecorder({ rejectPublicKey: true }).fetchImpl,
    })).resolves.toEqual({ kind: 'unavailable' })
  })

  test('maps a timed out Web Push availability check as unavailable', async () => {
    vi.useFakeTimers()
    const fetchImpl = vi.fn((_url: string | URL | Request, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        reject(new DOMException('Aborted', 'AbortError'))
      })
    })) as unknown as typeof fetch

    const availability = checkWebPushAvailability({
      fetchImpl,
      timeoutMs: 10,
    })

    await vi.advanceTimersByTimeAsync(10)

    await expect(availability).resolves.toEqual({ kind: 'unavailable' })
  })

  test('explicit opt-in registers and claims the current subscription', async () => {
    const { requestPermissionMock, subscribeMock } = installWebPushMocks()
    const { calls, fetchImpl } = createFetchRecorder()
    vi.stubGlobal('fetch', fetchImpl)

    const permission = await requestPushPermissionAndSubscribe({
      fetchImpl,
      channels: ['app_release', 'orders_coordinator_alerts'],
    })

    expect(permission).toBe('granted')
    expect(requestPermissionMock).toHaveBeenCalledTimes(1)
    expect(subscribeMock).toHaveBeenCalledTimes(1)

    const installationId = await getOrCreateInstallationId()
    const putCall = calls.find((call) => call.init?.method === 'PUT')
    const claimCall = calls.find((call) => call.init?.method === 'POST')

    expect(putCall?.url).toBe(`/api/notifications/web-push/subscriptions/${installationId}`)
    expect(putCall?.init?.credentials).toBe('include')
    expect(new Headers(putCall?.init?.headers).get('Authorization')).toBeNull()
    expect(JSON.parse(putCall?.init?.body as string)).toEqual({
      endpoint: 'https://push.example.test/browser',
      expirationTime: null,
      keys: {
        p256dh: 'AQIDBA',
        auth: 'BQYHCA',
      },
      channels: ['app_release', 'orders_coordinator_alerts'],
    })
    expect(claimCall?.url).toBe(`/api/notifications/web-push/subscriptions/${installationId}/claim`)
    expect(claimCall?.init?.credentials).toBe('include')
    expect(new Headers(claimCall?.init?.headers).get('Authorization')).toBeNull()
  })

  test.each([401, 400])('subscription sync stops on rejected PUT status %s', async (subscriptionStatus) => {
    installWebPushMocks({
      permission: 'granted',
      existingSubscription: createSubscription('https://push.example.test/rejected'),
    })
    const { calls, fetchImpl } = createFetchRecorder({ subscriptionStatus })
    vi.stubGlobal('fetch', fetchImpl)

    await expect(syncExistingPushSubscriptionSilently({
      fetchImpl,
      nowUtcMs: () => 1_000,
      force: true,
    })).rejects.toThrow('PUSH_SUBSCRIPTION_SYNC_FAILED')

    expect(calls.filter((call) => call.init?.method === 'PUT')).toHaveLength(1)
    expect(calls.filter((call) => call.init?.method === 'POST')).toHaveLength(0)
  })

  test('creates a new IndexedDB installation id instead of migrating a legacy localStorage value', async () => {
    window.localStorage.setItem(PWA_STORAGE_KEYS.installationId, 'legacy-installation-id')

    const installationId = await getOrCreateInstallationId()

    expect(installationId).not.toBe('legacy-installation-id')
    expect(installationId).not.toBe('')
    expect(window.localStorage.getItem(PWA_STORAGE_KEYS.installationId)).toBe('legacy-installation-id')
  })

  test('silent sync uses existing browser subscription without native permission prompt', async () => {
    const existingSubscription = createSubscription('https://push.example.test/existing')
    const { requestPermissionMock, getSubscriptionMock, subscribeMock } = installWebPushMocks({
      permission: 'granted',
      existingSubscription,
    })
    const { calls, fetchImpl } = createFetchRecorder()
    vi.stubGlobal('fetch', fetchImpl)

    await syncExistingPushSubscriptionSilently({
      fetchImpl,
      nowUtcMs: () => 1_000,
      force: true,
      channels: ['app_release', 'orders_coordinator_alerts'],
    })

    expect(requestPermissionMock).not.toHaveBeenCalled()
    expect(getSubscriptionMock).toHaveBeenCalledTimes(1)
    expect(subscribeMock).not.toHaveBeenCalled()
    expect(calls.filter((call) => call.init?.method === 'PUT')).toHaveLength(1)
    expect(calls.filter((call) => call.init?.method === 'POST')).toHaveLength(1)
    expect(JSON.parse(calls.find((call) => call.init?.method === 'PUT')?.init?.body as string).channels).toEqual([
      'app_release',
      'orders_coordinator_alerts',
    ])
  })

  test('silent sync does not create a browser subscription without explicit opt-in', async () => {
    const { requestPermissionMock, getSubscriptionMock, subscribeMock } = installWebPushMocks({
      permission: 'granted',
      existingSubscription: null,
    })
    const { calls, fetchImpl } = createFetchRecorder()
    vi.stubGlobal('fetch', fetchImpl)

    const result = await syncExistingPushSubscriptionSilently({
      fetchImpl,
      nowUtcMs: () => 2_000,
      force: true,
    })

    expect(result).toEqual({ synced: false, reason: 'not-subscribed' })
    expect(requestPermissionMock).not.toHaveBeenCalled()
    expect(getSubscriptionMock).toHaveBeenCalledTimes(1)
    expect(subscribeMock).not.toHaveBeenCalled()
    expect(calls).toEqual([])
  })

  test('silent sync is skipped when permission is not granted', async () => {
    const { requestPermissionMock, getSubscriptionMock, subscribeMock } = installWebPushMocks({
      permission: 'default',
      existingSubscription: null,
    })
    const { calls, fetchImpl } = createFetchRecorder()
    vi.stubGlobal('fetch', fetchImpl)

    await syncExistingPushSubscriptionSilently({
      fetchImpl,
      nowUtcMs: () => 3_000,
      force: true,
    })

    expect(requestPermissionMock).not.toHaveBeenCalled()
    expect(getSubscriptionMock).not.toHaveBeenCalled()
    expect(subscribeMock).not.toHaveBeenCalled()
    expect(calls).toEqual([])
  })

  test('silent sync throttles after a successful sync and runs immediately when no timestamp exists', async () => {
    installWebPushMocks({
      permission: 'granted',
      existingSubscription: createSubscription('https://push.example.test/throttled'),
    })
    const { calls, fetchImpl } = createFetchRecorder()
    vi.stubGlobal('fetch', fetchImpl)

    await syncExistingPushSubscriptionSilently({
      fetchImpl,
      nowUtcMs: () => 10_000,
    })
    await syncExistingPushSubscriptionSilently({
      fetchImpl,
      nowUtcMs: () => 10_000 + 60 * 60 * 1_000,
    })

    expect(calls.filter((call) => call.init?.method === 'PUT')).toHaveLength(1)
    expect(calls.filter((call) => call.init?.method === 'POST')).toHaveLength(1)
  })
})
