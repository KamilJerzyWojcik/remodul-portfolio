import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import vm from 'node:vm'
import { describe, expect, test, vi } from 'vitest'

type FetchHandler = (event: { request: { url: string; method: string; mode: string }; respondWith: (value: unknown) => void }) => void

function loadFetchHandler(): FetchHandler {
  const serviceWorkerSource = readFileSync(resolve(process.cwd(), 'public/service-worker.js'), 'utf8')
  const listeners: Record<string, FetchHandler> = {}
  const cacheStub = {
    match: () => Promise.resolve(undefined),
    put: () => Promise.resolve(),
    keys: () => Promise.resolve([]),
    addAll: () => Promise.resolve(),
    delete: () => Promise.resolve(),
  }
  const self = {
    addEventListener: (type: string, handler: FetchHandler) => {
      listeners[type] = handler
    },
    location: new URL('http://localhost/'),
    registration: { showNotification: vi.fn() },
    clients: { claim: vi.fn() },
    skipWaiting: vi.fn(),
  }
  const context = {
    self,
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
    caches: { open: () => Promise.resolve(cacheStub) },
    fetch: vi.fn(() => Promise.resolve(new Response('ok', { status: 200 }))),
  }

  vm.runInNewContext(serviceWorkerSource, context)
  return listeners.fetch
}

function fakeFetchEvent(url: string, init: { method?: string; mode?: string } = {}) {
  const respondWith = vi.fn()
  return {
    event: {
      request: { url, method: init.method ?? 'GET', mode: init.mode ?? 'cors' },
      respondWith,
    },
    respondWith,
  }
}

describe('PWA service worker fetch routing', () => {
  test('does not intercept SignalR hub long-poll requests (lets them reach the network)', () => {
    const fetchHandler = loadFetchHandler()
    const { event, respondWith } = fakeFetchEvent('http://localhost/hubs/orders-v2?id=abc&_=1780000000000')

    fetchHandler(event)

    // The hub long-poll must pass through to the network. If the worker handles it
    // (cache-first with ignoreSearch), it serves a stale empty 200 and SignalR delivery breaks.
    expect(respondWith).not.toHaveBeenCalled()
  })

  test('does not intercept API requests', () => {
    const fetchHandler = loadFetchHandler()
    const { event, respondWith } = fakeFetchEvent('http://localhost/api/orders-v2/orders/abc')

    fetchHandler(event)

    expect(respondWith).not.toHaveBeenCalled()
  })

  test('still serves static shell assets from the worker', () => {
    const fetchHandler = loadFetchHandler()
    const { event, respondWith } = fakeFetchEvent('http://localhost/assets/index-abc.js')

    fetchHandler(event)

    expect(respondWith).toHaveBeenCalledTimes(1)
  })
})
