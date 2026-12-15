import { useMemo, useState } from 'react'
import { Input } from '@remodul/ui-web'
import type { PwaWarehouseDeliveryObjectCatalogItem } from './workflowApi'

type CatalogStatus = 'idle' | 'loading' | 'ready' | 'error'

type DuringObjectNameCatalogFieldCopy = {
  hint: string
  listLabel: string
  loading: string
  error: string
}

type DuringObjectNameCatalogFieldProps = {
  id: string
  label: string
  value: string
  catalogItems: PwaWarehouseDeliveryObjectCatalogItem[]
  catalogStatus: CatalogStatus
  copy: DuringObjectNameCatalogFieldCopy
  onBlur: () => void
  onChange: (value: string) => void
  onSelect: (value: string) => void
}

function normalizeSearchValue(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
}

function getVisibleItems(
  items: PwaWarehouseDeliveryObjectCatalogItem[],
  value: string,
): PwaWarehouseDeliveryObjectCatalogItem[] {
  const normalizedValue = normalizeSearchValue(value)
  if (!normalizedValue) {
    return [...items].sort((a, b) => a.name.localeCompare(b.name, 'pl'))
  }
  return items.filter((item) => normalizeSearchValue(item.name).includes(normalizedValue))
}

export function DuringObjectNameCatalogField({
  id,
  label,
  value,
  catalogItems,
  catalogStatus,
  copy,
  onBlur,
  onChange,
  onSelect,
}: DuringObjectNameCatalogFieldProps) {
  const [isOpen, setIsOpen] = useState(false)
  const visibleItems = useMemo(() => getVisibleItems(catalogItems, value), [catalogItems, value])
  const hasVisibleSuggestions = catalogStatus === 'ready' && visibleItems.length > 0
  const showCatalogPanel = isOpen && hasVisibleSuggestions
  const hint = catalogStatus === 'error'
    ? copy.error
    : catalogStatus === 'loading'
      ? copy.loading
      : copy.hint

  return (
    <div
      className="relative space-y-2"
      onBlur={(event) => {
        const nextTarget = event.relatedTarget instanceof Node ? event.relatedTarget : null
        if (event.currentTarget.contains(nextTarget)) {
          return
        }

        setIsOpen(false)
        onBlur()
      }}
    >
      <Input
        id={id}
        label={label}
        aria-label={label}
        hint={hint}
        value={value}
        autoComplete="off"
        aria-expanded={showCatalogPanel}
        aria-controls={`${id}-catalog`}
        onFocus={() => setIsOpen(true)}
        onChange={(event) => {
          setIsOpen(true)
          onChange(event.currentTarget.value)
        }}
      />
      {showCatalogPanel ? (
        <div
          id={`${id}-catalog`}
          role="region"
          aria-label={copy.listLabel}
          data-testid="pwa-during-object-catalog-list"
          className="absolute inset-x-0 top-full z-20 mt-2 max-h-[60vh] overflow-y-auto rounded-[1rem] border border-border bg-surface p-2 shadow-subtle"
        >
          {hasVisibleSuggestions ? (
            <div className="space-y-1">
              {visibleItems.map((item, index) => (
                <button
                  key={item.name}
                  type="button"
                  data-testid={`pwa-during-object-catalog-option-${index}`}
                  className="ui-focus-ring flex min-h-12 w-full items-center rounded-xl px-3 py-3 text-left text-sm font-medium text-ink transition hover:bg-surface-2"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    setIsOpen(false)
                    onSelect(item.name)
                  }}
                >
                  {item.name}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
