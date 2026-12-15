import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../i18n/I18nProvider'
import { ThemeProvider } from '../../theme/ThemeProvider'
import { AuthContext, type AuthContextValue } from './AuthContext'
import { AuthLoadingPage, AuthRetryPage } from './AuthScreens'

function createAuthValue(): AuthContextValue {
  return {
    status: 'verification_failed',
    sessionTrust: 'none',
    session: null,
    login: vi.fn(),
    logout: vi.fn(),
    retrySessionCheck: vi.fn(),
    handleConfirmedSessionLoss: vi.fn(),
  }
}

function renderWithProviders(node: ReactNode) {
  return render(
    <AuthContext.Provider value={createAuthValue()}>
      <I18nProvider>
        <ThemeProvider>{node}</ThemeProvider>
      </I18nProvider>
    </AuthContext.Provider>,
  )
}

describe('Auth screens', () => {
  test('renders a compact loading state without explanatory paragraph', () => {
    renderWithProviders(<AuthLoadingPage />)

    expect(screen.getByText('Sprawdzanie sesji')).toBeInTheDocument()
    expect(screen.queryByText('Jeszcze chwila. Potwierdzamy, czy możesz wrócić do aplikacji bez ponownego logowania.')).not.toBeInTheDocument()
  })

  test('renders a compact retry state without the extra warning callout', () => {
    renderWithProviders(<AuthRetryPage />)

    expect(screen.getByText('Nie udało się odnowić sesji')).toBeInTheDocument()
    expect(screen.getByText('Spróbuj ponownie albo zaloguj się jeszcze raz.')).toBeInTheDocument()
    expect(screen.queryByText('Co możesz zrobić teraz?')).not.toBeInTheDocument()
    expect(screen.queryByText('Zachowaliśmy Twoją sesję, ale serwer chwilowo nie odpowiedział poprawnie.')).not.toBeInTheDocument()
  })
})
