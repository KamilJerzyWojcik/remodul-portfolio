const SESSION_LOSS_CODES = new Set(['AUTH_INVALID', 'ORDERS_ACTOR_PROFILE_INVALID'])
export const BROWSER_SURFACE_HEADER_NAME = 'X-Remodul-Surface'
export const BROWSER_SURFACE_HEADER_VALUE = 'pwa'
const CSRF_HEADER_NAME = 'X-CSRF-Token'
const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
let cachedCsrfToken: string | null = null

export class ApiError extends Error {
  status: number
  code?: string

  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

type ApiRequestInit = RequestInit

export const API_BASE_URL = ''

function createHeaders(init?: ApiRequestInit): Headers {
  const headers = new Headers(init?.headers)
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json')
  }
  headers.set(BROWSER_SURFACE_HEADER_NAME, BROWSER_SURFACE_HEADER_VALUE)

  const hasFormDataBody = typeof FormData !== 'undefined' && init?.body instanceof FormData
  if (init?.body && !hasFormDataBody && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  return headers
}

async function readJsonSafely(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return null
  }
}

export async function buildApiErrorFromResponse(response: Response, fallbackMessage: string): Promise<ApiError> {
  const body = await readJsonSafely(response)
  const payload = typeof body === 'object' && body ? (body as Record<string, unknown>) : null
  const code = payload && typeof payload.code === 'string' ? payload.code : undefined
  const message = payload && typeof payload.message === 'string' ? payload.message : fallbackMessage

  return new ApiError(message, response.status, code)
}

function createFetchInit(init: ApiRequestInit | undefined, headers: Headers): RequestInit {
  const fetchInit = { ...(init ?? {}) }
  const method = (fetchInit.method ?? 'GET').toUpperCase()

  return {
    ...fetchInit,
    headers,
    credentials: 'include',
    cache: method === 'GET' ? 'no-store' : fetchInit.cache,
  }
}

function isUnsafeRequest(path: string, init: ApiRequestInit | undefined): boolean {
  const method = (init?.method ?? 'GET').toUpperCase()
  return UNSAFE_METHODS.has(method) && path !== '/api/auth/login'
}

async function ensureCsrfToken(): Promise<string> {
  if (cachedCsrfToken) {
    return cachedCsrfToken
  }

  const response = await fetch(`${API_BASE_URL}/api/auth/csrf`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      [BROWSER_SURFACE_HEADER_NAME]: BROWSER_SURFACE_HEADER_VALUE,
    },
  })
  const body = await readJsonSafely(response)
  const token =
    body && typeof body === 'object' && typeof (body as Record<string, unknown>).csrfToken === 'string'
      ? String((body as Record<string, unknown>).csrfToken)
      : ''

  if (!response.ok) {
    throw new ApiError(`CSRF request failed: ${response.status}`, response.status, extractApiErrorCode(body))
  }

  cachedCsrfToken = token
  return cachedCsrfToken
}

function extractApiErrorCode(body: unknown): string | undefined {
  if (!body || typeof body !== 'object') {
    return undefined
  }

  const payload = body as Record<string, unknown>
  return typeof payload.code === 'string' ? payload.code : undefined
}

async function createHeadersWithCsrf(path: string, init: ApiRequestInit | undefined): Promise<Headers> {
  const headers = createHeaders(init)

  if (isUnsafeRequest(path, init) && !headers.has(CSRF_HEADER_NAME)) {
    headers.set(CSRF_HEADER_NAME, await ensureCsrfToken())
  }

  return headers
}

export function isSessionLossCode(code: string | undefined): boolean {
  return !!code && SESSION_LOSS_CODES.has(code)
}

export function isSessionLossApiError(error: unknown): boolean {
  return error instanceof ApiError && isSessionLossCode(error.code)
}

export function clearCsrfTokenCache(): void {
  cachedCsrfToken = null
}

export function isAbortError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
}

export async function apiFetch(path: string, init?: ApiRequestInit): Promise<Response> {
  const headers = await createHeadersWithCsrf(path, init)

  try {
    return await fetch(`${API_BASE_URL}${path}`, createFetchInit(init, headers))
  } catch (error) {
    if (isAbortError(error)) {
      throw error
    }

    throw new ApiError('Network error', 0, 'NETWORK_ERROR')
  }
}

export async function apiRequest<TResponse>(path: string, init?: ApiRequestInit): Promise<TResponse> {
  const response = await apiFetch(path, init)

  if (!response.ok) {
    throw await buildApiErrorFromResponse(response, `API request failed: ${response.status}`)
  }

  return (await readJsonSafely(response)) as TResponse
}
