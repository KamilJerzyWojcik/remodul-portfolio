import { type APIRequestContext, expect } from '@playwright/test'

const PWA_SURFACE_HEADER_NAME = 'X-Remodul-Surface'
const PWA_SURFACE_HEADER_VALUE = 'pwa'

export type PwaAuthSession = {
  accountId: string
  accountKind: string
  role: string
  tenantRole?: string
  ordersRole?: string | null
  tenantAccountId?: string | null
  companyName: string
}

export async function authenticatePwaWorker(
  request: APIRequestContext,
  login: string,
  password: string,
): Promise<PwaAuthSession> {
  const response = await request.post('/api/auth/login', {
    headers: {
      [PWA_SURFACE_HEADER_NAME]: PWA_SURFACE_HEADER_VALUE,
    },
    data: { login, password },
  })

  expect(response.ok()).toBeTruthy()
  return response.json() as Promise<PwaAuthSession>
}
