import { useI18n } from '../../../i18n/I18nProvider'
import { formatLocalDateTimeToMinute, type UiLanguage } from '../../../shared/services/timeService'
import type { WorkDocumentationAdditionalNoteVm } from './work-documentationPageVm'

type WorkDocumentationForemanAdditionalNotesProps = {
  notes: WorkDocumentationAdditionalNoteVm[]
  uiLanguage: UiLanguage
}

export function WorkDocumentationForemanAdditionalNotes({
  notes,
  uiLanguage,
}: WorkDocumentationForemanAdditionalNotesProps) {
  const { t } = useI18n()

  return (
    <div
      data-testid="orders-v2-work-documentation-foreman-notes"
      className="mt-5 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/30"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {t('ordersV2.workDocumentation.additionalNotes.title')}
        </h3>
        <span className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
          {notes.length}
        </span>
      </div>
      {notes.length === 0 ? (
        <p data-testid="orders-v2-work-documentation-foreman-notes-empty" className="text-sm text-slate-500 dark:text-slate-400">
          {t('ordersV2.workDocumentation.additionalNotes.empty')}
        </p>
      ) : (
        <div className="space-y-3">
          {notes.map((note) => (
            <article
              key={note.noteId}
              className="rounded-control border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800"
            >
              <p
                data-testid="orders-v2-work-documentation-foreman-note-body"
                className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-800 dark:text-slate-200"
              >
                {note.body}
              </p>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {formatLocalDateTimeToMinute(note.createdAt, uiLanguage) || note.createdAt}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
