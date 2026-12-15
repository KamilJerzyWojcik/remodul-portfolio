import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { I18nProvider } from '../../i18n/I18nProvider'
import { ThemeProvider } from '../../theme/ThemeProvider'
import { AuthProvider } from './AuthProvider'
import { LoginPage } from './LoginPage'

test('renders login form with stable test ids', () => {
  localStorage.clear()

  render(
    <I18nProvider>
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter>
            <LoginPage />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    </I18nProvider>,
  )

  expect(screen.getByTestId('login-page')).toBeInTheDocument()
  expect(screen.getByTestId('login-login')).toBeInTheDocument()
  expect(screen.getByTestId('login-password')).toBeInTheDocument()
  expect(screen.getByTestId('login-submit')).toBeInTheDocument()
})

test('removes whitespace from login when pasting email-like value', () => {
  localStorage.clear()

  render(
    <I18nProvider>
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter>
            <LoginPage />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    </I18nProvider>,
  )

  const loginInput = screen.getByTestId('login-login') as HTMLInputElement
  fireEvent.paste(loginInput, {
    clipboardData: {
      getData: () => ' specialist_20260222203945@seed.test ',
    },
  })

  expect(loginInput.value).toBe('specialist_20260222203945@seed.test')
})

test('shows stable login error when fetch fails before an API response exists', async () => {
  localStorage.clear()
  const fetchMock = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'))

  render(
    <I18nProvider>
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter>
            <LoginPage />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    </I18nProvider>,
  )

  fireEvent.change(screen.getByTestId('login-login'), { target: { value: 'seed.client.owner@local.test' } })
  fireEvent.change(screen.getByTestId('login-password'), { target: { value: 'HASLO1' } })
  fireEvent.click(screen.getByTestId('login-submit'))

  await waitFor(() => expect(screen.getByTestId('login-error')).toBeInTheDocument())
  expect(screen.getByTestId('login-page')).toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledTimes(1)
  fetchMock.mockRestore()
})
