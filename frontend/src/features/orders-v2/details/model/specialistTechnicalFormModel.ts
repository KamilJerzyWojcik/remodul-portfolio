import type { TechnicalSnapshot } from '../../detailsPresentation'
import type { OrdersV2TechnicalAdditionalAttachment, OrdersV2TechnicalStageData } from '../../ordersV2Api'
import type { WarehouseItem } from '../components/stage2/WarehouseItemsTable'
import {
  hasMeaningfulText,
  type SpecialistTechnicalMissingField,
} from '../utils/detailsTechnicalValidation'

export type SpecialistTechnicalFormValues = {
  activityDescription: string
  keysLocation: string
  oldTechnologyPdf: string
  newTechnologyPdf: string
  workGuidelines: string
  copperInstallationScope: string
  aggregatesLocation: string
  aggregatesLocationAttachmentStoredPath: string
  aggregatesLocationAttachmentFileName: string
  aggregatesLocationAttachmentContentType: string
  crewWorkLimitations: string
  transportNotes: string
  warehousemanId: string
  warehousemanName: string
  warehouseRequestedObjects: WarehouseItem[]
  additionalTechnicalAttachments: OrdersV2TechnicalAdditionalAttachment[]
  additionalInformation: string
}

export type SpecialistTechnicalSectionId =
  | 'activity'
  | 'documents'
  | 'location'
  | 'copper'
  | 'materials'
  | 'additional'
  | 'additionalFiles'

export type SpecialistTechnicalFieldId =
  | 'activityDescription'
  | 'oldTechnologyPdf'
  | 'newTechnologyPdf'
  | 'keysLocation'
  | 'workGuidelines'
  | 'copperInstallationScope'
  | 'aggregatesLocation'
  | 'crewWorkLimitations'
  | 'warehouseRequestedObjects'
  | 'warehousemanId'
  | 'transportNotes'
  | 'additionalInformation'

export type SpecialistTechnicalFieldState = {
  id: SpecialistTechnicalFieldId
  sectionId: SpecialistTechnicalSectionId
  isActive: boolean
  isRequired: boolean
  isComplete: boolean
}

export type SpecialistTechnicalSectionVm = {
  id: SpecialistTechnicalSectionId
  fieldIds: SpecialistTechnicalFieldId[]
  activeFieldIds: SpecialistTechnicalFieldId[]
  totalCount: number
  completedCount: number
  isComplete: boolean
}

export type SpecialistTechnicalSectionsVm = {
  sections: Record<SpecialistTechnicalSectionId, SpecialistTechnicalSectionVm>
  fields: Record<SpecialistTechnicalFieldId, SpecialistTechnicalFieldState>
  totalCount: number
  completedCount: number
}

export const EMPTY_SPECIALIST_TECHNICAL_VALUES: SpecialistTechnicalFormValues = {
  activityDescription: '',
  keysLocation: '',
  oldTechnologyPdf: '',
  newTechnologyPdf: '',
  workGuidelines: '',
  copperInstallationScope: '',
  aggregatesLocation: '',
  aggregatesLocationAttachmentStoredPath: '',
  aggregatesLocationAttachmentFileName: '',
  aggregatesLocationAttachmentContentType: '',
  crewWorkLimitations: '',
  transportNotes: '',
  warehousemanId: '',
  warehousemanName: '',
  warehouseRequestedObjects: [],
  additionalTechnicalAttachments: [],
  additionalInformation: '',
}

type SpecialistTechnicalFieldDefinition = {
  sectionId: SpecialistTechnicalSectionId
  isActive?: (values: SpecialistTechnicalFormValues) => boolean
  isRequired?: (values: SpecialistTechnicalFormValues) => boolean
}

const SECTION_FIELD_ORDER: Record<SpecialistTechnicalSectionId, SpecialistTechnicalFieldId[]> = {
  activity: ['activityDescription'],
  documents: ['oldTechnologyPdf', 'newTechnologyPdf'],
  location: ['keysLocation', 'workGuidelines'],
  copper: ['copperInstallationScope', 'aggregatesLocation'],
  materials: ['crewWorkLimitations', 'warehouseRequestedObjects', 'warehousemanId', 'transportNotes'],
  additional: ['additionalInformation'],
  additionalFiles: [],
}

function hasAnyWarehouseBoundItem(values: SpecialistTechnicalFormValues): boolean {
  return values.warehouseRequestedObjects.some((item) => item.transportToWarehouse)
}

const SECTION_ORDER: SpecialistTechnicalSectionId[] = [
  'activity',
  'documents',
  'location',
  'copper',
  'materials',
  'additional',
  'additionalFiles',
]

const FIELD_DEFINITIONS: Record<SpecialistTechnicalFieldId, SpecialistTechnicalFieldDefinition> = {
  activityDescription: {
    sectionId: 'activity',
    isRequired: () => true,
  },
  oldTechnologyPdf: {
    sectionId: 'documents',
    isRequired: () => true,
  },
  newTechnologyPdf: {
    sectionId: 'documents',
    isRequired: () => true,
  },
  keysLocation: {
    sectionId: 'location',
    isRequired: () => true,
  },
  workGuidelines: {
    sectionId: 'location',
    isRequired: () => true,
  },
  copperInstallationScope: {
    sectionId: 'copper',
    isRequired: () => true,
  },
  aggregatesLocation: {
    sectionId: 'copper',
  },
  crewWorkLimitations: {
    sectionId: 'materials',
    isRequired: () => true,
  },
  warehouseRequestedObjects: {
    sectionId: 'materials',
  },
  warehousemanId: {
    sectionId: 'materials',
    isActive: hasAnyWarehouseBoundItem,
    isRequired: hasAnyWarehouseBoundItem,
  },
  transportNotes: {
    sectionId: 'materials',
    isActive: hasAnyWarehouseBoundItem,
    isRequired: () => false,
  },
  additionalInformation: {
    sectionId: 'additional',
  },
}

export function buildSpecialistTechnicalValues(
  source?: Partial<OrdersV2TechnicalStageData> | TechnicalSnapshot | null,
): SpecialistTechnicalFormValues {
  if (!source) return EMPTY_SPECIALIST_TECHNICAL_VALUES

  const requestedObjects = (source.warehouseRequestedObjects ?? []).map((item) => ({
    name: item.name,
    quantity: item.quantity,
    // Legacy items without transportToWarehouse default to true (backward compat
    // with pre-redesign payload where the whole list meant 'to warehouse').
    transportToWarehouse: item.transportToWarehouse ?? true,
  }))

  return {
    activityDescription: source.activityDescription ?? '',
    keysLocation: source.keysLocation ?? '',
    oldTechnologyPdf: source.oldTechnologyPdf ?? '',
    newTechnologyPdf: source.newTechnologyPdf ?? '',
    workGuidelines: source.workGuidelines ?? '',
    copperInstallationScope: source.copperInstallationScope ?? '',
    aggregatesLocation: source.aggregatesLocation ?? '',
    aggregatesLocationAttachmentStoredPath: source.aggregatesLocationAttachmentStoredPath ?? '',
    aggregatesLocationAttachmentFileName: source.aggregatesLocationAttachmentFileName ?? '',
    aggregatesLocationAttachmentContentType: source.aggregatesLocationAttachmentContentType ?? '',
    crewWorkLimitations: source.crewWorkLimitations ?? '',
    transportNotes: source.itemsToWarehouse ?? '',
    warehousemanId: source.warehousemanId ?? '',
    warehousemanName: source.warehousemanName ?? '',
    warehouseRequestedObjects: requestedObjects,
    additionalTechnicalAttachments: source.additionalTechnicalAttachments ?? [],
    additionalInformation: source.additionalInformation ?? '',
  }
}

function isFieldComplete(fieldId: SpecialistTechnicalFieldId, values: SpecialistTechnicalFormValues): boolean {
  if (fieldId === 'warehouseRequestedObjects') {
    return values.warehouseRequestedObjects.length > 0
  }
  const value = values[fieldId]
  return typeof value === 'string' ? hasMeaningfulText(value) : false
}

export { hasAnyWarehouseBoundItem }

function buildFieldState(
  fieldId: SpecialistTechnicalFieldId,
  values: SpecialistTechnicalFormValues,
): SpecialistTechnicalFieldState {
  const definition = FIELD_DEFINITIONS[fieldId]
  const isActive = definition.isActive?.(values) ?? true
  const isRequired = definition.isRequired?.(values) ?? false

  return {
    id: fieldId,
    sectionId: definition.sectionId,
    isActive,
    isRequired,
    isComplete: isFieldComplete(fieldId, values),
  }
}

export function buildSpecialistTechnicalSectionsVm(
  values: SpecialistTechnicalFormValues,
): SpecialistTechnicalSectionsVm {
  const fields = {} as Record<SpecialistTechnicalFieldId, SpecialistTechnicalFieldState>

  for (const fieldId of Object.keys(FIELD_DEFINITIONS) as SpecialistTechnicalFieldId[]) {
    fields[fieldId] = buildFieldState(fieldId, values)
  }

  const sections = {} as Record<SpecialistTechnicalSectionId, SpecialistTechnicalSectionVm>

  for (const sectionId of SECTION_ORDER) {
    const fieldIds = SECTION_FIELD_ORDER[sectionId]
    const activeFieldIds = fieldIds.filter((fieldId) => fields[fieldId].isActive)
    const requiredActiveFieldIds = activeFieldIds.filter((fieldId) => fields[fieldId].isRequired)
    const completedCount = requiredActiveFieldIds.filter((fieldId) => fields[fieldId].isComplete).length
    const totalCount = requiredActiveFieldIds.length

    sections[sectionId] = {
      id: sectionId,
      fieldIds,
      activeFieldIds,
      totalCount,
      completedCount,
      isComplete: completedCount === totalCount,
    }
  }

  return {
    sections,
    fields,
    totalCount: SECTION_ORDER.reduce((sum, sectionId) => sum + sections[sectionId].totalCount, 0),
    completedCount: SECTION_ORDER.reduce((sum, sectionId) => sum + sections[sectionId].completedCount, 0),
  }
}

export function collectRequiredSpecialistTechnicalMissingFields(
  values: SpecialistTechnicalFormValues,
): SpecialistTechnicalMissingField[] {
  const fields = buildSpecialistTechnicalSectionsVm(values).fields

  return (Object.keys(fields) as SpecialistTechnicalFieldId[])
    .filter((fieldId) => fields[fieldId].isActive && fields[fieldId].isRequired && !fields[fieldId].isComplete)
    .map((fieldId) => fieldId as SpecialistTechnicalMissingField)
}

export function isSpecialistTechnicalComplete(values: SpecialistTechnicalFormValues): boolean {
  return collectRequiredSpecialistTechnicalMissingFields(values).length === 0
}
