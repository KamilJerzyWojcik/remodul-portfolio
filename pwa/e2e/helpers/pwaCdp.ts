import type { BrowserContext, CDPSession, Page } from '@playwright/test'

type ServiceWorker = ReturnType<BrowserContext['serviceWorkers']>[number]

type ServiceWorkerRegistrationSnapshot = {
  registrationId: string
  scopeURL: string
  isDeleted: boolean
}

type WorkerRegistrationUpdatedEvent = {
  registrations: ServiceWorkerRegistrationSnapshot[]
}

type RuntimeNotification = {
  title: string
  body: string
  tag: string
  data: unknown
}

export type ServiceWorkerCdpProof = {
  client: CDPSession
  origin: string
  registrationId: string
  scopeURL: string
  worker: ServiceWorker
}

export type PushPayload = {
  title: string
  body: string
  url: string
  tag: string
  data?: Record<string, unknown>
}

export type CapturedServiceWorkerNotification = {
  title: string
  options: {
    body: string
    tag: string
    data: unknown
  }
}

function isMatchingRegistration(registration: ServiceWorkerRegistrationSnapshot, scopeURL: string) {
  return !registration.isDeleted && registration.scopeURL === scopeURL
}

async function evaluateAfterServiceWorkerNavigation<T>(
  page: Page,
  action: () => Promise<T>,
): Promise<T> {
  try {
    return await action()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (!message.includes('Execution context was destroyed')) {
      throw error
    }

    await page.waitForLoadState('domcontentloaded')
    return await action()
  }
}

async function waitForNavigatorServiceWorkerReady(page: Page): Promise<string> {
  return await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) {
      throw new Error('Service workers are not available in this browser context.')
    }

    const registration = await navigator.serviceWorker.ready
    if (registration.active?.state === 'activated') {
      return registration.scope
    }

    await new Promise<void>((resolve) => {
      const activeWorker = registration.active ?? registration.installing ?? registration.waiting
      if (!activeWorker) {
        resolve()
        return
      }

      activeWorker.addEventListener('statechange', () => {
        if (activeWorker.state === 'activated') {
          resolve()
        }
      }, { once: true })
    })

    return registration.scope
  })
}

async function waitForPlaywrightServiceWorker(context: BrowserContext): Promise<ServiceWorker> {
  const existing = context.serviceWorkers().find((worker) => worker.url().endsWith('/service-worker.js'))
  if (existing) {
    return existing
  }

  return await context.waitForEvent('serviceworker')
}

async function findRegistrationId(
  client: CDPSession,
  scopeURL: string,
  registrations: ServiceWorkerRegistrationSnapshot[],
): Promise<string> {
  const existing = registrations.find((registration) => isMatchingRegistration(registration, scopeURL))
  if (existing) {
    return existing.registrationId
  }

  return await new Promise<string>((resolve, reject) => {
    const timeout = setTimeout(() => {
      client.off('ServiceWorker.workerRegistrationUpdated', handleRegistrationUpdated)
      reject(new Error(`Timed out waiting for ServiceWorker registration for scope ${scopeURL}.`))
    }, 10_000)

    const handleRegistrationUpdated = (event: WorkerRegistrationUpdatedEvent) => {
      registrations.push(...event.registrations)
      const match = event.registrations.find((registration) => isMatchingRegistration(registration, scopeURL))
      if (!match) {
        return
      }

      clearTimeout(timeout)
      client.off('ServiceWorker.workerRegistrationUpdated', handleRegistrationUpdated)
      resolve(match.registrationId)
    }

    client.on('ServiceWorker.workerRegistrationUpdated', handleRegistrationUpdated)
    void client.send('ServiceWorker.updateRegistration', { scopeURL }).catch(() => undefined)
  })
}

export async function prepareServiceWorkerCdpProof(
  context: BrowserContext,
  page: Page,
): Promise<ServiceWorkerCdpProof> {
  const registrations: ServiceWorkerRegistrationSnapshot[] = []
  const client = await context.newCDPSession(page)
  client.on('ServiceWorker.workerRegistrationUpdated', (event: WorkerRegistrationUpdatedEvent) => {
    registrations.push(...event.registrations)
  })

  await client.send('ServiceWorker.enable')
  await page.goto('/')

  const origin = new URL(page.url()).origin
  await context.grantPermissions(['notifications'], { origin })

  const scopeURL = await waitForNavigatorServiceWorkerReady(page)
  const worker = await waitForPlaywrightServiceWorker(context)
  const registrationId = await findRegistrationId(client, scopeURL, registrations)
  await clearServiceWorkerNotifications(page)

  return {
    client,
    origin,
    registrationId,
    scopeURL,
    worker,
  }
}

export async function deliverServiceWorkerPush(
  proof: ServiceWorkerCdpProof,
  payload: PushPayload,
): Promise<void> {
  await proof.client.send('ServiceWorker.deliverPushMessage', {
    origin: proof.origin,
    registrationId: proof.registrationId,
    data: JSON.stringify(payload),
  })
}

export async function dispatchServiceWorkerSync(
  proof: ServiceWorkerCdpProof,
  tag: string,
  lastChance = false,
): Promise<void> {
  await proof.client.send('ServiceWorker.dispatchSyncEvent', {
    origin: proof.origin,
    registrationId: proof.registrationId,
    tag,
    lastChance,
  })
}

export async function getServiceWorkerNotifications(page: Page): Promise<RuntimeNotification[]> {
  return await evaluateAfterServiceWorkerNavigation(page, async () => await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready
    const notifications = await registration.getNotifications()

    return notifications.map((notification) => ({
      title: notification.title,
      body: notification.body,
      tag: notification.tag,
      data: notification.data,
    }))
  }))
}

export async function clearServiceWorkerNotifications(page: Page): Promise<void> {
  await evaluateAfterServiceWorkerNavigation(page, async () => await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) {
      return
    }

    const registration = await navigator.serviceWorker.ready
    const notifications = await registration.getNotifications()
    for (const notification of notifications) {
      notification.close()
    }
  }))
}

export async function installServiceWorkerNotificationCapture(worker: ServiceWorker): Promise<void> {
  await worker.evaluate(() => {
    const globalScope = self as unknown as {
      __remodulPwaTestHooks?: {
        installShowNotificationCapture: () => void
      }
    }

    if (!globalScope.__remodulPwaTestHooks) {
      throw new Error('Remodul PWA service worker test hooks are not available.')
    }

    globalScope.__remodulPwaTestHooks.installShowNotificationCapture()
  })
}

export async function getCapturedServiceWorkerNotification(
  worker: ServiceWorker,
): Promise<CapturedServiceWorkerNotification | null> {
  return await worker.evaluate(() => {
    const globalScope = self as unknown as {
      __remodulPwaTestHooks?: {
        getLastCapturedNotification: () => CapturedServiceWorkerNotification | null
      }
    }

    if (!globalScope.__remodulPwaTestHooks) {
      throw new Error('Remodul PWA service worker test hooks are not available.')
    }

    return globalScope.__remodulPwaTestHooks.getLastCapturedNotification()
  })
}

export async function getServiceWorkerTestHooks(worker: ServiceWorker) {
  return {
    focusOrOpenNotificationTarget: async (
      targetUrl: string,
      options?: { existingClientUrl?: string },
    ) => {
      return await worker.evaluate(async ({
        targetUrl: url,
        existingClientUrl,
      }: {
        targetUrl: string
        existingClientUrl?: string
      }) => {
        const globalScope = self as unknown as {
          __remodulPwaTestHooks?: {
            focusOrOpenNotificationTarget: (
              clientsApi: {
                matchAll: (options: { type: string; includeUncontrolled: boolean }) => Promise<Array<{
                  url: string
                  focus: () => Promise<void>
                  navigate?: (url: string) => Promise<{ focus: () => Promise<void> } | null>
                }>>
                openWindow: (url: string) => Promise<void>
              },
              targetUrl: string,
            ) => Promise<{
              action: 'focus' | 'navigate' | 'open'
              targetUrl: string
              matchedClientUrl: string | null
            }>
          }
        }

        if (!globalScope.__remodulPwaTestHooks) {
          throw new Error('Remodul PWA service worker test hooks are not available.')
        }

        const fakeClients = {
          matchAll: async () => existingClientUrl
            ? [{
                url: existingClientUrl,
                focus: async () => undefined,
                navigate: async () => ({ focus: async () => undefined }),
              }]
            : [],
          openWindow: async () => undefined,
        }

        return await globalScope.__remodulPwaTestHooks.focusOrOpenNotificationTarget(fakeClients, url)
      }, {
        targetUrl,
        existingClientUrl: options?.existingClientUrl,
      })
    },
  }
}
