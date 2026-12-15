import type {
  OrdersV2FormStage,
  OrdersV2HistoryItem,
  OrdersV2TechnicalAdditionalAttachment,
} from './ordersV2Api'

export type OrdersV2StepState = 'completed' | 'current' | 'upcoming'

export type OrdersV2StageStep = {
  stage: OrdersV2FormStage
  state: OrdersV2StepState
}

const ORDERED_STAGES: OrdersV2FormStage[] = [
  'Inicjalizacja',
  'ZbieranieInformacji',
  'WRealizacji',
  'WystawianieFaktury',
]

export function buildOrdersV2Stepper(currentStage: OrdersV2FormStage): OrdersV2StageStep[] {
  const currentIndex = ORDERED_STAGES.indexOf(currentStage)
  return ORDERED_STAGES.map((stage, index) => ({
    stage,
    state: index < currentIndex ? 'completed' : index === currentIndex ? 'current' : 'upcoming',
  }))
}

export type InvoiceChecklistInput = {
  executionDate: string
  location: string
  specialist: string
  partner: string
  estimatedAmount: string
  sapNumber: string
  workDocumentation: string
  modernizationProtocol: string
}

export type InvoiceChecklistItem = {
  key:
    | 'executionDate'
    | 'location'
    | 'specialist'
    | 'partner'
    | 'estimatedAmount'
    | 'sapNumber'
    | 'workDocumentation'
    | 'modernizationProtocol'
  complete: boolean
}

function hasValue(value: string): boolean {
  return value.trim().length > 0
}

export function buildInvoiceChecklist(input: InvoiceChecklistInput): InvoiceChecklistItem[] {
  return [
    { key: 'executionDate', complete: hasValue(input.executionDate) },
    { key: 'location', complete: hasValue(input.location) },
    { key: 'specialist', complete: hasValue(input.specialist) },
    { key: 'partner', complete: hasValue(input.partner) },
    { key: 'estimatedAmount', complete: hasValue(input.estimatedAmount) },
    { key: 'sapNumber', complete: hasValue(input.sapNumber) },
    { key: 'workDocumentation', complete: hasValue(input.workDocumentation) },
    { key: 'modernizationProtocol', complete: hasValue(input.modernizationProtocol) },
  ]
}

export type OrderIntakeSnapshot = {
  location: string
  sapNumber: string
  partnerId: string
  specialistAccountId: string
}

export type SettlementSnapshot = {
  demolitionAmount: string
  workDocumentationPdf: string
  invoiceIssued: string
  foreman: string
  workers: string
  subcontractorId: string
}

export type TechnicalSnapshot = {
  activityDescription: string
  keysLocation: string
  oldTechnologyPdf: string
  newTechnologyPdf: string
  workGuidelines: string
  copperInstallationScope: string
  aggregatesLocation: string
  aggregatesLocationAttachmentStoredPath?: string
  aggregatesLocationAttachmentFileName?: string
  aggregatesLocationAttachmentContentType?: string
  crewWorkLimitations: string
  itemsToTake: string
  warehouseTransportRequired: boolean
  itemsToWarehouse: string
  warehousemanId: string
  warehousemanName: string
  warehouseRequestedObjects: Array<{ name: string; quantity: number; transportToWarehouse?: boolean }>
  additionalTechnicalAttachments: OrdersV2TechnicalAdditionalAttachment[]
  additionalInformation: string
}

function readPayloadString(payload: Record<string, unknown> | null, key: string): string {
  const value = payload?.[key]
  return typeof value === 'string' ? value : ''
}

function readPayloadGuid(payload: Record<string, unknown> | null, key: string): string {
  const value = payload?.[key]
  if (typeof value === 'string') return value
  if (typeof value === 'number') return String(value)
  return ''
}

function readPayloadBool(payload: Record<string, unknown> | null, key: string): boolean {
  const value = payload?.[key]
  if (typeof value === 'boolean') return value
  if (typeof value === 'string') return value.toLowerCase() === 'true'
  return false
}

function readPayloadWarehouseRequestedObjects(payload: Record<string, unknown> | null): Array<{ name: string; quantity: number; transportToWarehouse?: boolean }> {
  const value = payload?.warehouseRequestedObjects
  if (!Array.isArray(value)) return []

  return value
    .map((item) => {
      if (!item || typeof item !== 'object') return null
      const record = item as Record<string, unknown>
      const name = typeof record.name === 'string' ? record.name : ''
      const quantity = typeof record.quantity === 'number' ? record.quantity : Number(record.quantity)
      if (name.trim().length === 0 || !Number.isFinite(quantity) || quantity <= 0) return null
      const transportRaw = record.transportToWarehouse
      const base = { name: name.trim(), quantity: Math.trunc(quantity) }
      return typeof transportRaw === 'boolean' ? { ...base, transportToWarehouse: transportRaw } : base
    })
    .filter((item): item is { name: string; quantity: number; transportToWarehouse?: boolean } => item !== null)
}

function readPayloadAdditionalTechnicalAttachments(
  payload: Record<string, unknown> | null,
): OrdersV2TechnicalAdditionalAttachment[] {
  const value = payload?.additionalTechnicalAttachments
  if (!Array.isArray(value)) return []

  return value
    .map((item) => {
      if (!item || typeof item !== 'object') return null
      const record = item as Record<string, unknown>
      const attachmentId = typeof record.attachmentId === 'string' ? record.attachmentId : ''
      const fileName = typeof record.fileName === 'string' ? record.fileName : ''
      const contentType = typeof record.contentType === 'string' ? record.contentType : ''
      const sizeBytes = typeof record.sizeBytes === 'number' ? record.sizeBytes : Number(record.sizeBytes)
      const uploadedAtUtc = typeof record.uploadedAtUtc === 'string' ? record.uploadedAtUtc : ''

      if (
        attachmentId.trim().length === 0
        || fileName.trim().length === 0
        || contentType.trim().length === 0
        || !Number.isFinite(sizeBytes)
        || sizeBytes < 0
        || uploadedAtUtc.trim().length === 0
      ) {
        return null
      }

      return {
        attachmentId,
        fileName,
        contentType,
        sizeBytes,
        uploadedAtUtc,
      }
    })
    .filter((item): item is OrdersV2TechnicalAdditionalAttachment => item !== null)
}

export function extractOrderIntakeSnapshot(history: OrdersV2HistoryItem[]): OrderIntakeSnapshot {
  const created = history.find((entry) => entry.eventType === 'OrderCreated')
  return {
    location: readPayloadString(created?.payload ?? null, 'location'),
    sapNumber: readPayloadString(created?.payload ?? null, 'sapNumber'),
    partnerId: readPayloadGuid(created?.payload ?? null, 'partnerId'),
    specialistAccountId: readPayloadGuid(created?.payload ?? null, 'specialistAccountId'),
  }
}

export function extractSettlementSnapshot(history: OrdersV2HistoryItem[]): SettlementSnapshot {
  const settlement = history.find((entry) => entry.eventType === 'SettlementSummaryUpdated')
  const invoiceStage = history.find((entry) => entry.eventType === 'InvoiceStageUpdated')
  const invoiceMarked = history.find((entry) => entry.eventType === 'InvoiceMarkedIssued')
  const invoiceIssued = readPayloadString(invoiceStage?.payload ?? null, 'invoiceIssued')
    || readPayloadString(settlement?.payload ?? null, 'invoiceIssued')
    || (invoiceMarked ? 'Tak' : '')

  return {
    demolitionAmount: readPayloadString(settlement?.payload ?? null, 'demolitionAmount'),
    workDocumentationPdf: readPayloadString(settlement?.payload ?? null, 'workDocumentationPdf'),
    invoiceIssued,
    foreman: readPayloadString(settlement?.payload ?? null, 'foreman'),
    workers: readPayloadString(settlement?.payload ?? null, 'workers'),
    subcontractorId: readPayloadGuid(settlement?.payload ?? null, 'subcontractorId'),
  }
}

export function extractTechnicalSnapshot(history: OrdersV2HistoryItem[]): TechnicalSnapshot {
  const technical = history.find((entry) => entry.eventType === 'TechnicalDataUpdated')
  return {
    activityDescription: readPayloadString(technical?.payload ?? null, 'activityDescription'),
    keysLocation: readPayloadString(technical?.payload ?? null, 'keysLocation'),
    oldTechnologyPdf: readPayloadString(technical?.payload ?? null, 'oldTechnologyPdf'),
    newTechnologyPdf: readPayloadString(technical?.payload ?? null, 'newTechnologyPdf'),
    workGuidelines: readPayloadString(technical?.payload ?? null, 'workGuidelines'),
    copperInstallationScope: readPayloadString(technical?.payload ?? null, 'copperInstallationScope'),
    aggregatesLocation: readPayloadString(technical?.payload ?? null, 'aggregatesLocation'),
    aggregatesLocationAttachmentStoredPath: readPayloadString(technical?.payload ?? null, 'aggregatesLocationAttachmentStoredPath'),
    aggregatesLocationAttachmentFileName: readPayloadString(technical?.payload ?? null, 'aggregatesLocationAttachmentFileName'),
    aggregatesLocationAttachmentContentType: readPayloadString(technical?.payload ?? null, 'aggregatesLocationAttachmentContentType'),
    crewWorkLimitations: readPayloadString(technical?.payload ?? null, 'crewWorkLimitations'),
    itemsToTake: readPayloadString(technical?.payload ?? null, 'itemsToTake'),
    warehouseTransportRequired: readPayloadBool(technical?.payload ?? null, 'warehouseTransportRequired'),
    itemsToWarehouse: readPayloadString(technical?.payload ?? null, 'itemsToWarehouse'),
    warehousemanId: readPayloadGuid(technical?.payload ?? null, 'warehousemanId'),
    warehousemanName: readPayloadString(technical?.payload ?? null, 'warehousemanName'),
    warehouseRequestedObjects: readPayloadWarehouseRequestedObjects(technical?.payload ?? null),
    additionalTechnicalAttachments: readPayloadAdditionalTechnicalAttachments(technical?.payload ?? null),
    additionalInformation: readPayloadString(technical?.payload ?? null, 'additionalInformation'),
  }
}
