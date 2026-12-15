import { Camera, CheckCircle, Clock, AlertTriangle, Image as ImageIcon } from 'lucide-react'
import { formatLocalDateTimeToMinute, type UiLanguage } from '../../../../shared/services/timeService'
import type { WorkDocumentationPhotoVm } from '../work-documentationPageVm'

export type MobilePhotoStatus = 'empty' | 'pending' | 'synced' | 'error'

export interface MobileWorkDocumentationPhoto {
  id: string
  label: string
  tags: string[]
  completedAt: string | null
  previewUrl: string | null
  isLoading: boolean
  status: MobilePhotoStatus
}

export interface MobileWorkDocumentationSectionProps {
  title: string
  statusLabel: string
  statusType: 'success' | 'warning' | 'info' | 'neutral'
  photos: MobileWorkDocumentationPhoto[]
  emptyMessage: string
  testId: string
  language: UiLanguage
  onPhotoClick?: (photoId: string) => void
}

const statusStyles = {
  success: {
    badge: 'bg-emerald-100 text-emerald-700 border-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-300 dark:border-emerald-700',
    icon: CheckCircle,
  },
  warning: {
    badge: 'bg-amber-100 text-amber-700 border-amber-300 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-700',
    icon: Clock,
  },
  info: {
    badge: 'bg-blue-100 text-blue-700 border-blue-300 dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700',
    icon: Clock,
  },
  neutral: {
    badge: 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-600',
    icon: Clock,
  },
}

const photoStatusStyles: Record<MobilePhotoStatus, string> = {
  empty: 'bg-slate-100 dark:bg-slate-800',
  pending: 'bg-amber-50 border-amber-400 dark:bg-amber-900/20 dark:border-amber-600',
  synced: 'bg-emerald-50 border-emerald-400 dark:bg-emerald-900/20 dark:border-emerald-600',
  error: 'bg-red-50 border-red-400 dark:bg-red-900/20 dark:border-red-600',
}

function MobilePhotoCard({
  photo,
  language,
  onClick,
}: {
  photo: MobileWorkDocumentationPhoto
  language: UiLanguage
  onClick?: () => void
}) {
  const completedAt = photo.completedAt
    ? formatLocalDateTimeToMinute(photo.completedAt, language) || photo.completedAt
    : null

  return (
    <article
      onClick={onClick}
      className={`
        relative overflow-hidden rounded-2xl border-2 bg-white shadow-sm transition-all
        dark:bg-slate-800
        ${onClick ? 'cursor-pointer active:scale-[0.98]' : ''}
        ${photo.status === 'synced' ? 'border-emerald-400 dark:border-emerald-600' : 'border-slate-200 dark:border-slate-700'}
      `}
    >
      {/* Photo area */}
      {photo.previewUrl ? (
        <div className="relative aspect-[4/3] w-full">
          <img
            src={photo.previewUrl}
            alt={photo.label}
            className="h-full w-full object-cover"
            loading="lazy"
            decoding="async"
          />
          {/* Sync status badge */}
          {photo.status === 'synced' && (
            <div className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-1 text-[10px] font-semibold text-white shadow-lg">
              <CheckCircle className="h-3 w-3" />
              <span>Na serwerze</span>
            </div>
          )}
          {photo.status === 'pending' && (
            <div className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-amber-500 px-2 py-1 text-[10px] font-semibold text-white shadow-lg animate-pulse">
              <Clock className="h-3 w-3" />
              <span>Wysylanie...</span>
            </div>
          )}
          {photo.status === 'error' && (
            <div className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-red-500 px-2 py-1 text-[10px] font-semibold text-white shadow-lg">
              <AlertTriangle className="h-3 w-3" />
              <span>Blad</span>
            </div>
          )}
        </div>
      ) : (
        <div
          className={`
            flex aspect-[4/3] flex-col items-center justify-center px-3 text-center
            ${photoStatusStyles[photo.status]}
          `}
        >
          {photo.isLoading ? (
            <>
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-primary" />
              <span className="mt-2 text-sm text-slate-500 dark:text-slate-400">Ladowanie...</span>
            </>
          ) : (
            <>
              <ImageIcon className="h-10 w-10 text-slate-400 dark:text-slate-500" />
              <span className="mt-2 text-sm text-slate-500 dark:text-slate-400">Brak zdjecia</span>
            </>
          )}
        </div>
      )}

      {/* Info section */}
      <div className="space-y-2 p-3">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 line-clamp-1">
          {photo.label}
        </p>

        {/* Tags */}
        {photo.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {photo.tags.map((tag) => (
              <span
                key={`${photo.id}-${tag}`}
                className="rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-300"
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        {/* Timestamp */}
        {completedAt && (
          <p className="text-xs text-slate-500 dark:text-slate-400">{completedAt}</p>
        )}
      </div>
    </article>
  )
}

export function MobileWorkDocumentationSection({
  title,
  statusLabel,
  statusType,
  photos,
  emptyMessage,
  testId,
  language,
  onPhotoClick,
}: MobileWorkDocumentationSectionProps) {
  const StatusIcon = statusStyles[statusType].icon

  return (
    <section
      data-testid={testId}
      className="rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">{title}</h2>
        <span
          className={`
            inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold
            ${statusStyles[statusType].badge}
          `}
        >
          <StatusIcon className="h-3.5 w-3.5" />
          {statusLabel}
        </span>
      </div>

      {/* Content */}
      {photos.length === 0 ? (
        <div
          data-testid={`${testId}-empty`}
          className="mt-4 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center dark:border-slate-600 dark:bg-slate-800/50"
        >
          <Camera className="h-10 w-10 text-slate-400 dark:text-slate-500" />
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{emptyMessage}</p>
        </div>
      ) : (
        <div className="mt-4 grid gap-3 grid-cols-2 sm:grid-cols-3">
          {photos.map((photo) => (
            <MobilePhotoCard
              key={photo.id}
              photo={photo}
              language={language}
              onClick={onPhotoClick ? () => onPhotoClick(photo.id) : undefined}
            />
          ))}
        </div>
      )}
    </section>
  )
}

// Helper to convert from VM to mobile format
export function convertToMobilePhotos(
  photos: WorkDocumentationPhotoVm[],
  previewUrls: Record<string, string>,
  isPreviewLoading: boolean
): MobileWorkDocumentationPhoto[] {
  return photos.map((photo) => ({
    id: photo.id,
    label: photo.label,
    tags: photo.tags,
    completedAt: photo.completedAt,
    previewUrl: previewUrls[photo.id] ?? null,
    isLoading: isPreviewLoading && !previewUrls[photo.id],
    status: previewUrls[photo.id] ? 'synced' : 'empty',
  }))
}
