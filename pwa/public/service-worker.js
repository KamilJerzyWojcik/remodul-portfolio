const APP_SHELL_CACHE = 'remodul-pwa-shell'
const APP_SHELL_MANIFEST_URL = '/app-shell.json'
let showNotificationOverride = null
let lastCapturedNotification = null
let staticShellFetchOverride = null

self.addEventListener('install', (event) => {
  event.waitUntil(precacheAppShell())
})

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting()
    return
  }

  if (event.data?.type === 'REFRESH_APP_SHELL') {
    event.waitUntil(handleRefreshAppShellMessage(event))
    return
  }

  if (event.data?.type === 'TEST_SHOW_NOTIFICATION' && isServiceWorkerTestHookEnabled()) {
    event.waitUntil(handleTestShowNotificationMessage(event))
  }
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)

  if (request.method !== 'GET') {
    return
  }

  // Never intercept API or realtime hub traffic. SignalR long-poll/WebSocket requests must reach the
  // network directly; routing them through the cache-first shell handler (which matches with
  // ignoreSearch) serves a stale empty response and breaks realtime delivery in the PWA.
  if (
    url.origin !== self.location.origin
    || url.pathname.startsWith('/api/')
    || url.pathname.startsWith('/hubs/')
  ) {
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigationRequest(request))
    return
  }

  if (url.pathname === '/app-version.json') {
    event.respondWith(handleVersionManifestRequest(request))
    return
  }

  if (url.pathname === APP_SHELL_MANIFEST_URL) {
    event.respondWith(fetch(request))
    return
  }

  event.respondWith(handleStaticShellRequest(request))
})

self.addEventListener('push', (event) => {
  const payload = readPushPayload(event.data)
  event.waitUntil(showRuntimeNotification(payload))
})

self.addEventListener('notificationclick', (event) => {
  event.waitUntil(handleNotificationClickEvent(event))
})

if (isServiceWorkerTestHookEnabled()) {
  self.__remodulPwaTestHooks = {
    focusOrOpenNotificationTarget,
    installShowNotificationCapture() {
      lastCapturedNotification = null
      showNotificationOverride = async (title, options) => {
        lastCapturedNotification = { title, options }
      }
    },
    clearShowNotificationCapture() {
      showNotificationOverride = null
      lastCapturedNotification = null
    },
    getLastCapturedNotification() {
      return lastCapturedNotification
    },
    parsePushPayloadForTest(mode) {
      if (mode === 'missing') {
        return readPushPayload(null)
      }

      if (mode === 'malformed') {
        return readPushPayload({
          json() {
            throw new Error('Malformed push payload')
          },
        })
      }

      return readPushPayload({
        json() {
          return mode
        },
      })
    },
    async handleStaticShellRequestForTest(url, options = {}) {
      if (options.failFetch) {
        staticShellFetchOverride = async () => {
          throw new TypeError('Failed to fetch')
        }
      }

      try {
        const response = await handleStaticShellRequest(new Request(url))
        return {
          status: response.status,
          body: await response.text(),
        }
      } finally {
        staticShellFetchOverride = null
      }
    },
    showRuntimeNotification,
  }
}

async function fetchAppShellManifest() {
  const response = await fetch(APP_SHELL_MANIFEST_URL, { cache: 'no-store' })
  if (!response.ok) {
    throw new Error(`Unable to load ${APP_SHELL_MANIFEST_URL}: ${response.status}`)
  }

  return await response.json()
}

async function precacheAppShell() {
  const manifest = await fetchAppShellManifest()
  const urls = Array.from(new Set(manifest?.urls ?? []))
  if (urls.length === 0) {
    return
  }

  const cache = await caches.open(APP_SHELL_CACHE)
  await cache.addAll(urls)

  const cachedRequests = await cache.keys()
  await Promise.all(
    cachedRequests.map(async (request) => {
      const pathname = new URL(request.url).pathname
      if (!urls.includes(pathname)) {
        await cache.delete(request)
      }
    }),
  )
}

async function handleNavigationRequest(request) {
  try {
    return await fetch(request)
  } catch {
    const cache = await caches.open(APP_SHELL_CACHE)
    return (await cache.match('/index.html')) || (await cache.match('/'))
  }
}

async function handleStaticShellRequest(request) {
  const url = new URL(request.url)
  if (isViteDevSourcePath(url.pathname)) {
    try {
      const fetchStaticShell = staticShellFetchOverride ?? fetch
      return await fetchStaticShell(request)
    } catch {
      return new Response('Offline', {
        status: 504,
        statusText: 'Offline',
      })
    }
  }

  const cache = await caches.open(APP_SHELL_CACHE)
  const cached = await cache.match(request, { ignoreSearch: true })
  if (cached) {
    return cached
  }

  try {
    const fetchStaticShell = staticShellFetchOverride ?? fetch
    const response = await fetchStaticShell(request)
    if (response.ok) {
      cache.put(request, response.clone())
    }

    return response
  } catch {
    return new Response('Offline', {
      status: 504,
      statusText: 'Offline',
    })
  }
}

function isViteDevSourcePath(pathname) {
  return pathname.startsWith('/src/')
    || pathname.startsWith('/@vite')
    || pathname.startsWith('/@react-refresh')
    || pathname.startsWith('/node_modules/.vite/')
}

async function handleVersionManifestRequest(request) {
  const cache = await caches.open(APP_SHELL_CACHE)

  try {
    const response = await fetch(request, { cache: 'no-store' })
    if (response.ok) {
      cache.put(request, response.clone())
    }
    return response
  } catch {
    return (await cache.match(request, { ignoreSearch: true })) || (await cache.match('/app-version.json'))
  }
}

async function handleRefreshAppShellMessage(event) {
  const replyPort = event.ports?.[0]

  try {
    await precacheAppShell()
    replyPort?.postMessage({ ok: true })
  } catch {
    replyPort?.postMessage({ ok: false })
  }
}

function isServiceWorkerTestHookEnabled() {
  const host = self.location.hostname
  return host === '127.0.0.1'
    || host === 'localhost'
    || host === '::1'
    || host === '[::1]'
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function normalizeNotificationData(source) {
  const data = {
    url: source.url ?? '/login',
    releaseId: source.releaseId ?? null,
  }

  if (!isPlainObject(source.data)) {
    return data
  }

  const allowedDataKeys = ['kind', 'channel', 'eventKind', 'orderId', 'flow', 'objectId', 'submissionId', 'version']
  for (const key of allowedDataKeys) {
    const value = source.data[key]
    if (typeof value === 'string' || value === null) {
      data[key] = value
    }
  }

  return data
}

function readPushPayload(data) {
  if (!data?.json) {
    return {}
  }

  try {
    const payload = data.json()
    return isPlainObject(payload) ? payload : {}
  } catch {
    return {}
  }
}

function normalizeNotificationPayload(payload = {}) {
  const source = isPlainObject(payload) ? payload : {}
  const title = source.title ?? 'Remodul'
  const options = {
    body: source.body ?? '',
    tag: source.tag ?? (source.releaseId ? `release-${source.releaseId}` : 'remodul-release'),
    icon: source.icon ?? '/icons/icon-192.png',
    badge: source.badge ?? '/icons/icon-192.png',
    data: normalizeNotificationData(source),
  }

  return {
    title,
    options,
  }
}

async function showRuntimeNotification(payload) {
  const notification = normalizeNotificationPayload(payload)
  if (showNotificationOverride) {
    await showNotificationOverride(notification.title, notification.options)
  } else {
    await self.registration.showNotification(notification.title, notification.options)
  }
  return notification
}

async function focusOrOpenNotificationTarget(clientsApi, targetUrl) {
  const windows = await clientsApi.matchAll({ type: 'window', includeUncontrolled: true })
  const matchingClient = windows.find((client) => client.url.includes(targetUrl))
  if (matchingClient) {
    await matchingClient.focus()
    return {
      action: 'focus',
      targetUrl,
      matchedClientUrl: matchingClient.url,
    }
  }

  const loginClient = windows.find((client) => client.url.endsWith('/login'))
  if (loginClient?.navigate) {
    const navigatedClient = await loginClient.navigate(targetUrl)
    await (navigatedClient ?? loginClient).focus()
    return {
      action: 'navigate',
      targetUrl,
      matchedClientUrl: loginClient.url,
    }
  }

  await clientsApi.openWindow(targetUrl)
  return {
    action: 'open',
    targetUrl,
    matchedClientUrl: null,
  }
}

async function handleNotificationClickEvent(event) {
  event.notification.close()
  const targetUrl = event.notification.data?.url ?? '/login'
  return await focusOrOpenNotificationTarget(self.clients, targetUrl)
}

async function handleTestShowNotificationMessage(event) {
  const replyPort = event.ports?.[0]

  try {
    const notification = await showRuntimeNotification(event.data?.payload ?? {})
    replyPort?.postMessage({
      ok: true,
      notification,
    })
  } catch (error) {
    replyPort?.postMessage({
      ok: false,
      error: error instanceof Error ? error.message : 'UNKNOWN_NOTIFICATION_ERROR',
    })
  }
}
