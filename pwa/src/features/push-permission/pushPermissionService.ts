import { PWA_STORAGE_KEYS, readPwaStateValue, writePwaStateValue } from '../../shared/pwaStorage'
import { apiFetch } from '../../shared/api/apiClient'

type WebPushPublicKeyResponse = {
  publicKey: string
}

export type WebPushAvailability =
  | { kind: 'available' }
  | { kind: 'not-configured' }
  | { kind: 'unavailable' }

type PushSubscriptionPayload = {
  endpoint: string
  expirationTime: string | null
  keys: {
    p256dh: string
    auth: string
  }
  channels: string[]
}

type PushSubscriptionSyncOptions = {
  fetchImpl?: typeof fetch
  channels?: string[]
}

type SilentPushSubscriptionSyncOptions = PushSubscriptionSyncOptions & {
  nowUtcMs?: () => number
  force?: boolean
}

const silentSyncThrottleMs = 24 * 60 * 60 * 1000
const webPushPublicKeyPath = '/api/notifications/web-push/public-key'
const webPushAvailabilityTimeoutMs = 5_000
export const APP_RELEASE_PUSH_CHANNEL = 'app_release'
export const COORDINATOR_ORDER_ALERT_PUSH_CHANNEL = 'orders_coordinator_alerts'
export const PARTNER_ORDER_ACTION_PUSH_CHANNEL = 'orders_partner_actions'
export const WAREHOUSEMAN_ORDER_ACTION_PUSH_CHANNEL = 'orders_warehouseman_actions'
export const FOREMAN_ORDER_ACTION_PUSH_CHANNEL = 'orders_foreman_actions'

export function getPushChannelsForOrdersRole(ordersRole: string | null | undefined): string[] {
  if (ordersRole === 'Partner') {
    return [APP_RELEASE_PUSH_CHANNEL, PARTNER_ORDER_ACTION_PUSH_CHANNEL]
  }

  if (ordersRole === 'Magazynier') {
    return [APP_RELEASE_PUSH_CHANNEL, WAREHOUSEMAN_ORDER_ACTION_PUSH_CHANNEL]
  }

  if (ordersRole === 'Pracownik') {
    return [APP_RELEASE_PUSH_CHANNEL, FOREMAN_ORDER_ACTION_PUSH_CHANNEL]
  }

  if (ordersRole === 'Koordynator') {
    return [APP_RELEASE_PUSH_CHANNEL, COORDINATOR_ORDER_ALERT_PUSH_CHANNEL]
  }

  return [APP_RELEASE_PUSH_CHANNEL]
}

export function isWebPushSupported() {
  return typeof window !== 'undefined'
    && typeof navigator !== 'undefined'
    && 'serviceWorker' in navigator
    && 'PushManager' in window
    && 'Notification' in window
}

export function isIosDevice() {
  if (typeof navigator === 'undefined') {
    return false
  }

  return /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export function isStandalonePwa() {
  if (typeof window === 'undefined') {
    return false
  }

  return window.matchMedia?.('(display-mode: standalone)').matches === true
    || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

function encodeBase64Url(bytes: ArrayBuffer | null) {
  if (!bytes) {
    return ''
  }

  const binary = Array.from(new Uint8Array(bytes), (value) => String.fromCharCode(value)).join('')
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function decodeBase64Url(value: string) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
  const padding = '='.repeat((4 - (normalized.length % 4)) % 4)
  const binary = atob(`${normalized}${padding}`)
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

export async function getOrCreateInstallationId() {
  const existing = await readPwaStateValue<string>(PWA_STORAGE_KEYS.installationId)
  if (existing) {
    return existing
  }

  const nextId = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `install-${Date.now()}-${Math.random().toString(16).slice(2)}`

  await writePwaStateValue(PWA_STORAGE_KEYS.installationId, nextId)
  return nextId
}

async function fetchPublicKey(fetchImpl: typeof fetch = fetch) {
  const response = await fetchImpl(webPushPublicKeyPath, {
    headers: {
      Accept: 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error('PUSH_PUBLIC_KEY_UNAVAILABLE')
  }

  const payload = (await response.json()) as WebPushPublicKeyResponse
  return payload.publicKey
}

export async function checkWebPushAvailability(options: {
  fetchImpl?: typeof fetch
  timeoutMs?: number
} = {}): Promise<WebPushAvailability> {
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? webPushAvailabilityTimeoutMs
  const abortController = typeof AbortController === 'undefined' ? null : new AbortController()
  const timeoutId = abortController && timeoutMs > 0
    ? setTimeout(() => abortController.abort(), timeoutMs)
    : null

  try {
    const response = await fetchImpl(webPushPublicKeyPath, {
      headers: {
        Accept: 'application/json',
      },
      signal: abortController?.signal,
    })

    if (response.ok) {
      const payload = (await response.json()) as Partial<WebPushPublicKeyResponse>
      return typeof payload.publicKey === 'string' && payload.publicKey.trim() !== ''
        ? { kind: 'available' }
        : { kind: 'unavailable' }
    }

    return response.status === 503
      ? { kind: 'not-configured' }
      : { kind: 'unavailable' }
  } catch {
    return { kind: 'unavailable' }
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId)
    }
  }
}

function normalizePushChannels(channels: string[] | undefined): string[] {
  const normalized = (channels && channels.length > 0 ? channels : [APP_RELEASE_PUSH_CHANNEL])
    .map((channel) => channel.trim())
    .filter((channel) => channel.length > 0)

  const unique = Array.from(new Set(normalized))
  return unique.length > 0 ? unique : [APP_RELEASE_PUSH_CHANNEL]
}

function serializeSubscription(subscription: PushSubscription, channels: string[] | undefined): PushSubscriptionPayload {
  return {
    endpoint: subscription.endpoint,
    expirationTime: subscription.expirationTime ? new Date(subscription.expirationTime).toISOString() : null,
    keys: {
      p256dh: encodeBase64Url(subscription.getKey('p256dh')),
      auth: encodeBase64Url(subscription.getKey('auth')),
    },
    channels: normalizePushChannels(channels),
  }
}

async function syncSubscription(subscription: PushSubscription, options: PushSubscriptionSyncOptions): Promise<void> {
  const installationId = await getOrCreateInstallationId()
  const payload = serializeSubscription(subscription, options.channels)

  const response = await apiFetch(`/api/notifications/web-push/subscriptions/${installationId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    throw new Error('PUSH_SUBSCRIPTION_SYNC_FAILED')
  }

  const claimResponse = await apiFetch(`/api/notifications/web-push/subscriptions/${installationId}/claim`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
    },
    credentials: 'include',
  })

  if (!claimResponse.ok) {
    throw new Error('PUSH_SUBSCRIPTION_CLAIM_FAILED')
  }
}

async function subscribeToBrowserPush(
  registration: ServiceWorkerRegistration,
  fetchImpl: typeof fetch,
): Promise<PushSubscription> {
  const publicKey = await fetchPublicKey(fetchImpl)
  return await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: decodeBase64Url(publicKey),
  })
}

async function readLastSyncAtUtcMs() {
  const value = await readPwaStateValue<string | number>(PWA_STORAGE_KEYS.pushLastSyncedAt)
  if (!value) {
    return null
  }

  const parsed = typeof value === 'number' ? value : Number.parseInt(value, 10)
  return Number.isNaN(parsed) ? null : parsed
}

export async function requestPushPermissionAndSubscribe(
  options: PushSubscriptionSyncOptions,
): Promise<NotificationPermission> {
  if (!isWebPushSupported()) {
    return 'denied'
  }

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    return permission
  }

  const registration = await navigator.serviceWorker.ready
  const fetchImpl = options.fetchImpl ?? fetch
  const subscription = await registration.pushManager.getSubscription()
    ?? await subscribeToBrowserPush(registration, fetchImpl)

  await syncSubscription(subscription, options)
  await writePwaStateValue(PWA_STORAGE_KEYS.pushLastSyncedAt, String(Date.now()))

  return permission
}

export async function syncExistingPushSubscriptionSilently(
  options: SilentPushSubscriptionSyncOptions,
): Promise<{ synced: boolean; reason?: 'unsupported' | 'not-granted' | 'offline' | 'throttled' | 'not-subscribed' }> {
  if (!isWebPushSupported()) {
    return { synced: false, reason: 'unsupported' }
  }

  if (Notification.permission !== 'granted') {
    return { synced: false, reason: 'not-granted' }
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { synced: false, reason: 'offline' }
  }

  const nowUtcMs = options.nowUtcMs?.() ?? Date.now()
  const lastSyncedAtUtcMs = await readLastSyncAtUtcMs()
  if (!options.force && lastSyncedAtUtcMs !== null && nowUtcMs - lastSyncedAtUtcMs < silentSyncThrottleMs) {
    return { synced: false, reason: 'throttled' }
  }

  const registration = await navigator.serviceWorker.ready
  const existingSubscription = await registration.pushManager.getSubscription()
  if (!existingSubscription) {
    return { synced: false, reason: 'not-subscribed' }
  }

  await syncSubscription(existingSubscription, options)
  await writePwaStateValue(PWA_STORAGE_KEYS.pushLastSyncedAt, String(nowUtcMs))

  return { synced: true }
}
