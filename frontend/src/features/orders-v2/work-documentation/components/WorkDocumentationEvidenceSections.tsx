import { formatLocalDateTimeToMinute, type UiLanguage } from '../../../../shared/services/timeService'
import { buildWorkDocumentationPageVm, type WorkDocumentationPhotoVm } from '../work-documentationPageVm'
import { WorkDocumentationPhotoCard } from './WorkDocumentationPhotoCard'

type Translate = (key: string) => string

export function WorkDocumentationSection({
  title,
  statusLabel,
  photos,
  previewUrls,
  isPreviewLoading,
  loadingLabel,
  unavailableLabel,
  emptyMessage,
  testId,
  imageTestId,
  language,
}: {
  title: string
  statusLabel: string
  photos: WorkDocumentationPhotoVm[]
  previewUrls: Record<string, string>
  isPreviewLoading: boolean
  loadingLabel: string
  unavailableLabel: string
  emptyMessage: string
  testId: string
  imageTestId?: string
  language: UiLanguage
}) {
  return (
    <section data-testid={testId} className="rounded-xl border border-slate-300 bg-white p-5 shadow-sm dark:border-slate-600 dark:bg-slate-800">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">{title}</h2>
        <span className="rounded-full border border-slate-400 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-500 dark:bg-slate-700 dark:text-slate-200">
          {statusLabel}
        </span>
      </div>

      {photos.length === 0 ? (
        <div
          data-testid={`${testId}-empty`}
          className="mt-4 rounded-lg border-2 border-dashed border-slate-300 bg-slate-100 px-4 py-6 text-sm text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-400"
        >
          {emptyMessage}
        </div>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {photos.map((photo) => (
            <WorkDocumentationPhotoCard
              key={photo.id}
              photo={photo}
              previewUrl={previewUrls[photo.id] ?? null}
              isLoading={isPreviewLoading && !previewUrls[photo.id]}
              loadingLabel={loadingLabel}
              unavailableLabel={unavailableLabel}
              testId={`${testId}-photo`}
              imageTestId={imageTestId}
              language={language}
            />
          ))}
        </div>
      )}
    </section>
  )
}

export function AttemptsTimeline({
  attempts,
  previewUrls,
  isPreviewLoading,
  loadingLabel,
  unavailableLabel,
  language,
  sectionTitle,
  sectionTestId,
  attemptTestIdPrefix,
  t,
}: {
  attempts: ReturnType<typeof buildWorkDocumentationPageVm>['beforeAttemptsTimeline'] | ReturnType<typeof buildWorkDocumentationPageVm>['afterAttempts']
  previewUrls: Record<string, string>
  isPreviewLoading: boolean
  loadingLabel: string
  unavailableLabel: string
  language: UiLanguage
  sectionTitle: string
  sectionTestId: string
  attemptTestIdPrefix: string
  t: Translate
}) {
  if (attempts.length === 0) {
    return null
  }

  const formatAttemptDate = (value: string | null) =>
    value ? formatLocalDateTimeToMinute(value, language) || value : null
  const attemptsKey = attempts[0]?.titleKey === 'ordersV2.workDocumentation.sections.after'
    ? 'ordersV2.workDocumentation.afterAttempts'
    : 'ordersV2.workDocumentation.beforeAttempts'
  const emptyKey = attempts[0]?.titleKey === 'ordersV2.workDocumentation.sections.after'
    ? 'ordersV2.workDocumentation.empty.after'
    : 'ordersV2.workDocumentation.empty.before'
  const getAttemptCardClassName = (status: (typeof attempts)[number]['status']) => {
    if (status === 'pending') {
      return 'border-sky-300 bg-sky-50 dark:border-sky-700 dark:bg-sky-950/30'
    }

    if (status === 'rejected') {
      return 'border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/25'
    }

    return 'border-emerald-300 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950/25'
  }
  const getAttemptBadgeClassName = (status: (typeof attempts)[number]['status']) => {
    if (status === 'pending') {
      return 'border-sky-400 bg-sky-100 text-sky-800 dark:border-sky-600 dark:bg-sky-900/60 dark:text-sky-100'
    }

    if (status === 'rejected') {
      return 'border-amber-400 bg-amber-100 text-amber-800 dark:border-amber-600 dark:bg-amber-900/60 dark:text-amber-100'
    }

    return 'border-emerald-400 bg-emerald-100 text-emerald-800 dark:border-emerald-600 dark:bg-emerald-900/60 dark:text-emerald-100'
  }

  return (
    <section data-testid={sectionTestId} className="rounded-xl border border-slate-300 bg-white p-5 shadow-sm dark:border-slate-600 dark:bg-slate-800">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">{sectionTitle}</h2>
        <span className="rounded-full border border-slate-400 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-500 dark:bg-slate-700 dark:text-slate-200">
          {t(`${attemptsKey}.timelineLabel`)}
        </span>
      </div>

      <div className="mt-4 space-y-4">
        {attempts.map((attempt) => (
          <article
            key={`${attemptTestIdPrefix}-${attempt.attemptNumber}`}
            data-testid={`${attemptTestIdPrefix}-${attempt.attemptNumber}`}
            className={[
              'rounded-xl border p-4',
              getAttemptCardClassName(attempt.status),
            ].join(' ')}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {t(`${attemptsKey}.title`).replace('{attempt}', String(attempt.attemptNumber))}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {t(`${attemptsKey}.submittedAt`).replace('{value}', formatAttemptDate(attempt.submittedAt) ?? attempt.submittedAt)}
                </p>
                {attempt.decidedAt ? (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {t(`${attemptsKey}.decidedAt`).replace('{value}', formatAttemptDate(attempt.decidedAt) ?? attempt.decidedAt)}
                  </p>
                ) : null}
                {attempt.decidedByRole ? (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {t(`${attemptsKey}.decidedBy`).replace('{value}', attempt.decidedByRole)}
                  </p>
                ) : null}
              </div>
              <span className={[
                'rounded-full border px-3 py-1.5 text-xs font-semibold',
                getAttemptBadgeClassName(attempt.status),
              ].join(' ')}
              >
                {t(attempt.statusKey)}
              </span>
            </div>

            {attempt.decisionNote ? (
              <div
                data-testid={`${attemptTestIdPrefix}-${attempt.attemptNumber}-note`}
                className="mt-3 rounded-lg border border-amber-300 bg-amber-100 px-3 py-2 text-sm text-amber-800 dark:border-amber-600 dark:bg-amber-900 dark:text-amber-200"
              >
                {attempt.decisionNote}
              </div>
            ) : null}

            {attempt.photos.length === 0 ? (
              <div className="mt-3 rounded-lg border-2 border-dashed border-slate-300 bg-slate-100 px-4 py-6 text-sm text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-400">
                {t(emptyKey)}
              </div>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {attempt.photos.map((photo) => (
                  <WorkDocumentationPhotoCard
                    key={`${attempt.attemptNumber}-${photo.id}`}
                    photo={photo}
                    previewUrl={previewUrls[photo.id] ?? null}
                    isLoading={isPreviewLoading && !previewUrls[photo.id]}
                    loadingLabel={loadingLabel}
                    unavailableLabel={unavailableLabel}
                    testId={`${attemptTestIdPrefix}-photo-${attempt.attemptNumber}`}
                    imageTestId={`${attemptTestIdPrefix}-photo-image-${attempt.attemptNumber}`}
                    language={language}
                  />
                ))}
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}

export function DraftSection({
  draft,
  previewUrls,
  isPreviewLoading,
  loadingLabel,
  unavailableLabel,
  language,
  sectionTestId,
  imageTestId,
  t,
}: {
  draft: NonNullable<ReturnType<typeof buildWorkDocumentationPageVm>['beforeDraft']> | NonNullable<ReturnType<typeof buildWorkDocumentationPageVm>['afterDraft']>
  previewUrls: Record<string, string>
  isPreviewLoading: boolean
  loadingLabel: string
  unavailableLabel: string
  language: UiLanguage
  sectionTestId: string
  imageTestId: string
  t: Translate
}) {
  return (
    <WorkDocumentationSection
      testId={sectionTestId}
      title={t(draft.titleKey)}
      statusLabel={t(draft.statusKey)}
      photos={draft.photos}
      previewUrls={previewUrls}
      isPreviewLoading={isPreviewLoading}
      loadingLabel={loadingLabel}
      unavailableLabel={unavailableLabel}
      emptyMessage={t('ordersV2.workDocumentation.beforeDraft.empty')}
      imageTestId={imageTestId}
      language={language}
    />
  )
}
