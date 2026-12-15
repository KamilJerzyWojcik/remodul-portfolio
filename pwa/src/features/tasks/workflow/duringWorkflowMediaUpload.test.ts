import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const completeForemanMediaUploadMock = vi.fn()
const initForemanMediaMock = vi.fn()
const uploadForemanMediaContentMock = vi.fn()

vi.mock('./workflowApi', async () => {
  const actual = await vi.importActual<typeof import('./workflowApi')>('./workflowApi')
  return {
    ...actual,
    completeForemanMediaUpload: (...args: unknown[]) => completeForemanMediaUploadMock(...args),
    initForemanMedia: (...args: unknown[]) => initForemanMediaMock(...args),
    uploadForemanMediaContent: (...args: unknown[]) => uploadForemanMediaContentMock(...args),
  }
})

describe('duringWorkflowMediaUpload', () => {
  beforeEach(() => {
    initForemanMediaMock.mockResolvedValue({
      mediaId: 'media-1',
    })
    uploadForemanMediaContentMock.mockResolvedValue(undefined)
    completeForemanMediaUploadMock.mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  test('uses bounded mutation ids for during media init and complete even when client ids are long', async () => {
    const { uploadCompletedDuringMedia } = await import('./duringWorkflowMediaUpload')

    await uploadCompletedDuringMedia('order-1',
      new File(['image'], 'during.png', { type: 'image/png' }),
      {
        clientPhotoId: `during-${'z'.repeat(128)}`,
        context: 'during',
        objectId: 'object-1',
        shotKey: 'front',
      },
    )

    expect(initForemanMediaMock).toHaveBeenCalledWith('order-1',
      expect.objectContaining({
        mutationId: expect.stringMatching(/^during-media-init-/),
      }),
    )
    expect((initForemanMediaMock.mock.calls[0]?.[1] as { mutationId: string }).mutationId.length).toBeLessThanOrEqual(100)

    expect(completeForemanMediaUploadMock).toHaveBeenCalledWith('order-1',
      'media-1',
      {
        clientMediaId: `during-${'z'.repeat(128)}`,
        tags: null,
      },
      expect.stringMatching(/^during-media-complete-/),
    )
    expect(String(completeForemanMediaUploadMock.mock.calls[0]?.[3]).length).toBeLessThanOrEqual(100)
  })
})
