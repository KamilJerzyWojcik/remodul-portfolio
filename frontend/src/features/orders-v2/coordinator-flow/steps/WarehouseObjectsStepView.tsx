import { ChevronDown, ChevronRight, Plus, Save, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { DestinationToggle, QuantityStepper } from '@remodul/ui-web'
import { Button } from '../../../../shared/ui/Button'
import { Input } from '../../../../shared/ui/Input'
import type { OrdersV2CoordinatorTimeline } from '../../ordersV2Api'
import type { useWarehouseObjectsStep } from '../coordinatorFlowHooks'
import type { CoordinatorFlowValidation } from '../coordinatorFlowModel'
import { CoordinatorStepIntro } from '../CoordinatorStepIntro'
import { cn } from '../../../../lib/utils'

type WarehouseObjectsStepState = ReturnType<typeof useWarehouseObjectsStep>

export function WarehouseObjectsStepView({
  timeline,
  step,
  t,
}: {
  timeline: OrdersV2CoordinatorTimeline
  step: WarehouseObjectsStepState
  t: (key: string) => string
}) {
  const [isCatalogOpen, setIsCatalogOpen] = useState(false)
  const [catalogQuery, setCatalogQuery] = useState('')

  const warehouseRowsCount = step.items.filter((item) => item.transportToWarehouse).length
  const disposalCount = step.items.length - warehouseRowsCount
  const warehouseQuantitySum = step.items.reduce(
    (sum, item) => sum + (item.transportToWarehouse && item.name.trim().length > 0 ? (item.quantity ?? 1) : 0),
    0,
  )
  const disposalQuantitySum = step.items.reduce(
    (sum, item) => sum + (!item.transportToWarehouse && item.name.trim().length > 0 ? (item.quantity ?? 1) : 0),
    0,
  )
  const counterLabel = useMemo(() => {
    if (step.items.length === 0) return t('ordersV2.coordinatorFlow.warehouseObjects.counterEmpty')
    return t('ordersV2.coordinatorFlow.warehouseObjects.counterMixed')
      .replace('{count}', String(step.items.length))
      .replace('{warehouseCount}', String(warehouseRowsCount))
  }, [step.items.length, warehouseRowsCount, t])

  const normalizedQuery = catalogQuery.trim().toLowerCase()
  const visibleCatalog = useMemo(
    () => step.catalog
      .map((entry, catalogIndex) => ({ entry, catalogIndex }))
      .filter(({ entry }) => normalizedQuery.length === 0 || entry.name.toLowerCase().includes(normalizedQuery)),
    [step.catalog, normalizedQuery],
  )

  function addFromCatalog(name: string) {
    step.addCatalogItem(name)
  }

  return (
    <div className="grid gap-5" data-testid="coordinator-flow-step-warehouse-objects">
      <CoordinatorStepIntro
        title={t('ordersV2.coordinatorFlow.warehouseObjects.title')}
        description={t('ordersV2.coordinatorFlow.warehouseObjects.description')}
      />

      <SpecialistContext timeline={timeline} t={t} />
      <SpecialistRequestedObjects timeline={timeline} t={t} />

      {step.isDraftFromSpecialist ? (
        <div
          data-testid="coordinator-flow-warehouse-draft-banner"
          role="status"
          className="rounded-surface border border-info/40 bg-info/10 px-4 py-3 text-sm text-info"
        >
          {t('ordersV2.coordinatorFlow.warehouseObjects.draftFromSpecialist')}
        </div>
      ) : null}

      <ValidationSummary validation={step.validation} t={t} />
      <ActionError errorKey={step.errorKey ?? step.loadErrorKey} t={t} />

      <div className="rounded-lg border border-border bg-surface" data-testid="coordinator-flow-warehouse-items-table">
        <div className="flex flex-col gap-2 border-b border-border bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-sm font-semibold text-ink">
            {t('ordersV2.coordinatorFlow.warehouseObjects.tableHeader')}
          </h3>
          <span
            data-testid="coordinator-flow-warehouse-items-counter"
            className={cn(
              'inline-flex w-fit items-center rounded-full px-2.5 py-1 text-xs font-semibold transition-colors',
              warehouseRowsCount > 0 ? 'bg-primary/10 text-primary' : 'bg-muted/30 text-muted',
            )}
            aria-live="polite"
          >
            {counterLabel}
          </span>
        </div>

        <div className="px-4 py-3">
          {step.items.length === 0 ? (
            <div
              data-testid="coordinator-flow-warehouse-items-empty"
              className="rounded-surface border border-dashed border-border bg-surface2 px-4 py-6 text-center text-sm text-muted"
            >
              {t('ordersV2.coordinatorFlow.warehouseObjects.emptyStateHint')}
            </div>
          ) : (
            <div className="grid gap-2">
              {step.items.map((item, index) => {
                const quantity = item.quantity ?? 1
                const quantityLocked = Boolean(item.objectId)
                const transportToWarehouse = item.transportToWarehouse ?? true
                return (
                  <div
                    key={`${item.objectId ?? 'new'}-${index}`}
                    data-testid={`coordinator-flow-warehouse-row-${index}`}
                    className={cn(
                      'grid items-center gap-3 rounded-surface border p-3 transition-colors sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]',
                      transportToWarehouse
                        ? 'border-border bg-surface'
                        : 'border-border bg-surface2',
                    )}
                  >
                    <div className="min-w-0">
                      <Input
                        id={`coordinator-flow-warehouse-object-${index}`}
                        testId={`coordinator-flow-warehouse-object-${index}`}
                        label={t('ordersV2.coordinatorFlow.warehouseObjects.objectLabel')}
                        value={item.name}
                        disabled={step.isSaving || quantityLocked}
                        onChange={(event) => step.updateName(index, event.target.value)}
                      />
                      <InlineError errorKey={step.validation?.fieldErrors[`objects.${index}.name`]} t={t} />
                    </div>
                    <QuantityStepper
                      value={quantity}
                      min={1}
                      max={50}
                      size="md"
                      disabled={step.isSaving || quantityLocked}
                      decrementLabel={t('ordersV2.coordinatorFlow.warehouseObjects.quantityLabel')}
                      incrementLabel={t('ordersV2.coordinatorFlow.warehouseObjects.quantityLabel')}
                      inputTestId={`coordinator-flow-warehouse-object-quantity-${index}`}
                      decrementTestId={`coordinator-flow-warehouse-object-quantity-decrement-${index}`}
                      incrementTestId={`coordinator-flow-warehouse-object-quantity-increment-${index}`}
                      onChange={(next) => step.updateQuantity(index, next)}
                    />
                    <DestinationToggle
                      value={transportToWarehouse ? 'warehouse' : 'disposal'}
                      disabled={step.isSaving || quantityLocked}
                      warehouseLabel={t('ordersV2.coordinatorFlow.warehouseObjects.destinationWarehouse')}
                      disposalLabel={t('ordersV2.coordinatorFlow.warehouseObjects.destinationDisposal')}
                      testId={`coordinator-flow-warehouse-row-destination-${index}`}
                      onChange={(next) => step.updateDestination(index, next)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      testId={`coordinator-flow-warehouse-object-remove-${index}`}
                      disabled={step.isSaving}
                      onClick={() => step.removeItem(index)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      {t('ordersV2.coordinatorFlow.actions.remove')}
                    </Button>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="border-t border-border px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              testId="coordinator-flow-warehouse-add-catalog"
              disabled={step.isSaving}
              aria-expanded={isCatalogOpen}
              aria-controls="coordinator-flow-warehouse-catalog-panel"
              onClick={() => setIsCatalogOpen((prev) => !prev)}
            >
              {isCatalogOpen
                ? <ChevronDown className="h-4 w-4" aria-hidden="true" />
                : <ChevronRight className="h-4 w-4" aria-hidden="true" />}
              {t('ordersV2.coordinatorFlow.warehouseObjects.addFromCatalog')}
            </Button>
            <Button
              type="button"
              variant="outline"
              testId="coordinator-flow-warehouse-add"
              disabled={step.isSaving}
              onClick={() => step.addItem(true)}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('ordersV2.coordinatorFlow.warehouseObjects.addCustom')}
            </Button>
            <Button
              type="button"
              variant="outline"
              testId="coordinator-flow-warehouse-add-disposal"
              disabled={step.isSaving}
              onClick={() => step.addItem(false)}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('ordersV2.coordinatorFlow.warehouseObjects.addDisposal')}
            </Button>
          </div>

          {isCatalogOpen ? (
            <div className="mt-3 space-y-3" id="coordinator-flow-warehouse-catalog-panel" data-testid="coordinator-flow-warehouse-catalog-panel">
              <label className="flex min-h-10 items-center gap-2 rounded-surface border border-border bg-surface2 px-3 text-sm text-ink">
                <Search className="h-4 w-4 text-muted" aria-hidden="true" />
                <input
                  data-testid="coordinator-flow-warehouse-catalog-search"
                  className="ui-field-focus min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted"
                  value={catalogQuery}
                  placeholder={t('ordersV2.coordinatorFlow.warehouseObjects.search')}
                  disabled={step.isSaving}
                  onChange={(event) => setCatalogQuery(event.target.value)}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                {visibleCatalog.map(({ entry, catalogIndex }) => {
                  const isSelected = step.items.some((draftItem) => draftItem.name.trim().toLowerCase() === entry.name.toLowerCase())
                  return (
                    <button
                      key={entry.name}
                      type="button"
                      data-testid={`coordinator-flow-warehouse-catalog-option-${catalogIndex}`}
                      aria-pressed={isSelected}
                      className={cn(
                        'ui-focus-ring rounded-surface border px-3 py-2 text-left text-sm font-medium transition',
                        isSelected
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border bg-surface text-ink hover:border-primary/50',
                      )}
                      disabled={step.isSaving}
                      onClick={() => addFromCatalog(entry.name)}
                    >
                      {entry.name}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <div
          data-testid="coordinator-flow-warehouse-generated-count"
          className="rounded-surface border border-primary/30 bg-primary/10 px-4 py-3 text-sm font-semibold text-primary"
        >
          {t('ordersV2.coordinatorFlow.warehouseObjects.generatedCount')} {warehouseQuantitySum}
          {disposalCount > 0
            ? ` (+ ${t('ordersV2.coordinatorFlow.warehouseObjects.disposalCountSuffix').replace('{count}', String(disposalQuantitySum))})`
            : null}
        </div>
        <Button type="button" testId="coordinator-flow-warehouse-save" disabled={step.isSaving} onClick={() => void step.save()}>
          <Save className="h-4 w-4" aria-hidden="true" />
          {step.isDraftFromSpecialist
            ? t('ordersV2.coordinatorFlow.warehouseObjects.confirmSpecialistDraft')
            : t('ordersV2.coordinatorFlow.actions.saveAndContinue')}
        </Button>
      </div>
    </div>
  )
}

function SpecialistContext({
  timeline,
  t,
}: {
  timeline: OrdersV2CoordinatorTimeline
  t: (key: string) => string
}) {
  const snapshot = timeline.specialistSnapshot
  const hasAnyContext = snapshot.itemsToWarehouse?.trim().length > 0 || snapshot.warehousemanName?.trim().length > 0
  if (!hasAnyContext) return null

  return (
    <dl
      data-testid="coordinator-flow-warehouse-specialist-context"
      className="grid gap-3 rounded-surface border border-border bg-surface2 p-3 sm:grid-cols-2"
    >
      {snapshot.warehousemanName?.trim().length > 0 ? (
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
            {t('ordersV2.coordinatorFlow.labels.warehouseman')}
          </dt>
          <dd className="mt-1 text-sm text-ink">{snapshot.warehousemanName}</dd>
        </div>
      ) : null}
      {snapshot.itemsToWarehouse?.trim().length > 0 ? (
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
            {t('ordersV2.coordinatorFlow.labels.transportNotes')}
          </dt>
          <dd className="mt-1 text-sm text-ink">{snapshot.itemsToWarehouse}</dd>
        </div>
      ) : null}
    </dl>
  )
}

function SpecialistRequestedObjects({
  timeline,
  t,
}: {
  timeline: OrdersV2CoordinatorTimeline
  t: (key: string) => string
}) {
  const requestedObjects = timeline.specialistSnapshot.warehouseRequestedObjects ?? []
  if (requestedObjects.length === 0) return null

  return (
    <div
      data-testid="coordinator-flow-warehouse-specialist-requested"
      className="rounded-surface border border-border bg-surface2 p-3"
    >
      <div className="text-sm font-semibold text-ink">
        {t('ordersV2.coordinatorFlow.warehouseObjects.specialistRequestedTitle')}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {requestedObjects.map((item) => {
          const transportToWarehouse = item.transportToWarehouse ?? true
          return (
            <span
              key={item.name}
              className={cn(
                'rounded-full px-2.5 py-1 text-xs font-semibold',
                transportToWarehouse ? 'bg-primary/10 text-primary' : 'bg-warning/15 text-warning',
              )}
            >
              {item.name} x {item.quantity} ·{' '}
              {transportToWarehouse
                ? t('ordersV2.coordinatorFlow.warehouseObjects.destinationWarehouse')
                : t('ordersV2.coordinatorFlow.warehouseObjects.destinationDisposal')}
            </span>
          )
        })}
      </div>
    </div>
  )
}

function ValidationSummary({ validation, t }: { validation: CoordinatorFlowValidation | null; t: (key: string) => string }) {
  if (!validation || Object.keys(validation.fieldErrors).length === 0) return null

  return (
    <div className="rounded-surface border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger" data-testid="coordinator-flow-validation-summary">
      {t(validation.summaryKey)}
    </div>
  )
}

function ActionError({ errorKey, t }: { errorKey: string | null | undefined; t: (key: string) => string }) {
  if (!errorKey) return null

  return (
    <div className="rounded-surface border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger" data-testid="coordinator-flow-action-error">
      {t(errorKey)}
    </div>
  )
}

function InlineError({ errorKey, t }: { errorKey: string | undefined; t: (key: string) => string }) {
  if (!errorKey) return null
  return <p className="mt-1 text-sm text-danger">{t(errorKey)}</p>
}
