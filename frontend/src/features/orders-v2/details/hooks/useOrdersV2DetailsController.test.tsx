import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useOrdersV2DetailsController } from './useOrdersV2DetailsController'

type DetailsControllerApi = NonNullable<Parameters<typeof useOrdersV2DetailsController>[0]['api']>
type CreateRealtimeConnection = NonNullable<Parameters<typeof useOrdersV2DetailsController>[0]['createRealtimeConnection']>

function makeOrderState(overrides?: Record<string, unknown>) {
  return {
    orderId: 'order-1',
    orderNumber: 'ZL-1',
    executionDate: '2026-03-05',
    location: 'Warszawa',
    formStage: 'WRealizacji',
    businessStatus: 'DoUzupelnienia',
    exceptionMode: false,
    awaitingExceptionDecision: false,
    subcontractorAssigned: false,
    crewStatus: 'Pending',
    coordinatorContact: null,
    ...overrides,
  }
}

function makeHistoryEntry(overrides?: Record<string, unknown>) {
  return {
    historyEntryId: 'h-1',
    orderId: 'order-1',
    eventType: 'OrderSubmitted',
    actorRole: 'Specjalista',
    occurredAt: '2026-03-05T09:00:00.000Z',
    payload: null,
    ...overrides,
  }
}

function makeForemanWorkflow(overrides?: Record<string, unknown>) {
  return {
    orderId: 'order-1',
    foremanWorkflowStatus: 'W_REALIZACJI',
    nextAction: 'CheckStatus',
    foremanCompletionState: 'in_progress',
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
      total: 0,
      before: 0,
      during: 0,
      after: 0,
      issueTowar: 0,
      issueScope: 0,
      latest: [],
    },
    ...overrides,
  }
}

function UseOrdersV2DetailsControllerHarness({  orderId = 'order-1',
  isCoordinator = false,
  createRealtimeConnection = vi.fn(() => ({
    start: vi.fn().mockResolvedValue(undefined),
    startActorInbox: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
  })),
  getOrderV2 = vi.fn().mockResolvedValue(makeOrderState()),
  listOrderV2History = vi.fn().mockResolvedValue([makeHistoryEntry()]),
  getOrderV2ForemanWorkflow = vi.fn().mockResolvedValue(makeForemanWorkflow()),
}: {  orderId?: string
  isCoordinator?: boolean
  createRealtimeConnection?: CreateRealtimeConnection
  getOrderV2?: ReturnType<typeof vi.fn>
  listOrderV2History?: ReturnType<typeof vi.fn>
  getOrderV2ForemanWorkflow?: ReturnType<typeof vi.fn>
}) {
  const state = useOrdersV2DetailsController({
    orderId,
    isCoordinator,
    api: {
      getOrderV2,
      listOrderV2History,
      getOrderV2ForemanWorkflow,
    } as DetailsControllerApi,
    createRealtimeConnection,
  })

  return (
    <div>
      <div data-testid="details-order-id">{state.details?.orderId ?? ''}</div>
      <div data-testid="error">{state.error ?? ''}</div>
      <div data-testid="history-count">{String(state.history.length)}</div>
      <div data-testid="workflow-order-id">{state.foremanWorkflow?.orderId ?? ''}</div>
      <button
        type="button"
        data-testid="refresh-data"
        onClick={() => {
          void state.refreshDetailsAndHistory()
        }}
      >
        refresh data
      </button>
      <button
        type="button"
        data-testid="refresh-workflow"
        onClick={() => {
          void state.refreshForemanWorkflow()
        }}
      >
        refresh workflow
      </button>
    </div>
  )
}

describe('useOrdersV2DetailsController', () => {
  test('loads details, history and coordinator workflow, then refreshes them', async () => {
    const getOrderV2 = vi.fn().mockResolvedValueOnce(makeOrderState())
    const listOrderV2History = vi.fn().mockResolvedValueOnce([makeHistoryEntry()])
    const getOrderV2ForemanWorkflow = vi.fn().mockResolvedValueOnce(makeForemanWorkflow())

    render(
      <UseOrdersV2DetailsControllerHarness
        isCoordinator
        getOrderV2={getOrderV2}
        listOrderV2History={listOrderV2History}
        getOrderV2ForemanWorkflow={getOrderV2ForemanWorkflow}
      />,
    )

    await waitFor(() => expect(getOrderV2).toHaveBeenCalledWith('order-1'))
    await waitFor(() => expect(listOrderV2History).toHaveBeenCalledWith('order-1'))
    await waitFor(() => expect(getOrderV2ForemanWorkflow).toHaveBeenCalledWith('order-1'))
    expect(screen.getByTestId('details-order-id')).toHaveTextContent('order-1')
    expect(screen.getByTestId('history-count')).toHaveTextContent('1')
    expect(screen.getByTestId('workflow-order-id')).toHaveTextContent('order-1')

    getOrderV2.mockResolvedValueOnce(makeOrderState({ orderId: 'order-2', orderNumber: 'ZL-2' }))
    listOrderV2History.mockResolvedValueOnce([
      makeHistoryEntry({ historyEntryId: 'h-2', orderId: 'order-2' }),
      makeHistoryEntry({ historyEntryId: 'h-3', orderId: 'order-2' }),
    ])
    getOrderV2ForemanWorkflow.mockResolvedValueOnce(makeForemanWorkflow({ orderId: 'order-2' }))

    fireEvent.click(screen.getByTestId('refresh-data'))
    await waitFor(() => expect(screen.getByTestId('details-order-id')).toHaveTextContent('order-2'))
    expect(screen.getByTestId('history-count')).toHaveTextContent('2')

    fireEvent.click(screen.getByTestId('refresh-workflow'))
    await waitFor(() => expect(screen.getByTestId('workflow-order-id')).toHaveTextContent('order-2'))
  })

  test('sets error and clears details when details loading fails', async () => {
    const getOrderV2 = vi.fn().mockRejectedValue(new Error('boom'))
    const listOrderV2History = vi.fn().mockResolvedValue([])

    render(
      <UseOrdersV2DetailsControllerHarness
        getOrderV2={getOrderV2}
        listOrderV2History={listOrderV2History}
      />,
    )

    await waitFor(() => expect(screen.getByTestId('error')).toHaveTextContent('UNKNOWN_ERROR'))
    expect(screen.getByTestId('details-order-id')).toHaveTextContent('')
    expect(screen.getByTestId('history-count')).toHaveTextContent('0')
    expect(screen.getByTestId('workflow-order-id')).toHaveTextContent('')
  })

  test('realtime order change refreshes details, history and workflow once for a burst', async () => {
    let emitOrderChanged: ((event: { orderId: string; changeKind: string }) => void) | null = null
    const stop = vi.fn().mockResolvedValue(undefined)
    const createRealtimeConnection = vi.fn(() => ({
      start: vi.fn().mockImplementation(async (_orderId: string, onOrderChanged: (event: { orderId: string; changeKind: string }) => void) => {
        emitOrderChanged = onOrderChanged
      }),
      startActorInbox: vi.fn().mockResolvedValue(undefined),
      stop,
    }))
    const getOrderV2 = vi.fn()
      .mockResolvedValueOnce(makeOrderState())
      .mockResolvedValueOnce(makeOrderState({ orderId: 'order-2', orderNumber: 'ZL-2' }))
    const listOrderV2History = vi.fn()
      .mockResolvedValueOnce([makeHistoryEntry()])
      .mockResolvedValueOnce([makeHistoryEntry({ historyEntryId: 'h-2' }), makeHistoryEntry({ historyEntryId: 'h-3' })])
    const getOrderV2ForemanWorkflow = vi.fn()
      .mockResolvedValueOnce(makeForemanWorkflow())
      .mockResolvedValueOnce(makeForemanWorkflow({ orderId: 'order-2' }))

    render(
      <UseOrdersV2DetailsControllerHarness
        isCoordinator
        createRealtimeConnection={createRealtimeConnection}
        getOrderV2={getOrderV2}
        listOrderV2History={listOrderV2History}
        getOrderV2ForemanWorkflow={getOrderV2ForemanWorkflow}
      />,
    )

    await waitFor(() => expect(createRealtimeConnection).toHaveBeenCalledWith())
    await waitFor(() => expect(screen.getByTestId('details-order-id')).toHaveTextContent('order-1'))
    await waitFor(() => expect(emitOrderChanged).not.toBeNull())

    if (emitOrderChanged === null) {
      throw new Error('realtime order change handler was not captured')
    }

    const emitOrderChangedHandler = emitOrderChanged as (event: { orderId: string; changeKind: string }) => void

    emitOrderChangedHandler({ orderId: 'order-1', changeKind: 'workflow' })
    emitOrderChangedHandler({ orderId: 'order-1', changeKind: 'workflow' })
    emitOrderChangedHandler({ orderId: 'order-99', changeKind: 'workflow' })

    await waitFor(() => expect(screen.getByTestId('details-order-id')).toHaveTextContent('order-2'))
    expect(screen.getByTestId('history-count')).toHaveTextContent('2')
    expect(screen.getByTestId('workflow-order-id')).toHaveTextContent('order-2')
    expect(getOrderV2).toHaveBeenCalledTimes(2)
    expect(listOrderV2History).toHaveBeenCalledTimes(2)
    expect(getOrderV2ForemanWorkflow).toHaveBeenCalledTimes(2)
  })

  test('realtime order change can refresh workflow for multiple sequential events', async () => {
    let emitOrderChanged: ((event: { orderId: string; changeKind: string }) => void) | null = null
    const createRealtimeConnection = vi.fn(() => ({
      start: vi.fn().mockImplementation(async (_orderId: string, onOrderChanged: (event: { orderId: string; changeKind: string }) => void) => {
        emitOrderChanged = onOrderChanged
      }),
      startActorInbox: vi.fn().mockResolvedValue(undefined),
      stop: vi.fn().mockResolvedValue(undefined),
    }))
    const getOrderV2 = vi.fn()
      .mockResolvedValueOnce(makeOrderState())
      .mockResolvedValueOnce(makeOrderState({ orderId: 'order-2' }))
      .mockResolvedValueOnce(makeOrderState({ orderId: 'order-3' }))
    const listOrderV2History = vi.fn()
      .mockResolvedValueOnce([makeHistoryEntry()])
      .mockResolvedValueOnce([makeHistoryEntry({ historyEntryId: 'h-2', orderId: 'order-2' })])
      .mockResolvedValueOnce([makeHistoryEntry({ historyEntryId: 'h-3', orderId: 'order-3' })])
    const getOrderV2ForemanWorkflow = vi.fn()
      .mockResolvedValueOnce(makeForemanWorkflow())
      .mockResolvedValueOnce(makeForemanWorkflow({ orderId: 'order-2' }))
      .mockResolvedValueOnce(makeForemanWorkflow({ orderId: 'order-3' }))

    render(
      <UseOrdersV2DetailsControllerHarness
        isCoordinator
        createRealtimeConnection={createRealtimeConnection}
        getOrderV2={getOrderV2}
        listOrderV2History={listOrderV2History}
        getOrderV2ForemanWorkflow={getOrderV2ForemanWorkflow}
      />,
    )

    await waitFor(() => expect(emitOrderChanged).not.toBeNull())

    if (emitOrderChanged === null) {
      throw new Error('realtime order change handler was not captured')
    }

    const emitOrderChangedHandler = emitOrderChanged as (event: { orderId: string; changeKind: string }) => void

    emitOrderChangedHandler({ orderId: 'order-1', changeKind: 'workflow' })
    await waitFor(() => expect(screen.getByTestId('workflow-order-id')).toHaveTextContent('order-2'))

    emitOrderChangedHandler({ orderId: 'order-1', changeKind: 'workflow' })
    await waitFor(() => expect(screen.getByTestId('workflow-order-id')).toHaveTextContent('order-3'))

    expect(getOrderV2).toHaveBeenCalledTimes(3)
    expect(listOrderV2History).toHaveBeenCalledTimes(3)
    expect(getOrderV2ForemanWorkflow).toHaveBeenCalledTimes(3)
  })
})
