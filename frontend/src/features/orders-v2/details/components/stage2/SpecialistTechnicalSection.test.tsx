import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import {
  buildSpecialistTechnicalSectionsVm,
  type SpecialistTechnicalFormValues,
} from '../../model/specialistTechnicalFormModel'
import { SpecialistTechnicalSection } from './SpecialistTechnicalSection'

type SpecialistTechnicalSectionProps = React.ComponentProps<typeof SpecialistTechnicalSection>

const FILLED_VALUES: SpecialistTechnicalFormValues = {
  activityDescription: 'Likwidacja',
  keysLocation: 'U ochrony',
  oldTechnologyPdf: 'C:\\RemodulFiles\\order-1\\old.pdf',
  newTechnologyPdf: 'C:\\RemodulFiles\\order-1\\new.pdf',
  workGuidelines: 'Maska',
  copperInstallationScope: 'Pion A',
  aggregatesLocation: 'Dach',
  aggregatesLocationAttachmentStoredPath: 'C:\\RemodulFiles\\order-1\\aggregates-location.pdf',
  aggregatesLocationAttachmentFileName: 'aggregates-location.pdf',
  aggregatesLocationAttachmentContentType: 'application/pdf',
  additionalTechnicalAttachments: [
    {
      attachmentId: 'attachment-1',
      fileName: 'extra.pdf',
      contentType: 'application/pdf',
      sizeBytes: 1024,
      uploadedAtUtc: '2026-05-29T10:00:00Z',
    },
  ],
  crewWorkLimitations: '08:00-16:00',
  transportNotes: 'Agregat',
  warehousemanId: 'warehouseman-1',
  warehousemanName: 'Jan Magazynier',
  warehouseRequestedObjects: [],
  additionalInformation: 'Kontakt na miejscu',
}

function SpecialistTechnicalSectionHarness({
  isEditing,
  specialistDataCollectionComplete = false,
  showSpecialistStage2ReadyHighlight = false,
  saveFeedback = null,
  missingFields = [],
  initialValues = FILLED_VALUES,
  onSave = vi.fn<SpecialistTechnicalSectionProps['onSave']>(),
  onUploadTechnicalPdf = vi.fn<SpecialistTechnicalSectionProps['onUploadTechnicalPdf']>().mockResolvedValue(undefined),
  onDownloadTechnicalPdf = vi.fn<SpecialistTechnicalSectionProps['onDownloadTechnicalPdf']>(),
  onUploadAggregatesLocationAttachment = vi
    .fn<SpecialistTechnicalSectionProps['onUploadAggregatesLocationAttachment']>()
    .mockResolvedValue(undefined),
  onDownloadAggregatesLocationAttachment = vi.fn<
    SpecialistTechnicalSectionProps['onDownloadAggregatesLocationAttachment']
  >(),
  onDeleteAggregatesLocationAttachment = vi
    .fn<SpecialistTechnicalSectionProps['onDeleteAggregatesLocationAttachment']>()
    .mockResolvedValue(undefined),
  onUploadAdditionalTechnicalAttachments = vi
    .fn<SpecialistTechnicalSectionProps['onUploadAdditionalTechnicalAttachments']>()
    .mockResolvedValue(undefined),
  onDownloadAdditionalTechnicalAttachment = vi.fn<
    SpecialistTechnicalSectionProps['onDownloadAdditionalTechnicalAttachment']
  >(),
  onDeleteAdditionalTechnicalAttachment = vi
    .fn<SpecialistTechnicalSectionProps['onDeleteAdditionalTechnicalAttachment']>()
    .mockResolvedValue(undefined),
  onEnterEditMode = vi.fn<SpecialistTechnicalSectionProps['onEnterEditMode']>(),
}: {
  isEditing: boolean
  specialistDataCollectionComplete?: boolean
  showSpecialistStage2ReadyHighlight?: boolean
  saveFeedback?: 'COMPLETE' | 'MISSING' | null
  missingFields?: SpecialistTechnicalSectionProps['missingFields']
  initialValues?: SpecialistTechnicalFormValues
  onSave?: SpecialistTechnicalSectionProps['onSave']
  onUploadTechnicalPdf?: SpecialistTechnicalSectionProps['onUploadTechnicalPdf']
  onDownloadTechnicalPdf?: SpecialistTechnicalSectionProps['onDownloadTechnicalPdf']
  onUploadAggregatesLocationAttachment?: SpecialistTechnicalSectionProps['onUploadAggregatesLocationAttachment']
  onDownloadAggregatesLocationAttachment?: SpecialistTechnicalSectionProps['onDownloadAggregatesLocationAttachment']
  onDeleteAggregatesLocationAttachment?: SpecialistTechnicalSectionProps['onDeleteAggregatesLocationAttachment']
  onUploadAdditionalTechnicalAttachments?: SpecialistTechnicalSectionProps['onUploadAdditionalTechnicalAttachments']
  onDownloadAdditionalTechnicalAttachment?: SpecialistTechnicalSectionProps['onDownloadAdditionalTechnicalAttachment']
  onDeleteAdditionalTechnicalAttachment?: SpecialistTechnicalSectionProps['onDeleteAdditionalTechnicalAttachment']
  onEnterEditMode?: SpecialistTechnicalSectionProps['onEnterEditMode']
}) {
  const [values, setValues] = useState<SpecialistTechnicalFormValues>(initialValues)
  const isFieldMissing = vi.fn((field: string) => {
    if (field === 'activityDescription') return values.activityDescription.trim().length === 0
    return field === 'keysLocation' ? values.keysLocation.trim().length === 0 : false
  })

  return (
    <>
      <SpecialistTechnicalSection
        isEditing={isEditing}
        values={values}
        sectionsVm={buildSpecialistTechnicalSectionsVm(values).sections}
        warehousemen={[
          {
            warehousemanId: 'warehouseman-1',
            firstName: 'Jan',
            lastName: 'Magazynier',
            phone: '+48 700 222 111',
            email: 'jan.magazynier@example.com',
            isActive: true,
          },
        ]}
        isLoadingWarehousemen={false}
        warehouseObjectCatalog={[
          { name: 'Regały suche', defaultQuantity: 1 },
          { name: 'Kawomat', defaultQuantity: 1 },
        ]}
        oldTechnologyFileName="old.pdf"
        newTechnologyFileName="new.pdf"
        aggregatesLocationAttachmentFileName={values.aggregatesLocationAttachmentFileName}
        isUploadingOldTechnology={false}
        isUploadingNewTechnology={false}
        isUploadingAggregatesLocationAttachment={false}
        isDeletingAggregatesLocationAttachment={false}
        isUploadingAdditionalTechnicalAttachment={false}
        deletingAdditionalTechnicalAttachmentIds={new Set<string>()}
        isSaving={false}
        error={null}
        saveFeedback={saveFeedback}
        missingFields={missingFields}
        specialistStage2StatusMessage="Status specjalisty"
        specialistDataCollectionComplete={specialistDataCollectionComplete}
        showSpecialistStage2ReadyHighlight={showSpecialistStage2ReadyHighlight}
        isFieldMissing={isFieldMissing}
        onFieldChange={(field, nextValue) => {
          setValues((current) => ({ ...current, [field]: nextValue }))
        }}
        onSave={onSave}
        onUploadTechnicalPdf={onUploadTechnicalPdf}
        onDownloadTechnicalPdf={onDownloadTechnicalPdf}
        onUploadAggregatesLocationAttachment={onUploadAggregatesLocationAttachment}
        onDownloadAggregatesLocationAttachment={onDownloadAggregatesLocationAttachment}
        onDeleteAggregatesLocationAttachment={onDeleteAggregatesLocationAttachment}
        onUploadAdditionalTechnicalAttachments={onUploadAdditionalTechnicalAttachments}
        onDownloadAdditionalTechnicalAttachment={onDownloadAdditionalTechnicalAttachment}
        onDeleteAdditionalTechnicalAttachment={onDeleteAdditionalTechnicalAttachment}
        onEnterEditMode={onEnterEditMode}
        t={(key) => key}
      />
      <div data-testid="keys-location-value">{values.keysLocation}</div>
      <div data-testid="activity-description-value">{values.activityDescription}</div>
    </>
  )
}

describe('SpecialistTechnicalSection', () => {
  test('renders editable specialist section and forwards field/save/upload actions', async () => {
    const onSave = vi.fn<SpecialistTechnicalSectionProps['onSave']>()
    const onUploadTechnicalPdf = vi.fn<SpecialistTechnicalSectionProps['onUploadTechnicalPdf']>().mockResolvedValue(undefined)

    render(
      <SpecialistTechnicalSectionHarness
        isEditing
        saveFeedback="MISSING"
        missingFields={['keysLocation']}
        onSave={onSave}
        onUploadTechnicalPdf={onUploadTechnicalPdf}
      />,
    )

    expect(screen.getByTestId('orders-v2-stage2-panel')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-technical-activity-description')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('orders-v2-technical-activity-description-remodeling'))
    expect(screen.getByTestId('activity-description-value')).toHaveTextContent('Remodeling')

    fireEvent.click(screen.getByRole('button', { name: /Lokalizacja i klucze/i }))
    fireEvent.change(screen.getByTestId('orders-v2-technical-keys-location'), {
      target: { value: 'Portiernia' },
    })
    expect(screen.getByTestId('keys-location-value')).toHaveTextContent('Portiernia')

    const file = new File(['%PDF-1.4'], 'old.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByTestId('orders-v2-technical-old-technology-file'), {
      target: { files: [file] },
    })

    await waitFor(() => expect(onUploadTechnicalPdf).toHaveBeenCalledWith('old', file))
    fireEvent.click(screen.getByTestId('orders-v2-technical-save'))
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('orders-v2-technical-save-feedback')).toHaveTextContent('ordersV2.details.savedWithMissing')
  })

  test('shows red missing fields summary below the editable form after partial save', () => {
    render(
      <SpecialistTechnicalSectionHarness
        isEditing
        saveFeedback="MISSING"
        missingFields={['activityDescription', 'keysLocation', 'oldTechnologyPdf']}
        initialValues={{
          ...FILLED_VALUES,
          activityDescription: '',
          keysLocation: '',
          oldTechnologyPdf: '',
        }}
      />,
    )

    const summary = screen.getByTestId('orders-v2-technical-missing-summary')
    expect(summary).toHaveTextContent('ordersV2.details.missingFieldsSummaryTitle')
    expect(summary).toHaveTextContent('ordersV2.technical.activityDescription')
    expect(summary).toHaveTextContent('ordersV2.technical.keysLocation')
    expect(summary).toHaveTextContent('ordersV2.technical.oldTechnologyPdf')
    expect(summary).toHaveTextContent('ordersV2.details.requiredField')
  })

  test('shows warehouse items table with toggle per row and conditional warehouseman section', () => {
    render(
      <SpecialistTechnicalSectionHarness
        isEditing
        initialValues={{
          ...FILLED_VALUES,
          warehouseRequestedObjects: [],
        }}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /Ograniczenia i materialy/i }))
    expect(screen.getByTestId('orders-v2-technical-warehouse-items-table')).toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-technical-warehouse-items-warehouseman-section')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('orders-v2-technical-warehouse-object-option-0'))
    expect(screen.getByTestId('orders-v2-technical-warehouse-object-quantity-0')).toHaveValue(1)
    expect(screen.getByTestId('orders-v2-technical-warehouse-items-warehouseman-section')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('orders-v2-technical-warehouse-object-option-0'))
    expect(screen.getByTestId('orders-v2-technical-warehouse-object-quantity-0')).toHaveValue(2)

    fireEvent.click(screen.getByTestId('orders-v2-technical-warehouse-item-destination-0'))
    expect(screen.queryByTestId('orders-v2-technical-warehouse-items-warehouseman-section')).not.toBeInTheDocument()
  })

  test('renders aggregates location as one optional text and file input', async () => {
    const onUploadAggregatesLocationAttachment = vi
      .fn<SpecialistTechnicalSectionProps['onUploadAggregatesLocationAttachment']>()
      .mockResolvedValue(undefined)
    const onDownloadAggregatesLocationAttachment = vi.fn<
      SpecialistTechnicalSectionProps['onDownloadAggregatesLocationAttachment']
    >()
    const onDeleteAggregatesLocationAttachment = vi
      .fn<SpecialistTechnicalSectionProps['onDeleteAggregatesLocationAttachment']>()
      .mockResolvedValue(undefined)

    render(
      <SpecialistTechnicalSectionHarness
        isEditing
        onUploadAggregatesLocationAttachment={onUploadAggregatesLocationAttachment}
        onDownloadAggregatesLocationAttachment={onDownloadAggregatesLocationAttachment}
        onDeleteAggregatesLocationAttachment={onDeleteAggregatesLocationAttachment}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /Instalacja miedziana/i }))
    expect(screen.getByTestId('orders-v2-technical-aggregates-location')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-technical-aggregates-location-file')).toBeInTheDocument()
    expect(screen.getByText('aggregates-location.pdf')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-technical-aggregates-location-uploaded')).toHaveTextContent(
      'aggregates-location.pdf',
    )

    const replacement = new File(['%PDF-1.4'], 'replacement.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByTestId('orders-v2-technical-aggregates-location-file'), {
      target: { files: [replacement] },
    })

    await waitFor(() => expect(onUploadAggregatesLocationAttachment).toHaveBeenCalledWith(replacement))

    fireEvent.click(screen.getByTestId('orders-v2-technical-aggregates-location-download'))
    expect(onDownloadAggregatesLocationAttachment).toHaveBeenCalledWith('aggregates-location.pdf')

    fireEvent.click(screen.getByTestId('orders-v2-technical-aggregates-location-remove'))
    await waitFor(() => expect(onDeleteAggregatesLocationAttachment).toHaveBeenCalledTimes(1))
  })

  test('renders optional additional files section at the end with upload download and delete actions', async () => {
    const onUploadAdditionalTechnicalAttachments = vi
      .fn<SpecialistTechnicalSectionProps['onUploadAdditionalTechnicalAttachments']>()
      .mockResolvedValue(undefined)
    const onDownloadAdditionalTechnicalAttachment = vi.fn<
      SpecialistTechnicalSectionProps['onDownloadAdditionalTechnicalAttachment']
    >()
    const onDeleteAdditionalTechnicalAttachment = vi
      .fn<SpecialistTechnicalSectionProps['onDeleteAdditionalTechnicalAttachment']>()
      .mockResolvedValue(undefined)

    render(
      <SpecialistTechnicalSectionHarness
        isEditing
        onUploadAdditionalTechnicalAttachments={onUploadAdditionalTechnicalAttachments}
        onDownloadAdditionalTechnicalAttachment={onDownloadAdditionalTechnicalAttachment}
        onDeleteAdditionalTechnicalAttachment={onDeleteAdditionalTechnicalAttachment}
      />,
    )

    const additionalInfoSection = screen.getByTestId('orders-v2-technical-section-additional')
    expect(additionalInfoSection).toHaveTextContent('ordersV2.details.optional')
    expect(additionalInfoSection).not.toHaveTextContent('0/0')

    const additionalFilesSection = screen.getByTestId('orders-v2-technical-section-additionalFiles')
    expect(additionalFilesSection.compareDocumentPosition(additionalInfoSection)).toBe(Node.DOCUMENT_POSITION_PRECEDING)
    expect(additionalFilesSection).toHaveTextContent('1/10')
    expect(additionalFilesSection).toHaveTextContent('extra.pdf')

    fireEvent.click(screen.getByTestId('orders-v2-technical-section-additionalFiles-toggle'))
    const file = new File(['%PDF-1.4'], 'new-extra.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByTestId('orders-v2-technical-additional-files-input'), {
      target: { files: [file] },
    })

    await waitFor(() => expect(onUploadAdditionalTechnicalAttachments).toHaveBeenCalledWith([file]))

    fireEvent.click(screen.getByTestId('orders-v2-technical-additional-files-download-attachment-1'))
    expect(onDownloadAdditionalTechnicalAttachment).toHaveBeenCalledWith('attachment-1', 'extra.pdf')

    fireEvent.click(screen.getByTestId('orders-v2-technical-additional-files-delete-attachment-1'))
    await waitFor(() => expect(onDeleteAdditionalTechnicalAttachment).toHaveBeenCalledWith('attachment-1'))
  })

  test('shows materials progress based only on required active fields', () => {
    render(
      <SpecialistTechnicalSectionHarness
        isEditing
        initialValues={{
          ...FILLED_VALUES,
          crewWorkLimitations: '',
          warehousemanId: '',
          warehousemanName: '',
          warehouseRequestedObjects: [],
        }}
      />,
    )

    const materialsAccordion = screen.getByRole('button', { name: /Ograniczenia i materialy/i })
    fireEvent.click(materialsAccordion)

    expect(materialsAccordion).toHaveTextContent('0/1')

    fireEvent.change(screen.getByTestId('orders-v2-technical-crew-work-limitations'), {
      target: { value: '08:00-16:00' },
    })

    expect(materialsAccordion).toHaveTextContent('1/1')

    fireEvent.click(screen.getByTestId('orders-v2-technical-warehouse-object-option-0'))

    // adding warehouse-bound item makes warehousemanId required -> 1/2 (crewWorkLimitations satisfied)
    expect(materialsAccordion).toHaveTextContent('1/2')
  })

  test('renders readonly specialist section with highlight and edit/download actions', () => {
    const onDownloadTechnicalPdf = vi.fn<SpecialistTechnicalSectionProps['onDownloadTechnicalPdf']>()
    const onEnterEditMode = vi.fn<SpecialistTechnicalSectionProps['onEnterEditMode']>()

    render(
      <SpecialistTechnicalSectionHarness
        isEditing={false}
        specialistDataCollectionComplete
        showSpecialistStage2ReadyHighlight
        saveFeedback="COMPLETE"
        onDownloadTechnicalPdf={onDownloadTechnicalPdf}
        onEnterEditMode={onEnterEditMode}
      />,
    )

    expect(screen.getByTestId('orders-v2-stage2-panel-specialist-readonly')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-specialist-stage2-status-highlight')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('orders-v2-technical-old-technology-readonly-download'))
    fireEvent.click(screen.getByTestId('orders-v2-technical-new-technology-readonly-download'))
    fireEvent.click(screen.getByTestId('orders-v2-stage2-edit'))

    expect(onDownloadTechnicalPdf).toHaveBeenNthCalledWith(1, 'old', 'old.pdf')
    expect(onDownloadTechnicalPdf).toHaveBeenNthCalledWith(2, 'new', 'new.pdf')
    expect(onEnterEditMode).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('orders-v2-specialist-stage2-status')).toHaveTextContent('Status specjalisty')
    expect(screen.getByTestId('orders-v2-technical-save-feedback')).toHaveTextContent('ordersV2.details.savedCompleteThanks')
    // Po Slice 7 nie ma juz warehouseTransportRequired badge w readonly view (derived z items),
    // ale warehouseman readonly nadal jest renderowany.
    expect(screen.getByTestId('orders-v2-technical-warehouseman-readonly')).toBeInTheDocument()
  })
})
