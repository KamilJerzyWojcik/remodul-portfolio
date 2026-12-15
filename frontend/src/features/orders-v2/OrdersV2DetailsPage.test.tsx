import { screen, waitFor } from '@testing-library/react'
import {
  getOrderV2Mock,
  makeSpecialistStage2Details,
  renderOrdersV2DetailsPage,
  setOrdersRole,
  setupOrdersV2DetailsPageTest,
  startRealtimeConnectionMock,
} from './ordersV2DetailsPageTestHarness'

describe('OrdersV2DetailsPage shell', () => {
  beforeEach(() => {
    setupOrdersV2DetailsPageTest()
  })

  test('renders non-coordinator details shell without coordinator legacy widgets', async () => {
    setOrdersRole('Specjalista')

    renderOrdersV2DetailsPage({
      details: makeSpecialistStage2Details(),
    })

    await waitFor(() => expect(screen.getByTestId('orders-v2-details-page')).toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-stage2-panel')).toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-coordinator-command-center')).not.toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-stage2-panel-coordinator')).not.toBeInTheDocument()
    expect(startRealtimeConnectionMock).not.toHaveBeenCalled()
  })

  test('shows error state when details loading fails', async () => {
    getOrderV2Mock.mockRejectedValueOnce(new Error('boom'))

    renderOrdersV2DetailsPage()

    await waitFor(() => expect(screen.getByTestId('orders-v2-details-error')).toBeInTheDocument())
    expect(screen.getByTestId('orders-v2-details-error')).toHaveTextContent('UNKNOWN_ERROR')
  })

})
