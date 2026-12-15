import { ChevronDown, ChevronRight, Package, Plus, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { DestinationToggle, QuantityStepper } from '@remodul/ui-web'
import { Select } from '../../../../../shared/ui/Select'
import { TextareaAutoGrow } from '../../../../../shared/ui/TextareaAutoGrow'
import { cn } from '../../../../../lib/utils'
import type {
  OrdersV2Warehouseman,
  OrdersV2WarehouseDeliveryObjectCatalogItem,
  OrdersV2WarehouseRequestedObject,
} from '../../../ordersV2Api'

const MAX_QUANTITY = 50
const CATALOG_COLLAPSE_THRESHOLD = 3

export type WarehouseItem = OrdersV2WarehouseRequestedObject & {
  transportToWarehouse: boolean
}

export type WarehouseItemsTableProps = {
  catalog: OrdersV2WarehouseDeliveryObjectCatalogItem[]
  items: WarehouseItem[]
  warehousemen: OrdersV2Warehouseman[]
  warehousemanId: string
  transportNotes: string
  isLoadingWarehousemen?: boolean
  disabled?: boolean
  error?: string
  warehousemanError?: string
  onItemsChange: (items: WarehouseItem[]) => void
  onWarehousemanChange: (warehousemanId: string) => void
  onTransportNotesChange: (notes: string) => void
  t: (key: string) => string
}

function sameName(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase()
}

function tryHapticPulse() {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate?.(8)
    } catch {
      // ignore — haptics best-effort
    }
  }
}

export function WarehouseItemsTable({
  catalog,
  items,
  warehousemen,
  warehousemanId,
  transportNotes,
  isLoadingWarehousemen = false,
  disabled = false,
  error,
  warehousemanError,
  onItemsChange,
  onWarehousemanChange,
  onTransportNotesChange,
  t,
}: WarehouseItemsTableProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [isCatalogExpanded, setIsCatalogExpanded] = useState(items.length < CATALOG_COLLAPSE_THRESHOLD)
  const [customDraftName, setCustomDraftName] = useState<string | null>(null)

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const visibleCatalog = useMemo(
    () => catalog
      .map((entry, catalogIndex) => ({ entry, catalogIndex }))
      .filter(({ entry }) => normalizedQuery.length === 0 || entry.name.toLowerCase().includes(normalizedQuery)),
    [catalog, normalizedQuery],
  )

  const warehouseCount = items.filter((item) => item.transportToWarehouse).length
  const totalCount = items.length
  const hasWarehouseItems = warehouseCount > 0

  function commitItems(next: WarehouseItem[]) {
    onItemsChange(next)
  }

  function addOrIncrement(name: string, transportToWarehouse: boolean, defaultQuantity = 1) {
    const normalizedName = name.trim()
    if (!normalizedName) return

    const existingIndex = items.findIndex((item) => sameName(item.name, normalizedName))
    if (existingIndex >= 0) {
      commitItems(items.map((item, index) => (
        index === existingIndex
          ? { ...item, quantity: Math.min(MAX_QUANTITY, item.quantity + defaultQuantity) }
          : item
      )))
      return
    }

    commitItems([...items, { name: normalizedName, quantity: Math.min(MAX_QUANTITY, defaultQuantity), transportToWarehouse }])
  }

  function setQuantityAt(index: number, quantity: number) {
    commitItems(items.map((item, itemIndex) => (
      itemIndex === index ? { ...item, quantity: Math.max(1, Math.min(MAX_QUANTITY, Math.trunc(quantity) || 1)) } : item
    )))
  }

  function setDestinationAt(index: number, destination: 'warehouse' | 'disposal') {
    tryHapticPulse()
    commitItems(items.map((item, itemIndex) => (
      itemIndex === index ? { ...item, transportToWarehouse: destination === 'warehouse' } : item
    )))
  }

  function removeAt(index: number) {
    commitItems(items.filter((_, itemIndex) => itemIndex !== index))
  }

  function submitCustomDraft() {
    if (!customDraftName) return
    const trimmed = customDraftName.trim()
    setCustomDraftName(null)
    if (!trimmed) return
    addOrIncrement(trimmed, true, 1)
  }

  const counterLabel = useMemo(() => {
    if (totalCount === 0) return t('ordersV2.technical.warehouseObjects.counterEmpty')
    if (warehouseCount === 0) return t('ordersV2.technical.warehouseObjects.counterDisposalOnly').replace('{count}', String(totalCount))
    return t('ordersV2.technical.warehouseObjects.counterMixed')
      .replace('{count}', String(totalCount))
      .replace('{warehouseCount}', String(warehouseCount))
  }, [t, totalCount, warehouseCount])

  return (
    <div
      data-testid="orders-v2-technical-warehouse-items-table"
      aria-invalid={error ? true : undefined}
      className={cn(
        'rounded-lg border bg-surface',
        error ? 'border-danger/60' : 'border-border',
      )}
    >
      <div className="sticky top-0 z-10 flex flex-col gap-2 rounded-t-lg border-b border-border bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h4 className="text-sm font-semibold text-ink">{t('ordersV2.technical.warehouseObjects.title')}</h4>
          <p className="mt-1 text-xs text-muted">{t('ordersV2.technical.warehouseObjects.description')}</p>
        </div>
        <span
          data-testid="orders-v2-technical-warehouse-items-counter"
          className={cn(
            'inline-flex w-fit items-center rounded-full px-2.5 py-1 text-xs font-semibold transition-colors',
            hasWarehouseItems ? 'bg-primary/10 text-primary' : 'bg-muted/30 text-muted',
          )}
          aria-live="polite"
        >
          {counterLabel}
        </span>
      </div>

      {error ? (
        <p
          data-testid="orders-v2-technical-warehouse-items-error"
          role="alert"
          className="border-b border-danger/40 bg-danger/10 px-4 py-2 text-sm text-danger"
        >
          {error}
        </p>
      ) : null}

      <div className="px-4 py-3">
        {items.length === 0 ? (
          <div
            data-testid="orders-v2-technical-warehouse-items-empty"
            className="flex flex-col items-center justify-center gap-2 rounded-surface border border-dashed border-border bg-surface2 px-4 py-8 text-center"
          >
            <Package className="h-8 w-8 text-muted" aria-hidden="true" />
            <p className="text-sm text-muted">{t('ordersV2.technical.warehouseObjects.emptyStateHint')}</p>
          </div>
        ) : (
          <div className="grid gap-2">
            {items.map((item, index) => (
              <div
                key={`${item.name}-${index}`}
                data-testid={`orders-v2-technical-warehouse-item-${index}`}
                role="group"
                aria-label={`${item.name}, ${item.quantity} sztuk, ${item.transportToWarehouse ? t('ordersV2.technical.warehouseObjects.destinationWarehouse') : t('ordersV2.technical.warehouseObjects.destinationDisposal')}`}
                className={cn(
                  'grid items-center gap-3 rounded-surface border p-3 transition-colors sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]',
                  item.transportToWarehouse
                    ? 'border-border bg-surface'
                    : 'border-border bg-surface2',
                )}
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-ink">{item.name}</div>
                </div>
                <QuantityStepper
                  value={item.quantity}
                  min={1}
                  max={MAX_QUANTITY}
                  size="sm"
                  disabled={disabled}
                  decrementLabel={`${t('ordersV2.technical.warehouseObjects.decrement')}: ${item.name}`}
                  incrementLabel={`${t('ordersV2.technical.warehouseObjects.increment')}: ${item.name}`}
                  inputAriaLabel={`${t('ordersV2.technical.warehouseObjects.quantity')}: ${item.name}`}
                  inputTestId={`orders-v2-technical-warehouse-object-quantity-${index}`}
                  decrementTestId={`orders-v2-technical-warehouse-item-dec-${index}`}
                  incrementTestId={`orders-v2-technical-warehouse-item-inc-${index}`}
                  onChange={(next) => setQuantityAt(index, next)}
                />
                <DestinationToggle
                  value={item.transportToWarehouse ? 'warehouse' : 'disposal'}
                  disabled={disabled}
                  warehouseLabel={t('ordersV2.technical.warehouseObjects.destinationWarehouse')}
                  disposalLabel={t('ordersV2.technical.warehouseObjects.destinationDisposal')}
                  testId={`orders-v2-technical-warehouse-item-destination-${index}`}
                  onChange={(next) => setDestinationAt(index, next)}
                />
                <button
                  type="button"
                  data-testid={`orders-v2-technical-warehouse-item-remove-${index}`}
                  className="ui-focus-ring flex h-9 w-9 items-center justify-center rounded-surface border border-border bg-surface text-ink disabled:opacity-50"
                  disabled={disabled}
                  onClick={() => removeAt(index)}
                  aria-label={t('ordersV2.technical.warehouseObjects.remove')}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-border px-4 py-3">
        <button
          type="button"
          data-testid="orders-v2-technical-warehouse-catalog-toggle"
          className="ui-focus-ring flex w-full items-center justify-between gap-2 rounded-surface px-2 py-1 text-sm font-medium text-ink hover:bg-surface2"
          aria-expanded={isCatalogExpanded}
          aria-controls="orders-v2-technical-warehouse-catalog-panel"
          onClick={() => setIsCatalogExpanded((prev) => !prev)}
        >
          <span className="inline-flex items-center gap-2">
            {isCatalogExpanded
              ? <ChevronDown className="h-4 w-4" aria-hidden="true" />
              : <ChevronRight className="h-4 w-4" aria-hidden="true" />}
            {t('ordersV2.technical.warehouseObjects.catalogHeader')}
          </span>
          <span className="text-xs text-muted">{t('ordersV2.technical.warehouseObjects.catalogHint')}</span>
        </button>

        {isCatalogExpanded ? (
          <div id="orders-v2-technical-warehouse-catalog-panel" className="mt-3 space-y-3">
            <label className="flex min-h-10 items-center gap-2 rounded-surface border border-border bg-surface2 px-3 text-sm text-ink">
              <Search className="h-4 w-4 text-muted" aria-hidden="true" />
              <input
                data-testid="orders-v2-technical-warehouse-object-search"
                className="ui-field-focus min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted"
                value={searchQuery}
                placeholder={t('ordersV2.technical.warehouseObjects.search')}
                disabled={disabled}
                onChange={(event) => setSearchQuery(event.target.value)}
              />
            </label>

            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {visibleCatalog.map(({ entry, catalogIndex }) => {
                const selectedItem = items.find((current) => sameName(current.name, entry.name))
                return (
                  <button
                    key={entry.name}
                    type="button"
                    data-testid={`orders-v2-technical-warehouse-object-option-${catalogIndex}`}
                    disabled={disabled}
                    aria-pressed={Boolean(selectedItem)}
                    className={cn(
                      'ui-focus-ring min-h-11 rounded-surface border px-3 py-2 text-left text-sm transition',
                      selectedItem
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-surface2 text-ink hover:border-primary/50',
                    )}
                    onClick={() => addOrIncrement(entry.name, true, entry.defaultQuantity)}
                  >
                    <span className="font-medium">{entry.name}</span>
                    {selectedItem ? <span className="ml-2 text-xs">x{selectedItem.quantity}</span> : null}
                  </button>
                )
              })}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              {customDraftName === null ? (
                <button
                  type="button"
                  data-testid="orders-v2-technical-warehouse-add-custom"
                  className="ui-focus-ring inline-flex items-center gap-2 rounded-surface border border-dashed border-border bg-surface2 px-3 py-2 text-sm text-ink hover:border-primary/50"
                  disabled={disabled}
                  onClick={() => setCustomDraftName('')}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t('ordersV2.technical.warehouseObjects.addCustom')}
                </button>
              ) : (
                <div className="flex flex-1 items-center gap-2 rounded-surface border border-primary/40 bg-primary/5 p-2">
                  <input
                    data-testid="orders-v2-technical-warehouse-custom-input"
                    className="ui-field-focus min-w-0 flex-1 rounded-surface border border-border bg-surface px-3 py-1.5 text-sm text-ink outline-none"
                    value={customDraftName}
                    placeholder={t('ordersV2.technical.warehouseObjects.customPlaceholder')}
                    autoFocus
                    disabled={disabled}
                    onChange={(event) => setCustomDraftName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        submitCustomDraft()
                      }
                      if (event.key === 'Escape') {
                        event.preventDefault()
                        setCustomDraftName(null)
                      }
                    }}
                  />
                  <button
                    type="button"
                    data-testid="orders-v2-technical-warehouse-custom-confirm"
                    className="ui-focus-ring rounded-surface border border-primary bg-primary px-3 py-1.5 text-sm font-semibold text-white"
                    disabled={disabled || customDraftName.trim().length === 0}
                    onClick={submitCustomDraft}
                  >
                    {t('ordersV2.technical.warehouseObjects.customConfirm')}
                  </button>
                  <button
                    type="button"
                    data-testid="orders-v2-technical-warehouse-custom-cancel"
                    className="ui-focus-ring rounded-surface border border-border bg-surface px-3 py-1.5 text-sm text-ink"
                    onClick={() => setCustomDraftName(null)}
                  >
                    {t('ordersV2.technical.warehouseObjects.customCancel')}
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>

      {hasWarehouseItems ? (
        <div
          data-testid="orders-v2-technical-warehouse-items-warehouseman-section"
          className="border-t border-primary/30 bg-primary/5 px-4 py-3"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            {t('ordersV2.technical.warehouseObjects.warehousemanSectionTitle')}
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Select
              id="orders-v2-technical-warehouseman-select"
              testId="orders-v2-technical-warehouseman-select"
              label={t('ordersV2.technical.warehouseman')}
              value={warehousemanId}
              error={warehousemanError}
              hint={warehousemen.length === 0 && !isLoadingWarehousemen ? t('ordersV2.technical.noActiveWarehousemen') : undefined}
              disabled={disabled || isLoadingWarehousemen || warehousemen.length === 0}
              onChange={(event) => onWarehousemanChange(event.target.value)}
            >
              <option value="">{t('ordersV2.technical.selectWarehouseman')}</option>
              {warehousemen.map((warehouseman) => (
                <option key={warehouseman.warehousemanId} value={warehouseman.warehousemanId}>
                  {`${warehouseman.firstName} ${warehouseman.lastName}`.trim()}
                </option>
              ))}
            </Select>
            <TextareaAutoGrow
              id="orders-v2-technical-items-to-warehouse"
              testId="orders-v2-technical-items-to-warehouse"
              label={t('ordersV2.technical.transportNotes')}
              hint={t('ordersV2.technical.transportNotesHint')}
              value={transportNotes}
              minRows={2}
              disabled={disabled}
              onChange={(event) => onTransportNotesChange(event.target.value)}
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}
