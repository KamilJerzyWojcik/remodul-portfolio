import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '../../i18n/I18nProvider'
import { Button } from '../../shared/ui/Button'
import { Card } from '../../shared/ui/Card'
import { Input } from '../../shared/ui/Input'
import { useAuth } from './AuthProvider'
import { isApiError } from './authErrors'
import { resolveSessionLanding } from './authRouting'
import { authErrorMessageKey } from './authErrorMappings'

export function LoginPage() {
  const { t } = useI18n()
  const { login: loginAction, logout } = useAuth()
  const navigate = useNavigate()

  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  return (
    <div data-testid="login-page" className="mx-auto max-w-md">
      <Card>
        <h1 className="text-xl font-semibold text-ink">{t('login.title')}</h1>

        <form
          className="mt-6 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault()

            setError(null)
            setIsSubmitting(true)

            try {
              const session = await loginAction(login, password)
              const landing = resolveSessionLanding(session)
              if (landing.kind === 'login') {
                logout()
                navigate('/login', { replace: true })
                return
              }

              navigate(landing.path, { replace: true })
            } catch (err: unknown) {
              const key = isApiError(err) ? authErrorMessageKey(err.code) : authErrorMessageKey(undefined)
              setError(t(key))
            } finally {
              setIsSubmitting(false)
            }
          }}
        >
          {error ? (
            <div
              data-testid="login-error"
              role="alert"
              className="rounded-control border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-500"
            >
              {error}
            </div>
          ) : null}

          <Input
            id="login"
            testId="login-login"
            label={t('login.loginLabel')}
            autoComplete="username"
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            onPaste={(e) => {
              e.preventDefault()
              setLogin(e.clipboardData.getData('text').replace(/\s+/g, ''))
            }}
          />
          <Input
            id="password"
            testId="login-password"
            label={t('login.passwordLabel')}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <div className="pt-2">
            <Button testId="login-submit" type="submit" className="w-full" disabled={isSubmitting}>
              {t('login.submit')}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}

