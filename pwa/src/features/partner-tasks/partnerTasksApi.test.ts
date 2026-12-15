import { afterEach, describe, expect, test, vi } from 'vitest'
import { clearCsrfTokenCache } from '../../shared/api/apiClient'
import { uploadPartnerSignedModernizationProtocol } from './partnerTasksApi'

describe('partnerTasksApi', () => {
  afterEach(() => {
    clearCsrfTokenCache()
    vi.unstubAllGlobals()
  })

  test('uploads signed modernization protocol files as multipart field files', async () => {
    let uploadBody: BodyInit | null | undefined = null
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)

      if (url.endsWith('/api/auth/csrf')) {
        return new Response(JSON.stringify({ csrfToken: 'csrf-token' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }

      if (url.endsWith('/api/orders-v2/orders/order-1/modernization-protocol/upload-signed')) {
        uploadBody = init?.body
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }

      return new Response(null, { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const signedPdf = new File(['%PDF-1.7'], 'podpisany-protokol.pdf', { type: 'application/pdf' })
    const secondPage = new File(['image'], 'strona-2.jpg', { type: 'image/jpeg' })

    await uploadPartnerSignedModernizationProtocol('order-1', [signedPdf, secondPage])

    expect(uploadBody).toBeInstanceOf(FormData)
    expect((uploadBody as unknown as FormData).getAll('files')).toEqual([signedPdf, secondPage])
  })
})
