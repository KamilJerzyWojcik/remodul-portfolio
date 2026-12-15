import { Button, Card } from '@remodul/ui-web'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import { SUPPORTED_LANGUAGES } from '../../i18n/messages'
import { useTheme } from '../../theme/ThemeProvider'
import { CURRENT_PWA_VERSION } from '../../shared/pwaVersion'
import { PwaScreenScaffold } from '../../shared/ui/PwaMobileLayout'
import { useAuth } from '../../features/auth/AuthContext'
import { usePwaRuntime } from '../../features/runtime/PwaRuntimeContext'

export function PwaOptionsPage() {
  const navigate = useNavigate()
  const { language, setLanguage, t } = useI18n()
  const { theme, setTheme } = useTheme()
  const { status, session, logout } = useAuth()
  const { updatePrompt, isApplyingUpdate, applyUpdateError, applyUpdate } = usePwaRuntime()
  const isAuthenticated = status === 'authenticated'
  const accountDisplayName = session?.displayName ?? session?.companyName ?? session?.ordersRole ?? t('common.unknown')
  const hasUpdatePrompt = Boolean(updatePrompt)
  const updateTitle = updatePrompt?.reason === 'waiting-worker'
    ? t('update.waitingWorkerTitle')
    : updatePrompt
      ? t('update.newReleaseTitle')
      : t('options.app.upToDate')
  const updateDescription = updatePrompt?.reason === 'waiting-worker'
    ? t('update.waitingWorkerBody')
    : updatePrompt
      ? t('update.newReleaseBody')
      : t('options.app.upToDateBody')
  const updatePanelClassName = hasUpdatePrompt
    ? 'border-warning-border bg-warning-surface text-warning-ink'
    : 'border-success-border bg-success-surface text-success-ink'
  const UpdateIcon = hasUpdatePrompt ? AlertTriangle : CheckCircle2

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <PwaScreenScaffold testId="pwa-options-page">
        <div className="space-y-1">
          <h1 data-testid="pwa-options-title" className="text-3xl font-semibold tracking-tight text-ink">
            {t('options.title')}
          </h1>
          <p className="text-sm text-muted">{t('options.subtitle')}</p>
        </div>

        <Card className="space-y-4 bg-surface">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-ink">{t('options.app.title')}</h2>
          </div>
          <div
            data-testid="pwa-options-update-panel"
            className={`rounded-2xl border px-4 py-4 ${updatePanelClassName}`}
          >
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-current/10">
                <UpdateIcon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <p data-testid="pwa-update-status" className="text-sm font-semibold">{updateTitle}</p>
                <p className="text-sm leading-6 opacity-80">{updateDescription}</p>
              </div>
            </div>
            {applyUpdateError ? (
              <p className="mt-2 text-sm text-danger-accent">{applyUpdateError}</p>
            ) : null}
            {updatePrompt ? (
              <div data-testid="pwa-options-update-actions" className="mt-4 flex justify-center">
                <Button
                  testId="pwa-options-update-apply"
                  type="button"
                  className="min-h-12"
                  disabled={isApplyingUpdate}
                  loading={isApplyingUpdate}
                  onClick={() => void applyUpdate()}
                >
                  {t('options.app.updateAction')}
                </Button>
              </div>
            ) : null}
          </div>
          <dl className="grid gap-2 text-xs text-muted">
            <div className="flex justify-between gap-3">
              <dt>{t('options.app.builtAt')}</dt>
              <dd className="font-mono">{CURRENT_PWA_VERSION.builtAtUtc}</dd>
            </div>
          </dl>
        </Card>

        <Card className="space-y-4 bg-surface">
          <h2 className="text-lg font-semibold text-ink">{t('options.appearance.title')}</h2>
          <div className="grid grid-cols-2 gap-2">
            <Button
              testId="pwa-options-theme-light"
              type="button"
              variant={theme === 'light' ? 'secondary' : 'ghost'}
              onClick={() => setTheme('light')}
            >
              {t('toggles.light')}
            </Button>
            <Button
              testId="pwa-options-theme-dark"
              type="button"
              variant={theme === 'dark' ? 'secondary' : 'ghost'}
              onClick={() => setTheme('dark')}
            >
              {t('toggles.dark')}
            </Button>
          </div>
        </Card>

        <Card className="space-y-4 bg-surface">
          <h2 className="text-lg font-semibold text-ink">{t('options.language.title')}</h2>
          <div className="grid grid-cols-3 gap-2">
            {SUPPORTED_LANGUAGES.map((languageOption) => (
              <Button
                key={languageOption.code}
                testId={`pwa-options-language-${languageOption.code}`}
                type="button"
                variant={language === languageOption.code ? 'secondary' : 'ghost'}
                onClick={() => setLanguage(languageOption.code)}
              >
                {t(languageOption.labelKey)}
              </Button>
            ))}
          </div>
        </Card>

        {isAuthenticated ? (
          <Card className="space-y-4 bg-surface">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-ink">{t('options.account.title')}</h2>
              <p data-testid="pwa-options-account-display-name" className="text-sm text-muted">
                {accountDisplayName}
              </p>
            </div>
            <div data-testid="pwa-options-account-actions" className="flex justify-center">
              <Button testId="pwa-options-logout" type="button" variant="secondary" onClick={handleLogout}>
                {t('options.account.logout')}
              </Button>
            </div>
          </Card>
        ) : null}
    </PwaScreenScaffold>
  )
}
