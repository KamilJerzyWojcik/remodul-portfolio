import { afterEach, describe, expect, test, vi } from 'vitest'

function createJsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
    },
  })
}

function createCsrfResponse() {
  return createJsonResponse(200, { csrfToken: 'csrf-test' })
}

function toUrl(input: string | URL | Request) {
  return typeof input === 'string' ? input : input instanceof Request ? input.url : input.toString()
}

function createApiFetchMock(response: () => Response): typeof fetch {
  return vi.fn(async (input: string | URL | Request) => (
    toUrl(input).endsWith('/api/auth/csrf') ? createCsrfResponse() : response()
  )) as unknown as typeof fetch
}

function findEndpointCall(fetchMock: ReturnType<typeof vi.fn>, path: string) {
  return fetchMock.mock.calls.find(([input]) => toUrl(input as string | URL | Request).endsWith(path))
}

describe('warehousemanTasksApi', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  test('uploads receipt slot content through the warehouseman endpoint', async () => {
    const fetchMock = createApiFetchMock(() =>
      createJsonResponse(200, {
        mediaId: 'receipt-front-1',
        slotKey: 'front',
        storedPath: 'warehouseman-receipts/order-1/object-1/front.jpg',
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { uploadWarehousemanReceiptSlot } = await import('./warehousemanTasksApi')
    const blob = new Blob(['image'], { type: 'image/jpeg' })

    const uploaded = await uploadWarehousemanReceiptSlot('order-1',
      'object-1',
      'front',
      blob,
    )

    expect(uploaded).toEqual({
      mediaId: 'receipt-front-1',
      slotKey: 'front',
      storedPath: 'warehouseman-receipts/order-1/object-1/front.jpg',
    })
    const [url, init] = findEndpointCall(
      fetchMock as ReturnType<typeof vi.fn>,
      '/api/orders-v2/orders/order-1/warehouseman-objects/object-1/receipt-slots/front/content',
    ) ?? []
    expect(url).toBe('/api/orders-v2/orders/order-1/warehouseman-objects/object-1/receipt-slots/front/content')
    expect(init?.method).toBe('PUT')
    expect(init?.body).toBe(blob)
    const headers = init?.headers as Headers
    expect(headers.get('Authorization')).toBeNull()
    expect(headers.get('Content-Type')).toBe('image/jpeg')
  })

  test('preserves backend error code for blocked warehouseman receipt uploads', async () => {
    const fetchMock = createApiFetchMock(() =>
      createJsonResponse(409, {
        code: 'WAREHOUSEMAN_RECEIPT_BLOCKED_BY_K3_APPROVAL',
        message: 'K3 approval is required.',
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { uploadWarehousemanReceiptSlot } = await import('./warehousemanTasksApi')

    await expect(
      uploadWarehousemanReceiptSlot('order-1',
        'object-1',
        'front',
        new Blob(['image'], { type: 'image/jpeg' }),
      ),
    ).rejects.toMatchObject({
      status: 409,
      code: 'WAREHOUSEMAN_RECEIPT_BLOCKED_BY_K3_APPROVAL',
    })
  })

  test('completes warehouseman task through the orders command endpoint', async () => {
    const fetchMock = createApiFetchMock(() => new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { completeWarehousemanTask } = await import('./warehousemanTasksApi')

    await completeWarehousemanTask('order-1')

    const [url, init] = findEndpointCall(
      fetchMock as ReturnType<typeof vi.fn>,
      '/api/orders-v2/orders/order-1/warehouseman-task/complete',
    ) ?? []
    expect(url).toBe('/api/orders-v2/orders/order-1/warehouseman-task/complete')
    expect(init?.method).toBe('POST')
    const headers = init?.headers as Headers
    expect(headers.get('Authorization')).toBeNull()
  })
})
