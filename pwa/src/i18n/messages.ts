import { enMessages } from './catalogs/en'
import { plMessages } from './catalogs/pl'
import { ukMessages } from './catalogs/uk'
import type { PwaMessageCatalog } from './catalogs/types'
import type { Language } from './languages'

export {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGE_CODES,
  SUPPORTED_LANGUAGES,
  isSupportedLanguage,
} from './languages'
export type { Language } from './languages'
export type { PwaMessageCatalog } from './catalogs/types'

export const MESSAGES = {
  pl: plMessages,
  en: enMessages,
  uk: ukMessages,
} as const satisfies Record<Language, PwaMessageCatalog>
