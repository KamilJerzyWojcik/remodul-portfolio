import { Card } from '@remodul/ui-web'
import { FileDown, FileText } from 'lucide-react'
import { useI18n } from '../../i18n/I18nProvider'
import type { PartnerTaskDocument } from './partnerTaskTypes'

type PartnerWorkDocumentationInfoSectionProps = {
  workDocumentation: PartnerTaskDocument
}

export function PartnerWorkDocumentationInfoSection({
  workDocumentation,
}: PartnerWorkDocumentationInfoSectionProps) {
  const { t } = useI18n()

  if (!workDocumentation?.isAvailable || !workDocumentation.downloadUrl) {
    return null
  }

  return (
    <Card
      testId="pwa-partner-work-documentation-info-section"
      className="space-y-3 bg-surface"
    >
      <div className="space-y-1">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted">
          <FileText className="h-4 w-4" aria-hidden="true" />
          {t('partnerTasks.detail.workDocumentationInfo.eyebrow')}
        </p>
        <h2 className="text-lg font-semibold text-ink">{t('partnerTasks.detail.workDocumentationInfo.title')}</h2>
        <p className="text-sm text-muted">{t('partnerTasks.detail.workDocumentationInfo.body')}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="max-w-full truncate rounded-control border border-border bg-surface-2 px-3 py-2 text-sm font-medium text-ink">
          {workDocumentation.fileName ?? t('partnerTasks.detail.workDocumentationInfo.fallbackFile')}
        </span>
        <a
          className="ui-focus-ring inline-flex h-10 items-center justify-center gap-2 rounded-control border border-border bg-surface-2 px-4 text-sm font-semibold text-ink transition hover:bg-panel"
          href={workDocumentation.downloadUrl}
          target="_blank"
          rel="noreferrer"
          data-testid="pwa-partner-work-documentation-info-download"
        >
          <FileDown className="h-4 w-4" aria-hidden="true" />
          {t('partnerTasks.detail.workDocumentationInfo.download')}
        </a>
      </div>
    </Card>
  )
}
