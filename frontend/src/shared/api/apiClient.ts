import { notifyAuthInvalidated } from '../auth/authInvalidation'

export const API_BASE_URL = ''
export const BROWSER_SURFACE_HEADER_NAME = 'X-Remodul-Surface'
export const BROWSER_SURFACE_HEADER_VALUE = 'web'
const SESSION_LOSS_CODES = new Set(['TOKEN_EXPIRED', 'AUTH_INVALID', 'ORDERS_ACTOR_PROFILE_INVALID'])
const CSRF_HEADER_NAME = 'X-CSRF-Token'
const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
let cachedCsrfToken: string | null = null

export type ApiFieldError = {
  field: string
  message: string
}

export class ApiError extends Error {
  status: number
  code?: string
  fieldErrors: ApiFieldError[]

  constructor(message: string, status: number, code?: string, fieldErrors: ApiFieldError[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }
}

type ApiRequestInit = RequestInit

async function readJsonSafely(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return null
  }
}

function createApiHeaders(init?: ApiRequestInit): Headers {
  const headers = new Headers(init?.headers)
  headers.set('Accept', 'application/json')
  headers.set(BROWSER_SURFACE_HEADER_NAME, BROWSER_SURFACE_HEADER_VALUE)

  const hasFormDataBody = typeof FormData !== 'undefined' && init?.body instanceof FormData
  if (init?.body && !hasFormDataBody && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')

  return headers
}

function extractApiErrorCode(body: unknown): string | undefined {
  if (!body || typeof body !== 'object') {
    return undefined
  }

  const payload = body as Record<string, unknown>
  return typeof payload.code === 'string' ? payload.code : undefined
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

async function invalidateSessionIfUnauthorized(
  response: Response,
): Promise<void> {
  if (response.status !== 401) {
    return
  }

  const body = await readJsonSafely(response.clone())
  if (isSessionLossCode(extractApiErrorCode(body))) {
    notifyAuthInvalidated()
  }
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

function hasExplicitCsrfHeader(init: ApiRequestInit | undefined): boolean {
  return new Headers(init?.headers).has(CSRF_HEADER_NAME)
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

async function createHeadersWithCsrf(path: string, init: ApiRequestInit | undefined): Promise<Headers> {
  const headers = createApiHeaders(init)

  if (isUnsafeRequest(path, init) && !headers.has(CSRF_HEADER_NAME)) {
    headers.set(CSRF_HEADER_NAME, await ensureCsrfToken())
  }

  return headers
}

async function isCsrfInvalidResponse(response: Response): Promise<boolean> {
  if (response.status !== 403) {
    return false
  }

  const body = await readJsonSafely(response.clone())
  return extractApiErrorCode(body) === 'CSRF_INVALID'
}

async function fetchWithCsrfRetry(path: string, init?: ApiRequestInit): Promise<Response> {
  const headers = await createHeadersWithCsrf(path, init)
  const response = await fetch(`${API_BASE_URL}${path}`, createFetchInit(init, headers))

  if (
    isUnsafeRequest(path, init)
    && !hasExplicitCsrfHeader(init)
    && await isCsrfInvalidResponse(response)
  ) {
    clearCsrfTokenCache()
    const retryHeaders = await createHeadersWithCsrf(path, init)
    return fetch(`${API_BASE_URL}${path}`, createFetchInit(init, retryHeaders))
  }

  return response
}

export async function apiFetch(path: string, init?: ApiRequestInit): Promise<Response> {
  const response = await fetchWithCsrfRetry(path, init)
  await invalidateSessionIfUnauthorized(response)
  return response
}

export async function apiRequest<TResponse>(
  path: string,
  init?: ApiRequestInit,
): Promise<TResponse> {
  const response = await fetchWithCsrfRetry(path, init)

  if (!response.ok) {
    await invalidateSessionIfUnauthorized(response)
    const body = await readJsonSafely(response)
    const payload = typeof body === 'object' && body ? (body as Record<string, unknown>) : null
    const code = payload && 'code' in payload ? String(payload.code) : undefined
    const message =
      payload && typeof payload.message === 'string' ? payload.message : `API request failed: ${response.status}`
    const fieldErrors =
      payload && Array.isArray(payload.fieldErrors)
        ? payload.fieldErrors
            .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
            .map((item) => ({
              field: typeof item.field === 'string' ? item.field : '',
              message: typeof item.message === 'string' ? item.message : '',
            }))
            .filter((item) => item.field.length > 0 || item.message.length > 0)
        : []

    throw new ApiError(message, response.status, code, fieldErrors)
  }

  const body = await readJsonSafely(response)
  return body as TResponse
}
