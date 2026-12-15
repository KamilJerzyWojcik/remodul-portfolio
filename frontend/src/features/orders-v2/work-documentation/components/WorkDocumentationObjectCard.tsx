import { CheckCircle2, ChevronDown, ChevronUp, Clock } from 'lucide-react'
import { useState } from 'react'
import { formatLocalDateTimeToMinute, type UiLanguage } from '../../../../shared/services/timeService'
import type { WorkDocumentationCompleteness } from '../work-documentationCompleteness'
import { WorkDocumentationPhotoPlaceholder } from './WorkDocumentationEmptyState'

interface ObjectPhoto {
  id: string
  label: string
  contentType: string | null
  completedAt: string | null
  tags: string[]
}

interface ShotSlot {
  key: string
  label: string
  photo: ObjectPhoto | null
}

interface WorkDocumentationObjectCardProps {
  name: string
  isClientWarehouse?: boolean
  isMissingOnStore?: boolean
  isCancelledWithReason?: boolean
  cancellationReason?: string | null
  cancellationMetaLabel?: string | null
  missingOnStoreComment?: string | null
  clientWarehouseLabel?: string | null
  completeness: WorkDocumentationCompleteness
  demolitionSection: {
    title: string
    statusLabel: string
    emptyMessage: string | null
    photoCountLabel: string
    shotSlots: ShotSlot[]
    extraPhotos: ObjectPhoto[]
  }
  warehouseReceiptSection: {
    title: string
    statusLabel: string
    emptyMessage: string | null
    photoCountLabel: string
    shotSlots: ShotSlot[]
  } | null
  previewUrls: Record<string, string>
  isPreviewLoading: boolean
  language: UiLanguage
  defaultExpanded?: boolean
}

const completenessConfig: Record<WorkDocumentationCompleteness, {
  icon: typeof CheckCircle2
  iconColor: string
  badge: string
  label: string
}> = {
  complete: {
    icon: CheckCircle2,
    iconColor: 'text-emerald-600 dark:text-emerald-400',
    badge: 'bg-emerald-100 border-emerald-500 text-emerald-800 font-semibold dark:bg-emerald-900 dark:border-emerald-600 dark:text-emerald-200',
    label: 'Komplet ujec',
  },
  partial: {
    icon: Clock,
    iconColor: 'text-amber-600 dark:text-amber-400',
    badge: 'bg-amber-100 border-amber-500 text-amber-800 font-semibold dark:bg-amber-900 dark:border-amber-600 dark:text-amber-200',
    label: 'Niekompletne',
  },
  waiting: {
    icon: Clock,
    iconColor: 'text-slate-500 dark:text-slate-400',
    badge: 'bg-slate-100 border-slate-400 text-slate-700 dark:bg-slate-800 dark:border-slate-600 dark:text-slate-300',
    label: 'Brak ujec',
  },
}

export function WorkDocumentationObjectCard({
  name,
  isClientWarehouse = false,
  isMissingOnStore = false,
  isCancelledWithReason = false,
  cancellationReason = null,
  cancellationMetaLabel = null,
  missingOnStoreComment = null,
  clientWarehouseLabel = null,
  completeness,
  demolitionSection,
  warehouseReceiptSection,
  previewUrls,
  isPreviewLoading,
  language,
  defaultExpanded = true,
}: WorkDocumentationObjectCardProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded)
  const config = completenessConfig[completeness]
  const Icon = config.icon
  const badgeLabel = isCancelledWithReason ? 'Zaliczone bez zdjęć' : isMissingOnStore ? 'Zaliczone wyjątkiem' : config.label

  return (
    <article className="rounded-xl border border-slate-300 bg-white shadow-sm dark:border-slate-600 dark:bg-slate-800">
      {/* Header - always visible */}
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex w-full items-center justify-between gap-4 p-4 text-left transition hover:bg-slate-100 dark:hover:bg-slate-700"
      >
        <div className="flex items-center gap-3">
          <Icon className={`h-5 w-5 ${config.iconColor}`} />
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-900 dark:text-slate-50">{name}</span>
            {isClientWarehouse ? (
              <span className="rounded-full border border-sky-300 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:border-sky-700 dark:bg-sky-950 dark:text-sky-200">
                {clientWarehouseLabel ?? 'Magazyn klienta'}
              </span>
            ) : null}
          </div>
          <span className="text-sm font-medium text-slate-600 dark:text-slate-400">
            {demolitionSection.photoCountLabel}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${config.badge}`}>
            {badgeLabel}
          </span>
          {isExpanded ? (
            <ChevronUp className="h-5 w-5 text-slate-400" />
          ) : (
            <ChevronDown className="h-5 w-5 text-slate-400" />
          )}
        </div>
      </button>

      {/* Content - expandable */}
      {isExpanded && (
        <div className="border-t border-slate-200 p-4 dark:border-slate-600">
          {isCancelledWithReason ? (
            <div
              data-testid="orders-v2-work-documentation-object-cancelled"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-100"
            >
              <div className="font-semibold">Zaliczone bez zdjęć</div>
              <div className="mt-1">{cancellationReason}</div>
              {cancellationMetaLabel ? (
                <div className="mt-2 text-xs text-emerald-700 dark:text-emerald-200">{cancellationMetaLabel}</div>
              ) : null}
            </div>
          ) : isMissingOnStore ? (
            <div
              data-testid="orders-v2-work-documentation-object-missing-on-store"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-100"
            >
              <div className="font-semibold">Zaliczone wyjątkiem</div>
              <div className="mt-1">{missingOnStoreComment ?? 'Obiektu nie ma na sklepie'}</div>
            </div>
          ) : (
            <ObjectPhotoSection
              title={demolitionSection.title}
              statusLabel={demolitionSection.statusLabel}
              emptyMessage={demolitionSection.emptyMessage}
              photoCountLabel={demolitionSection.photoCountLabel}
              shotSlots={demolitionSection.shotSlots}
              extraPhotos={demolitionSection.extraPhotos}
              previewUrls={previewUrls}
              isPreviewLoading={isPreviewLoading}
              language={language}
            />
          )}
          {warehouseReceiptSection ? (
            <ObjectPhotoSection
              title={warehouseReceiptSection.title}
              statusLabel={warehouseReceiptSection.statusLabel}
              emptyMessage={warehouseReceiptSection.emptyMessage}
              photoCountLabel={warehouseReceiptSection.photoCountLabel}
              shotSlots={warehouseReceiptSection.shotSlots}
              extraPhotos={[]}
              previewUrls={previewUrls}
              isPreviewLoading={isPreviewLoading}
              language={language}
              className="mt-4"
            />
          ) : null}
        </div>
      )}
    </article>
  )
}

function ObjectPhotoSection({
  title,
  statusLabel,
  emptyMessage,
  photoCountLabel,
  shotSlots,
  extraPhotos,
  previewUrls,
  isPreviewLoading,
  language,
  className = '',
}: {
  title: string
  statusLabel: string
  emptyMessage: string | null
  photoCountLabel: string
  shotSlots: ShotSlot[]
  extraPhotos: ObjectPhoto[]
  previewUrls: Record<string, string>
  isPreviewLoading: boolean
  language: UiLanguage
  className?: string
}) {
  const hasAnyPhotos = shotSlots.some((slot) => slot.photo) || extraPhotos.length > 0

  return (
    <section className={className}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">{title}</p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{photoCountLabel}</p>
        </div>
        <span className="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200">
          {statusLabel}
        </span>
      </div>

      {hasAnyPhotos ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            {shotSlots.map((slot) => (
              <div key={slot.key} className="space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  {slot.label}
                </span>
                {slot.photo ? (
                  <ObjectPhotoThumbnail
                    photo={slot.photo}
                    previewUrl={previewUrls[slot.photo.id]}
                    isLoading={isPreviewLoading && !previewUrls[slot.photo.id]}
                    language={language}
                  />
                ) : (
                  <WorkDocumentationPhotoPlaceholder />
                )}
              </div>
            ))}
          </div>

          {extraPhotos.length > 0 ? (
            <div className="mt-4" data-testid="orders-v2-work-documentation-object-extra-photos">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Dodatkowe zdjecia ({extraPhotos.length})
              </span>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {extraPhotos.map((photo) => (
                  <ObjectPhotoThumbnail
                    key={photo.id}
                    photo={photo}
                    previewUrl={previewUrls[photo.id]}
                    isLoading={isPreviewLoading && !previewUrls[photo.id]}
                    language={language}
                    compact
                  />
                ))}
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-sm text-slate-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-400">
          {emptyMessage ?? ''}
        </div>
      )}
    </section>
  )
}

function ObjectPhotoThumbnail({
  photo,
  previewUrl,
  isLoading,
  language,
  compact = false,
}: {
  photo: ObjectPhoto
  previewUrl: string | null | undefined
  isLoading: boolean
  language: UiLanguage
  compact?: boolean
}) {
  const timestamp = photo.completedAt
    ? formatLocalDateTimeToMinute(photo.completedAt, language)
    : null

  return (
    <div className="overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm dark:border-slate-600 dark:bg-slate-800">
      {previewUrl ? (
        <img
          src={previewUrl}
          alt={photo.label}
          className={`w-full object-cover ${compact ? 'aspect-square' : 'aspect-[4/3]'}`}
          loading="lazy"
        />
      ) : (
        <div className={`flex items-center justify-center bg-slate-100 dark:bg-slate-800 ${compact ? 'aspect-square' : 'aspect-[4/3]'}`}>
          {isLoading ? (
            <span className="text-xs text-slate-500 dark:text-slate-400">Ladowanie...</span>
          ) : (
            <span className="text-xs text-slate-500 dark:text-slate-400">Niedostepne</span>
          )}
        </div>
      )}
      {!compact && (
        <div className="p-2 bg-slate-50 dark:bg-slate-700">
          <p className="text-xs font-medium text-slate-800 dark:text-slate-100">{photo.label}</p>
          {timestamp && (
            <p className="text-[10px] text-slate-600 dark:text-slate-400">{timestamp}</p>
          )}
        </div>
      )}
    </div>
  )
}
