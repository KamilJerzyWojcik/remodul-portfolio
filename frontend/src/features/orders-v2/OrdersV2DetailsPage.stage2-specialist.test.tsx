import { fireEvent, screen, waitFor } from '@testing-library/react'
import {
  getOrderV2Mock,
  makeSpecialistStage2Details,
  renderOrdersV2DetailsPage,
  setOrdersRole,
  setupOrdersV2DetailsPageTest,
  updateOrderV2StageMock,
} from './ordersV2DetailsPageTestHarness'

function makeFilledSpecialistStage2Details(overrides: Parameters<typeof makeSpecialistStage2Details>[0] = {}) {
  return makeSpecialistStage2Details({
    stageData: {
      initialization: {},
      dataCollection: {
        specialistTechnical: {
          activityDescription: 'Likwidacja',
          keysLocation: 'U ochrony',
          oldTechnologyPdf: 'C:\\RemodulFiles\\order-1\\old-tech.pdf',
          newTechnologyPdf: 'C:\\RemodulFiles\\order-1\\new-tech.pdf',
          workGuidelines: 'Maska FFP2',
          copperInstallationScope: 'Zakres 1',
          aggregatesLocation: 'Dach',
          crewWorkLimitations: '08-16',
          itemsToTake: 'Rury',
          warehouseTransportRequired: false,
          itemsToWarehouse: '',
          warehousemanId: '',
          warehousemanName: '',
          additionalInformation: '',
          complete: true,
        },
        coordinatorCrew: {},
      },
      execution: {
        demolitionAmount: '',
        workDocumentationPdf: '',
        workDocumentationFileName: '',
        workDocumentationStoredPath: '',
        generatedWorkDocumentationPdf: null,
        workDocumentationApproval: null,
        sealedWorkDocumentationPdf: null,
        executionStartedAt: null,
        executionDoneAt: null,
      },
      invoice: {
        invoiceIssued: '',
        workDocumentationPdf: '',
        workDocumentationFileName: '',
        workDocumentationStoredPath: '',
        generatedWorkDocumentationPdf: null,
        workDocumentationApproval: null,
        sealedWorkDocumentationPdf: null,
      },
    },
    ...overrides,
  })
}

describe('OrdersV2DetailsPage stage2 specialist', () => {
  beforeEach(() => {
    setupOrdersV2DetailsPageTest()
    setOrdersRole('Specjalista')
  })

  test('saves partial specialist data, keeps edit mode and shows missing summary', async () => {
    const partialState = makeSpecialistStage2Details({
      orderId: 'order-partial-1',
      orderNumber: 'ZL-PARTIAL-1',
      stageData: {
        initialization: {},
        dataCollection: {
          specialistTechnical: {
            activityDescription: '',
            keysLocation: '',
            oldTechnologyPdf: '',
            newTechnologyPdf: '',
            workGuidelines: '',
            copperInstallationScope: '',
            aggregatesLocation: '',
            crewWorkLimitations: '',
            itemsToTake: '',
            warehouseTransportRequired: false,
            itemsToWarehouse: '',
            warehousemanId: '',
            warehousemanName: '',
            additionalInformation: '',
            complete: false,
          },
          coordinatorCrew: {},
        },
      },
    })
    updateOrderV2StageMock.mockResolvedValueOnce(partialState)

    renderOrdersV2DetailsPage({
      detailsSequence: [partialState, partialState],
    })

    await waitFor(() => expect(screen.getByTestId('orders-v2-stage2-panel')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('orders-v2-technical-save'))

    await waitFor(() => expect(updateOrderV2StageMock).toHaveBeenCalledTimes(1))
    expect(screen.getByTestId('orders-v2-stage2-panel')).toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-stage2-panel-specialist-readonly')).not.toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-technical-missing-summary')).toHaveTextContent('ordersV2.details.missingFieldsSummaryTitle')
  })

  test('submits specialist stage payload from page flow', async () => {
    const readonlyState = makeFilledSpecialistStage2Details({
      orderId: 'order-complete-1',
      orderNumber: 'ZL-COMPLETE-1',
    })
    updateOrderV2StageMock.mockResolvedValueOnce(readonlyState)

    renderOrdersV2DetailsPage({
      detailsSequence: [readonlyState, readonlyState],
    })

    await waitFor(() => expect(screen.getByTestId('orders-v2-stage2-edit')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('orders-v2-stage2-edit'))
    await waitFor(() => expect(screen.getByTestId('orders-v2-stage2-panel')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('orders-v2-technical-save'))

    await waitFor(() => expect(updateOrderV2StageMock).toHaveBeenCalledTimes(1))
    const [orderId, stage, payload] = updateOrderV2StageMock.mock.calls[0] ?? []

    expect(orderId).toBe('order-complete-1')
    expect(stage).toBe('ZbieranieInformacji')
    expect(payload).toEqual(expect.objectContaining({
      activityDescription: 'Likwidacja',
      keysLocation: 'U ochrony',
      workGuidelines: 'Maska FFP2',
      warehouseTransportRequired: false,
    }))
    expect(payload).not.toHaveProperty('oldTechnologyPdf')
    expect(payload).not.toHaveProperty('newTechnologyPdf')
    await waitFor(() => expect(getOrderV2Mock).toHaveBeenCalledTimes(2))
  })
})
