import { Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { QuantityStepper } from '@remodul/ui-web'
import { cn } from '../../../../../lib/utils'
import type {
  OrdersV2WarehouseDeliveryObjectCatalogItem,
  OrdersV2WarehouseRequestedObject,
} from '../../../ordersV2Api'

type WarehouseRequestedObjectsChecklistProps = {
  catalog: OrdersV2WarehouseDeliveryObjectCatalogItem[]
  selected: OrdersV2WarehouseRequestedObject[]
  disabled?: boolean
  error?: string
  onChange: (items: OrdersV2WarehouseRequestedObject[]) => void
  t: (key: string) => string
}

const MAX_QUANTITY = 50

export function WarehouseRequestedObjectsChecklist({
  catalog,
  selected,
  disabled = false,
  error,
  onChange,
  t,
}: WarehouseRequestedObjectsChecklistProps) {
  const [query, setQuery] = useState('')
  const selectedCount = selected.reduce((sum, item) => sum + item.quantity, 0)
  const normalizedQuery = query.trim().toLowerCase()
  const visibleCatalog = useMemo(
    () => catalog
      .map((item, catalogIndex) => ({ item, catalogIndex }))
      .filter(({ item }) => normalizedQuery.length === 0 || item.name.toLowerCase().includes(normalizedQuery)),
    [catalog, normalizedQuery],
  )

  function addOrIncrement(name: string, quantity = 1) {
    const normalizedName = name.trim()
    if (!normalizedName) return

    const existingIndex = selected.findIndex((item) => sameName(item.name, normalizedName))
    if (existingIndex >= 0) {
      onChange(selected.map((item, index) => (
        index === existingIndex ? { ...item, quantity: Math.min(MAX_QUANTITY, item.quantity + quantity) } : item
      )))
      return
    }

    onChange([...selected, { name: normalizedName, quantity: Math.min(MAX_QUANTITY, quantity) }])
  }

  function setQuantity(index: number, quantity: number) {
    onChange(selected.map((item, itemIndex) => (
      itemIndex === index ? { ...item, quantity: Math.max(1, Math.min(MAX_QUANTITY, Math.trunc(quantity) || 1)) } : item
    )))
  }

  function remove(index: number) {
    onChange(selected.filter((_, itemIndex) => itemIndex !== index))
  }

  return (
    <div
      data-testid="orders-v2-technical-warehouse-object-checklist"
      aria-invalid={error ? true : undefined}
      className={cn(
        'rounded-lg border bg-surface p-4',
        error ? 'border-danger/60' : 'border-border',
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h4 className="text-sm font-semibold text-ink">{t('ordersV2.technical.warehouseObjects.title')}</h4>
          <p className="mt-1 text-xs text-muted">{t('ordersV2.technical.warehouseObjects.description')}</p>
        </div>
        <span className="inline-flex w-fit items-center rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
          {t('ordersV2.technical.warehouseObjects.selectedCount')}: {selectedCount}
        </span>
      </div>

      {error ? (
        <p data-testid="orders-v2-technical-warehouse-object-error" role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      ) : null}

      <label className="mt-4 flex min-h-10 items-center gap-2 rounded-surface border border-border bg-surface2 px-3 text-sm text-ink">
        <Search className="h-4 w-4 text-muted" aria-hidden="true" />
        <input
          data-testid="orders-v2-technical-warehouse-object-search"
          className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted"
          value={query}
          placeholder={t('ordersV2.technical.warehouseObjects.search')}
          disabled={disabled}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>

      <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {visibleCatalog.map(({ item, catalogIndex }) => {
          const selectedItem = selected.find((entry) => sameName(entry.name, item.name))
          return (
            <button
              key={item.name}
              type="button"
              data-testid={`orders-v2-technical-warehouse-object-option-${catalogIndex}`}
              disabled={disabled}
              aria-pressed={Boolean(selectedItem)}
              className={cn(
                'min-h-11 rounded-surface border px-3 py-2 text-left text-sm transition',
                selectedItem
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border bg-surface2 text-ink hover:border-primary/50',
              )}
              onClick={() => addOrIncrement(item.name, item.defaultQuantity)}
            >
              <span className="font-medium">{item.name}</span>
              {selectedItem ? <span className="ml-2 text-xs">x{selectedItem.quantity}</span> : null}
            </button>
          )
        })}
      </div>

      {selected.length > 0 ? (
        <div className="mt-4 grid gap-2">
          {selected.map((item, index) => (
            <div
              key={item.name}
              data-testid={`orders-v2-technical-warehouse-object-selected-${index}`}
              className="grid gap-2 rounded-surface border border-border bg-surface2 p-2 sm:grid-cols-[1fr_auto]"
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-ink">{item.name}</div>
                <div className="text-xs text-muted">{t('ordersV2.technical.warehouseObjects.quantity')}</div>
              </div>
              <div className="flex items-center gap-1">
                <QuantityStepper
                  value={item.quantity}
                  min={1}
                  max={MAX_QUANTITY}
                  size="sm"
                  disabled={disabled}
                  decrementLabel={t('ordersV2.technical.warehouseObjects.decrement')}
                  incrementLabel={t('ordersV2.technical.warehouseObjects.increment')}
                  inputTestId={`orders-v2-technical-warehouse-object-quantity-${index}`}
                  onChange={(next) => setQuantity(index, next)}
                />
                <button
                  type="button"
                  className="ui-focus-ring flex h-9 w-9 items-center justify-center rounded-surface border border-border bg-surface text-ink"
                  disabled={disabled}
                  onClick={() => remove(index)}
                  aria-label={t('ordersV2.technical.warehouseObjects.remove')}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function sameName(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase()
}
