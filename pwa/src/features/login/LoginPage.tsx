import { useEffect, useState } from 'react'
import { Button, Card, Input } from '@remodul/ui-web'
import { useI18n, type MessageKey } from '../../i18n/I18nProvider'
import { ApiError } from '../../shared/api/apiClient'
import { PwaScreenScaffold, PwaStateCard } from '../../shared/ui/PwaMobileLayout'
import { useOnlineStatus } from '../../shared/useOnlineStatus'
import { useAuth } from '../auth/AuthContext'
import { consumeAuthLoginNotice } from '../auth/authLoginNotice'

function authErrorMessageKey(code: string | undefined): MessageKey {
  if (code === 'INVALID_CREDENTIALS') {
    return 'login.errors.invalidCredentials'
  }

  if (code === 'ROLE_NOT_ALLOWED') {
    return 'login.errors.accessDenied'
  }

  if (code === 'NETWORK_ERROR') {
    return 'login.errors.network'
  }

  return 'login.errors.generic'
}

export function LoginPage() {
  const { t } = useI18n()
  const { login: loginAction } = useAuth()
  const isOnline = useOnlineStatus()
  const [loginNotice, setLoginNotice] = useState<Awaited<ReturnType<typeof consumeAuthLoginNotice>>>(null)
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const canSubmit = login.trim().length > 0 && password.length > 0

  useEffect(() => {
    let cancelled = false

    void (async () => {
      const notice = await consumeAuthLoginNotice()
      if (!cancelled) {
        setLoginNotice(notice)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [])

  if (!isOnline) {
    return (
      <PwaScreenScaffold
        testId="pwa-login-page"
        contentClassName="min-h-[calc(100vh-5rem)] justify-center"
      >
        <section className="mx-auto flex w-full max-w-md flex-col gap-4">
          <PwaStateCard
            title={t('login.offlineEmptyTitle')}
            body={t('login.offlineEmptyBody')}
            tone="warning"
          />
        </section>
      </PwaScreenScaffold>
    )
  }

  return (
    <PwaScreenScaffold
      testId="pwa-login-page"
      contentClassName="min-h-[calc(100vh-5rem)] justify-center gap-8"
    >
      <section className="mx-auto flex w-full max-w-md flex-col gap-4">
        <div className="space-y-1 text-center">
          <p className="text-sm font-medium text-muted">{t('app.badge')}</p>
          <h1 data-testid="pwa-login-title" className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            {t('login.title')}
          </h1>
        </div>

        {loginNotice?.kind === 'session-expired-work-preserved' ? (
          <Card className="flex flex-col gap-2 border-danger-border bg-danger-surface">
            <h2 className="text-lg font-semibold text-ink">{t('login.notice.sessionExpiredTitle')}</h2>
            <p className="text-sm text-muted">{t('login.notice.sessionExpiredBody')}</p>
          </Card>
        ) : null}

        <Card className="flex flex-col gap-6">
          <form
            className="space-y-4"
            onSubmit={async (event) => {
              event.preventDefault()
              if (!canSubmit || isSubmitting) {
                return
              }

              setError(null)
              setIsSubmitting(true)

              try {
                setLoginNotice(null)
                await loginAction(login, password)
              } catch (authError) {
                const code = authError instanceof ApiError ? authError.code : undefined
                setError(t(authErrorMessageKey(code)))
              } finally {
                setIsSubmitting(false)
              }
            }}
          >
            {error ? (
              <div
                data-testid="pwa-login-error"
                role="alert"
                className="rounded-control border border-danger-border bg-danger-surface px-3 py-2 text-sm text-danger-ink"
              >
                {error}
              </div>
            ) : null}

            <Input
              id="pwa-login"
              testId="pwa-login-login"
              label={t('login.loginLabel')}
              autoComplete="username"
              value={login}
              onChange={(event) => setLogin(event.target.value)}
            />

            <Input
              id="pwa-password"
              testId="pwa-login-password"
              label={t('login.passwordLabel')}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />

            <Button testId="pwa-login-submit" type="submit" fullWidth loading={isSubmitting} disabled={!canSubmit}>
              {isSubmitting ? t('login.submitLoading') : t('login.submit')}
            </Button>
          </form>
        </Card>
      </section>
    </PwaScreenScaffold>
  )
}
