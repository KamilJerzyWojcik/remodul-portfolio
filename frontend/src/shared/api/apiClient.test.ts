import { AUTH_INVALIDATED_EVENT } from '../auth/authInvalidation'
import {
  apiFetch,
  apiRequest,
  ApiError,
  BROWSER_SURFACE_HEADER_NAME,
  BROWSER_SURFACE_HEADER_VALUE,
  clearCsrfTokenCache,
} from './apiClient'

describe('apiRequest', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.clearAllMocks()
    clearCsrfTokenCache()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  test.each(['TOKEN_EXPIRED', 'AUTH_INVALID', 'ORDERS_ACTOR_PROFILE_INVALID'])(
    'dispatches auth invalidation event for authenticated 401 %s response',
    async (code) => {
      const invalidated = vi.fn()
      window.addEventListener(AUTH_INVALIDATED_EVENT, invalidated)
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ code, message: 'Session expired' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      ) as typeof fetch

      await expect(apiRequest('/api/client/partnerships', { method: 'GET' })).rejects.toBeInstanceOf(ApiError)
      expect(invalidated).toHaveBeenCalledTimes(1)

      window.removeEventListener(AUTH_INVALIDATED_EVENT, invalidated)
    },
  )

  test('does not dispatch auth invalidation event for authenticated 403 NOT_AUTHORIZED response', async () => {
    const invalidated = vi.fn()
    window.addEventListener(AUTH_INVALIDATED_EVENT, invalidated)
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code: 'NOT_AUTHORIZED', message: 'Forbidden' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as typeof fetch

    await expect(apiRequest('/api/client/partnerships', { method: 'GET' })).rejects.toBeInstanceOf(ApiError)
    expect(invalidated).not.toHaveBeenCalled()

    window.removeEventListener(AUTH_INVALIDATED_EVENT, invalidated)
  })

  test('does not dispatch auth invalidation event for anonymous 401 response', async () => {
    const invalidated = vi.fn()
    window.addEventListener(AUTH_INVALIDATED_EVENT, invalidated)
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code: 'INVALID_CREDENTIALS', message: 'Wrong password' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as typeof fetch

    await expect(
      apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ login: 'foo', password: 'bar' }),
      }),
    ).rejects.toBeInstanceOf(ApiError)
    expect(invalidated).not.toHaveBeenCalled()

    window.removeEventListener(AUTH_INVALIDATED_EVENT, invalidated)
  })

  test.each(['TOKEN_EXPIRED', 'AUTH_INVALID', 'ORDERS_ACTOR_PROFILE_INVALID'])(
    'apiFetch dispatches auth invalidation event for authenticated 401 %s response',
    async (code) => {
      const invalidated = vi.fn()
      window.addEventListener(AUTH_INVALIDATED_EVENT, invalidated)
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ code, message: 'Session expired' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      ) as typeof fetch

      const response = await apiFetch('/api/orders-v2/orders/order-1/work-documentation/generated-pdf/download', {
        method: 'GET',      })

      expect(response.status).toBe(401)
      expect(invalidated).toHaveBeenCalledTimes(1)

      window.removeEventListener(AUTH_INVALIDATED_EVENT, invalidated)
    },
  )

  test('apiFetch does not dispatch auth invalidation event for authenticated 403 NOT_AUTHORIZED response', async () => {
    const invalidated = vi.fn()
    window.addEventListener(AUTH_INVALIDATED_EVENT, invalidated)
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code: 'NOT_AUTHORIZED', message: 'Forbidden' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as typeof fetch

    const response = await apiFetch('/api/orders-v2/orders/order-1/work-documentation/generated-pdf/download', {
      method: 'GET',    })

    expect(response.status).toBe(403)
    expect(invalidated).not.toHaveBeenCalled()

    window.removeEventListener(AUTH_INVALIDATED_EVENT, invalidated)
  })

  test('apiRequest disables browser cache for authenticated GET requests', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as typeof fetch

    await apiRequest('/api/orders-v2/orders/order-1/foreman-workflow', {
      method: 'GET',    })

    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/orders-v2/orders/order-1/foreman-workflow'),
      expect.objectContaining({
        method: 'GET',
        cache: 'no-store',
      }),
    )
  })

  test('adds CSRF and cookie credentials to mutating requests without Authorization', async () => {
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ csrfToken: 'csrf-123' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ) as typeof fetch

    await apiRequest('/api/orders-v2/orders/order-1/start-execution', {
      method: 'POST',
      body: JSON.stringify({}),
    })

    expect(globalThis.fetch).toHaveBeenNthCalledWith(
      1,
      '/api/auth/csrf',
      expect.objectContaining({
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      }),
    )

    const [, requestInit] = vi.mocked(globalThis.fetch).mock.calls[1]
    const [, csrfInit] = vi.mocked(globalThis.fetch).mock.calls[0]
    const csrfHeaders = csrfInit?.headers as Record<string, string>
    const headers = requestInit?.headers as Headers
    expect(requestInit).toEqual(expect.objectContaining({ credentials: 'include' }))
    expect(csrfHeaders[BROWSER_SURFACE_HEADER_NAME]).toBe(BROWSER_SURFACE_HEADER_VALUE)
    expect(headers.get(BROWSER_SURFACE_HEADER_NAME)).toBe(BROWSER_SURFACE_HEADER_VALUE)
    expect(headers.get('X-CSRF-Token')).toBe('csrf-123')
    expect(headers.get('Authorization')).toBeNull()
  })

  test('refreshes CSRF token and retries mutating request once after CSRF_INVALID', async () => {
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ csrfToken: 'csrf-stale' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: 'CSRF_INVALID' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ csrfToken: 'csrf-fresh' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ) as typeof fetch

    await expect(
      apiRequest('/api/orders-v2/orders/order-1/transitions/StartExecution', { method: 'POST' }),
    ).resolves.toEqual({ ok: true })

    expect(globalThis.fetch).toHaveBeenCalledTimes(4)
    const [, firstRequestInit] = vi.mocked(globalThis.fetch).mock.calls[1]
    const [, secondRequestInit] = vi.mocked(globalThis.fetch).mock.calls[3]

    expect((firstRequestInit?.headers as Headers).get('X-CSRF-Token')).toBe('csrf-stale')
    expect((secondRequestInit?.headers as Headers).get('X-CSRF-Token')).toBe('csrf-fresh')
  })

  test('does not request CSRF for login', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as typeof fetch

    await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ login: 'admin', password: 'pass' }),
    })

    expect(globalThis.fetch).toHaveBeenCalledTimes(1)
    const [, requestInit] = vi.mocked(globalThis.fetch).mock.calls[0]
    const headers = requestInit?.headers as Headers
    expect(requestInit).toEqual(expect.objectContaining({ credentials: 'include' }))
    expect(headers.get(BROWSER_SURFACE_HEADER_NAME)).toBe(BROWSER_SURFACE_HEADER_VALUE)
    expect(headers.get('X-CSRF-Token')).toBeNull()
    expect(headers.get('Authorization')).toBeNull()
  })
})
