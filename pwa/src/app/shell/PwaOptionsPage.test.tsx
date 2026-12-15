import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../i18n/I18nProvider'
import { ThemeProvider } from '../../theme/ThemeProvider'
import { AuthContext, type AuthContextValue } from '../../features/auth/AuthContext'
import type { PwaUpdatePrompt } from '../../features/app-update/pwaLifecycleService'
import { PwaOptionsPage } from './PwaOptionsPage'

const runtimeMock = vi.hoisted(() => ({
  applyUpdate: vi.fn(),
  dismissUpdatePrompt: vi.fn(),
  value: {
    updatePrompt: null as PwaUpdatePrompt | null,
    isApplyingUpdate: false,
    applyUpdateError: null,
    applyUpdate: vi.fn(),
    dismissUpdatePrompt: vi.fn(),
  },
}))

vi.mock('../../features/runtime/PwaRuntimeContext', async () => ({
  usePwaRuntime: () => runtimeMock.value,
}))

function createAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: 'anonymous',
    sessionTrust: 'none',
    session: null,
    login: vi.fn(),
    logout: vi.fn(),
    retrySessionCheck: vi.fn(),
    handleConfirmedSessionLoss: vi.fn(),
    ...overrides,
  }
}

function LocationProbe() {
  const location = useLocation()
  return <span data-testid="location-path">{location.pathname}</span>
}

function renderOptions(authValue = createAuthValue()) {
  return render(
    <AuthContext.Provider value={authValue}>
      <I18nProvider>
        <ThemeProvider>
          <MemoryRouter initialEntries={['/options']}>
            <LocationProbe />
            <PwaOptionsPage />
          </MemoryRouter>
        </ThemeProvider>
      </I18nProvider>
    </AuthContext.Provider>,
  )
}

describe('PwaOptionsPage', () => {
  beforeEach(() => {
    runtimeMock.applyUpdate.mockReset()
    runtimeMock.dismissUpdatePrompt.mockReset()
    runtimeMock.value = {
      updatePrompt: null as PwaUpdatePrompt | null,
      isApplyingUpdate: false,
      applyUpdateError: null,
      applyUpdate: runtimeMock.applyUpdate,
      dismissUpdatePrompt: runtimeMock.dismissUpdatePrompt,
    }
  })

  test('shows a positive no-update state without update action or technical Git details', () => {
    renderOptions()

    expect(screen.getByTestId('pwa-options-page')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-options-update-panel')).toHaveClass('border-success-border')
    expect(screen.getByTestId('pwa-options-update-panel')).toHaveClass('bg-success-surface')
    expect(screen.getByTestId('pwa-update-status')).toHaveTextContent('Aplikacja jest aktualna')
    expect(screen.queryByTestId('pwa-options-update-apply')).not.toBeInTheDocument()
    expect(screen.queryByText('Git SHA')).not.toBeInTheDocument()
    expect(screen.getByText('Build')).toBeInTheDocument()
    expect(screen.queryByTestId('pwa-options-logout')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-options-language-en'))
    fireEvent.click(screen.getByTestId('pwa-options-theme-dark'))

    expect(document.documentElement.lang).toBe('en')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(screen.getByTestId('pwa-options-title')).toHaveTextContent('Options')
  })

  test('switches the options screen to Ukrainian', () => {
    renderOptions()

    fireEvent.click(screen.getByTestId('pwa-options-language-uk'))

    expect(document.documentElement.lang).toBe('uk')
    expect(screen.getByTestId('pwa-options-title')).toHaveTextContent('Параметри')
    expect(screen.getByTestId('pwa-options-language-uk')).toHaveTextContent('UA')
  })

  test('shows logout for authenticated users and applies a pending update from options', async () => {
    runtimeMock.value = {
      ...runtimeMock.value,
      updatePrompt: {
        reason: 'new-release',
        releaseId: 'release-options',
        apply: vi.fn(),
        dismiss: vi.fn(),
      },
    }
    const logout = vi.fn()

    renderOptions(createAuthValue({
      status: 'authenticated',
      sessionTrust: 'verified',
      session: {
        accountId: 'worker-1',
        accountKind: 'OrdersActor',
        role: 'Contractor',
        ordersRole: 'Pracownik',
        tenantAccountId: 'tenant-1',
        companyName: 'Wykonawca Seed Local',
        displayName: 'Jan Brygadzista',
      },
      logout,
    }))

    expect(screen.getByTestId('pwa-update-status')).toHaveTextContent('Dostępna nowa wersja')
    expect(screen.getByTestId('pwa-options-update-panel')).toHaveClass('border-warning-border')
    expect(screen.getByTestId('pwa-options-update-panel')).toHaveClass('bg-warning-surface')
    expect(screen.getByTestId('pwa-options-update-actions')).toHaveClass('justify-center')
    expect(screen.getByTestId('pwa-options-update-apply')).toBeEnabled()
    fireEvent.click(screen.getByTestId('pwa-options-update-apply'))

    await waitFor(() => expect(runtimeMock.applyUpdate).toHaveBeenCalledTimes(1))

    expect(screen.getByTestId('pwa-options-account-display-name')).toHaveTextContent('Jan Brygadzista')
    expect(screen.queryByText('Wykonawca Seed Local')).not.toBeInTheDocument()
    expect(screen.getByTestId('pwa-options-account-actions')).toHaveClass('justify-center')
    fireEvent.click(screen.getByTestId('pwa-options-logout'))
    expect(logout).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('location-path')).toHaveTextContent('/login')
  })
})
