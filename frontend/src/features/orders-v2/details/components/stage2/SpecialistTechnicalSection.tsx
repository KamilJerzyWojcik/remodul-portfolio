import { useState, type SetStateAction } from 'react'
import { Button } from '../../../../../shared/ui/Button'
import { DocumentUploadField } from '../../../../../shared/ui/DocumentUploadField'
import { TextareaAutoGrow } from '../../../../../shared/ui/TextareaAutoGrow'
import {
  formatOrdersV2ActivityDescription,
  ORDERS_V2_ACTIVITY_DESCRIPTIONS,
  type OrdersV2ActivityDescription,
} from '../../../activityDescription'
import type {
  OrdersV2WarehouseDeliveryObjectCatalogItem,
  OrdersV2Warehouseman,
} from '../../../ordersV2Api'
import type {
  SpecialistTechnicalFormValues,
  SpecialistTechnicalSaveFeedbackState,
} from '../../hooks/useSpecialistTechnicalForm'
import type { SpecialistTechnicalSectionsVm } from '../../model/specialistTechnicalFormModel'
import type { SpecialistTechnicalMissingField } from '../../utils/detailsTechnicalValidation'
import { workDocumentationFileNameFromPath } from '../../utils/detailsFiles'
import { SpecialistTechnicalMissingSummary } from './SpecialistTechnicalMissingSummary'
import { TechnicalAdditionalFilesSection } from './TechnicalAdditionalFilesSection'
import { TechnicalTextAttachmentInput } from './TechnicalTextAttachmentInput'
import { WarehouseItemsTable } from './WarehouseItemsTable'
import { ChevronDown, ChevronRight, FileText, ListChecks, MapPin, Wrench, Package, Info, Check, AlertCircle, Save, Paperclip } from 'lucide-react'
import { cn } from '../../../../../lib/utils'

// ============================================================================
// Types
// ============================================================================

type TechnicalAccordionSectionId = keyof SpecialistTechnicalSectionsVm['sections']

interface AccordionState {
  openSections: Set<TechnicalAccordionSectionId>
  missingFieldsKey: string
}

interface AccordionSectionProps {
  id: TechnicalAccordionSectionId
  title: string
  icon: React.ReactNode
  completedCount: number
  totalCount: number
  isOpen: boolean
  missingCount?: number
  optionalLabel?: string
  summary?: string
  onToggle: () => void
  children: React.ReactNode
}

// ============================================================================
// Sub-components
// ============================================================================

function ProgressBar({ value, max }: { value: number; max: number }) {
  const percentage = max > 0 ? Math.round((value / max) * 100) : 0
  return (
    <div className="flex items-center gap-3">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-border">
        <div
          className={cn(
            'h-full transition-all duration-300',
            percentage === 100 ? 'bg-success' : percentage >= 50 ? 'bg-primary' : 'bg-warning'
          )}
          style={{ width: `${percentage}%` }}
        />
      </div>
      <span className="text-sm font-medium text-muted">{percentage}%</span>
    </div>
  )
}

function AccordionSection({
  id,
  title,
  icon,
  completedCount,
  totalCount,
  isOpen,
  missingCount = 0,
  optionalLabel,
  summary,
  onToggle,
  children,
}: AccordionSectionProps) {
  const isComplete = totalCount === 0 || completedCount === totalCount
  const hasMissingFields = missingCount > 0

  return (
    <div
      data-testid={`orders-v2-technical-section-${id}`}
      className={cn(
        'overflow-hidden rounded-lg border',
        hasMissingFields ? 'border-error/60' : 'border-border',
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        className={cn(
          'flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors',
          hasMissingFields
            ? 'bg-error/5 hover:bg-error/10'
            : isOpen ? 'bg-surface-secondary' : 'bg-surface hover:bg-surface-secondary',
        )}
        aria-expanded={isOpen}
        aria-controls={`accordion-content-${id}`}
        data-testid={`orders-v2-technical-section-${id}-toggle`}
      >
        <div className="flex items-center gap-3">
          <span className={cn(
            'flex h-8 w-8 items-center justify-center rounded-full',
            hasMissingFields
              ? 'bg-error/10 text-error'
              : isComplete ? 'bg-success/10 text-success' : 'bg-primary/10 text-primary',
          )}>
            {isComplete ? <Check className="h-4 w-4" /> : icon}
          </span>
          <div>
            <span className={cn('font-medium', hasMissingFields ? 'text-error' : 'text-ink')}>{title}</span>
            {totalCount > 0 ? (
              <span className={cn(
                'ml-2 text-sm',
                hasMissingFields ? 'text-error' : isComplete ? 'text-success' : 'text-muted',
              )}>
                {completedCount}/{totalCount}
              </span>
            ) : (
              <span className="ml-2 rounded-full bg-surface-secondary px-2 py-0.5 text-xs font-semibold text-muted">
                {optionalLabel}
              </span>
            )}
            {hasMissingFields ? (
              <span
                data-testid={`orders-v2-technical-section-${id}-missing`}
                className="ml-2 text-xs font-medium text-error"
              >
                {missingCount}
              </span>
            ) : null}
            {summary ? (
              <p className="mt-0.5 max-w-[44rem] truncate text-xs text-muted">{summary}</p>
            ) : null}
          </div>
        </div>
        {isOpen ? (
          <ChevronDown className={cn('h-5 w-5', hasMissingFields ? 'text-error' : 'text-muted')} />
        ) : (
          <ChevronRight className={cn('h-5 w-5', hasMissingFields ? 'text-error' : 'text-muted')} />
        )}
      </button>
      {isOpen && (
        <div id={`accordion-content-${id}`} className="border-t border-border bg-surface p-4">
          {children}
        </div>
      )}
    </div>
  )
}

function activityDescriptionOptionTestId(value: OrdersV2ActivityDescription): string {
  return `orders-v2-technical-activity-description-${value === 'Remodeling' ? 'remodeling' : 'liquidation'}`
}

function sectionForMissingField(field: SpecialistTechnicalMissingField): TechnicalAccordionSectionId {
  if (field === 'activityDescription') return 'activity'
  if (field === 'oldTechnologyPdf' || field === 'newTechnologyPdf') return 'documents'
  if (field === 'keysLocation' || field === 'workGuidelines') return 'location'
  if (field === 'copperInstallationScope') return 'copper'
  return 'materials'
}

function countMissingFieldsInSection(
  missingFields: SpecialistTechnicalMissingField[],
  sectionId: TechnicalAccordionSectionId,
): number {
  return missingFields.filter((field) => sectionForMissingField(field) === sectionId).length
}

function createDefaultOpenSections(): Set<TechnicalAccordionSectionId> {
  return new Set(['activity', 'documents'])
}

function missingFieldsKey(missingFields: SpecialistTechnicalMissingField[]): string {
  return missingFields.join('|')
}

function openSectionsWithMissingFields(
  current: Set<TechnicalAccordionSectionId>,
  missingFields: SpecialistTechnicalMissingField[],
): Set<TechnicalAccordionSectionId> {
  if (missingFields.length === 0) return current

  const next = new Set(current)
  for (const field of missingFields) {
    next.add(sectionForMissingField(field))
  }

  return next
}

function applyOpenSectionsAction(
  current: Set<TechnicalAccordionSectionId>,
  action: SetStateAction<Set<TechnicalAccordionSectionId>>,
): Set<TechnicalAccordionSectionId> {
  return typeof action === 'function' ? action(current) : action
}

// ============================================================================
// Main Component
// ============================================================================

export function SpecialistTechnicalSection({
  isEditing,
  values,
  sectionsVm,
  warehousemen,
  warehouseObjectCatalog,
  isLoadingWarehousemen,
  oldTechnologyFileName,
  newTechnologyFileName,
  aggregatesLocationAttachmentFileName,
  isUploadingOldTechnology,
  isUploadingNewTechnology,
  isUploadingAggregatesLocationAttachment,
  isDeletingAggregatesLocationAttachment,
  isUploadingAdditionalTechnicalAttachment,
  deletingAdditionalTechnicalAttachmentIds,
  isSaving,
  error,
  saveFeedback,
  missingFields,
  specialistStage2StatusMessage,
  specialistDataCollectionComplete,
  showSpecialistStage2ReadyHighlight,
  isFieldMissing,
  onFieldChange,
  onSave,
  onUploadTechnicalPdf,
  onDownloadTechnicalPdf,
  onUploadAggregatesLocationAttachment,
  onDownloadAggregatesLocationAttachment,
  onDeleteAggregatesLocationAttachment,
  onUploadAdditionalTechnicalAttachments,
  onDownloadAdditionalTechnicalAttachment,
  onDeleteAdditionalTechnicalAttachment,
  onEnterEditMode,
  t,
}: {
  isEditing: boolean
  values: SpecialistTechnicalFormValues
  sectionsVm: SpecialistTechnicalSectionsVm['sections']
  warehousemen: OrdersV2Warehouseman[]
  warehouseObjectCatalog: OrdersV2WarehouseDeliveryObjectCatalogItem[]
  isLoadingWarehousemen: boolean
  oldTechnologyFileName: string
  newTechnologyFileName: string
  aggregatesLocationAttachmentFileName: string
  isUploadingOldTechnology: boolean
  isUploadingNewTechnology: boolean
  isUploadingAggregatesLocationAttachment: boolean
  isDeletingAggregatesLocationAttachment: boolean
  isUploadingAdditionalTechnicalAttachment: boolean
  deletingAdditionalTechnicalAttachmentIds: Set<string>
  isSaving: boolean
  error: string | null
  saveFeedback: SpecialistTechnicalSaveFeedbackState | null
  missingFields: SpecialistTechnicalMissingField[]
  specialistStage2StatusMessage: string
  specialistDataCollectionComplete: boolean
  showSpecialistStage2ReadyHighlight: boolean
  isFieldMissing: (field: SpecialistTechnicalMissingField) => boolean
  onFieldChange: (
    field: keyof SpecialistTechnicalFormValues,
    value: SpecialistTechnicalFormValues[keyof SpecialistTechnicalFormValues],
  ) => void
  onSave: () => void
  onUploadTechnicalPdf: (technology: 'old' | 'new', file: File) => Promise<unknown>
  onDownloadTechnicalPdf: (technology: 'old' | 'new', preferredFileName?: string) => Promise<void> | void
  onUploadAggregatesLocationAttachment: (file: File) => Promise<unknown>
  onDownloadAggregatesLocationAttachment: (preferredFileName?: string) => Promise<void> | void
  onDeleteAggregatesLocationAttachment: () => Promise<unknown>
  onUploadAdditionalTechnicalAttachments: (files: File[]) => Promise<unknown>
  onDownloadAdditionalTechnicalAttachment: (attachmentId: string, preferredFileName?: string) => Promise<void> | void
  onDeleteAdditionalTechnicalAttachment: (attachmentId: string) => Promise<unknown>
  onEnterEditMode: () => void
  t: (key: string) => string
}) {
  const currentMissingFieldsKey = missingFieldsKey(missingFields)
  const [accordionState, setAccordionState] = useState<AccordionState>(() => ({
    openSections: createDefaultOpenSections(),
    missingFieldsKey: currentMissingFieldsKey,
  }))
  const activityDescriptionMissing = isFieldMissing('activityDescription')

  if (accordionState.missingFieldsKey !== currentMissingFieldsKey) {
    setAccordionState({
      openSections: openSectionsWithMissingFields(accordionState.openSections, missingFields),
      missingFieldsKey: currentMissingFieldsKey,
    })
  }

  const openSections = accordionState.missingFieldsKey === currentMissingFieldsKey
    ? accordionState.openSections
    : openSectionsWithMissingFields(accordionState.openSections, missingFields)

  const toggleSection = (id: TechnicalAccordionSectionId) => {
    setAccordionState((current) => {
      const nextOpenSections = applyOpenSectionsAction(current.openSections, (prev) => {
        const next = new Set(prev)
        if (next.has(id)) {
          next.delete(id)
        } else {
          next.add(id)
        }
        return next
      })

      return {
        ...current,
        openSections: nextOpenSections,
      }
    })
  }

  if (isEditing) {
    return (
      <section data-testid="orders-v2-stage2-panel" className="space-y-6">
        {/* Header with progress */}
        <div className="rounded-lg border border-border bg-surface p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-ink">
              {t('ordersV2.details.technicalTitle')}
            </h2>
            <span className="text-sm text-muted">
              Etap 2: Dane techniczne
            </span>
          </div>
          <div className="mt-4">
            <ProgressBar
              value={Object.values(sectionsVm).reduce((sum, section) => sum + section.completedCount, 0)}
              max={Object.values(sectionsVm).reduce((sum, section) => sum + section.totalCount, 0)}
            />
          </div>
        </div>

        {/* Accordion sections */}
        <div className="space-y-3">
          {/* Activity Section */}
          <AccordionSection
            id="activity"
            title={t('ordersV2.technical.activityDescription')}
            icon={<ListChecks className="h-4 w-4" />}
            completedCount={sectionsVm.activity.completedCount}
            totalCount={sectionsVm.activity.totalCount}
            isOpen={openSections.has('activity')}
            missingCount={countMissingFieldsInSection(missingFields, 'activity')}
            onToggle={() => toggleSection('activity')}
          >
            <fieldset
              className="space-y-3"
              data-testid="orders-v2-technical-activity-description"
              aria-invalid={activityDescriptionMissing || undefined}
            >
              <legend className="text-sm font-medium text-ink">
                {t('ordersV2.technical.activityDescription')}
              </legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {ORDERS_V2_ACTIVITY_DESCRIPTIONS.map((option) => {
                  const checked = values.activityDescription === option
                  return (
                    <label
                      key={option}
                      data-testid={activityDescriptionOptionTestId(option)}
                      className={cn(
                        'flex min-h-11 cursor-pointer items-center justify-center rounded-control border px-3 py-2 text-sm font-medium transition-colors',
                        checked
                          ? 'border-primary bg-primary text-white'
                          : activityDescriptionMissing
                            ? 'border-error/60 bg-error/5 text-error hover:border-error'
                            : 'border-border bg-surface text-ink hover:border-primary/60',
                        isSaving ? 'cursor-not-allowed opacity-60' : ''
                      )}
                    >
                      <input
                        className="sr-only"
                        type="radio"
                        name="orders-v2-technical-activity-description"
                        value={option}
                        checked={checked}
                        disabled={isSaving}
                        onChange={() => onFieldChange('activityDescription', option)}
                      />
                      {formatOrdersV2ActivityDescription(option, t)}
                    </label>
                  )
                })}
              </div>
              {activityDescriptionMissing ? (
                <div data-testid="orders-v2-technical-activity-description-missing" className="flex items-center gap-1.5 text-xs text-error">
                  <AlertCircle className="h-3 w-3" />
                  {t('ordersV2.details.requiredField')}
                </div>
              ) : null}
            </fieldset>
          </AccordionSection>

          {/* Documents Section */}
          <AccordionSection
            id="documents"
            title="Dokumentacja techniczna"
            icon={<FileText className="h-4 w-4" />}
            completedCount={sectionsVm.documents.completedCount}
            totalCount={sectionsVm.documents.totalCount}
            isOpen={openSections.has('documents')}
            missingCount={countMissingFieldsInSection(missingFields, 'documents')}
            onToggle={() => toggleSection('documents')}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div data-testid="orders-v2-technical-old-technology-field" className="space-y-2">
                <DocumentUploadField
                  label={t('ordersV2.technical.oldTechnologyPdf')}
                  valueFileName={oldTechnologyFileName || workDocumentationFileNameFromPath(values.oldTechnologyPdf) || '-'}
                  hasFile={values.oldTechnologyPdf.trim().length > 0}
                  isUploading={isUploadingOldTechnology}
                  isEditable
                  mode="simple"
                  error={isFieldMissing('oldTechnologyPdf')}
                  disabled={isSaving}
                  testIdPrefix="orders-v2-technical-old-technology"
                  onUpload={(file) => onUploadTechnicalPdf('old', file)}
                  onDownload={() => onDownloadTechnicalPdf('old', oldTechnologyFileName)}
                />
                {isFieldMissing('oldTechnologyPdf') && (
                  <div data-testid="orders-v2-technical-old-technology-missing" className="flex items-center gap-1.5 text-xs text-error">
                    <AlertCircle className="h-3 w-3" />
                    {t('ordersV2.details.requiredField')}
                  </div>
                )}
              </div>
              <div data-testid="orders-v2-technical-new-technology-field" className="space-y-2">
                <DocumentUploadField
                  label={t('ordersV2.technical.newTechnologyPdf')}
                  valueFileName={newTechnologyFileName || workDocumentationFileNameFromPath(values.newTechnologyPdf) || '-'}
                  hasFile={values.newTechnologyPdf.trim().length > 0}
                  isUploading={isUploadingNewTechnology}
                  isEditable
                  mode="simple"
                  error={isFieldMissing('newTechnologyPdf')}
                  disabled={isSaving}
                  testIdPrefix="orders-v2-technical-new-technology"
                  onUpload={(file) => onUploadTechnicalPdf('new', file)}
                  onDownload={() => onDownloadTechnicalPdf('new', newTechnologyFileName)}
                />
                {isFieldMissing('newTechnologyPdf') && (
                  <div data-testid="orders-v2-technical-new-technology-missing" className="flex items-center gap-1.5 text-xs text-error">
                    <AlertCircle className="h-3 w-3" />
                    {t('ordersV2.details.requiredField')}
                  </div>
                )}
              </div>
            </div>
          </AccordionSection>

          {/* Location Section */}
          <AccordionSection
            id="location"
            title="Lokalizacja i klucze"
            icon={<MapPin className="h-4 w-4" />}
            completedCount={sectionsVm.location.completedCount}
            totalCount={sectionsVm.location.totalCount}
            isOpen={openSections.has('location')}
            missingCount={countMissingFieldsInSection(missingFields, 'location')}
            onToggle={() => toggleSection('location')}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div data-testid="orders-v2-technical-keys-location-field">
                <TextareaAutoGrow
                  id="orders-v2-technical-keys-location"
                  testId="orders-v2-technical-keys-location"
                  label={t('ordersV2.technical.keysLocation')}
                  error={isFieldMissing('keysLocation') ? t('ordersV2.details.requiredField') : undefined}
                  value={values.keysLocation}
                  minRows={3}
                  onChange={(event) => onFieldChange('keysLocation', event.target.value)}
                />
              </div>
              <TextareaAutoGrow
                id="orders-v2-technical-guidelines"
                testId="orders-v2-technical-guidelines"
                label={t('ordersV2.technical.workGuidelines')}
                error={isFieldMissing('workGuidelines') ? t('ordersV2.details.requiredField') : undefined}
                value={values.workGuidelines}
                minRows={3}
                onChange={(event) => onFieldChange('workGuidelines', event.target.value)}
              />
            </div>
          </AccordionSection>

          {/* Copper Installation Section */}
          <AccordionSection
            id="copper"
            title="Instalacja miedziana"
            icon={<Wrench className="h-4 w-4" />}
            completedCount={sectionsVm.copper.completedCount}
            totalCount={sectionsVm.copper.totalCount}
            isOpen={openSections.has('copper')}
            missingCount={countMissingFieldsInSection(missingFields, 'copper')}
            onToggle={() => toggleSection('copper')}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <TextareaAutoGrow
                id="orders-v2-technical-copper-installation-scope"
                testId="orders-v2-technical-copper-installation-scope"
                label={t('ordersV2.technical.copperInstallationScope')}
                error={isFieldMissing('copperInstallationScope') ? t('ordersV2.details.requiredField') : undefined}
                value={values.copperInstallationScope}
                minRows={3}
                onChange={(event) => onFieldChange('copperInstallationScope', event.target.value)}
              />
              <TechnicalTextAttachmentInput
                id="orders-v2-technical-aggregates-location"
                testId="orders-v2-technical-aggregates-location"
                label={t('ordersV2.technical.aggregatesLocation')}
                hint={t('ordersV2.technical.aggregatesLocationHint')}
                uploadLabel={t('ordersV2.technical.aggregatesLocationUploadCta')}
                value={values.aggregatesLocation}
                fileName={aggregatesLocationAttachmentFileName}
                minRows={3}
                disabled={isSaving}
                isUploading={isUploadingAggregatesLocationAttachment}
                isDeleting={isDeletingAggregatesLocationAttachment}
                onTextChange={(nextValue) => onFieldChange('aggregatesLocation', nextValue)}
                onUpload={onUploadAggregatesLocationAttachment}
                onDownload={onDownloadAggregatesLocationAttachment}
                onRemove={onDeleteAggregatesLocationAttachment}
              />
            </div>
          </AccordionSection>

          {/* Materials Section */}
          <AccordionSection
            id="materials"
            title="Ograniczenia i materialy"
            icon={<Package className="h-4 w-4" />}
            completedCount={sectionsVm.materials.completedCount}
            totalCount={sectionsVm.materials.totalCount}
            isOpen={openSections.has('materials')}
            missingCount={countMissingFieldsInSection(missingFields, 'materials')}
            onToggle={() => toggleSection('materials')}
          >
            <div className="space-y-4">
              <TextareaAutoGrow
                id="orders-v2-technical-crew-work-limitations"
                testId="orders-v2-technical-crew-work-limitations"
                label={t('ordersV2.technical.crewWorkLimitations')}
                error={isFieldMissing('crewWorkLimitations') ? t('ordersV2.details.requiredField') : undefined}
                value={values.crewWorkLimitations}
                minRows={3}
                onChange={(event) => onFieldChange('crewWorkLimitations', event.target.value)}
              />
              <WarehouseItemsTable
                catalog={warehouseObjectCatalog}
                items={values.warehouseRequestedObjects}
                warehousemen={warehousemen}
                warehousemanId={values.warehousemanId}
                transportNotes={values.transportNotes}
                isLoadingWarehousemen={isLoadingWarehousemen}
                disabled={isSaving}
                warehousemanError={isFieldMissing('warehousemanId') ? t('ordersV2.details.requiredField') : undefined}
                onItemsChange={(items) => onFieldChange('warehouseRequestedObjects', items)}
                onWarehousemanChange={(id) => onFieldChange('warehousemanId', id)}
                onTransportNotesChange={(notes) => onFieldChange('transportNotes', notes)}
                t={t}
              />
            </div>
          </AccordionSection>

          {/* Additional Info Section */}
          <AccordionSection
            id="additional"
            title="Informacje dodatkowe"
            icon={<Info className="h-4 w-4" />}
            completedCount={sectionsVm.additional.completedCount}
            totalCount={sectionsVm.additional.totalCount}
            isOpen={openSections.has('additional')}
            missingCount={countMissingFieldsInSection(missingFields, 'additional')}
            optionalLabel={t('ordersV2.details.optional')}
            onToggle={() => toggleSection('additional')}
          >
            <TextareaAutoGrow
              id="orders-v2-technical-additional-information"
              testId="orders-v2-technical-additional-information"
              label={t('ordersV2.technical.additionalInformation')}
              value={values.additionalInformation}
              minRows={4}
              onChange={(event) => onFieldChange('additionalInformation', event.target.value)}
            />
          </AccordionSection>

          {/* Additional Files Section */}
          <AccordionSection
            id="additionalFiles"
            title={t('ordersV2.technical.additionalFiles.title')}
            icon={<Paperclip className="h-4 w-4" />}
            completedCount={values.additionalTechnicalAttachments.length}
            totalCount={10}
            isOpen={openSections.has('additionalFiles')}
            optionalLabel={t('ordersV2.details.optional')}
            summary={values.additionalTechnicalAttachments.map((attachment) => attachment.fileName).join(', ')}
            onToggle={() => toggleSection('additionalFiles')}
          >
            <TechnicalAdditionalFilesSection
              attachments={values.additionalTechnicalAttachments}
              isUploading={isUploadingAdditionalTechnicalAttachment}
              deletingAttachmentIds={deletingAdditionalTechnicalAttachmentIds}
              disabled={isSaving}
              onUpload={onUploadAdditionalTechnicalAttachments}
              onDownload={onDownloadAdditionalTechnicalAttachment}
              onDelete={onDeleteAdditionalTechnicalAttachment}
              t={t}
            />
          </AccordionSection>
        </div>

        {/* Error/Success feedback */}
        {error && (
          <div
            data-testid="orders-v2-technical-error"
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-error/30 bg-error/5 p-4 text-sm text-error"
          >
            <AlertCircle className="h-5 w-5 shrink-0" />
            {error}
          </div>
        )}
        
        {saveFeedback === 'MISSING' ? (
          <div data-testid="orders-v2-technical-save-feedback">
            <SpecialistTechnicalMissingSummary missingFields={missingFields} t={t} />
          </div>
        ) : null}

        {saveFeedback === 'COMPLETE' ? (
          <div
            data-testid="orders-v2-technical-save-feedback"
            className="flex items-center gap-2 rounded-lg border border-success/30 bg-success/5 p-4 text-sm text-success"
          >
            <Check className="h-5 w-5 shrink-0" />
            {t('ordersV2.details.savedCompleteThanks')}
          </div>
        ) : null}

        {/* Save button */}
        <div className="flex items-center justify-between rounded-lg border border-border bg-surface-secondary p-4">
          <div className="text-sm text-muted">
            {specialistStage2StatusMessage}
          </div>
          <Button
            type="button"
            variant="primary"
            testId="orders-v2-technical-save"
            disabled={isSaving}
            loading={isSaving}
            onClick={onSave}
          >
            <Save className="mr-2 h-4 w-4" />
            {t('ordersV2.actions.saveStage2')}
          </Button>
        </div>
      </section>
    )
  }

  // Readonly view
  return (
    <section data-testid="orders-v2-stage2-panel-specialist-readonly" className="space-y-6">
      <div className="rounded-lg border border-border bg-surface p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-ink">
            {t('ordersV2.details.technicalTitle')}
          </h2>
          <Button
            type="button"
            testId="orders-v2-stage2-edit"
            variant="secondary"
            onClick={onEnterEditMode}
          >
            {t('ordersV2.actions.edit')}
          </Button>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-surface divide-y divide-border">
        {/* Documents */}
        <div className="p-4">
          <h3 className="text-sm font-medium text-muted mb-3">Dokumentacja</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted">{t('ordersV2.technical.oldTechnologyPdf')}</dt>
              <dd className="mt-1">
                {values.oldTechnologyPdf ? (
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-muted" />
                    <span data-testid="orders-v2-technical-old-technology-readonly-name" className="truncate text-sm text-ink">
                      {oldTechnologyFileName || workDocumentationFileNameFromPath(values.oldTechnologyPdf) || '-'}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      testId="orders-v2-technical-old-technology-readonly-download"
                      onClick={() => void onDownloadTechnicalPdf('old', oldTechnologyFileName)}
                    >
                      Pobierz
                    </Button>
                  </div>
                ) : (
                  <span className="text-sm text-muted">-</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{t('ordersV2.technical.newTechnologyPdf')}</dt>
              <dd className="mt-1">
                {values.newTechnologyPdf ? (
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-muted" />
                    <span data-testid="orders-v2-technical-new-technology-readonly-name" className="truncate text-sm text-ink">
                      {newTechnologyFileName || workDocumentationFileNameFromPath(values.newTechnologyPdf) || '-'}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      testId="orders-v2-technical-new-technology-readonly-download"
                      onClick={() => void onDownloadTechnicalPdf('new', newTechnologyFileName)}
                    >
                      Pobierz
                    </Button>
                  </div>
                ) : (
                  <span className="text-sm text-muted">-</span>
                )}
              </dd>
            </div>
          </div>
          {values.additionalTechnicalAttachments.length > 0 ? (
            <div className="mt-4 space-y-2" data-testid="orders-v2-technical-additional-files-readonly">
              <dt className="text-xs text-muted">{t('ordersV2.technical.additionalFiles.title')}</dt>
              {values.additionalTechnicalAttachments.map((attachment) => (
                <div
                  key={attachment.attachmentId}
                  className="flex min-w-0 items-center gap-2 rounded-control bg-surface-secondary px-3 py-2"
                >
                  <FileText className="h-4 w-4 shrink-0 text-muted" />
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{attachment.fileName}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    testId={`orders-v2-technical-additional-files-readonly-download-${attachment.attachmentId}`}
                    onClick={() => void onDownloadAdditionalTechnicalAttachment(attachment.attachmentId, attachment.fileName)}
                  >
                    Pobierz
                  </Button>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {/* Other fields */}
        <div className="p-4">
          <h3 className="text-sm font-medium text-muted mb-3">Szczegoly techniczne</h3>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted">{t('ordersV2.technical.activityDescription')}</dt>
              <dd data-testid="orders-v2-technical-activity-description-readonly" className="mt-1 text-sm text-ink">
                {formatOrdersV2ActivityDescription(values.activityDescription, t) || '-'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{t('ordersV2.technical.keysLocation')}</dt>
              <dd className="mt-1 text-sm text-ink">{values.keysLocation || '-'}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{t('ordersV2.technical.workGuidelines')}</dt>
              <dd className="mt-1 text-sm text-ink">{values.workGuidelines || '-'}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{t('ordersV2.technical.copperInstallationScope')}</dt>
              <dd className="mt-1 text-sm text-ink">{values.copperInstallationScope || '-'}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{t('ordersV2.technical.aggregatesLocation')}</dt>
              <dd className="mt-1 space-y-2 text-sm text-ink">
                <div>{values.aggregatesLocation || '-'}</div>
                {aggregatesLocationAttachmentFileName ? (
                  <div
                    data-testid="orders-v2-technical-aggregates-location-uploaded"
                    className="flex min-w-0 items-center gap-2 rounded-control bg-surface-secondary px-3 py-2"
                  >
                    <FileText className="h-4 w-4 shrink-0 text-muted" />
                    <span className="min-w-0 flex-1 truncate">{aggregatesLocationAttachmentFileName}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      testId="orders-v2-technical-aggregates-location-download"
                      onClick={() => void onDownloadAggregatesLocationAttachment(aggregatesLocationAttachmentFileName)}
                    >
                      Pobierz
                    </Button>
                  </div>
                ) : null}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{t('ordersV2.technical.crewWorkLimitations')}</dt>
              <dd className="mt-1 text-sm text-ink">{values.crewWorkLimitations || '-'}</dd>
            </div>
            {(() => {
              const anyWarehouseBound = values.warehouseRequestedObjects.some((item) => item.transportToWarehouse)
              return (
                <>
                  <div>
                    <dt className="text-xs text-muted">{t('ordersV2.technical.transportNotes')}</dt>
                    <dd className="mt-1 text-sm text-ink">
                      {anyWarehouseBound ? values.transportNotes || '-' : '-'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{t('ordersV2.technical.warehouseman')}</dt>
                    <dd data-testid="orders-v2-technical-warehouseman-readonly" className="mt-1 text-sm text-ink">
                      {anyWarehouseBound ? values.warehousemanName || '-' : '-'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{t('ordersV2.technical.warehouseObjects.title')}</dt>
                    <dd className="mt-1 text-sm text-ink">
                      {values.warehouseRequestedObjects.length > 0
                        ? values.warehouseRequestedObjects
                            .map((item) => `${item.name} x${item.quantity} (${item.transportToWarehouse
                              ? t('ordersV2.technical.warehouseObjects.destinationWarehouse')
                              : t('ordersV2.technical.warehouseObjects.destinationDisposal')})`)
                            .join(', ')
                        : '-'}
                    </dd>
                  </div>
                </>
              )
            })()}
            <div>
              <dt className="text-xs text-muted">{t('ordersV2.technical.additionalInformation')}</dt>
              <dd className="mt-1 text-sm text-ink">{values.additionalInformation || '-'}</dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Success highlight */}
      {showSpecialistStage2ReadyHighlight && (
        <div
          data-testid="orders-v2-specialist-stage2-status-highlight"
          className="rounded-lg border border-success/30 bg-success/5 p-4"
        >
          <div className="flex items-center gap-2">
            <Check className="h-5 w-5 text-success" />
            <div className="text-xs font-semibold uppercase tracking-wider text-success">
              {t('ordersV2.details.specialistStage2ReadyEyebrow')}
            </div>
          </div>
          <div data-testid="orders-v2-technical-save-feedback" className="mt-2 text-base font-semibold text-ink">
            {t('ordersV2.details.savedCompleteThanks')}
          </div>
          <p className="mt-1 text-sm text-muted">
            {t('ordersV2.details.specialistStage2ReadyNote')}
          </p>
        </div>
      )}

      {/* Status */}
      <div
        data-testid="orders-v2-specialist-stage2-status"
        className={cn(
          'rounded-lg border p-4',
          specialistDataCollectionComplete
            ? 'border-success/30 bg-success/5'
            : 'border-border bg-surface'
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-ink">
            {specialistDataCollectionComplete
              ? t('ordersV2.details.specialistStage2StatusTitle')
              : t('ordersV2.details.specialistStage2NextStepTitle')}
          </span>
          {specialistDataCollectionComplete && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-1 text-xs font-semibold text-success">
              <Check className="h-3 w-3" />
              {t('ordersV2.details.specialistStage2ForwardedBadge')}
            </span>
          )}
        </div>
        <p className="mt-1 text-sm text-muted">{specialistStage2StatusMessage}</p>
      </div>
    </section>
  )
}

export type SpecialistTechnicalSectionProps = Parameters<typeof SpecialistTechnicalSection>[0]
