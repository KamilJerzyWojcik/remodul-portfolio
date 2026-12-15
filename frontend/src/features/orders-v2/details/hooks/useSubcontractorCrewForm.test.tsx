import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import type { OrdersV2HistoryItem, OrdersV2State, OrdersV2Worker } from '../../ordersV2Api'
import { useSubcontractorCrewForm } from './useSubcontractorCrewForm'

type SubcontractorCrewApi = NonNullable<Parameters<typeof useSubcontractorCrewForm>[0]['api']>
type RefreshDetailsAndHistory = Parameters<typeof useSubcontractorCrewForm>[0]['refreshDetailsAndHistory']

function makeWorkers(): OrdersV2Worker[] {
  return [
    {
      workerId: 'worker-sub-1',
      subcontractorId: 'sub-1',
      firstName: 'Ala',
      lastName: 'Monter',
      phone: '+48 700 111 222',
      email: 'ala@example.com',
      isActive: true,
    },
    {
      workerId: 'worker-sub-2',
      subcontractorId: 'sub-1',
      firstName: 'Ola',
      lastName: 'Monter',
      phone: '+48 700 111 223',
      email: 'ola@example.com',
      isActive: true,
    },
  ]
}

function makeHistory(overrides?: Partial<OrdersV2HistoryItem>): OrdersV2HistoryItem[] {
  return [{
    historyEntryId: 'history-1',
    orderId: 'order-1',
    eventType: 'CrewCompletedBySubcontractor',
    actorRole: 'Podwykonawca',
    occurredAt: '2026-03-05T12:00:00.000Z',
    payload: {
      foremanWorkerId: 'worker-sub-1',
      workerIds: ['worker-sub-1', 'worker-sub-2'],
    },
    ...overrides,
  }]
}

function makeDetails(overrides?: Partial<OrdersV2State>): OrdersV2State {
  return {
    orderId: 'order-1',
    orderNumber: 'ZL-1',
    executionDate: '2026-03-05',
    location: 'Warszawa',
    clientCompanyName: 'Klient Tenant',
    contractorCompanyName: 'Wykonawca Tenant',
    formStage: 'WRealizacji',
    businessStatus: 'WRealizacji',
    exceptionMode: false,
    awaitingExceptionDecision: false,
    subcontractorAssigned: true,
    crewStatus: 'Pending',
    coordinatorContact: null,
    ...overrides,
  }
}

function UseSubcontractorCrewFormHarness({
  initialDetails,
  history,
  orderId = 'order-1',
  isSubcontractor = true,
  refreshDetailsAndHistory = vi.fn<RefreshDetailsAndHistory>().mockResolvedValue(undefined),
  listOrderWorkers = vi.fn().mockResolvedValue(makeWorkers()),
  completeOrderV2Crew = vi.fn().mockResolvedValue({}),
}: {
  initialDetails?: OrdersV2State | null
  history?: OrdersV2HistoryItem[]
  orderId?: string
  isSubcontractor?: boolean
  refreshDetailsAndHistory?: RefreshDetailsAndHistory
  listOrderWorkers?: ReturnType<typeof vi.fn>
  completeOrderV2Crew?: ReturnType<typeof vi.fn>
}) {
  const [details] = useState<OrdersV2State | null>(() => initialDetails ?? makeDetails())
  const [stableHistory] = useState<OrdersV2HistoryItem[]>(() => history ?? [])
  const state = useSubcontractorCrewForm({
    orderId,
    isSubcontractor,
    details,
    history: stableHistory,
    refreshDetailsAndHistory,
    api: {
      listOrderWorkers,
      completeOrderV2Crew,
    } as SubcontractorCrewApi,
  })

  return (
    <div>
      <div data-testid="worker-count">{state.workers.length}</div>
      <div data-testid="is-editing">{String(state.isEditing)}</div>
      <div data-testid="is-completed">{String(state.completed)}</div>
      <div data-testid="crew-error">{state.error ?? ''}</div>
      <div data-testid="selected-worker-ids">{state.workerIds.join(',')}</div>
      <div data-testid="foreman-worker-id">{state.foremanWorkerId}</div>
      <div data-testid="foreman-label">{state.foremanLabel}</div>
      <div data-testid="worker-labels">{state.workerLabels}</div>
      <button
        type="button"
        data-testid="toggle-worker-1"
        onClick={() => {
          state.toggleWorker('worker-sub-1')
        }}
      >
        toggle worker 1
      </button>
      <button
        type="button"
        data-testid="toggle-worker-2"
        onClick={() => {
          state.toggleWorker('worker-sub-2')
        }}
      >
        toggle worker 2
      </button>
      <button
        type="button"
        data-testid="set-foreman-1"
        onClick={() => {
          state.setForemanWorkerId('worker-sub-1')
        }}
      >
        set foreman
      </button>
      <button
        type="button"
        data-testid="edit"
        onClick={() => {
          state.enterEditMode()
        }}
      >
        edit
      </button>
      <button
        type="button"
        data-testid="confirm"
        onClick={() => {
          void state.confirmCrew()
        }}
      >
        confirm
      </button>
    </div>
  )
}

describe('useSubcontractorCrewForm', () => {
  test('loads subcontractor workers and confirms crew selection', async () => {
    const refreshDetailsAndHistory = vi.fn<RefreshDetailsAndHistory>().mockResolvedValue(undefined)
    const completeOrderV2Crew = vi.fn().mockResolvedValue({})

    render(
      <UseSubcontractorCrewFormHarness
        refreshDetailsAndHistory={refreshDetailsAndHistory}
        completeOrderV2Crew={completeOrderV2Crew}
      />,
    )

    await waitFor(() => expect(screen.getByTestId('worker-count')).toHaveTextContent('2'))
    fireEvent.click(screen.getByTestId('toggle-worker-1'))
    fireEvent.click(screen.getByTestId('toggle-worker-2'))
    fireEvent.click(screen.getByTestId('set-foreman-1'))
    fireEvent.click(screen.getByTestId('confirm'))

    await waitFor(() => expect(completeOrderV2Crew).toHaveBeenCalledWith('order-1',
      'worker-sub-1',
      ['worker-sub-1', 'worker-sub-2'],
    ))
    expect(refreshDetailsAndHistory).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByTestId('is-editing')).toHaveTextContent('false'))
    expect(screen.getByTestId('is-completed')).toHaveTextContent('true')
  })

  test('hydrates readonly labels from completed crew history and allows re-entering edit mode', async () => {
    render(
      <UseSubcontractorCrewFormHarness
        initialDetails={makeDetails({ crewStatus: 'Completed' })}
        history={makeHistory()}
      />,
    )

    await waitFor(() => expect(screen.getByTestId('worker-count')).toHaveTextContent('2'))
    await waitFor(() => expect(screen.getByTestId('is-editing')).toHaveTextContent('false'))
    expect(screen.getByTestId('is-completed')).toHaveTextContent('true')
    expect(screen.getByTestId('foreman-label')).toHaveTextContent('Ala Monter')
    expect(screen.getByTestId('worker-labels')).toHaveTextContent('Ala Monter, Ola Monter')

    fireEvent.click(screen.getByTestId('edit'))

    await waitFor(() => expect(screen.getByTestId('is-editing')).toHaveTextContent('true'))
    expect(screen.getByTestId('is-completed')).toHaveTextContent('false')
  })

  test('surfaces API error when crew confirmation fails', async () => {
    const completeOrderV2Crew = vi.fn().mockRejectedValue(new Error('Crew required'))

    render(
      <UseSubcontractorCrewFormHarness
        completeOrderV2Crew={completeOrderV2Crew}
      />,
    )

    await waitFor(() => expect(screen.getByTestId('worker-count')).toHaveTextContent('2'))
    fireEvent.click(screen.getByTestId('confirm'))

    await waitFor(() => expect(screen.getByTestId('crew-error')).toHaveTextContent('Crew required'))
    expect(screen.getByTestId('is-editing')).toHaveTextContent('true')
    expect(screen.getByTestId('is-completed')).toHaveTextContent('false')
  })
})
