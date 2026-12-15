import { localeForLanguage } from './languages'
import { MESSAGES, type Language, type PwaMessageCatalog } from './messages'

type PrimitiveMessageParam = string | number
type MessageParams = Record<string, PrimitiveMessageParam>
type DateFormatPreset = 'shortDate' | 'dateTime' | 'time'

type LeafKeys<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? `${Prefix}${K}`
    : T[K] extends Record<string, unknown>
      ? LeafKeys<T[K], `${Prefix}${K}.`>
      : never
}[keyof T & string]

export type MessageKey = LeafKeys<PwaMessageCatalog>
export type TFunction = <K extends MessageKey>(key: K) => string
export type TxFunction = <K extends MessageKey>(key: K, params: MessageParams) => string

export type CatalogTranslator = {
  language: Language
  t: TFunction
  tx: TxFunction
  formatDate: (value: Date | string | number, preset?: DateFormatPreset) => string
}

const DATE_FORMATS: Record<DateFormatPreset, Intl.DateTimeFormatOptions> = {
  shortDate: {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  },
  dateTime: {
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    month: '2-digit',
    year: 'numeric',
  },
  time: {
    hour: '2-digit',
    minute: '2-digit',
  },
}

function getMessage(language: Language, key: string): string {
  if (typeof key !== 'string' || key.trim().length === 0) {
    return ''
  }

  const parts = key.split('.')
  let value: unknown = MESSAGES[language]

  for (const part of parts) {
    if (value && typeof value === 'object' && part in (value as Record<string, unknown>)) {
      value = (value as Record<string, unknown>)[part]
      continue
    }

    return key
  }

  return typeof value === 'string' ? value : key
}

function interpolateMessage(template: string, params: MessageParams): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, paramName: string) => {
    const value = params[paramName]
    return value === undefined ? match : String(value)
  })
}

export function createCatalogTranslator(language: Language): CatalogTranslator {
  const t: TFunction = ((key: string) => getMessage(language, key)) as TFunction
  const tx: TxFunction = ((key: string, params: MessageParams) => (
    interpolateMessage(getMessage(language, key), params)
  )) as TxFunction

  return {
    language,
    t,
    tx,
    formatDate(value, preset = 'shortDate') {
      return new Intl.DateTimeFormat(localeForLanguage(language), DATE_FORMATS[preset]).format(new Date(value))
    },
  }
}
