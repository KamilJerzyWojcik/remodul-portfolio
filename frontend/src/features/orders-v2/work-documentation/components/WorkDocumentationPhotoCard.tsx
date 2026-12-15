import { formatLocalDateTimeToMinute, type UiLanguage } from '../../../../shared/services/timeService'
import type { WorkDocumentationPhotoVm } from '../work-documentationPageVm'

export function WorkDocumentationPhotoCard({
  photo,
  previewUrl,
  isLoading,
  loadingLabel,
  unavailableLabel,
  testId,
  imageTestId,
  language,
}: {
  photo: WorkDocumentationPhotoVm
  previewUrl: string | null
  isLoading: boolean
  loadingLabel: string
  unavailableLabel: string
  testId: string
  imageTestId?: string
  language: UiLanguage
}) {
  const completedAt = photo.completedAt
    ? formatLocalDateTimeToMinute(photo.completedAt, language) || photo.completedAt
    : null

  return (
    <article data-testid={testId} className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm dark:border-slate-600 dark:bg-slate-800">
      {previewUrl ? (
        <img
          data-testid={imageTestId}
          src={previewUrl}
          alt={photo.label}
          className="aspect-[4/3] w-full object-cover"
          loading="lazy"
          decoding="async"
        />
      ) : (
        <div
          data-testid={isLoading ? 'orders-v2-work-documentation-photo-loading' : undefined}
          className="flex aspect-[4/3] items-center justify-center bg-slate-100 px-3 text-center text-sm text-slate-500 dark:bg-slate-800 dark:text-slate-400"
        >
          {isLoading ? loadingLabel : unavailableLabel}
        </div>
      )}
      <div className="space-y-2 bg-slate-50 p-3 dark:bg-slate-800">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{photo.label}</p>
        {photo.tags.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {photo.tags.map((tag) => (
              <span key={`${photo.id}-${tag}`} className="rounded-full border border-slate-400 bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 dark:border-slate-500 dark:bg-slate-700 dark:text-slate-200">
                {tag}
              </span>
            ))}
          </div>
        ) : null}
        {completedAt ? <p className="text-xs text-slate-600 dark:text-slate-400">{completedAt}</p> : null}
      </div>
    </article>
  )
}
