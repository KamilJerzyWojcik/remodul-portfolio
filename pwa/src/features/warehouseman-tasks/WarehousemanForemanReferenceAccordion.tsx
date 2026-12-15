import { Button, Card } from '@remodul/ui-web'
import { ChevronDown, ImageIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useI18n, type TFunction } from '../../i18n/I18nProvider'
import { WarehousemanAuthenticatedPreviewImage } from './WarehousemanAuthenticatedPreviewImage'
import type { WarehousemanObjectPhoto } from './warehousemanTaskTypes'

function formatShotLabel(shotKey: string | null, fallback: string): string {
  return shotKey?.trim() || fallback
}

function formatPhotoCount(count: number, t: TFunction): string {
  return (count === 1
    ? t('warehousemanTasks.object.referenceCountOne')
    : t('warehousemanTasks.object.referenceCountMany'))
    .replace('{count}', count.toString())
}

function ForemanReferencePhoto({ photo, index }: { photo: WarehousemanObjectPhoto; index: number }) {
  const { t } = useI18n()
  const fallbackLabel = t('warehousemanTasks.object.referenceFallback').replace('{index}', String(index + 1))
  const label = formatShotLabel(photo.shotKey, fallbackLabel)

  return (
    <Card testId="pwa-warehouseman-foreman-reference-photo" className="flex flex-col gap-3 bg-surface">
      <WarehousemanAuthenticatedPreviewImage previewUrl={photo.previewUrl} alt={label} />
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-semibold text-ink">{label}</span>
        <span className="text-xs font-semibold text-muted">{new Date(photo.completedAt).toLocaleDateString()}</span>
      </div>
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
        {t('warehousemanTasks.object.referenceLabel')}
      </p>
    </Card>
  )
}

export function WarehousemanForemanReferenceAccordion({
  photos,
  defaultOpen,
}: {
  photos: WarehousemanObjectPhoto[]
  defaultOpen: boolean
}) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(defaultOpen)
  const panelId = 'pwa-warehouseman-foreman-reference-panel'

  useEffect(() => {
    setIsOpen(defaultOpen)
  }, [defaultOpen])

  return (
    <section data-testid="pwa-warehouseman-foreman-reference" className="grid gap-3">
      <div className="rounded-surface border border-border bg-surface p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2 className="text-base font-semibold text-ink">{t('warehousemanTasks.object.referenceTitle')}</h2>
            <p className="text-sm text-muted">{formatPhotoCount(photos.length, t)}</p>
          </div>
          <Button
            testId="pwa-warehouseman-foreman-reference-toggle"
            variant="secondary"
            size="sm"
            aria-expanded={isOpen}
            aria-controls={panelId}
            rightIcon={(
              <ChevronDown
                className={[
                  'h-4 w-4 transition-transform',
                  isOpen ? 'rotate-180' : '',
                ].join(' ')}
              />
            )}
            onClick={() => setIsOpen((current) => !current)}
          >
            {isOpen
              ? t('warehousemanTasks.object.referenceCollapse')
              : t('warehousemanTasks.object.referenceExpand')}
          </Button>
        </div>

        {isOpen ? (
          <div id={panelId} className="mt-4 grid gap-3">
            <p className="rounded-2xl border border-border bg-surface-2 px-4 py-3 text-sm text-muted">
              {t('warehousemanTasks.object.referenceBody')}
            </p>
            {photos.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {photos.map((photo, index) => (
                  <ForemanReferencePhoto key={photo.mediaId} photo={photo} index={index} />
                ))}
              </div>
            ) : (
              <div data-testid="pwa-warehouseman-foreman-reference-empty" className="flex items-center gap-3 rounded-2xl border border-border bg-surface-2 px-4 py-3 text-muted">
                <ImageIcon className="h-5 w-5" />
                <p className="text-sm font-semibold">{t('warehousemanTasks.object.referenceEmpty')}</p>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </section>
  )
}
