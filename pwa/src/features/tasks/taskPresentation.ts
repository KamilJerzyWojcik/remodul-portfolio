import type { Language } from '../../i18n/messages'

function normalizeValue(value: string | null | undefined): string | null {
  if (typeof value !== 'string') {
    return null
  }

  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function formatExecutionDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) {
    return value
  }

  const [, year, month, day] = match
  return `${day}.${month}.${year}`
}

export function formatOrderTypeLabel(orderType: string | null | undefined, language: Language): string {
  const normalized = normalizeValue(orderType)
  if (!normalized) {
    return ''
  }

  const orderTypeMap: Record<string, Record<Language, string>> = {
    Demontaz: {
      pl: 'Demontaż',
      en: 'Dismantling',
      uk: 'Демонтаж',
    },
  }

  return orderTypeMap[normalized]?.[language] ?? normalized
}

export function buildPhoneHref(phone: string | null | undefined): string | null {
  const normalized = normalizeValue(phone)
  if (!normalized) {
    return null
  }

  const sanitized = normalized.replace(/(?!^\+)[^\d]/g, '').replace(/^00/, '+')
  return sanitized.length > 0 ? `tel:${sanitized}` : null
}

export function buildMapHref(address: string | null | undefined, userAgent: string): string | null {
  const normalized = normalizeValue(address)
  if (!normalized) {
    return null
  }

  const encodedAddress = encodeURIComponent(normalized)
  const isIos = /iPad|iPhone|iPod/i.test(userAgent)
  return isIos
    ? `https://maps.apple.com/?q=${encodedAddress}`
    : `https://www.google.com/maps/search/?api=1&query=${encodedAddress}`
}

export function getBrowserUserAgent(): string {
  if (typeof navigator === 'undefined') {
    return ''
  }

  return navigator.userAgent ?? ''
}
