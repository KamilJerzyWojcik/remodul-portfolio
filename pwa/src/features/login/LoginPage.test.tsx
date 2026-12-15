import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach } from 'vitest'
import { LoginPage } from './LoginPage'
import { I18nProvider } from '../../i18n/I18nProvider'
import { ThemeProvider } from '../../theme/ThemeProvider'
import { AuthContext, type AuthContextValue } from '../auth/AuthContext'
import { writeAuthLoginNotice } from '../auth/authLoginNotice'
import type { PwaAuthSession } from '../auth/authTypes'

function createAuthSession(): PwaAuthSession {
  return {
    accountId: 'worker-1',
    tenantAccountId: 'tenant-1',
    accountKind: 'OrdersActor',
    role: 'Contractor',
    ordersRole: 'Pracownik',
    companyName: 'Acme',
  }
}

function createAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: 'anonymous',
    sessionTrust: 'none',
    session: null,
    login: async () => createAuthSession(),
    logout: () => undefined,
    retrySessionCheck: async () => undefined,
    handleConfirmedSessionLoss: () => undefined,
    ...overrides,
  }
}

function renderPage(authValue = createAuthValue(), initialLanguage: 'pl' | 'en' = 'pl') {
  return render(
    <AuthContext.Provider value={authValue}>
      <I18nProvider initialLanguage={initialLanguage}>
        <ThemeProvider>
          <LoginPage />
        </ThemeProvider>
      </I18nProvider>
    </AuthContext.Provider>,
  )
}

beforeEach(() => {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value: true,
  })
})

test('renders active login form with stable test ids and enables submit after filling the fields', async () => {
  renderPage()

  await waitFor(() => expect(screen.getByTestId('pwa-login-page')).toBeInTheDocument())
  expect(screen.getByTestId('pwa-login-page')).toBeInTheDocument()
  expect(screen.queryByText('Zaloguj się swoim kontem, aby przejść do wspólnej listy zadań.')).not.toBeInTheDocument()
  expect(screen.queryByText('Dostęp do PWA')).not.toBeInTheDocument()
  expect(screen.queryByText('Dostęp mają tylko role dopuszczone do pracy w tym runtime PWA.')).not.toBeInTheDocument()
  expect(screen.queryByText('Użyj loginu przypisanego do konta Remodul.')).not.toBeInTheDocument()
  expect(screen.queryByText('Hasło jest używane tylko do zalogowania.')).not.toBeInTheDocument()

  const loginInput = screen.getByTestId('pwa-login-login') as HTMLInputElement
  const passwordInput = screen.getByTestId('pwa-login-password') as HTMLInputElement
  const submitButton = screen.getByTestId('pwa-login-submit') as HTMLButtonElement

  expect(submitButton.disabled).toBe(true)

  fireEvent.change(loginInput, { target: { value: 'partner@example.com' } })
  fireEvent.change(passwordInput, { target: { value: 'secret-pass' } })

  expect(loginInput.value).toBe('partner@example.com')
  expect(passwordInput.value).toBe('secret-pass')
  expect(submitButton.disabled).toBe(false)
})

test('keeps language and theme controls out of the login surface', async () => {
  renderPage()

  await waitFor(() => expect(screen.getByTestId('pwa-login-title')).toBeInTheDocument())
  expect(screen.queryByTestId('pwa-language-en')).not.toBeInTheDocument()
  expect(screen.queryByTestId('pwa-theme-dark')).not.toBeInTheDocument()
})

test('shows an offline first-launch explanation instead of the login form when the device is offline', async () => {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value: false,
  })

  renderPage()

  await waitFor(() => expect(screen.getByTestId('pwa-login-page')).toBeInTheDocument())
  expect(screen.getByText('Brak zapisanych danych na tym urządzeniu')).toBeInTheDocument()
  expect(screen.getByText('Aby otworzyć aplikację pierwszy raz, połącz się z internetem i zaloguj.')).toBeInTheDocument()
  expect(screen.queryByTestId('pwa-login-login')).not.toBeInTheDocument()
})

test('explains why the user was sent back to login after the backend confirmed session loss on reconnect', async () => {
  await writeAuthLoginNotice({ kind: 'session-expired-work-preserved' })

  renderPage()

  await waitFor(() => expect(screen.getByText('Sesja wygasła')).toBeInTheDocument())
  expect(screen.getByText('Sesja wygasła')).toBeInTheDocument()
  expect(
    screen.getByText(
      'Zaloguj się ponownie, zapisane dane robocze zostaną wysłane po odzyskaniu sesji.',
    ),
  ).toBeInTheDocument()
})
