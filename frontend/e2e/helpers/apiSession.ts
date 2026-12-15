import { type APIRequestContext, expect, request as playwrightRequest } from '@playwright/test'

export const API_BASE_URL = process.env.E2E_API_BASE_URL ?? 'http://localhost:5130'

const CSRF_HEADER_NAME = 'X-CSRF-Token'
const BROWSER_SURFACE_HEADER_NAME = 'X-Remodul-Surface'
const BROWSER_SURFACE = 'web'

type RequestOptions = Parameters<APIRequestContext['post']>[1]

export type CookieApiSession = {
  request: APIRequestContext
  accountId: string
  login: string
}

type LoginPayload = {
  accountId: string
}

type CsrfPayload = {
  csrfToken: string
}

function formatCookieHeader(cookies: Array<{ name: string; value: string }>): string {
  return cookies
    .map((cookie) => `${cookie.name}=${cookie.value}`)
    .join('; ')
}

function toApiPath(pathOrUrl: string): string {
  return pathOrUrl.startsWith(API_BASE_URL)
    ? pathOrUrl.slice(API_BASE_URL.length)
    : pathOrUrl
}

async function readCsrfToken(session: CookieApiSession): Promise<string> {
  const response = await session.request.get('/api/auth/csrf')
  expect(response.status(), `csrf request should succeed for ${session.login}`).toBe(200)
  const payload = (await response.json()) as CsrfPayload
  expect(payload.csrfToken, `csrf token should be present for ${session.login}`).toBeTruthy()
  return payload.csrfToken
}

async function withCsrf(session: CookieApiSession, options: RequestOptions = {}): Promise<RequestOptions> {
  const csrfToken = await readCsrfToken(session)

  return {
    ...options,
    headers: {
      ...(options.headers ?? {}),
      [CSRF_HEADER_NAME]: csrfToken,
    },
  }
}

export async function apiCookieHeaders(
  session: CookieApiSession,
  extraHeaders: Record<string, string> = {},
): Promise<Record<string, string>> {
  const state = await session.request.storageState()
  const cookieHeader = formatCookieHeader(state.cookies)
  expect(cookieHeader, `cookie header should be present for ${session.login}`).toBeTruthy()

  return {
    ...extraHeaders,
    [BROWSER_SURFACE_HEADER_NAME]: BROWSER_SURFACE,
    Cookie: cookieHeader,
  }
}

export async function apiAuthHeaders(
  session: CookieApiSession,
  extraHeaders: Record<string, string> = {},
): Promise<Record<string, string>> {
  return await apiCookieHeaders(session, {
    ...extraHeaders,
    [CSRF_HEADER_NAME]: await readCsrfToken(session),
  })
}

export async function createCookieApiSession(login: string, password: string): Promise<CookieApiSession> {
  const context = await playwrightRequest.newContext({
    baseURL: API_BASE_URL,
    extraHTTPHeaders: {
      Accept: 'application/json',
      [BROWSER_SURFACE_HEADER_NAME]: BROWSER_SURFACE,
    },
  })

  const response = await context.post('/api/auth/login', {
    data: { login, password },
  })
  expect(response.status(), `cookie login should succeed for ${login}`).toBe(200)
  const payload = (await response.json()) as LoginPayload
  expect(payload.accountId, `account id should be present for ${login}`).toBeTruthy()

  return {
    request: context,
    accountId: payload.accountId,
    login,
  }
}

export async function loginApi(_request: APIRequestContext, login: string, password: string): Promise<CookieApiSession> {
  return await createCookieApiSession(login, password)
}

export async function apiGet(session: CookieApiSession, pathOrUrl: string, options?: RequestOptions) {
  return await session.request.get(toApiPath(pathOrUrl), options)
}

export async function apiPost(session: CookieApiSession, pathOrUrl: string, options?: RequestOptions) {
  return await session.request.post(toApiPath(pathOrUrl), await withCsrf(session, options))
}

export async function apiPut(session: CookieApiSession, pathOrUrl: string, options?: RequestOptions) {
  return await session.request.put(toApiPath(pathOrUrl), await withCsrf(session, options))
}

export async function apiPatch(session: CookieApiSession, pathOrUrl: string, options?: RequestOptions) {
  return await session.request.patch(toApiPath(pathOrUrl), await withCsrf(session, options))
}

export async function apiDelete(session: CookieApiSession, pathOrUrl: string, options?: RequestOptions) {
  return await session.request.delete(toApiPath(pathOrUrl), await withCsrf(session, options))
}
