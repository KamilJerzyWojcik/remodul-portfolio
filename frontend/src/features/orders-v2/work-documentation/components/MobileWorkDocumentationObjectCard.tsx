import { useState } from 'react'
import { Camera, Check, ChevronDown, ChevronUp, ImageIcon, Plus } from 'lucide-react'
import type { WorkDocumentationPhotoVm } from '../work-documentationPageVm'
import type { WorkDocumentationCompleteness as ObjectCompleteness } from '../work-documentationCompleteness'
export type { ObjectCompleteness }
export type ObjectPhotoSlotStatus = 'required' | 'optional' | 'filled'

export interface ObjectPhotoSlot {
  key: string
  label: string
  status: ObjectPhotoSlotStatus
  photo: WorkDocumentationPhotoVm | null
  previewUrl: string | null
}

export interface MobileWorkDocumentationObjectCardProps {
  objectId: string
  objectName: string
  completeness: ObjectCompleteness
  requiredShotsCount: number
  filledShotsCount: number
  extraPhotosCount: number
  photoSlots: ObjectPhotoSlot[]
  extraPhotos: WorkDocumentationPhotoVm[]
  extraPhotoPreviewUrls: Record<string, string>
  onAddExtraPhoto?: () => void
  onPhotoClick?: (photoId: string) => void
  testId?: string
}

const completenessStyles: Record<ObjectCompleteness, { bg: string; border: string; badge: string; label: string }> = {
  complete: {
    bg: 'bg-emerald-50 dark:bg-emerald-900/20',
    border: 'border-emerald-400 dark:border-emerald-600',
    badge: 'bg-emerald-500 text-white',
    label: 'Kompletny',
  },
  partial: {
    bg: 'bg-amber-50 dark:bg-amber-900/20',
    border: 'border-amber-400 dark:border-amber-600',
    badge: 'bg-amber-500 text-white',
    label: 'W trakcie',
  },
  waiting: {
    bg: 'bg-slate-50 dark:bg-slate-800/50',
    border: 'border-slate-300 dark:border-slate-600',
    badge: 'bg-slate-500 text-white',
    label: 'Pusty',
  },
}

function PhotoSlotThumbnail({
  slot,
  onClick,
}: {
  slot: ObjectPhotoSlot
  onClick?: () => void
}) {
  const isFilled = slot.photo && slot.previewUrl

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!isFilled && !onClick}
      className={`
        relative aspect-square w-full overflow-hidden rounded-xl border-2 transition-all
        ${isFilled
          ? 'border-emerald-400 dark:border-emerald-600'
          : 'border-dashed border-slate-300 dark:border-slate-600'
        }
        ${onClick ? 'cursor-pointer active:scale-[0.97]' : ''}
      `}
    >
      {isFilled && slot.previewUrl ? (
        <>
          <img
            src={slot.previewUrl}
            alt={slot.label}
            className="h-full w-full object-cover"
            loading="lazy"
          />
          <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/70 to-transparent px-2 pb-2 pt-6">
            <p className="text-[11px] font-medium text-white truncate">{slot.label}</p>
          </div>
          <div className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500">
            <Check className="h-3 w-3 text-white" />
          </div>
        </>
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-1 bg-slate-100 dark:bg-slate-800 p-2">
          <ImageIcon className="h-6 w-6 text-slate-400" />
          <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 text-center line-clamp-2">
            {slot.label}
          </p>
        </div>
      )}
    </button>
  )
}

export function MobileWorkDocumentationObjectCard({
  objectId,
  objectName,
  completeness,
  requiredShotsCount,
  filledShotsCount,
  extraPhotosCount,
  photoSlots,
  extraPhotos,
  extraPhotoPreviewUrls,
  onAddExtraPhoto,
  onPhotoClick,
  testId,
}: MobileWorkDocumentationObjectCardProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const styles = completenessStyles[completeness]
  const progressPercent = requiredShotsCount > 0
    ? Math.round((filledShotsCount / requiredShotsCount) * 100)
    : 0

  return (
    <article
      data-testid={testId ?? `mobile-object-card-${objectId}`}
      className={`
        overflow-hidden rounded-2xl border-2 bg-white transition-all
        dark:bg-slate-800
        ${styles.border}
      `}
    >
      {/* Header - always visible */}
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex w-full items-center justify-between gap-3 p-4 text-left"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              {objectName}
            </h3>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${styles.badge}`}>
              {styles.label}
            </span>
          </div>

          <div className="mt-2 flex items-center gap-3">
            {/* Progress bar */}
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <div
                className={`h-full transition-all ${
                  completeness === 'complete'
                    ? 'bg-emerald-500'
                    : completeness === 'partial'
                    ? 'bg-amber-500'
                    : 'bg-slate-400'
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <span className="shrink-0 text-xs font-medium text-slate-600 dark:text-slate-400">
              {filledShotsCount}/{requiredShotsCount}
            </span>
          </div>
        </div>

        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-700">
          {isExpanded ? (
            <ChevronUp className="h-5 w-5 text-slate-600 dark:text-slate-400" />
          ) : (
            <ChevronDown className="h-5 w-5 text-slate-600 dark:text-slate-400" />
          )}
        </div>
      </button>

      {/* Expandable content */}
      {isExpanded && (
        <div className="mobile-slide-down border-t border-slate-200 dark:border-slate-700">
          {/* Required shots grid */}
          <div className="p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-3">
              Wymagane ujecia
            </p>
            <div className="grid grid-cols-4 gap-2">
              {photoSlots.map((slot) => (
                <PhotoSlotThumbnail
                  key={slot.key}
                  slot={slot}
                  onClick={slot.photo && onPhotoClick ? () => onPhotoClick(slot.photo!.id) : undefined}
                />
              ))}
            </div>
          </div>

          {/* Extra photos */}
          <div className="border-t border-slate-200 p-4 dark:border-slate-700">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Dodatkowe zdjecia ({extraPhotosCount})
              </p>
              {onAddExtraPhoto && (
                <button
                  type="button"
                  onClick={onAddExtraPhoto}
                  className="flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary/20"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Dodaj
                </button>
              )}
            </div>

            {extraPhotos.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center dark:border-slate-600 dark:bg-slate-800/50">
                <Camera className="mx-auto h-8 w-8 text-slate-400" />
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Brak dodatkowych zdjec
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {extraPhotos.map((photo) => (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => onPhotoClick?.(photo.id)}
                    className="relative aspect-square overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700"
                  >
                    {extraPhotoPreviewUrls[photo.id] ? (
                      <img
                        src={extraPhotoPreviewUrls[photo.id]}
                        alt={photo.label}
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center bg-slate-100 dark:bg-slate-800">
                        <ImageIcon className="h-6 w-6 text-slate-400" />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </article>
  )
}
