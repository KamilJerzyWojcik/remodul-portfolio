import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { RequireRole } from './RequireRole'

const useAuthMock = vi.fn()
const logoutMock = vi.fn()

vi.mock('./AuthProvider', () => ({
  useAuth: () => useAuthMock(),
}))

describe('RequireRole', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    logoutMock.mockReset()
  })

  test('renders children when session matches required role', () => {
    useAuthMock.mockReturnValue({
      status: 'authenticated',
      logout: logoutMock,
      session: {
        accountKind: 'TenantOwner',
        role: 'Client',
        ordersRole: 'Klient',
      },
    })

    render(
      <MemoryRouter initialEntries={['/client']}>
        <RequireRole role="Client">
          <div data-testid="secured-content">ok</div>
        </RequireRole>
      </MemoryRouter>,
    )

    expect(screen.getByTestId('secured-content')).toBeInTheDocument()
    expect(logoutMock).not.toHaveBeenCalled()
  })

  test('redirects tenant owner to own dashboard when top-level role does not match protected route', () => {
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
      <MemoryRouter initialEntries={['/client']}>
        <Routes>
          <Route
            path="/client"
            element={
              <RequireRole role="Client">
                <div data-testid="secured-content">ok</div>
              </RequireRole>
            }
          />
          <Route path="/contractor" element={<div data-testid="contractor-dashboard">dashboard</div>} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.queryByTestId('secured-content')).not.toBeInTheDocument()
    expect(screen.getByTestId('contractor-dashboard')).toBeInTheDocument()
    expect(logoutMock).not.toHaveBeenCalled()
  })

  test('logs out orders actor instead of falling back upward when blocked orders role opens tenant route', () => {
    useAuthMock.mockReturnValue({
      status: 'authenticated',
      logout: logoutMock,
      session: {
        accountKind: 'OrdersActor',
        role: 'Client',
        ordersRole: 'Specjalista',
      },
    })

    render(
      <MemoryRouter initialEntries={['/client']}>
        <Routes>
          <Route
            path="/client"
            element={
              <RequireRole role="Client" blockedOrdersRoles={['Specjalista', 'Magazynier']}>
                <div data-testid="secured-content">ok</div>
              </RequireRole>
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
      <MemoryRouter initialEntries={['/client']}>
        <Routes>
          <Route
            path="/client"
            element={
              <RequireRole role="Client">
                <div data-testid="secured-content">ok</div>
              </RequireRole>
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
