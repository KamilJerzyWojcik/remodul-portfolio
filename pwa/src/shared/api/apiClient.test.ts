import { afterEach, describe, expect, test, vi } from 'vitest'

function createJsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
    },
  })
}

describe('apiClient', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  test('uses same-origin api paths by default', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(createJsonResponse({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { apiRequest } = await import('./apiClient')

    await apiRequest('/api/auth/me')

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/me', expect.any(Object))
  })

  test('keeps same-origin api paths and ignores legacy api base url overrides', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(createJsonResponse({ ok: true }))
    const controller = new AbortController()
    vi.stubGlobal('fetch', fetchMock)
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.com/')
    vi.resetModules()

    const { apiRequest } = await import('./apiClient')

    await apiRequest('/api/auth/me', { signal: controller.signal })

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/me',
      expect.objectContaining({
        signal: controller.signal,
      }),
    )
  })

  test('does not wrap AbortError as a network failure', async () => {
    const abortError = new DOMException('The operation was aborted.', 'AbortError')
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(abortError)
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { apiRequest } = await import('./apiClient')

    await expect(apiRequest('/api/auth/me')).rejects.toBe(abortError)
  })

  test('keeps explicit Accept headers for binary fetches', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(createJsonResponse({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { apiFetch } = await import('./apiClient')

    await apiFetch('/api/orders-v2/orders/order-1/foreman-media/media-1/preview', {
      method: 'GET',
      headers: {
        Accept: 'image/*',
      },
    })

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/orders-v2/orders/order-1/foreman-media/media-1/preview',
      expect.objectContaining({
        headers: expect.any(Headers),
      }),
    )

    const [, requestInit] = fetchMock.mock.calls[0]
    const headers = requestInit?.headers as Headers
    expect(headers.get('Accept')).toBe('image/*')
  })

  test('adds CSRF and cookie credentials to mutating requests without Authorization', async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(createJsonResponse({ csrfToken: 'csrf-123' }))
      .mockResolvedValueOnce(createJsonResponse({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { apiRequest } = await import('./apiClient')
    const { BROWSER_SURFACE_HEADER_NAME, BROWSER_SURFACE_HEADER_VALUE } = await import('./apiClient')

    await apiRequest('/api/pwa/foreman/tasks/order-1/before/start', {
      method: 'POST',
      body: JSON.stringify({}),
    })

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/auth/csrf',
      expect.objectContaining({
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      }),
    )

    const [, requestInit] = fetchMock.mock.calls[1]
    const [, csrfInit] = fetchMock.mock.calls[0]
    const csrfHeaders = csrfInit?.headers as Record<string, string>
    const headers = requestInit?.headers as Headers
    expect(requestInit).toEqual(expect.objectContaining({ credentials: 'include' }))
    expect(csrfHeaders[BROWSER_SURFACE_HEADER_NAME]).toBe(BROWSER_SURFACE_HEADER_VALUE)
    expect(headers.get(BROWSER_SURFACE_HEADER_NAME)).toBe(BROWSER_SURFACE_HEADER_VALUE)
    expect(headers.get('X-CSRF-Token')).toBe('csrf-123')
    expect(headers.get('Authorization')).toBeNull()
  })

  test('does not request CSRF for login', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(createJsonResponse({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { apiRequest } = await import('./apiClient')
    const { BROWSER_SURFACE_HEADER_NAME, BROWSER_SURFACE_HEADER_VALUE } = await import('./apiClient')

    await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ login: 'worker', password: 'pass' }),
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [, requestInit] = fetchMock.mock.calls[0]
    const headers = requestInit?.headers as Headers
    expect(requestInit).toEqual(expect.objectContaining({ credentials: 'include' }))
    expect(headers.get(BROWSER_SURFACE_HEADER_NAME)).toBe(BROWSER_SURFACE_HEADER_VALUE)
    expect(headers.get('X-CSRF-Token')).toBeNull()
    expect(headers.get('Authorization')).toBeNull()
  })

  test('treats only cookie-session auth codes as confirmed PWA session loss', async () => {
    vi.resetModules()

    const { isSessionLossCode } = await import('./apiClient')

    expect(isSessionLossCode('AUTH_INVALID')).toBe(true)
    expect(isSessionLossCode('ORDERS_ACTOR_PROFILE_INVALID')).toBe(true)
    expect(isSessionLossCode('TOKEN_EXPIRED')).toBe(false)
  })
})
