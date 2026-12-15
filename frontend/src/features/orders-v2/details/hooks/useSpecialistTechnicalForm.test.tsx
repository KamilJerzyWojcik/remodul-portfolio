import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import type { TechnicalSnapshot } from '../../detailsPresentation'
import type { OrdersV2InitializationStageData, OrdersV2State } from '../../ordersV2Api'
import { useSpecialistTechnicalForm } from './useSpecialistTechnicalForm'

const saveBlobAsFileMock = vi.fn()
type SpecialistTechnicalFormApi = NonNullable<Parameters<typeof useSpecialistTechnicalForm>[0]['api']>
type RefreshDetailsAndHistory = Parameters<typeof useSpecialistTechnicalForm>[0]['refreshDetailsAndHistory']

vi.mock('../../../../shared/api/fileDownload', () => ({
  saveBlobAsFile: (...args: unknown[]) => saveBlobAsFileMock(...args),
}))

function makeTechnicalSnapshot(overrides?: Partial<TechnicalSnapshot>): TechnicalSnapshot {
  return {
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
    warehouseRequestedObjects: [],
    additionalTechnicalAttachments: [],
    additionalInformation: '',
    ...overrides,
  }
}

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

function makeInitializationStageData(
  overrides?: Partial<OrdersV2InitializationStageData>,
): OrdersV2InitializationStageData {
  return {
    location: 'Warszawa',
    sapNumber: 'SAP-1',
    partnerId: 'partner-1',
    specialistAccountId: 'specialist-1',
    ...overrides,
  }
}

function UseSpecialistTechnicalFormHarness({
  initialDetails,
  technicalSnapshot,
  orderId = 'order-1',
  isSpecialist = true,
  refreshDetailsAndHistory = vi.fn<RefreshDetailsAndHistory>().mockResolvedValue(undefined),
  updateOrderV2Stage = vi.fn().mockResolvedValue(makeDetails()),
  uploadOrderV2TechnicalPdf = vi.fn().mockResolvedValue(makeDetails()),
  downloadOrderV2TechnicalPdf = vi.fn().mockResolvedValue({
    blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
    fileName: 'downloaded.pdf',
  }),
  uploadOrderV2AggregatesLocationEvidence = vi.fn().mockResolvedValue(makeDetails()),
  downloadOrderV2AggregatesLocationEvidence = vi.fn().mockResolvedValue({
    blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
    fileName: 'aggregates-location.pdf',
  }),
  deleteOrderV2AggregatesLocationEvidence = vi.fn().mockResolvedValue(makeDetails()),
  uploadOrderV2TechnicalAdditionalAttachment = vi.fn().mockResolvedValue(makeDetails()),
  downloadOrderV2TechnicalAdditionalAttachment = vi.fn().mockResolvedValue({
    blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
    fileName: 'additional.pdf',
  }),
  deleteOrderV2TechnicalAdditionalAttachment = vi.fn().mockResolvedValue(makeDetails()),
  listWarehousemen = vi.fn().mockResolvedValue([]),
  listWarehouseDeliveryObjectCatalog = vi.fn().mockResolvedValue([]),
}: {
  initialDetails?: OrdersV2State | null
  technicalSnapshot?: TechnicalSnapshot
  orderId?: string
  isSpecialist?: boolean
  refreshDetailsAndHistory?: RefreshDetailsAndHistory
  updateOrderV2Stage?: ReturnType<typeof vi.fn>
  uploadOrderV2TechnicalPdf?: ReturnType<typeof vi.fn>
  downloadOrderV2TechnicalPdf?: ReturnType<typeof vi.fn>
  uploadOrderV2AggregatesLocationEvidence?: ReturnType<typeof vi.fn>
  downloadOrderV2AggregatesLocationEvidence?: ReturnType<typeof vi.fn>
  deleteOrderV2AggregatesLocationEvidence?: ReturnType<typeof vi.fn>
  uploadOrderV2TechnicalAdditionalAttachment?: ReturnType<typeof vi.fn>
  downloadOrderV2TechnicalAdditionalAttachment?: ReturnType<typeof vi.fn>
  deleteOrderV2TechnicalAdditionalAttachment?: ReturnType<typeof vi.fn>
  listWarehousemen?: ReturnType<typeof vi.fn>
  listWarehouseDeliveryObjectCatalog?: ReturnType<typeof vi.fn>
}) {
  const [details, setDetails] = useState<OrdersV2State | null>(() => initialDetails ?? makeDetails())
  const [stableTechnicalSnapshot] = useState<TechnicalSnapshot>(() => technicalSnapshot ?? makeTechnicalSnapshot())
  const [stableApi] = useState<SpecialistTechnicalFormApi>(() => ({
    updateOrderV2Stage,
    uploadOrderV2TechnicalPdf,
    downloadOrderV2TechnicalPdf,
    uploadOrderV2AggregatesLocationEvidence,
    downloadOrderV2AggregatesLocationEvidence,
    deleteOrderV2AggregatesLocationEvidence,
    uploadOrderV2TechnicalAdditionalAttachment,
    downloadOrderV2TechnicalAdditionalAttachment,
    deleteOrderV2TechnicalAdditionalAttachment,
    listWarehousemen,
    listWarehouseDeliveryObjectCatalog,
  } as SpecialistTechnicalFormApi))
  const state = useSpecialistTechnicalForm({
    orderId,
    isSpecialist,
    details,
    technicalSnapshot: stableTechnicalSnapshot,
    setDetails,
    refreshDetailsAndHistory,
    api: stableApi,
  })

  return (
    <div>
      <div data-testid="keys-location">{state.values.keysLocation}</div>
      <div data-testid="activity-description">{state.values.activityDescription}</div>
      <div data-testid="warehouse-transport-required">{String(state.values.warehouseRequestedObjects.some((item) => item.transportToWarehouse))}</div>
      <div data-testid="warehouseman-id">{state.values.warehousemanId}</div>
      <div data-testid="old-technology-file-name">{state.oldTechnologyFileName}</div>
      <div data-testid="new-technology-file-name">{state.newTechnologyFileName}</div>
      <div data-testid="is-editing">{String(state.isEditing)}</div>
      <div data-testid="is-complete">{String(state.isComplete)}</div>
      <div data-testid="error">{state.error ?? ''}</div>
      <div data-testid="missing-fields">{state.missingFields.join(',')}</div>
      <div data-testid="save-feedback">{state.saveFeedback ?? ''}</div>
      <div data-testid="is-uploading-old">{String(state.isUploadingOldTechnology)}</div>
      <div data-testid="is-uploading-new">{String(state.isUploadingNewTechnology)}</div>
      <div data-testid="additional-attachments-count">{state.values.additionalTechnicalAttachments.length}</div>
      <div data-testid="is-uploading-additional">{String(state.isUploadingAdditionalTechnicalAttachment)}</div>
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
        data-testid="save"
        onClick={() => {
          void state.saveTechnicalStage()
        }}
      >
        save
      </button>
      <button
        type="button"
        data-testid="set-activity-remodeling"
        onClick={() => {
          state.setField('activityDescription', 'Remodeling')
        }}
      >
        set activity remodeling
      </button>
      <button
        type="button"
        data-testid="toggle-warehouse-transport"
        onClick={() => {
          const hasWarehouseBound = state.values.warehouseRequestedObjects.some((item) => item.transportToWarehouse)
          if (hasWarehouseBound) {
            state.setField('warehouseRequestedObjects', [])
          } else {
            state.setField('warehouseRequestedObjects', [{ name: 'Klimatyzacja', quantity: 1, transportToWarehouse: true }])
          }
        }}
      >
        toggle warehouse transport
      </button>
      <button
        type="button"
        data-testid="upload-old"
        onClick={() => {
          void state.uploadTechnicalPdf('old', new File(['%PDF-1.4'], 'old-hook.pdf', { type: 'application/pdf' }))
        }}
      >
        upload old
      </button>
      <button
        type="button"
        data-testid="upload-new"
        onClick={() => {
          void state.uploadTechnicalPdf('new', new File(['%PDF-1.4'], 'new-hook.pdf', { type: 'application/pdf' }))
        }}
      >
        upload new
      </button>
      <button
        type="button"
        data-testid="download-old"
        onClick={() => {
          void state.downloadTechnicalPdf('old', 'fallback-old.pdf')
        }}
      >
        download old
      </button>
      <button
        type="button"
        data-testid="upload-additional"
        onClick={() => {
          void state.uploadAdditionalTechnicalAttachments([
            new File(['%PDF-1.4'], 'additional-hook.pdf', { type: 'application/pdf' }),
          ])
        }}
      >
        upload additional
      </button>
      <button
        type="button"
        data-testid="download-additional"
        onClick={() => {
          void state.downloadAdditionalTechnicalAttachment('attachment-1', 'fallback-additional.pdf')
        }}
      >
        download additional
      </button>
      <button
        type="button"
        data-testid="delete-additional"
        onClick={() => {
          void state.deleteAdditionalTechnicalAttachment('attachment-1')
        }}
      >
        delete additional
      </button>
    </div>
  )
}

describe('useSpecialistTechnicalForm', () => {
  beforeEach(() => {
    saveBlobAsFileMock.mockReset()
  })

  test('hydrates specialist form from history snapshot and starts readonly when snapshot is complete', async () => {
    const technicalSnapshot = makeTechnicalSnapshot({
      activityDescription: 'Likwidacja',
      keysLocation: 'U ochrony',
      oldTechnologyPdf: 'C:\\RemodulFiles\\order-1\\old.pdf',
      newTechnologyPdf: 'C:\\RemodulFiles\\order-1\\new.pdf',
      workGuidelines: 'Maska FFP2',
      copperInstallationScope: 'Pion A',
      aggregatesLocation: 'Dach',
      crewWorkLimitations: '08:00-16:00',
      itemsToTake: 'Rury',
      warehouseTransportRequired: true,
      itemsToWarehouse: 'Agregat',
      warehousemanId: 'warehouseman-1',
      warehousemanName: 'Jan Magazynier',
      warehouseRequestedObjects: [{ name: 'Agregat chlodniczy', quantity: 1 }],
      additionalInformation: 'Kontakt na miejscu',
    })

    render(
      <UseSpecialistTechnicalFormHarness
        initialDetails={makeDetails({ stageData: undefined })}
        technicalSnapshot={technicalSnapshot}
      />,
    )

    await waitFor(() => expect(screen.getByTestId('keys-location')).toHaveTextContent('U ochrony'))
    expect(screen.getByTestId('old-technology-file-name')).toHaveTextContent('old.pdf')
    expect(screen.getByTestId('new-technology-file-name')).toHaveTextContent('new.pdf')
    expect(screen.getByTestId('is-complete')).toHaveTextContent('true')
    expect(screen.getByTestId('is-editing')).toHaveTextContent('false')
  })

  test('marks form incomplete when any warehouse-bound item is present but warehousemanId is missing', async () => {
    const technicalSnapshot = makeTechnicalSnapshot({
      activityDescription: 'Likwidacja',
      keysLocation: 'U ochrony',
      oldTechnologyPdf: 'C:\\RemodulFiles\\order-1\\old.pdf',
      newTechnologyPdf: 'C:\\RemodulFiles\\order-1\\new.pdf',
      workGuidelines: 'Maska FFP2',
      copperInstallationScope: 'Pion A',
      aggregatesLocation: 'Dach',
      crewWorkLimitations: '08:00-16:00',
      itemsToTake: 'Rury',
      warehouseTransportRequired: true,
      itemsToWarehouse: 'Agregat',
      warehousemanId: '',
      warehousemanName: '',
      warehouseRequestedObjects: [{ name: 'Klimatyzacja', quantity: 1, transportToWarehouse: true }],
      additionalInformation: '',
    })

    render(
      <UseSpecialistTechnicalFormHarness
        initialDetails={makeDetails({ stageData: undefined })}
        technicalSnapshot={technicalSnapshot}
      />,
    )

    await waitFor(() => expect(screen.getByTestId('keys-location')).toHaveTextContent('U ochrony'))
    expect(screen.getByTestId('is-complete')).toHaveTextContent('false')
    expect(screen.getByTestId('is-editing')).toHaveTextContent('true')
  })

  test('saveTechnicalStage persists payload, refreshes data and switches to readonly after complete save', async () => {
    const refreshDetailsAndHistory = vi.fn<RefreshDetailsAndHistory>().mockResolvedValue(undefined)
    const updateOrderV2Stage = vi.fn().mockResolvedValue(
      makeDetails({
        stageData: {
          initialization: makeInitializationStageData(),
          dataCollection: {
            specialistTechnical: {
              activityDescription: 'Remodeling',
              keysLocation: 'Portiernia',
              oldTechnologyPdf: 'C:\\RemodulFiles\\order-save-1\\old.pdf',
              newTechnologyPdf: 'C:\\RemodulFiles\\order-save-1\\new.pdf',
              workGuidelines: 'Maska',
              copperInstallationScope: 'Pion A',
              aggregatesLocation: 'Dach',
              crewWorkLimitations: '08:00-16:00',
              itemsToTake: 'Rury',
              warehouseTransportRequired: true,
              itemsToWarehouse: 'Agregat',
              warehousemanId: 'warehouseman-1',
              warehousemanName: 'Jan Magazynier',
              warehouseRequestedObjects: [{ name: 'Agregat chlodniczy', quantity: 1 }],
              additionalInformation: 'Uwagi',
              complete: true,
            },
            coordinatorCrew: {} as never,
          },
          execution: {} as never,
          invoice: {} as never,
        },
      }),
    )

    render(
      <UseSpecialistTechnicalFormHarness
        orderId="order-save-1"
        refreshDetailsAndHistory={refreshDetailsAndHistory}
        updateOrderV2Stage={updateOrderV2Stage}
        listWarehousemen={vi.fn().mockResolvedValue([
          {
            warehousemanId: 'warehouseman-1',
            firstName: 'Jan',
            lastName: 'Magazynier',
            phone: '+48 700 222 111',
            email: 'jan.magazynier@example.com',
            isActive: true,
          },
        ])}
        initialDetails={makeDetails({
          orderId: 'order-save-1',
          stageData: {
            initialization: makeInitializationStageData(),
            dataCollection: {
              specialistTechnical: {
                activityDescription: 'Remodeling',
                keysLocation: 'Portiernia',
                oldTechnologyPdf: 'C:\\RemodulFiles\\order-save-1\\old.pdf',
                newTechnologyPdf: 'C:\\RemodulFiles\\order-save-1\\new.pdf',
                workGuidelines: 'Maska',
                copperInstallationScope: 'Pion A',
                aggregatesLocation: 'Dach',
                crewWorkLimitations: '08:00-16:00',
                itemsToTake: 'Rury',
                warehouseTransportRequired: true,
                itemsToWarehouse: 'Agregat',
                warehousemanId: 'warehouseman-1',
                warehousemanName: 'Jan Magazynier',
                warehouseRequestedObjects: [{ name: 'Agregat chlodniczy', quantity: 1 }],
                additionalInformation: 'Uwagi',
                complete: false,
              },
              coordinatorCrew: {} as never,
            },
            execution: {} as never,
            invoice: {} as never,
          },
        })}
      />,
    )

    await waitFor(() => expect(screen.getByTestId('is-editing')).toHaveTextContent('true'))
    fireEvent.click(screen.getByTestId('save'))

    await waitFor(() => expect(updateOrderV2Stage).toHaveBeenCalledWith('order-save-1',
      'ZbieranieInformacji',
      {
        activityDescription: 'Remodeling',
        keysLocation: 'Portiernia',
        workGuidelines: 'Maska',
        copperInstallationScope: 'Pion A',
        aggregatesLocation: 'Dach',
        aggregatesLocationAttachmentStoredPath: '',
        aggregatesLocationAttachmentFileName: '',
        aggregatesLocationAttachmentContentType: '',
        crewWorkLimitations: '08:00-16:00',
        warehouseTransportRequired: true,
        itemsToWarehouse: 'Agregat',
        warehousemanId: 'warehouseman-1',
        warehousemanName: 'Jan Magazynier',
        warehouseRequestedObjects: [{ name: 'Agregat chlodniczy', quantity: 1, transportToWarehouse: true }],
        additionalInformation: 'Uwagi',
        itemsToTake: '',
      },
    ))
    expect(refreshDetailsAndHistory).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByTestId('save-feedback')).toHaveTextContent('COMPLETE'))
    expect(screen.getByTestId('missing-fields')).toHaveTextContent('')
    expect(screen.getByTestId('is-complete')).toHaveTextContent('true')
    expect(screen.getByTestId('is-editing')).toHaveTextContent('false')
  })

  test('saveTechnicalStage persists partial payload and keeps specialist in edit mode with missing fields', async () => {
    const refreshDetailsAndHistory = vi.fn<RefreshDetailsAndHistory>().mockResolvedValue(undefined)
    const updateOrderV2Stage = vi.fn().mockResolvedValue(
      makeDetails({
        orderId: 'order-partial-save-1',
        stageData: {
          initialization: makeInitializationStageData(),
          dataCollection: {
            specialistTechnical: {
              activityDescription: '',
              keysLocation: 'Portiernia',
              oldTechnologyPdf: '',
              newTechnologyPdf: '',
              workGuidelines: 'Maska',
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
            coordinatorCrew: {} as never,
          },
          execution: {} as never,
          invoice: {} as never,
        },
      }),
    )

    render(
      <UseSpecialistTechnicalFormHarness
        orderId="order-partial-save-1"
        refreshDetailsAndHistory={refreshDetailsAndHistory}
        updateOrderV2Stage={updateOrderV2Stage}
        initialDetails={makeDetails({
          orderId: 'order-partial-save-1',
          stageData: {
            initialization: makeInitializationStageData(),
            dataCollection: {
              specialistTechnical: {
                activityDescription: '',
                keysLocation: 'Portiernia',
                oldTechnologyPdf: '',
                newTechnologyPdf: '',
                workGuidelines: 'Maska',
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
              coordinatorCrew: {} as never,
            },
            execution: {} as never,
            invoice: {} as never,
          },
        })}
      />,
    )

    fireEvent.click(screen.getByTestId('save'))

    await waitFor(() => expect(updateOrderV2Stage).toHaveBeenCalledWith('order-partial-save-1',
      'ZbieranieInformacji',
      expect.objectContaining({
        keysLocation: 'Portiernia',
        workGuidelines: 'Maska',
      }),
    ))
    const payload = updateOrderV2Stage.mock.calls[0]?.[2] as Record<string, unknown>
    expect(payload).not.toHaveProperty('oldTechnologyPdf')
    expect(payload).not.toHaveProperty('newTechnologyPdf')
    expect(refreshDetailsAndHistory).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByTestId('save-feedback')).toHaveTextContent('MISSING'))
    expect(screen.getByTestId('missing-fields')).toHaveTextContent(
      'activityDescription,oldTechnologyPdf,newTechnologyPdf,copperInstallationScope,crewWorkLimitations',
    )
    expect(screen.getByTestId('is-complete')).toHaveTextContent('false')
    expect(screen.getByTestId('is-editing')).toHaveTextContent('true')
  })

  test('saveTechnicalStage keeps edit mode and surfaces error when the save request fails', async () => {
    const refreshDetailsAndHistory = vi.fn<RefreshDetailsAndHistory>().mockResolvedValue(undefined)
    const updateOrderV2Stage = vi.fn().mockRejectedValue(new Error('save failed'))

    render(
      <UseSpecialistTechnicalFormHarness
        orderId="order-save-fail-1"
        refreshDetailsAndHistory={refreshDetailsAndHistory}
        updateOrderV2Stage={updateOrderV2Stage}
        listWarehousemen={vi.fn().mockResolvedValue([
          {
            warehousemanId: 'warehouseman-1',
            firstName: 'Jan',
            lastName: 'Magazynier',
            phone: '+48 700 222 111',
            email: 'jan.magazynier@example.com',
            isActive: true,
          },
        ])}
        initialDetails={makeDetails({
          orderId: 'order-save-fail-1',
          stageData: {
            initialization: makeInitializationStageData(),
            dataCollection: {
              specialistTechnical: {
                activityDescription: 'Remodeling',
                keysLocation: 'Portiernia',
                oldTechnologyPdf: 'C:\\RemodulFiles\\order-save-fail-1\\old.pdf',
                newTechnologyPdf: 'C:\\RemodulFiles\\order-save-fail-1\\new.pdf',
                workGuidelines: 'Maska',
                copperInstallationScope: 'Pion A',
                aggregatesLocation: 'Dach',
                crewWorkLimitations: '08:00-16:00',
                itemsToTake: 'Rury',
                warehouseTransportRequired: true,
                itemsToWarehouse: 'Agregat',
                warehousemanId: 'warehouseman-1',
                warehousemanName: 'Jan Magazynier',
                additionalInformation: 'Uwagi',
                complete: false,
              },
              coordinatorCrew: {} as never,
            },
            execution: {} as never,
            invoice: {} as never,
          },
        })}
      />,
    )

    await waitFor(() => expect(screen.getByTestId('is-editing')).toHaveTextContent('true'))
    fireEvent.click(screen.getByTestId('save'))

    await waitFor(() => expect(updateOrderV2Stage).toHaveBeenCalledWith('order-save-fail-1',
      'ZbieranieInformacji',
      expect.objectContaining({
        keysLocation: 'Portiernia',
      }),
    ))
    expect(refreshDetailsAndHistory).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.getByTestId('error')).toHaveTextContent('UNKNOWN_ERROR'))
    expect(screen.getByTestId('save-feedback')).toHaveTextContent('')
    expect(screen.getByTestId('is-editing')).toHaveTextContent('true')
  })

  test('uploadTechnicalPdf clears missing file fields and keeps specialist in edit mode', async () => {
    const refreshDetailsAndHistory = vi.fn<RefreshDetailsAndHistory>().mockResolvedValue(undefined)
    const uploadOrderV2TechnicalPdf = vi
      .fn()
      .mockResolvedValueOnce(
        makeDetails({
          orderId: 'order-upload-1',
          stageData: {
            initialization: makeInitializationStageData(),
            dataCollection: {
              specialistTechnical: {
                activityDescription: 'Remodeling',
                keysLocation: 'U ochrony',
                oldTechnologyPdf: 'C:\\RemodulFiles\\order-upload-1\\old-hook.pdf',
                newTechnologyPdf: '',
                workGuidelines: 'Maska',
                copperInstallationScope: 'Pion A',
                aggregatesLocation: '',
                crewWorkLimitations: '08:00-16:00',
                itemsToTake: 'Rury',
                warehouseTransportRequired: false,
                itemsToWarehouse: '',
                warehousemanId: '',
                warehousemanName: '',
                additionalInformation: '',
                complete: false,
              },
              coordinatorCrew: {} as never,
            },
            execution: {} as never,
            invoice: {} as never,
          },
        }),
      )
      .mockResolvedValueOnce(
        makeDetails({
          orderId: 'order-upload-1',
          stageData: {
            initialization: makeInitializationStageData(),
            dataCollection: {
              specialistTechnical: {
                activityDescription: 'Likwidacja',
                keysLocation: 'U ochrony',
                oldTechnologyPdf: 'C:\\RemodulFiles\\order-upload-1\\old-hook.pdf',
                newTechnologyPdf: 'C:\\RemodulFiles\\order-upload-1\\new-hook.pdf',
                workGuidelines: 'Maska',
                copperInstallationScope: 'Pion A',
                aggregatesLocation: '',
                crewWorkLimitations: '08:00-16:00',
                itemsToTake: 'Rury',
                warehouseTransportRequired: false,
                itemsToWarehouse: '',
                warehousemanId: '',
                warehousemanName: '',
                additionalInformation: '',
                complete: true,
              },
              coordinatorCrew: {} as never,
            },
            execution: {} as never,
            invoice: {} as never,
          },
        }),
      )
    const updateOrderV2Stage = vi.fn().mockResolvedValue(
      makeDetails({
        orderId: 'order-upload-1',
        stageData: {
          initialization: makeInitializationStageData(),
          dataCollection: {
            specialistTechnical: {
              activityDescription: 'Remodeling',
              keysLocation: 'U ochrony',
              oldTechnologyPdf: '',
              newTechnologyPdf: '',
              workGuidelines: 'Maska',
              copperInstallationScope: 'Pion A',
              aggregatesLocation: '',
              crewWorkLimitations: '08:00-16:00',
              itemsToTake: 'Rury',
              warehouseTransportRequired: false,
              itemsToWarehouse: '',
              warehousemanId: '',
              warehousemanName: '',
              additionalInformation: '',
              complete: false,
            },
            coordinatorCrew: {} as never,
          },
          execution: {} as never,
          invoice: {} as never,
        },
      }),
    )

    render(
      <UseSpecialistTechnicalFormHarness
        orderId="order-upload-1"
        refreshDetailsAndHistory={refreshDetailsAndHistory}
        updateOrderV2Stage={updateOrderV2Stage}
        uploadOrderV2TechnicalPdf={uploadOrderV2TechnicalPdf}
        initialDetails={makeDetails({
          orderId: 'order-upload-1',
          stageData: {
            initialization: makeInitializationStageData(),
            dataCollection: {
              specialistTechnical: {
                activityDescription: 'Remodeling',
                keysLocation: 'U ochrony',
                oldTechnologyPdf: '',
                newTechnologyPdf: '',
                workGuidelines: 'Maska',
                copperInstallationScope: 'Pion A',
                aggregatesLocation: '',
                crewWorkLimitations: '08:00-16:00',
                itemsToTake: 'Rury',
                warehouseTransportRequired: false,
                itemsToWarehouse: '',
                warehousemanId: '',
                warehousemanName: '',
                additionalInformation: '',
                complete: false,
              },
              coordinatorCrew: {} as never,
            },
            execution: {} as never,
            invoice: {} as never,
          },
        })}
      />,
    )

    fireEvent.click(screen.getByTestId('save'))
    await waitFor(() => expect(screen.getByTestId('missing-fields')).toHaveTextContent('oldTechnologyPdf,newTechnologyPdf'))
    await waitFor(() => expect(screen.getByTestId('activity-description')).toHaveTextContent('Remodeling'))

    fireEvent.click(screen.getByTestId('upload-old'))
    await waitFor(() => expect(uploadOrderV2TechnicalPdf).toHaveBeenNthCalledWith(
      1,
      'order-upload-1',
      'old',
      expect.any(File),
    ))
    await waitFor(() => expect(screen.getByTestId('old-technology-file-name')).toHaveTextContent('old-hook.pdf'))
    expect(screen.getByTestId('activity-description')).toHaveTextContent('Remodeling')
    expect(screen.getByTestId('missing-fields')).toHaveTextContent('newTechnologyPdf')
    expect(screen.getByTestId('is-editing')).toHaveTextContent('true')

    fireEvent.click(screen.getByTestId('upload-new'))
    await waitFor(() => expect(uploadOrderV2TechnicalPdf).toHaveBeenNthCalledWith(
      2,
      'order-upload-1',
      'new',
      expect.any(File),
    ))
    await waitFor(() => expect(screen.getByTestId('new-technology-file-name')).toHaveTextContent('new-hook.pdf'))
    expect(screen.getByTestId('missing-fields')).toHaveTextContent('')
    expect(refreshDetailsAndHistory).toHaveBeenCalledTimes(3)
    expect(screen.getByTestId('is-editing')).toHaveTextContent('true')
  })

  test('downloadTechnicalPdf saves returned blob under API file name', async () => {
    const downloadOrderV2TechnicalPdf = vi.fn().mockResolvedValue({
      blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
      fileName: 'from-api.pdf',
    })

    render(
      <UseSpecialistTechnicalFormHarness
        orderId="order-download-1"
        downloadOrderV2TechnicalPdf={downloadOrderV2TechnicalPdf}
      />,
    )

    fireEvent.click(screen.getByTestId('download-old'))

    await waitFor(() => expect(downloadOrderV2TechnicalPdf).toHaveBeenCalledWith('order-download-1', 'old'))
    await waitFor(() => expect(saveBlobAsFileMock).toHaveBeenCalledWith(expect.any(Blob), 'from-api.pdf'))
    expect(screen.getByTestId('error')).toHaveTextContent('')
  })

  test('additional technical attachments upload sequentially and do not affect required completion', async () => {
    const refreshDetailsAndHistory = vi.fn<RefreshDetailsAndHistory>().mockResolvedValue(undefined)
    const uploadOrderV2TechnicalAdditionalAttachment = vi.fn().mockResolvedValue(
      makeDetails({
        orderId: 'order-additional-1',
        stageData: {
          initialization: makeInitializationStageData(),
          dataCollection: {
            specialistTechnical: {
              activityDescription: 'Remodeling',
              keysLocation: 'U ochrony',
              oldTechnologyPdf: 'C:\\RemodulFiles\\order-additional-1\\old.pdf',
              newTechnologyPdf: 'C:\\RemodulFiles\\order-additional-1\\new.pdf',
              workGuidelines: 'Maska',
              copperInstallationScope: 'Pion A',
              aggregatesLocation: '',
              crewWorkLimitations: '08:00-16:00',
              itemsToTake: '',
              warehouseTransportRequired: false,
              itemsToWarehouse: '',
              warehousemanId: '',
              warehousemanName: '',
              warehouseRequestedObjects: [],
              additionalInformation: '',
              additionalTechnicalAttachments: [
                {
                  attachmentId: 'attachment-1',
                  fileName: 'additional-hook.pdf',
                  contentType: 'application/pdf',
                  sizeBytes: 8,
                  uploadedAtUtc: '2026-05-29T10:00:00Z',
                },
              ],
              complete: true,
            },
            coordinatorCrew: {} as never,
          },
          execution: {} as never,
          invoice: {} as never,
        },
      }),
    )
    const downloadOrderV2TechnicalAdditionalAttachment = vi.fn().mockResolvedValue({
      blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
      fileName: 'additional-hook.pdf',
    })
    const deleteOrderV2TechnicalAdditionalAttachment = vi.fn().mockResolvedValue(
      makeDetails({
        orderId: 'order-additional-1',
        stageData: {
          initialization: makeInitializationStageData(),
          dataCollection: {
            specialistTechnical: {
              ...makeTechnicalSnapshot({
                activityDescription: 'Remodeling',
                keysLocation: 'U ochrony',
                oldTechnologyPdf: 'C:\\RemodulFiles\\order-additional-1\\old.pdf',
                newTechnologyPdf: 'C:\\RemodulFiles\\order-additional-1\\new.pdf',
                workGuidelines: 'Maska',
                copperInstallationScope: 'Pion A',
                crewWorkLimitations: '08:00-16:00',
              }),
              additionalTechnicalAttachments: [],
              complete: true,
            },
            coordinatorCrew: {} as never,
          },
          execution: {} as never,
          invoice: {} as never,
        },
      }),
    )

    render(
      <UseSpecialistTechnicalFormHarness
        orderId="order-additional-1"
        refreshDetailsAndHistory={refreshDetailsAndHistory}
        uploadOrderV2TechnicalAdditionalAttachment={uploadOrderV2TechnicalAdditionalAttachment}
        downloadOrderV2TechnicalAdditionalAttachment={downloadOrderV2TechnicalAdditionalAttachment}
        deleteOrderV2TechnicalAdditionalAttachment={deleteOrderV2TechnicalAdditionalAttachment}
        initialDetails={makeDetails({
          orderId: 'order-additional-1',
          stageData: {
            initialization: makeInitializationStageData(),
            dataCollection: {
              specialistTechnical: {
                activityDescription: 'Remodeling',
                keysLocation: 'U ochrony',
                oldTechnologyPdf: 'C:\\RemodulFiles\\order-additional-1\\old.pdf',
                newTechnologyPdf: 'C:\\RemodulFiles\\order-additional-1\\new.pdf',
                workGuidelines: 'Maska',
                copperInstallationScope: 'Pion A',
                aggregatesLocation: '',
                crewWorkLimitations: '08:00-16:00',
                itemsToTake: '',
                warehouseTransportRequired: false,
                itemsToWarehouse: '',
                warehousemanId: '',
                warehousemanName: '',
                warehouseRequestedObjects: [],
                additionalInformation: '',
                additionalTechnicalAttachments: [],
                complete: true,
              },
              coordinatorCrew: {} as never,
            },
            execution: {} as never,
            invoice: {} as never,
          },
        })}
      />,
    )

    expect(screen.getByTestId('is-complete')).toHaveTextContent('true')
    fireEvent.click(screen.getByTestId('upload-additional'))

    await waitFor(() => expect(uploadOrderV2TechnicalAdditionalAttachment).toHaveBeenCalledWith(
      'order-additional-1',
      expect.any(File),
    ))
    await waitFor(() => expect(screen.getByTestId('additional-attachments-count')).toHaveTextContent('1'))
    expect(screen.getByTestId('is-complete')).toHaveTextContent('true')
    expect(refreshDetailsAndHistory).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByTestId('download-additional'))
    await waitFor(() => expect(downloadOrderV2TechnicalAdditionalAttachment).toHaveBeenCalledWith('order-additional-1', 'attachment-1'))
    expect(saveBlobAsFileMock).toHaveBeenCalledWith(expect.any(Blob), 'additional-hook.pdf')

    fireEvent.click(screen.getByTestId('delete-additional'))
    await waitFor(() => expect(deleteOrderV2TechnicalAdditionalAttachment).toHaveBeenCalledWith('order-additional-1', 'attachment-1'))
  })

  test('saveTechnicalStage clears warehouse payload when transport is unchecked', async () => {
    const updateOrderV2Stage = vi.fn().mockResolvedValue(makeDetails())

    render(
      <UseSpecialistTechnicalFormHarness
        orderId="order-save-warehouse-1"
        updateOrderV2Stage={updateOrderV2Stage}
        listWarehousemen={vi.fn().mockResolvedValue([
          {
            warehousemanId: 'warehouseman-1',
            firstName: 'Jan',
            lastName: 'Magazynier',
            phone: '+48 700 222 111',
            email: 'jan.magazynier@example.com',
            isActive: true,
          },
        ])}
        initialDetails={makeDetails({
          orderId: 'order-save-warehouse-1',
          stageData: {
            initialization: makeInitializationStageData(),
            dataCollection: {
              specialistTechnical: {
                activityDescription: 'Likwidacja',
                keysLocation: 'Portiernia',
                oldTechnologyPdf: 'C:\\RemodulFiles\\order-save-warehouse-1\\old.pdf',
                newTechnologyPdf: 'C:\\RemodulFiles\\order-save-warehouse-1\\new.pdf',
                workGuidelines: 'Maska',
                copperInstallationScope: 'Pion A',
                aggregatesLocation: 'Dach',
                crewWorkLimitations: '08:00-16:00',
                itemsToTake: 'Rury',
                warehouseTransportRequired: true,
                itemsToWarehouse: 'Agregat',
                warehousemanId: 'warehouseman-1',
                warehousemanName: 'Jan Magazynier',
                warehouseRequestedObjects: [{ name: 'Klimatyzacja', quantity: 1 }],
                additionalInformation: 'Uwagi',
                complete: true,
              },
              coordinatorCrew: {} as never,
            },
            execution: {} as never,
            invoice: {} as never,
          },
        })}
      />,
    )

    await waitFor(() => expect(screen.getByTestId('warehouse-transport-required')).toHaveTextContent('true'))
    fireEvent.click(screen.getByTestId('toggle-warehouse-transport'))
    await waitFor(() => expect(screen.getByTestId('warehouse-transport-required')).toHaveTextContent('false'))
    fireEvent.click(screen.getByTestId('save'))

    await waitFor(() => expect(updateOrderV2Stage).toHaveBeenCalledWith('order-save-warehouse-1',
      'ZbieranieInformacji',
      expect.objectContaining({
        warehouseTransportRequired: false,
        itemsToWarehouse: '',
        warehousemanId: '',
      }),
    ))
  })

  test('saveTechnicalStage persists partial warehouse fields only when transport is enabled', async () => {
    const updateOrderV2Stage = vi.fn().mockResolvedValue(makeDetails({
      orderId: 'order-save-warehouse-validation-1',
      stageData: {
        initialization: makeInitializationStageData(),
        dataCollection: {
          specialistTechnical: {
            activityDescription: 'Likwidacja',
            keysLocation: 'Portiernia',
            oldTechnologyPdf: 'C:\\RemodulFiles\\order-save-warehouse-validation-1\\old.pdf',
            newTechnologyPdf: 'C:\\RemodulFiles\\order-save-warehouse-validation-1\\new.pdf',
            workGuidelines: 'Maska',
            copperInstallationScope: 'Pion A',
            aggregatesLocation: 'Dach',
            crewWorkLimitations: '08:00-16:00',
            itemsToTake: 'Rury',
            warehouseTransportRequired: true,
            itemsToWarehouse: '',
            warehousemanId: '',
            warehousemanName: '',
            additionalInformation: 'Uwagi',
            complete: false,
          },
          coordinatorCrew: {} as never,
        },
        execution: {} as never,
        invoice: {} as never,
      },
    }))

    render(
      <UseSpecialistTechnicalFormHarness
        orderId="order-save-warehouse-validation-1"
        updateOrderV2Stage={updateOrderV2Stage}
        initialDetails={makeDetails({
          orderId: 'order-save-warehouse-validation-1',
          stageData: {
            initialization: makeInitializationStageData(),
            dataCollection: {
              specialistTechnical: {
                activityDescription: 'Likwidacja',
                keysLocation: 'Portiernia',
                oldTechnologyPdf: 'C:\\RemodulFiles\\order-save-warehouse-validation-1\\old.pdf',
                newTechnologyPdf: 'C:\\RemodulFiles\\order-save-warehouse-validation-1\\new.pdf',
                workGuidelines: 'Maska',
                copperInstallationScope: 'Pion A',
                aggregatesLocation: 'Dach',
                crewWorkLimitations: '08:00-16:00',
                itemsToTake: 'Rury',
                warehouseTransportRequired: false,
                itemsToWarehouse: '',
                warehousemanId: '',
                warehousemanName: '',
                additionalInformation: 'Uwagi',
                complete: false,
              },
              coordinatorCrew: {} as never,
            },
            execution: {} as never,
            invoice: {} as never,
          },
        })}
      />,
    )

    fireEvent.click(screen.getByTestId('toggle-warehouse-transport'))
    await waitFor(() => expect(screen.getByTestId('warehouse-transport-required')).toHaveTextContent('true'))

    fireEvent.click(screen.getByTestId('save'))

    await waitFor(() => expect(screen.getByTestId('missing-fields')).toHaveTextContent('warehousemanId'))
    expect(updateOrderV2Stage).toHaveBeenCalledWith('order-save-warehouse-validation-1',
      'ZbieranieInformacji',
      expect.objectContaining({
        warehouseTransportRequired: true,
        itemsToWarehouse: '',
        warehousemanId: '',
        warehouseRequestedObjects: [{ name: 'Klimatyzacja', quantity: 1, transportToWarehouse: true }],
      }),
    )
    expect(screen.getByTestId('save-feedback')).toHaveTextContent('MISSING')
  })
})
