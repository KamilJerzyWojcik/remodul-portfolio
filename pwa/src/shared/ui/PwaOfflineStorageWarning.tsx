import { Card } from '@remodul/ui-web'
import { HardDriveDownload } from 'lucide-react'
import { useI18n } from '../../i18n/I18nProvider'

export function PwaOfflineStorageWarning() {
  const { t } = useI18n()

  return (
    <Card
      testId="pwa-offline-storage-warning"
      className="flex items-start gap-3 border-danger-border bg-danger-surface text-left"
    >
      <div className="mt-0.5 rounded-full bg-white/60 p-2">
        <HardDriveDownload className="h-5 w-5 text-danger-ink" />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-ink">{t('sync.storageUnavailable.title')}</p>
        <p className="text-sm leading-6 text-muted">{t('sync.storageUnavailable.body')}</p>
      </div>
    </Card>
  )
}
