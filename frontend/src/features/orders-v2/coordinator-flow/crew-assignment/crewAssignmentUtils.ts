import type { OrdersV2Worker } from '../../ordersV2Api'

export type TFunction = (key: string) => string

export function matchesWorkerSearch(worker: OrdersV2Worker, query: string): boolean {
  const normalizedQuery = normalizeSearchText(query)
  if (!normalizedQuery) return true

  const searchableText = [
    worker.firstName,
    worker.lastName,
    formatWorkerName(worker),
    worker.phone,
    worker.email,
  ].join(' ')
  const normalizedText = normalizeSearchText(searchableText)
  const compactText = compactSearchText(searchableText)
  const terms = normalizedQuery.split(' ').filter(Boolean)

  return terms.every((term) => normalizedText.includes(term) || compactText.includes(compactSearchText(term)))
}

export function formatWorkerName(worker: OrdersV2Worker): string {
  return `${worker.firstName} ${worker.lastName}`.trim()
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

function compactSearchText(value: string): string {
  return normalizeSearchText(value).replace(/[^a-z0-9]+/g, '')
}
