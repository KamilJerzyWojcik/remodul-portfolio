import type { ReactNode } from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../../auth/AuthContext'
import { ApiError } from '../../../shared/api/apiClient'
import { useWorkflowPhotoPreviews } from './useWorkflowPhotoPreviews'

const downloadForemanMediaPreviewMock = vi.fn()
const readBlobMock = vi.fn()

vi.mock('./workflowApi', () => ({
  downloadForemanMediaPreview: (...args: unknown[]) => downloadForemanMediaPreviewMock(...args),
}))

vi.mock('./workflowOfflineStore', () => ({
  startWorkOfflineStore: {
    readBlob: (...args: unknown[]) => readBlobMock(...args),
  },
}))

function createAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: 'authenticated',
    sessionTrust: 'verified',
    session: {      accountId: 'worker-1',
      accountKind: 'OrdersActor',
      role: 'Contractor',
      ordersRole: 'Pracownik',
      tenantAccountId: 'tenant-1',
      companyName: 'Acme',
    },
    login: vi.fn(),
    logout: vi.fn(),
    retrySessionCheck: vi.fn(),
    handleConfirmedSessionLoss: vi.fn(),
    ...overrides,
  }
}

function createWrapper(authValue: AuthContextValue) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <AuthContext.Provider value={authValue}>{children}</AuthContext.Provider>
  }
}

describe('useWorkflowPhotoPreviews', () => {
  const originalCreateObjectURL = URL.createObjectURL
  const originalRevokeObjectURL = URL.revokeObjectURL

  beforeEach(() => {
    downloadForemanMediaPreviewMock.mockReset()
    readBlobMock.mockReset()
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    })
  })

  afterEach(() => {
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: originalCreateObjectURL,
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: originalRevokeObjectURL,
    })
  })

  test('refreshes the inline preview when previewUrl changes for the same media id', async () => {
    const authValue = createAuthValue()
    const { result, rerender } = renderHook(
      ({ items }) => useWorkflowPhotoPreviews(null, items),
      {
        wrapper: createWrapper(authValue),
        initialProps: {
          items: [{ mediaId: 'media-1', previewUrl: 'blob:inline-a', contentType: 'image/jpeg' }],
        },
      },
    )

    await waitFor(() => expect(result.current['media-1']).toBe('blob:inline-a'))

    rerender({
      items: [{ mediaId: 'media-1', previewUrl: 'blob:inline-b', contentType: 'image/jpeg' }],
    })

    await waitFor(() => expect(result.current['media-1']).toBe('blob:inline-b'))
  })

  test('releases only hook-owned object urls when a remote preview is replaced', async () => {
    const authValue = createAuthValue()
    downloadForemanMediaPreviewMock
      .mockResolvedValueOnce({
        blob: new Blob(['first'], { type: 'image/jpeg' }),
        contentType: 'image/jpeg',
      })
      .mockResolvedValueOnce({
        blob: new Blob(['second'], { type: 'image/jpeg' }),
        contentType: 'image/jpeg',
      })
    vi.mocked(URL.createObjectURL)
      .mockReturnValueOnce('blob:owned-1')
      .mockReturnValueOnce('blob:owned-2')

    const { result, rerender } = renderHook(
      ({ items }) => useWorkflowPhotoPreviews('order-1', items),
      {
        wrapper: createWrapper(authValue),
        initialProps: {
          items: [{ mediaId: 'media-1', previewUrl: null, contentType: 'image/jpeg' }],
        },
      },
    )

    await waitFor(() => expect(result.current['media-1']).toBe('blob:owned-1'))

    rerender({
      items: [{ mediaId: 'media-2', previewUrl: null, contentType: 'image/jpeg' }],
    })

    await waitFor(() => expect(result.current['media-2']).toBe('blob:owned-2'))
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:owned-1')
  })

  test('does not revoke inline blob previews provided by the caller', async () => {
    const authValue = createAuthValue()
    const { result, rerender } = renderHook(
      ({ items }) => useWorkflowPhotoPreviews(null, items),
      {
        wrapper: createWrapper(authValue),
        initialProps: {
          items: [{ mediaId: 'media-1', previewUrl: 'blob:external-1', contentType: 'image/jpeg' }],
        },
      },
    )

    await waitFor(() => expect(result.current['media-1']).toBe('blob:external-1'))

    rerender({ items: [] })

    await waitFor(() => expect(result.current).toEqual({}))
    expect(URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:external-1')
  })

  test('keeps successful remote previews when another remote preview fails', async () => {
    const authValue = createAuthValue()
    downloadForemanMediaPreviewMock
      .mockResolvedValueOnce({
        blob: new Blob(['first'], { type: 'image/jpeg' }),
        contentType: 'image/jpeg',
      })
      .mockRejectedValueOnce(new Error('preview failed'))
    vi.mocked(URL.createObjectURL).mockReturnValueOnce('blob:owned-1')

    const { result } = renderHook(() =>
      useWorkflowPhotoPreviews('order-1', [
        { mediaId: 'media-1', previewUrl: null, contentType: 'image/jpeg' },
        { mediaId: 'media-2', previewUrl: null, contentType: 'image/jpeg' },
      ]),
      { wrapper: createWrapper(authValue) },
    )

    await waitFor(() => expect(result.current['media-1']).toBe('blob:owned-1'))
    expect(result.current['media-2']).toBeUndefined()
    expect(authValue.handleConfirmedSessionLoss).not.toHaveBeenCalled()
  })

  test('keeps inline and successful remote previews when another remote preview fails', async () => {
    const authValue = createAuthValue()
    downloadForemanMediaPreviewMock
      .mockResolvedValueOnce({
        blob: new Blob(['second'], { type: 'image/jpeg' }),
        contentType: 'image/jpeg',
      })
      .mockRejectedValueOnce(new Error('preview failed'))
    vi.mocked(URL.createObjectURL).mockReturnValueOnce('blob:owned-2')

    const { result } = renderHook(() =>
      useWorkflowPhotoPreviews('order-1', [
        { mediaId: 'inline-1', previewUrl: 'blob:inline-1', contentType: 'image/jpeg' },
        { mediaId: 'media-2', previewUrl: null, contentType: 'image/jpeg' },
        { mediaId: 'media-3', previewUrl: null, contentType: 'image/jpeg' },
      ]),
      { wrapper: createWrapper(authValue) },
    )

    await waitFor(() => expect(result.current['media-2']).toBe('blob:owned-2'))
    expect(result.current['inline-1']).toBe('blob:inline-1')
    expect(result.current['media-3']).toBeUndefined()
    expect(authValue.handleConfirmedSessionLoss).not.toHaveBeenCalled()
  })

  test('escalates session loss when a preview download returns AUTH_INVALID', async () => {
    const authValue = createAuthValue()
    downloadForemanMediaPreviewMock
      .mockResolvedValueOnce({
        blob: new Blob(['first'], { type: 'image/jpeg' }),
        contentType: 'image/jpeg',
      })
      .mockRejectedValueOnce(new ApiError('Auth invalid', 401, 'AUTH_INVALID'))
    vi.mocked(URL.createObjectURL).mockReturnValueOnce('blob:owned-1')

    const { result } = renderHook(() =>
      useWorkflowPhotoPreviews('order-1', [
        { mediaId: 'media-1', previewUrl: null, contentType: 'image/jpeg' },
        { mediaId: 'media-2', previewUrl: null, contentType: 'image/jpeg' },
      ]),
      { wrapper: createWrapper(authValue) },
    )

    await waitFor(() => expect(result.current['media-1']).toBe('blob:owned-1'))
    await waitFor(() => expect(authValue.handleConfirmedSessionLoss).toHaveBeenCalledWith('generic'))
    expect(result.current['media-2']).toBeUndefined()
  })

  test('escalates session loss only once when multiple preview downloads lose session in one batch', async () => {
    const authValue = createAuthValue()
    downloadForemanMediaPreviewMock
      .mockRejectedValueOnce(new ApiError('Auth invalid', 401, 'AUTH_INVALID'))
      .mockRejectedValueOnce(new ApiError('Auth invalid', 401, 'AUTH_INVALID'))

    renderHook(() =>
      useWorkflowPhotoPreviews('order-1', [
        { mediaId: 'media-1', previewUrl: null, contentType: 'image/jpeg' },
        { mediaId: 'media-2', previewUrl: null, contentType: 'image/jpeg' },
      ]),
      { wrapper: createWrapper(authValue) },
    )

    await waitFor(() => expect(authValue.handleConfirmedSessionLoss).toHaveBeenCalledTimes(1))
  })

  test('clears stale previews when the item list becomes empty', async () => {
    const authValue = createAuthValue()
    const { result, rerender } = renderHook(
      ({ items }) => useWorkflowPhotoPreviews(null, items),
      {
        wrapper: createWrapper(authValue),
        initialProps: {
          items: [{ mediaId: 'media-1', previewUrl: 'data:image/jpeg;base64,AAA', contentType: 'image/jpeg' }],
        },
      },
    )

    await waitFor(() => expect(result.current['media-1']).toBe('data:image/jpeg;base64,AAA'))

    rerender({ items: [] })

    await waitFor(() => expect(result.current).toEqual({}))
  })

  test('prefers the local blob preview over the remote preview when blobKey is present', async () => {
    const authValue = createAuthValue()
    readBlobMock.mockResolvedValue(new Blob(['local'], { type: 'image/jpeg' }))
    vi.mocked(URL.createObjectURL).mockReturnValueOnce('blob:local-1')

    const { result } = renderHook(() =>
      useWorkflowPhotoPreviews('order-1', [
        {
          previewId: 'slot:worksite',
          mediaId: 'media-1',
          remoteMediaId: 'media-1',
          blobKey: 'blob-worksite-1',
          contentType: 'image/jpeg',
          previewUrl: '/preview/remote-1',
        },
      ]),
      { wrapper: createWrapper(authValue) },
    )

    await waitFor(() => expect(result.current['slot:worksite']).toBe('blob:local-1'))
    expect(readBlobMock).toHaveBeenCalledTimes(1)
    expect(readBlobMock).toHaveBeenCalledWith('worker-1::tenant-1::order-1', 'blob-worksite-1')
    expect(downloadForemanMediaPreviewMock).not.toHaveBeenCalled()
  })

  test('uses after workflow scope for local K3 blobs', async () => {
    const authValue = createAuthValue()
    readBlobMock.mockResolvedValue(new Blob(['after-local'], { type: 'image/jpeg' }))
    vi.mocked(URL.createObjectURL).mockReturnValueOnce('blob:after-local-1')

    const { result } = renderHook(() =>
      useWorkflowPhotoPreviews('order-1', [
        {
          previewId: 'slot:room-after-demolition',
          mediaId: 'after-media-1',
          remoteMediaId: 'after-media-1',
          blobKey: 'blob-after-1',
          contentType: 'image/jpeg',
          previewUrl: '/preview/after-1',
        },
      ], 'after'),
      { wrapper: createWrapper(authValue) },
    )

    await waitFor(() => expect(result.current['slot:room-after-demolition']).toBe('blob:after-local-1'))
    expect(readBlobMock).toHaveBeenCalledWith('worker-1::tenant-1::order-1::after', 'blob-after-1')
  })

  test('falls back to the remote preview only when no local blob exists', async () => {
    const authValue = createAuthValue()
    readBlobMock.mockResolvedValue(null)
    downloadForemanMediaPreviewMock.mockResolvedValueOnce({
      blob: new Blob(['remote'], { type: 'image/jpeg' }),
      contentType: 'image/jpeg',
    })
    vi.mocked(URL.createObjectURL).mockReturnValueOnce('blob:remote-1')

    const { result } = renderHook(() =>
      useWorkflowPhotoPreviews('order-1', [
        {
          previewId: 'slot:worksite',
          mediaId: 'media-1',
          remoteMediaId: 'media-1',
          blobKey: 'blob-worksite-1',
          contentType: 'image/jpeg',
          previewUrl: '/preview/remote-1',
        },
      ]),
      { wrapper: createWrapper(authValue) },
    )

    await waitFor(() => expect(result.current['slot:worksite']).toBe('blob:remote-1'))
    expect(readBlobMock).toHaveBeenCalledTimes(1)
    expect(downloadForemanMediaPreviewMock).toHaveBeenCalledTimes(1)
  })
})
