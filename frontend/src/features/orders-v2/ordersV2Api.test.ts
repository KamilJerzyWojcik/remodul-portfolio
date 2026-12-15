import { beforeEach, describe, expect, test, vi } from 'vitest'
import { ApiError } from '../../shared/api/apiClient'
import {
  cancelOrderV2WarehousemanTask,
  createPartner,
  createSpecialist,
  createSubcontractor,
  createWarehouseman,
  createWorker,
  decideOrderV2ForemanAfterDecision,
  decideOrderV2ForemanBeforeDecision,
  generateOrderV2GeneratedWorkDocumentationPdf,
  deactivateWarehouseman,
  downloadOrderV2ForemanMediaPreview,
  downloadOrderV2GeneratedWorkDocumentationPdf,
  downloadOrderV2SealedWorkDocumentationPdf,
  downloadOrderV2TechnicalAdditionalAttachment,
  getOrderDateAvailability,
  listWarehousemen,
  uploadOrderV2TechnicalAdditionalAttachment,
  updatePartner,
  updateSpecialist,
  updateSubcontractor,
  updateWarehouseman,
  updateWorker,
} from './ordersV2Api'

const { apiFetchMock, apiRequestMock, downloadPdfMock, downloadFileMock } = vi.hoisted(() => ({
  apiFetchMock: vi.fn(),
  apiRequestMock: vi.fn(),
  downloadPdfMock: vi.fn(),
  downloadFileMock: vi.fn(),
}))

vi.mock('../../shared/api/apiClient', async () => {
  const actual = await vi.importActual<typeof import('../../shared/api/apiClient')>('../../shared/api/apiClient')
  return {
    ...actual,
    API_BASE_URL: 'https://api.remodul.test',
    apiFetch: apiFetchMock,
    apiRequest: apiRequestMock,
  }
})

vi.mock('../../shared/api/fileDownload', () => ({
  downloadPdf: downloadPdfMock,
  downloadFile: downloadFileMock,
}))

describe('ordersV2Api contracts', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.clearAllMocks()
    apiFetchMock.mockImplementation((_path: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers)

      return Promise.resolve(
        new Response(null, {
          status: 200,
          headers,
        }),
      )
    })
    apiRequestMock.mockResolvedValue({})
    downloadPdfMock.mockResolvedValue({ blob: new Blob(['%PDF-1.4']), fileName: 'work-documentation.pdf' })
    downloadFileMock.mockResolvedValue({ blob: new Blob(['file']), fileName: 'attachment.pdf' })
    globalThis.fetch = originalFetch
  })

  test('decideOrderV2ForemanBeforeDecision sends explicit empty note when omitted', async () => {
    await decideOrderV2ForemanBeforeDecision('order-1', { decision: 'approved' })

    expect(apiRequestMock).toHaveBeenCalledWith('/api/orders-v2/orders/order-1/foreman-workflow/before/decision', {
      method: 'POST',
  body: JSON.stringify({
        decision: 'approved',
        note: '',
      }),
    })
  })

  test('decideOrderV2ForemanAfterDecision sends coordinator rejection note to after decision endpoint', async () => {
    await decideOrderV2ForemanAfterDecision('order-1', {
      decision: 'rejected',
      note: 'Pokaż całe pomieszczenie po demontażu.',
    })

    expect(apiRequestMock).toHaveBeenCalledWith('/api/orders-v2/orders/order-1/foreman-workflow/after/decision', {
      method: 'POST',
  body: JSON.stringify({
        decision: 'rejected',
        note: 'Pokaż całe pomieszczenie po demontażu.',
      }),
    })
  })

  test('getOrderDateAvailability serializes tenant and date window into query string', async () => {
    await getOrderDateAvailability({
      executorCompanyId: 'executor-7',
      from: '2026-03-20',
      to: '2026-03-27',
    })

    expect(apiRequestMock).toHaveBeenCalledWith(
      '/api/orders-v2/order-date-availability?executorCompanyId=executor-7&from=2026-03-20&to=2026-03-27',
      {
        method: 'GET',      },
    )
  })

  test.each([
    [
      'createPartner',
      () =>
        createPartner({
          firstName: 'Anna',
          lastName: 'Partner',
          phone: '+48 600 100 100',
          email: 'anna@example.com',
        }),
      '/api/orders-v2/partners',
      'POST',
      {
        firstName: 'Anna',
        lastName: 'Partner',
        phone: '+48 600 100 100',
        email: 'anna@example.com',
      },
    ],
    [
      'updatePartner',
      () =>
        updatePartner('partner-1', {
          firstName: 'Anna',
          lastName: 'Updated',
          phone: '+48 600 100 101',
          email: 'anna.updated@example.com',
        }),
      '/api/orders-v2/partners/partner-1',
      'PUT',
      {
        firstName: 'Anna',
        lastName: 'Updated',
        phone: '+48 600 100 101',
        email: 'anna.updated@example.com',
      },
    ],
    [
      'createWarehouseman',
      () =>
        createWarehouseman({
          firstName: 'Marek',
          lastName: 'Magazynier',
          phone: '+48 600 150 150',
          email: 'marek@example.com',
        }),
      '/api/orders-v2/warehousemen',
      'POST',
      {
        firstName: 'Marek',
        lastName: 'Magazynier',
        phone: '+48 600 150 150',
        email: 'marek@example.com',
      },
    ],
    [
      'createSpecialist',
      () =>
        createSpecialist({
          firstName: 'Anna',
          lastName: 'Specjalistka',
          phone: '+48 600 160 160',
          email: 'anna.specjalistka@example.com',
        }),
      '/api/orders-v2/specialists',
      'POST',
      {
        firstName: 'Anna',
        lastName: 'Specjalistka',
        phone: '+48 600 160 160',
        email: 'anna.specjalistka@example.com',
      },
    ],
    [
      'updateWarehouseman',
      () =>
        updateWarehouseman('warehouseman-1', {
          firstName: 'Marek',
          lastName: 'Updated',
          phone: '+48 600 150 151',
          email: 'marek.updated@example.com',
        }),
      '/api/orders-v2/warehousemen/warehouseman-1',
      'PUT',
      {
        firstName: 'Marek',
        lastName: 'Updated',
        phone: '+48 600 150 151',
        email: 'marek.updated@example.com',
      },
    ],
    [
      'updateSpecialist',
      () =>
        updateSpecialist('specialist-1', {
          firstName: 'Anna',
          lastName: 'Updated',
          phone: '+48 600 160 161',
          email: 'anna.updated@example.com',
        }),
      '/api/orders-v2/specialists/specialist-1',
      'PUT',
      {
        firstName: 'Anna',
        lastName: 'Updated',
        phone: '+48 600 160 161',
        email: 'anna.updated@example.com',
      },
    ],
    [
      'createSubcontractor',
      () =>
        createSubcontractor({
          firstName: 'Piotr',
          lastName: 'Podwykonawca',
          phone: '+48 600 200 200',
          email: 'piotr@example.com',
        }),
      '/api/orders-v2/subcontractors',
      'POST',
      {
        firstName: 'Piotr',
        lastName: 'Podwykonawca',
        phone: '+48 600 200 200',
        email: 'piotr@example.com',
      },
    ],
    [
      'updateSubcontractor',
      () =>
        updateSubcontractor('sub-1', {
          firstName: 'Piotr',
          lastName: 'Updated',
          phone: '+48 600 200 201',
          email: 'piotr.updated@example.com',
        }),
      '/api/orders-v2/subcontractors/sub-1',
      'PUT',
      {
        firstName: 'Piotr',
        lastName: 'Updated',
        phone: '+48 600 200 201',
        email: 'piotr.updated@example.com',
      },
    ],
    [
      'createWorker',
      () =>
        createWorker({
          firstName: 'Jan',
          lastName: 'Pracownik',
          phone: '+48 600 300 300',
          email: 'jan@example.com',
        }),
      '/api/orders-v2/workers',
      'POST',
      {
        firstName: 'Jan',
        lastName: 'Pracownik',
        phone: '+48 600 300 300',
        email: 'jan@example.com',
      },
    ],
    [
      'updateWorker',
      () =>
        updateWorker('worker-1', {
          firstName: 'Jan',
          lastName: 'Updated',
          phone: '+48 600 300 301',
          email: 'jan.updated@example.com',
        }),
      '/api/orders-v2/workers/worker-1',
      'PUT',
      {
        firstName: 'Jan',
        lastName: 'Updated',
        phone: '+48 600 300 301',
        email: 'jan.updated@example.com',
      },
    ],
  ])('%s shapes request payload through apiRequest', async (_label, run, path, method, payload) => {
    await run()

    expect(apiRequestMock).toHaveBeenCalledWith(path, {
      method,
  body: JSON.stringify(payload),
    })
  })

  test('listWarehousemen serializes includeInactive query flag', async () => {
    await listWarehousemen(true)

    expect(apiRequestMock).toHaveBeenCalledWith('/api/orders-v2/warehousemen?includeInactive=true', {
      method: 'GET',    })
  })

  test('deactivateWarehouseman calls dedicated endpoint', async () => {
    await deactivateWarehouseman('warehouseman-1')

    expect(apiRequestMock).toHaveBeenCalledWith('/api/orders-v2/warehousemen/warehouseman-1/deactivate', {
      method: 'POST',    })
  })

  test('downloadOrderV2GeneratedWorkDocumentationPdf delegates to shared pdf helper with stable fallback file name', async () => {
    await downloadOrderV2GeneratedWorkDocumentationPdf('order-77')

    expect(downloadPdfMock).toHaveBeenCalledWith(
      '/api/orders-v2/orders/order-77/work-documentation/generated-pdf/download', 'work-documentation-generated.pdf',
    )
  })

  test('downloadOrderV2SealedWorkDocumentationPdf delegates to dedicated sealed pdf route', async () => {
    await downloadOrderV2SealedWorkDocumentationPdf('order-77')

    expect(downloadPdfMock).toHaveBeenCalledWith(
      '/api/orders-v2/orders/order-77/work-documentation/sealed-pdf/download', 'work-documentation-sealed.pdf',
    )
  })

  test('generateOrderV2GeneratedWorkDocumentationPdf calls backend-owned generate endpoint', async () => {
    await generateOrderV2GeneratedWorkDocumentationPdf('order-77')

    expect(apiRequestMock).toHaveBeenCalledWith('/api/orders-v2/orders/order-77/work-documentation/generated-pdf/generate', {
      method: 'POST',    })
  })

  test('cancelOrderV2WarehousemanTask calls dedicated coordinator endpoint without body', async () => {
    await cancelOrderV2WarehousemanTask('order-77')

    expect(apiRequestMock).toHaveBeenCalledWith('/api/orders-v2/orders/order-77/warehouseman-task/cancel', {
      method: 'POST',
    })
  })

  test('downloadOrderV2ForemanMediaPreview prefers detected image type over response and fallback metadata', async () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])
    apiFetchMock.mockResolvedValue(
      new Response(pngBytes, {
        status: 200,
        headers: { 'Content-Type': 'application/octet-stream' },
      }),
    )

    const result = await downloadOrderV2ForemanMediaPreview('order-55', 'media-9', 'image/jpeg')

    expect(apiFetchMock).toHaveBeenCalledWith(
      '/api/orders-v2/orders/order-55/foreman-media/media-9/preview',
      {
        headers: {
          Accept: 'image/*',
        },
        method: 'GET',      },
    )
    expect(result.contentType).toBe('image/png')
    expect(result.blob.type).toBe('image/png')
  })

  test('downloadOrderV2ForemanMediaPreview throws ApiError on non-success response', async () => {
    apiFetchMock.mockResolvedValue(
      new Response(null, {
        status: 404,
      }),
    )

    await expect(downloadOrderV2ForemanMediaPreview('order-1', 'media-1')).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
    } satisfies Partial<ApiError>)
  })

  test.each([401, 403])('downloadOrderV2ForemanMediaPreview preserves auth error status %i from shared api client', async (status) => {
    apiFetchMock.mockResolvedValue(
      new Response(null, {
        status,
      }),
    )

    await expect(downloadOrderV2ForemanMediaPreview('order-1', 'media-1')).rejects.toMatchObject({
      name: 'ApiError',
      status,
    } satisfies Partial<ApiError>)
  })

  test('uploadOrderV2TechnicalAdditionalAttachment sends one file under file field', async () => {
    const file = new File(['%PDF-1.4'], 'extra.pdf', { type: 'application/pdf' })

    await uploadOrderV2TechnicalAdditionalAttachment('order-77', file)

    expect(apiRequestMock).toHaveBeenCalledWith('/api/orders-v2/orders/order-77/technical-evidence/additional-files', {
      method: 'POST',
      body: expect.any(FormData),
    })
    const body = apiRequestMock.mock.calls[0]?.[1]?.body as FormData
    expect(body.get('file')).toBe(file)
  })

  test('downloadOrderV2TechnicalAdditionalAttachment delegates to file helper with attachment id route', async () => {
    await downloadOrderV2TechnicalAdditionalAttachment('order-77', 'attachment-9')

    expect(downloadFileMock).toHaveBeenCalledWith(
      '/api/orders-v2/orders/order-77/technical-evidence/additional-files/attachment-9',
      'technical-additional-attachment',
    )
  })
})
