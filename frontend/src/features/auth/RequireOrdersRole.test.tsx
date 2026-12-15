import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { RequireOrdersRole } from './RequireOrdersRole'

const useAuthMock = vi.fn()
const logoutMock = vi.fn()

vi.mock('./AuthProvider', () => ({
  useAuth: () => useAuthMock(),
}))

describe('RequireOrdersRole', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    logoutMock.mockReset()
  })

  test('renders children when user has required orders role', () => {
    useAuthMock.mockReturnValue({
      status: 'authenticated',
      logout: logoutMock,
      session: {
        accountKind: 'OrdersActor',
        role: 'Contractor',
        ordersRole: 'Koordynator',
      },
    })

    render(
      <MemoryRouter initialEntries={['/orders-v2/coordinator']}>
        <RequireOrdersRole roles={['Koordynator']}>
          <div data-testid="secured-content">ok</div>
        </RequireOrdersRole>
      </MemoryRouter>,
    )

    expect(screen.getByTestId('secured-content')).toBeInTheDocument()
    expect(screen.queryByTestId('auth-orders-role-forbidden')).not.toBeInTheDocument()
    expect(logoutMock).not.toHaveBeenCalled()
  })

  test('redirects tenant owner to own dashboard when orders role is missing or invalid', () => {
    useAuthMock.mockReturnValue({
      status: 'authenticated',
      logout: logoutMock,
      session: {
        accountKind: 'TenantOwner',
        role: 'Contractor',
        ordersRole: 'Wykonawca',
      },
    })

    render(
      <MemoryRouter initialEntries={['/orders-v2/coordinator']}>
        <Routes>
          <Route
            path="/orders-v2/coordinator"
            element={
              <RequireOrdersRole roles={['Koordynator']}>
                <div data-testid="secured-content">ok</div>
              </RequireOrdersRole>
            }
          />
          <Route path="/contractor" element={<div data-testid="contractor-dashboard">dashboard</div>} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.queryByTestId('secured-content')).not.toBeInTheDocument()
    expect(screen.getByTestId('contractor-dashboard')).toBeInTheDocument()
    expect(screen.queryByTestId('auth-orders-role-forbidden')).not.toBeInTheDocument()
    expect(logoutMock).not.toHaveBeenCalled()
  })

  test('logs out orders actor instead of falling back upward when orders route is invalid', () => {
    useAuthMock.mockReturnValue({
      status: 'authenticated',
      logout: logoutMock,
      session: {
        accountKind: 'OrdersActor',
        role: 'Contractor',
        ordersRole: 'Partner',
      },
    })

    render(
      <MemoryRouter initialEntries={['/orders-v2/coordinator']}>
        <Routes>
          <Route
            path="/orders-v2/coordinator"
            element={
              <RequireOrdersRole roles={['Koordynator']}>
                <div data-testid="secured-content">ok</div>
              </RequireOrdersRole>
            }
          />
          <Route path="/login" element={<div data-testid="login-route">login</div>} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.queryByTestId('secured-content')).not.toBeInTheDocument()
    expect(screen.getByTestId('login-route')).toBeInTheDocument()
    expect(logoutMock).toHaveBeenCalledTimes(1)
  })

  test('redirects anonymous user to login', () => {
    useAuthMock.mockReturnValue({
      status: 'anonymous',
      logout: logoutMock,
      session: null,
    })

    render(
      <MemoryRouter initialEntries={['/orders-v2/coordinator']}>
        <Routes>
          <Route
            path="/orders-v2/coordinator"
            element={
              <RequireOrdersRole roles={['Koordynator']}>
                <div data-testid="secured-content">ok</div>
              </RequireOrdersRole>
            }
          />
          <Route path="/login" element={<div data-testid="login-route">login</div>} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByTestId('login-route')).toBeInTheDocument()
    expect(logoutMock).not.toHaveBeenCalled()
  })
})
