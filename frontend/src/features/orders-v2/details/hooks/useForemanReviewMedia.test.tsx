import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { OrdersV2ForemanWorkflow } from '../../ordersV2Api'
import { useForemanReviewMedia } from './useForemanReviewMedia'

type ForemanReviewMediaArgs = Parameters<typeof useForemanReviewMedia>[0]
type ForemanReviewMediaApi = NonNullable<ForemanReviewMediaArgs['api']>

function makeForemanWorkflow(): OrdersV2ForemanWorkflow {
  return {
    orderId: 'order-1',
    foremanWorkflowStatus: 'W_REALIZACJI',
    foremanCompletionState: 'in_progress',
    nextAction: 'CheckStatus',
    beforePartnerConfirmation: {
      status: 'pending',
      sentAt: '2026-03-05T09:00:00.000Z',
      confirmedAt: null,
    },
    beforeApproval: {
      state: 'pending',
      submittedAt: '2026-03-05T09:00:00.000Z',
      approvedByRole: null,
      approvedAt: null,
    },
    workflowProgress: {
      version: 1,
      currentStep: 'before',
      steps: [
        { stepId: 'before', status: 'submitted', canOpen: true, availableActions: ['approve_before'] },
        { stepId: 'during', status: 'not_started', canOpen: false, availableActions: [] },
        { stepId: 'after', status: 'not_started', canOpen: false, availableActions: [] },
      ],
      availableActions: ['approve_before'],
    },
    stepStatuses: {
      before: 'submitted',
      during: 'blocked',
      after: 'blocked',
    },
    mediaSummary: {
      total: 2,
      before: 2,
      during: 0,
      after: 0,
      issueTowar: 0,
      issueScope: 0,
      latest: [
        {
          mediaId: 'media-before-1',
          context: 'before',
          objectId: null,
          shotKey: null,
          clientMediaId: 'client-before-1',
          tagKind: 'preset',
          tagValue: 'Sala',
          additionalTags: [],
          storedPath: null,
          previewUrl: null,
          contentType: 'image/jpeg',
          size: 128,
          completedAt: '2026-03-05T09:01:00.000Z',
        },
        {
          mediaId: 'media-before-2',
          context: 'before',
          objectId: null,
          shotKey: null,
          clientMediaId: 'client-before-2',
          tagKind: 'custom',
          tagValue: 'Rampa',
          additionalTags: [],
          storedPath: null,
          previewUrl: null,
          contentType: 'image/jpeg',
          size: 256,
          completedAt: '2026-03-05T09:02:00.000Z',
        },
      ],
    },
  }
}

function UseForemanReviewMediaHarness({  orderId = 'order-1',
  isCoordinator = true,
  foremanWorkflow = makeForemanWorkflow(),
  refreshForemanWorkflow = vi.fn<ForemanReviewMediaArgs['refreshForemanWorkflow']>().mockResolvedValue(undefined),
  downloadOrderV2ForemanMediaPreview = vi
    .fn<ForemanReviewMediaApi['downloadOrderV2ForemanMediaPreview']>()
    .mockImplementation(async (__orderId, mediaId) => ({
      blob: new Blob([mediaId], { type: 'image/jpeg' }),
      contentType: 'image/jpeg',
    })),
  decideOrderV2ForemanBeforeDecision = vi
    .fn<ForemanReviewMediaApi['decideOrderV2ForemanBeforeDecision']>()
    .mockResolvedValue(undefined),
}: {  orderId?: string
  isCoordinator?: boolean
  foremanWorkflow?: OrdersV2ForemanWorkflow | null
  refreshForemanWorkflow?: ForemanReviewMediaArgs['refreshForemanWorkflow']
  downloadOrderV2ForemanMediaPreview?: ForemanReviewMediaApi['downloadOrderV2ForemanMediaPreview']
  decideOrderV2ForemanBeforeDecision?: ForemanReviewMediaApi['decideOrderV2ForemanBeforeDecision']
}) {
  const state = useForemanReviewMedia({
    orderId,
    isCoordinator,
    foremanWorkflow,
    refreshForemanWorkflow,
    api: {
      downloadOrderV2ForemanMediaPreview,
      decideOrderV2ForemanBeforeDecision,
    },
  })

  return (
    <div>
      <div data-testid="before-review-count">{state.beforeReviewItems.length}</div>
      <div data-testid="preview-count">{Object.keys(state.previewUrls).length}</div>
      <div data-testid="selected-media-id">{state.selectedMedia?.mediaId ?? ''}</div>
      <div data-testid="is-confirming">{String(state.isConfirming)}</div>
      <div data-testid="error">{state.error ?? ''}</div>
      <button
        type="button"
        data-testid="select-media-before-1"
        onClick={() => {
          state.selectMedia('media-before-1')
        }}
      >
        select media
      </button>
      <button
        type="button"
        data-testid="confirm-before-review"
        onClick={() => {
          state.confirmBeforeReview()
        }}
      >
        confirm
      </button>
    </div>
  )
}

describe('useForemanReviewMedia', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    Object.defineProperty(globalThis.URL, 'createObjectURL', {
      configurable: true,
      value: vi
        .fn()
        .mockReturnValueOnce('blob:media-before-1')
        .mockReturnValueOnce('blob:media-before-2'),
    })
    Object.defineProperty(globalThis.URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    })
  })

  test('downloads preview urls, selects media and revokes object urls on unmount', async () => {
    const { unmount } = render(<UseForemanReviewMediaHarness />)

    await waitFor(() => expect(screen.getByTestId('before-review-count')).toHaveTextContent('2'))
    await waitFor(() => expect(screen.getByTestId('preview-count')).toHaveTextContent('2'))

    fireEvent.click(screen.getByTestId('select-media-before-1'))

    expect(screen.getByTestId('selected-media-id')).toHaveTextContent('media-before-1')

    unmount()

    expect(globalThis.URL.revokeObjectURL).toHaveBeenCalledWith('blob:media-before-1')
    expect(globalThis.URL.revokeObjectURL).toHaveBeenCalledWith('blob:media-before-2')
  })

  test('confirms foreman before review and refreshes workflow', async () => {
    const refreshForemanWorkflow = vi.fn<ForemanReviewMediaArgs['refreshForemanWorkflow']>().mockResolvedValue(undefined)
    const decideOrderV2ForemanBeforeDecision = vi
      .fn<ForemanReviewMediaApi['decideOrderV2ForemanBeforeDecision']>()
      .mockResolvedValue(undefined)

    render(
      <UseForemanReviewMediaHarness
        refreshForemanWorkflow={refreshForemanWorkflow}
        decideOrderV2ForemanBeforeDecision={decideOrderV2ForemanBeforeDecision}
      />,
    )

    fireEvent.click(screen.getByTestId('confirm-before-review'))

    await waitFor(() => expect(decideOrderV2ForemanBeforeDecision).toHaveBeenCalledWith('order-1',
      {
        decision: 'approved',
        note: '',
      },
    ))
    await waitFor(() => expect(refreshForemanWorkflow).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByTestId('is-confirming')).toHaveTextContent('false'))
    expect(screen.getByTestId('error')).toHaveTextContent('')
  })
})
