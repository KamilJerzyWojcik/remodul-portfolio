import { useState } from 'react'
import { Copy, Eye, EyeOff } from 'lucide-react'
import { useI18n } from '../../i18n/I18nProvider'
import { Button } from '../../shared/ui/Button'

type OrdersV2GeneratedPasswordPanelProps = {
  generatedPassword: string
  generatedFor?: string | null
}

export function OrdersV2GeneratedPasswordPanel({
  generatedPassword,
  generatedFor = null,
}: OrdersV2GeneratedPasswordPanelProps) {
  const { t } = useI18n()
  const [visiblePassword, setVisiblePassword] = useState<string | null>(null)
  const isVisible = visiblePassword === generatedPassword

  return (
    <div
      data-testid="orders-v2-personnel-generated-password"
      className="mt-4 flex flex-col gap-2 rounded-surface border border-border bg-surface2 p-4 md:flex-row md:items-center md:justify-between"
    >
      <div className="text-sm text-ink">
        <div className="font-medium">{t('ordersV2.personnel.generatedPassword.title')}</div>
        <div
          data-testid="orders-v2-personnel-generated-password-help"
          className="mt-1 text-muted"
        >
          {t('ordersV2.personnel.generatedPassword.visibleOnce')}
        </div>
        {generatedFor ? (
          <div className="mt-1 text-muted">
            {t('ordersV2.personnel.generatedPassword.for')} <span className="font-mono">{generatedFor}</span>
          </div>
        ) : null}
        <code
          data-testid="orders-v2-personnel-generated-password-value"
          className="mt-2 inline-block rounded-control border border-border bg-surface px-2 py-1 font-mono text-sm text-ink"
        >
          {isVisible ? generatedPassword : '************'}
        </code>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="secondary"
          testId="orders-v2-personnel-generated-password-toggle"
          onClick={() => setVisiblePassword((value) => (value === generatedPassword ? null : generatedPassword))}
        >
          {isVisible ? <EyeOff className="mr-2 h-4 w-4" /> : <Eye className="mr-2 h-4 w-4" />}
          {isVisible ? t('ordersV2.personnel.generatedPassword.hide') : t('ordersV2.personnel.generatedPassword.show')}
        </Button>
        <Button
          type="button"
          variant="secondary"
          testId="orders-v2-personnel-generated-password-copy"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(generatedPassword)
            } catch {
              // Ignore clipboard errors.
            }
          }}
        >
          <Copy className="mr-2 h-4 w-4" />
          {t('ordersV2.personnel.generatedPassword.copy')}
        </Button>
      </div>
    </div>
  )
}
