export const TECHNICAL_REQUIRED_FIELDS = [
  'activityDescription',
  'keysLocation',
  'oldTechnologyPdf',
  'newTechnologyPdf',
  'workGuidelines',
  'copperInstallationScope',
  'crewWorkLimitations',
] as const

export type TechnicalFieldKey = (typeof TECHNICAL_REQUIRED_FIELDS)[number]
export type SpecialistTechnicalMissingField =
  | TechnicalFieldKey
  | 'transportNotes'
  | 'warehousemanId'
  | 'warehouseRequestedObjects'

export type RequiredTechnicalFieldsInput = Record<TechnicalFieldKey, string>

const INVISIBLE_TEXT_RE = /[\p{White_Space}\p{Cf}]+/gu

export function hasMeaningfulText(value: string): boolean {
  return value.replace(INVISIBLE_TEXT_RE, '').length > 0
}

export function hasAllTechnicalFields(input: RequiredTechnicalFieldsInput): boolean {
  return Object.values(input).every(hasMeaningfulText)
}

export function collectMissingTechnicalFields(input: RequiredTechnicalFieldsInput): TechnicalFieldKey[] {
  return TECHNICAL_REQUIRED_FIELDS.filter((field) => !hasMeaningfulText(input[field]))
}
