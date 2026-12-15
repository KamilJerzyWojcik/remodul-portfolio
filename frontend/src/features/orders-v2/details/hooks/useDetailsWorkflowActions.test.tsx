import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import type { OrdersV2State } from '../../ordersV2Api'
import { useDetailsWorkflowActions } from './useDetailsWorkflowActions'

type DetailsWorkflowActionsArgs = Parameters<typeof useDetailsWorkflowActions>[0]
type DetailsWorkflowActionsApi = NonNullable<DetailsWorkflowActionsArgs['api']>

function makeDetails(overrides?: Partial<OrdersV2State>): OrdersV2State {
  return {
    orderId: 'order-1',
    orderNumber: 'ZL-1',
    executionDate: '2026-03-05',
    location: 'Warszawa',
    clientCompanyName: 'Klient Tenant',
    contractorCompanyName: 'Wykonawca Tenant',
    formStage: 'ZbieranieInformacji',
    businessStatus: 'DoUzupelnienia',
    exceptionMode: false,
    awaitingExceptionDecision: false,
    subcontractorAssigned: false,
    crewStatus: 'Pending',
    coordinatorContact: null,
    ...overrides,
  }
}

function UseDetailsWorkflowActionsHarness({
  canIssueInvoice = true,
  transitionOrderV2 = vi
    .fn<DetailsWorkflowActionsApi['transitionOrderV2']>()
    .mockResolvedValue(makeDetails({ businessStatus: 'WRealizacji' })),
  decideOrderV2Exception = vi
    .fn<DetailsWorkflowActionsApi['decideOrderV2Exception']>()
    .mockResolvedValue(makeDetails({ awaitingExceptionDecision: false })),
  refreshDetailsAndHistory = vi.fn<DetailsWorkflowActionsArgs['refreshDetailsAndHistory']>().mockResolvedValue(undefined),
}: {
  canIssueInvoice?: boolean
  transitionOrderV2?: DetailsWorkflowActionsApi['transitionOrderV2']
  decideOrderV2Exception?: DetailsWorkflowActionsApi['decideOrderV2Exception']
  refreshDetailsAndHistory?: DetailsWorkflowActionsArgs['refreshDetailsAndHistory']
}) {
  const [details, setDetails] = useState<OrdersV2State | null>(() => makeDetails())
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const actions = useDetailsWorkflowActions({    orderId: 'order-1',
    canIssueInvoice,
    setDetails,
    refreshDetailsAndHistory,
    setSettlementError: setError,
    setIsSavingSettlement: setIsSaving,
    api: {
      transitionOrderV2,
      decideOrderV2Exception,
    },
  })

  return (
    <div>
      <div data-testid="business-status">{details?.businessStatus ?? ''}</div>
      <div data-testid="error">{error ?? ''}</div>
      <div data-testid="is-saving">{String(isSaving)}</div>
      <button
        type="button"
        data-testid="start-execution"
        onClick={() => {
          void actions.startExecution()
        }}
      >
        start
      </button>
      <button
        type="button"
        data-testid="mark-invoice-issued"
        onClick={() => {
          void actions.markInvoiceIssued()
        }}
      >
        invoice
      </button>
      <button
        type="button"
        data-testid="approve-exception"
        onClick={() => {
          void actions.approveException()
        }}
      >
        approve
      </button>
    </div>
  )
}

describe('useDetailsWorkflowActions', () => {
  test('runs transition actions with saving state and refresh', async () => {
    const transitionOrderV2 = vi
      .fn<DetailsWorkflowActionsApi['transitionOrderV2']>()
      .mockResolvedValue(makeDetails({ businessStatus: 'WRealizacji' }))
    const refreshDetailsAndHistory = vi.fn<DetailsWorkflowActionsArgs['refreshDetailsAndHistory']>().mockResolvedValue(undefined)

    render(
      <UseDetailsWorkflowActionsHarness
        transitionOrderV2={transitionOrderV2}
        refreshDetailsAndHistory={refreshDetailsAndHistory}
      />,
    )

    fireEvent.click(screen.getByTestId('start-execution'))

    expect(screen.getByTestId('is-saving')).toHaveTextContent('true')

    await waitFor(() => expect(transitionOrderV2).toHaveBeenCalledWith('order-1', 'StartExecution'))
    await waitFor(() => expect(refreshDetailsAndHistory).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByTestId('business-status')).toHaveTextContent('WRealizacji'))
    await waitFor(() => expect(screen.getByTestId('is-saving')).toHaveTextContent('false'))
  })

  test('skips invoice issuing when blocked and maps exception errors', async () => {
    const transitionOrderV2 = vi
      .fn<DetailsWorkflowActionsApi['transitionOrderV2']>()
      .mockResolvedValue(makeDetails({ businessStatus: 'FakturaWystawiona' }))
    const decideOrderV2Exception = vi
      .fn<DetailsWorkflowActionsApi['decideOrderV2Exception']>()
      .mockRejectedValue({ code: 'EXC_FAIL' })

    render(
      <UseDetailsWorkflowActionsHarness
        canIssueInvoice={false}
        transitionOrderV2={transitionOrderV2}
        decideOrderV2Exception={decideOrderV2Exception}
      />,
    )

    fireEvent.click(screen.getByTestId('mark-invoice-issued'))
    fireEvent.click(screen.getByTestId('approve-exception'))

    expect(transitionOrderV2).not.toHaveBeenCalled()
    await waitFor(() => expect(decideOrderV2Exception).toHaveBeenCalledWith('order-1', 'Approved'))
    await waitFor(() => expect(screen.getByTestId('error')).toHaveTextContent('EXC_FAIL'))
  })
})
