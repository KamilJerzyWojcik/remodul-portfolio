import { useState } from 'react'
import { Button, Callout, Card } from '@remodul/ui-web'
import { useI18n } from '../../../i18n/I18nProvider'
import { DuringObjectNameCatalogField } from './DuringObjectNameCatalogField'
import type { WarehouseDeliveryObjectCatalogStatus } from './useWarehouseDeliveryObjectCatalog'
import type { PwaWarehouseDeliveryObjectCatalogItem } from './workflowApi'

type DuringAddObjectSheetProps = {
  catalogItems: PwaWarehouseDeliveryObjectCatalogItem[]
  catalogStatus: WarehouseDeliveryObjectCatalogStatus
  onCancel: () => void
  onSubmit: (name: string) => Promise<void> | void
}

export function DuringAddObjectSheet({
  catalogItems,
  catalogStatus,
  onCancel,
  onSubmit,
}: DuringAddObjectSheetProps) {
  const { t } = useI18n()
  const [name, setName] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const trimmed = name.trim()
  const canSubmit = trimmed.length > 0 && !isSubmitting

  async function handleSubmit() {
    if (!canSubmit) {
      return
    }

    setIsSubmitting(true)
    setError(null)
    try {
      await onSubmit(trimmed)
    } catch {
      setError(t('workflow.during.page.addObjectSheet.saveError'))
      setIsSubmitting(false)
    }
  }

  return (
    <Card className="space-y-4">
      <div className="space-y-1">
        <h2 id="during-add-object-title" className="text-lg font-semibold text-ink">
          {t('workflow.during.page.addObjectSheet.title')}
        </h2>
        <p className="text-sm leading-6 text-muted">
          {t('workflow.during.page.addObjectSheet.body')}
        </p>
      </div>
      {error ? (
        <Callout tone="danger" role="alert">
          {error}
        </Callout>
      ) : null}
      <DuringObjectNameCatalogField
        id="during-add-object-name"
        label={t('workflow.during.object.nameLabel')}
        value={name}
        onBlur={() => undefined}
        onChange={setName}
        onSelect={setName}
        catalogItems={catalogItems}
        catalogStatus={catalogStatus}
        copy={{
          hint: t('workflow.during.object.catalog.hint'),
          listLabel: t('workflow.during.object.catalog.listLabel'),
          loading: t('workflow.during.object.catalog.loading'),
          error: t('workflow.during.object.catalog.error'),
        }}
      />
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button
          testId="pwa-during-add-object-cancel"
          variant="secondary"
          disabled={isSubmitting}
          onClick={onCancel}
        >
          {t('workflow.during.page.addObjectSheet.cancel')}
        </Button>
        <Button
          testId="pwa-during-add-object-confirm"
          disabled={!canSubmit}
          onClick={() => void handleSubmit()}
        >
          {t('workflow.during.page.addObjectSheet.confirm')}
        </Button>
      </div>
    </Card>
  )
}
