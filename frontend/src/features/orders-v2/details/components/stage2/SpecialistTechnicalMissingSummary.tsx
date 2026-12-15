import { AlertCircle } from 'lucide-react'
import type { SpecialistTechnicalMissingField } from '../../utils/detailsTechnicalValidation'

const MISSING_FIELD_LABEL_KEYS: Record<SpecialistTechnicalMissingField, string> = {
  activityDescription: 'ordersV2.technical.activityDescription',
  keysLocation: 'ordersV2.technical.keysLocation',
  oldTechnologyPdf: 'ordersV2.technical.oldTechnologyPdf',
  newTechnologyPdf: 'ordersV2.technical.newTechnologyPdf',
  workGuidelines: 'ordersV2.technical.workGuidelines',
  copperInstallationScope: 'ordersV2.technical.copperInstallationScope',
  crewWorkLimitations: 'ordersV2.technical.crewWorkLimitations',
  transportNotes: 'ordersV2.technical.transportNotes',
  warehousemanId: 'ordersV2.technical.warehouseman',
  warehouseRequestedObjects: 'ordersV2.technical.warehouseObjects.title',
}

export function SpecialistTechnicalMissingSummary({
  missingFields,
  t,
}: {
  missingFields: SpecialistTechnicalMissingField[]
  t: (key: string) => string
}) {
  if (missingFields.length === 0) return null

  return (
    <div
      data-testid="orders-v2-technical-missing-summary"
      role="alert"
      className="rounded-lg border border-error/30 bg-error/5 p-4 text-sm text-error"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
        <div className="min-w-0">
          <p className="font-semibold text-error">{t('ordersV2.details.missingFieldsSummaryTitle')}</p>
          <p className="mt-1 text-error/90">{t('ordersV2.details.savedWithMissing')}</p>
        </div>
      </div>
      <ul className="mt-3 space-y-2">
        {missingFields.map((field) => (
          <li
            key={field}
            data-testid={`orders-v2-technical-missing-summary-item-${field}`}
            className="rounded-control border border-error/20 bg-surface px-3 py-2"
          >
            <span className="font-medium">{t(MISSING_FIELD_LABEL_KEYS[field])}</span>
            <span className="mx-2 text-error/70">-</span>
            <span>{t('ordersV2.details.requiredField')}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
