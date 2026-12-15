import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import vm from 'node:vm'
import { describe, expect, test, vi } from 'vitest'

type ServiceWorkerTestHooks = {
  installShowNotificationCapture: () => void
  getLastCapturedNotification: () => null | {
    title: string
    options: {
      body: string
      tag: string
      data: {
        url: string
        releaseId: string | null
      }
    }
  }
  showRuntimeNotification: (payload: Record<string, unknown>) => Promise<{
    title: string
    options: {
      body: string
      tag: string
      data: {
        url: string
        releaseId: string | null
      }
    }
  }>
  handleStaticShellRequestForTest: (url: string, options?: { failFetch?: boolean }) => Promise<{
    status: number
    body: string
  }>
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

function loadServiceWorkerTestHooks(): ServiceWorkerTestHooks {
  const serviceWorkerSource = readFileSync(resolve(process.cwd(), 'public/service-worker.js'), 'utf8')
  const context = {
    self: {
      addEventListener: vi.fn(),
      location: new URL('http://localhost/'),
      registration: {
        showNotification: vi.fn(),
      },
    },
    Request,
    Response,
    URL,
    Error,
    TypeError,
    Promise,
    Date,
    Math,
    Map,
    Set,
    Array,
    console,
    setTimeout,
  }

  vm.runInNewContext(serviceWorkerSource, context)

  return (context.self as typeof context.self & {
    __remodulPwaTestHooks: ServiceWorkerTestHooks
  }).__remodulPwaTestHooks
}

describe('PWA notification service worker', () => {
  test('shows coordinator order alert payload without lock-screen order details', async () => {
    const hooks = loadServiceWorkerTestHooks()
    hooks.installShowNotificationCapture()

    const notification = await hooks.showRuntimeNotification({
      title: 'Nowe zlecenie',
      body: 'Otworz Remodul, aby zobaczyc szczegoly.',
      url: '/tasks/11111111-1111-1111-1111-111111111111?event=new-order',
      tag: 'order-alert-11111111111111111111111111111111-NewOrder',
      orderId: '11111111-1111-1111-1111-111111111111',
      eventKind: 'NewOrder',
    })

    expect(notification.title).toBe('Nowe zlecenie')
    expect(notification.options.body).toBe('Otworz Remodul, aby zobaczyc szczegoly.')
    expect(notification.options.data.url).toBe('/tasks/11111111-1111-1111-1111-111111111111?event=new-order')
    expect(hooks.getLastCapturedNotification()).toEqual(notification)
  })

  test('opens the coordinator task URL from a notification click target', async () => {
    const hooks = loadServiceWorkerTestHooks()
    const openWindow = vi.fn(async () => undefined)
    const result = await hooks.focusOrOpenNotificationTarget(
      {
        matchAll: vi.fn(async () => []),
        openWindow,
      },
      '/tasks/11111111-1111-1111-1111-111111111111?event=specialist-resigned',
    )

    expect(result).toEqual({
      action: 'open',
      targetUrl: '/tasks/11111111-1111-1111-1111-111111111111?event=specialist-resigned',
      matchedClientUrl: null,
    })
    expect(openWindow).toHaveBeenCalledWith('/tasks/11111111-1111-1111-1111-111111111111?event=specialist-resigned')
  })

  test('navigates an open login window to the coordinator task URL from notification click', async () => {
    const hooks = loadServiceWorkerTestHooks()
    const focusedAfterNavigate = { focus: vi.fn(async () => undefined) }
    const navigate = vi.fn(async () => focusedAfterNavigate)
    const openWindow = vi.fn(async () => undefined)

    const result = await hooks.focusOrOpenNotificationTarget(
      {
        matchAll: vi.fn(async () => [
          {
            url: 'http://localhost/login',
            focus: vi.fn(async () => undefined),
            navigate,
          },
        ]),
        openWindow,
      },
      '/tasks/11111111-1111-1111-1111-111111111111?event=new-order',
    )

    expect(result).toEqual({
      action: 'navigate',
      targetUrl: '/tasks/11111111-1111-1111-1111-111111111111?event=new-order',
      matchedClientUrl: 'http://localhost/login',
    })
    expect(navigate).toHaveBeenCalledWith('/tasks/11111111-1111-1111-1111-111111111111?event=new-order')
    expect(focusedAfterNavigate.focus).toHaveBeenCalled()
    expect(openWindow).not.toHaveBeenCalled()
  })

  test('does not serve stale Vite dev source modules from the app-shell cache', async () => {
    const hooks = loadServiceWorkerTestHooks()

    const response = await hooks.handleStaticShellRequestForTest('http://localhost/src/main.tsx', {
      failFetch: true,
    })

    expect(response.status).toBe(504)
    expect(response.body).toBe('Offline')
  })
})
