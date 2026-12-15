import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AppShell } from './AppShell'

type SessionRole = 'Admin' | 'Client' | 'Contractor'
type SessionOrdersRole =
  | 'Klient'
  | 'Specjalista'
  | 'Partner'
  | 'Magazynier'
  | 'Wykonawca'
  | 'Koordynator'
  | 'Podwykonawca'
  | 'Pracownik'

let currentRole: SessionRole = 'Client'
let currentOrdersRole: SessionOrdersRole | null = 'Klient'
let hasSession = true

vi.mock('../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    language: 'pl',
    setLanguage: vi.fn(),
    t: (key: string) => key,
  }),
}))

vi.mock('../../theme/ThemeProvider', () => ({
  useTheme: () => ({
    theme: 'light',
    setTheme: vi.fn(),
  }),
}))

vi.mock('../../features/auth/AuthProvider', () => ({
  useAuth: () => ({
    session: hasSession
      ? {          role: currentRole,
          ordersRole: currentOrdersRole,
          accountId: 'account-1',
          companyName: 'Company',
        }
      : null,
    logout: vi.fn(),
  }),
}))

function renderShell(initialPath: string) {
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/" element={<AppShell />}>
          <Route index element={<div data-testid="outlet-content" />} />
          <Route path="login" element={<div data-testid="outlet-content" />} />
          <Route path="admin" element={<div data-testid="outlet-content" />} />
          <Route path="client" element={<div data-testid="outlet-content" />} />
          <Route path="client/partnerships" element={<div data-testid="outlet-content" />} />
          <Route path="client/contracts/:contractId" element={<div data-testid="outlet-content" />} />
          <Route path="orders-v2/client/personnel/specialists" element={<div data-testid="outlet-content" />} />
          <Route path="orders-v2/specialist" element={<div data-testid="outlet-content" />} />
          <Route path="orders-v2/specialist/calendar" element={<div data-testid="outlet-content" />} />
          <Route path="orders-v2/specialist/partners" element={<div data-testid="outlet-content" />} />
          <Route path="orders-v2/specialist/warehousemen" element={<div data-testid="outlet-content" />} />
          <Route path="orders-v2/no-access" element={<div data-testid="outlet-content" />} />
          <Route path="contractor" element={<div data-testid="outlet-content" />} />
          <Route path="contractor/company" element={<div data-testid="outlet-content" />} />
          <Route path="contractor/foremen" element={<div data-testid="outlet-content" />} />
          <Route path="contractor/partnerships" element={<div data-testid="outlet-content" />} />
          <Route path="contractor/contracts/:contractId" element={<div data-testid="outlet-content" />} />
          <Route path="orders-v2/contractor/personnel/coordinators" element={<div data-testid="outlet-content" />} />
          <Route path="orders-v2/coordinator" element={<div data-testid="outlet-content" />} />
          <Route path="orders-v2/coordinator/calendar" element={<div data-testid="outlet-content" />} />
          <Route path="orders-v2/coordinator/cro" element={<div data-testid="outlet-content" />} />
          <Route path="orders-v2/orders/:orderId" element={<div data-testid="outlet-content" />} />
          <Route path="orders-v2/coordinator/personnel/subcontractors" element={<div data-testid="outlet-content" />} />
          <Route path="orders-v2/coordinator/personnel/workers" element={<div data-testid="outlet-content" />} />
          <Route path="orders-v2/subcontractor" element={<div data-testid="outlet-content" />} />
          <Route path="orders-v2/subcontractor/calendar" element={<div data-testid="outlet-content" />} />
          <Route path="orders-v2/subcontractor/workers" element={<div data-testid="outlet-content" />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  hasSession = true
  currentRole = 'Client'
  currentOrdersRole = 'Klient'
  vi.clearAllMocks()
})

function expectSingleActiveNav(expectedTestId: string) {
  const links = screen.getAllByRole('link')
  const activeLinks = links.filter((link) => link.getAttribute('data-active') === 'true')
  expect(activeLinks).toHaveLength(1)
  expect(screen.getByTestId(expectedTestId)).toHaveAttribute('data-active', 'true')
}

function currentNavOrder(): string[] {
  return screen
    .getAllByRole('link')
    .map((link) => link.getAttribute('data-testid'))
    .filter((value): value is string => typeof value === 'string')
}

test('shows topbar and login navigation for anonymous user', () => {
  hasSession = false

  renderShell('/login')

  expect(screen.getByTestId('app-shell-topbar')).toBeInTheDocument()
  expect(screen.queryByTestId('app-shell-sidebar')).not.toBeInTheDocument()
  expect(screen.getByTestId('nav-login')).toBeInTheDocument()
  expect(screen.getByTestId('app-shell-brand')).toBeInTheDocument()
})

test('client session renders client navigation and role chip', () => {
  currentRole = 'Client'
  currentOrdersRole = 'Klient'

  renderShell('/client')

  expect(screen.getByTestId('app-shell-sidebar')).toBeInTheDocument()
  expect(screen.getByTestId('app-shell-brand')).toBeInTheDocument()
  expect(screen.getByTestId('app-shell-role-chip')).toHaveAttribute('data-role', 'Client')
  expect(screen.getByTestId('nav-client')).toBeInTheDocument()
  expect(screen.getByTestId('nav-client-contracts')).toBeInTheDocument()
  expect(screen.getByTestId('nav-orders-v2-client-specialists')).toBeInTheDocument()
  expect(screen.queryByTestId('nav-admin')).not.toBeInTheDocument()
  expect(screen.queryByTestId('nav-contractor')).not.toBeInTheDocument()
  expectSingleActiveNav('nav-client')
})

test('client personnel navigation is at the end of client section', () => {
  currentRole = 'Client'
  currentOrdersRole = 'Klient'

  renderShell('/client')

  const order = currentNavOrder()
  expect(order.indexOf('nav-client-contracts')).toBeLessThan(order.indexOf('nav-orders-v2-client-specialists'))
})

test('specialist session renders dedicated sidebar and hides client tenant navigation', () => {
  currentRole = 'Client'
  currentOrdersRole = 'Specjalista'

  renderShell('/orders-v2/specialist')

  expect(screen.getByTestId('app-shell-sidebar')).toBeInTheDocument()
  expect(screen.getByTestId('app-shell-role-chip')).toHaveAttribute('data-role', 'Client')
  expect(screen.getByTestId('nav-orders-v2-specialist-dashboard')).toBeInTheDocument()
  expect(screen.getByTestId('nav-orders-v2-specialist-calendar')).toBeInTheDocument()
  expect(screen.getByTestId('nav-orders-v2-specialist-partners')).toBeInTheDocument()
  expect(screen.getByTestId('nav-orders-v2-specialist-warehousemen')).toBeInTheDocument()
  expect(screen.queryByTestId('nav-client')).not.toBeInTheDocument()
  expect(screen.queryByTestId('nav-client-contracts')).not.toBeInTheDocument()
  expect(screen.queryByTestId('nav-orders-v2-client-specialists')).not.toBeInTheDocument()
  expectSingleActiveNav('nav-orders-v2-specialist-dashboard')
})

test('contractor session renders contractor navigation and role chip', () => {
  currentRole = 'Contractor'
  currentOrdersRole = 'Wykonawca'

  renderShell('/contractor')

  expect(screen.getByTestId('app-shell-sidebar')).toBeInTheDocument()
  expect(screen.getByTestId('app-shell-role-chip')).toHaveAttribute('data-role', 'Contractor')
  expect(screen.getByTestId('nav-contractor')).toBeInTheDocument()
  expect(screen.getByTestId('nav-contractor-contracts')).toBeInTheDocument()
  expect(screen.getByTestId('nav-contractor-company')).toBeInTheDocument()
  expect(screen.getByTestId('nav-contractor-foremen')).toBeInTheDocument()
  expect(screen.getByTestId('nav-orders-v2-contractor-coordinators')).toBeInTheDocument()
  expect(screen.queryByTestId('nav-admin')).not.toBeInTheDocument()
  expect(screen.queryByTestId('nav-client')).not.toBeInTheDocument()
  expectSingleActiveNav('nav-contractor')
})

test('contractor personnel navigation is at the end of contractor section', () => {
  currentRole = 'Contractor'
  currentOrdersRole = 'Wykonawca'

  renderShell('/contractor')

  const order = currentNavOrder()
  expect(order.indexOf('nav-contractor-company')).toBeLessThan(order.indexOf('nav-contractor-foremen'))
  expect(order.indexOf('nav-contractor-foremen')).toBeLessThan(order.indexOf('nav-orders-v2-contractor-coordinators'))
})

test('coordinator session renders dedicated sidebar and hides contractor tenant navigation', () => {
  currentRole = 'Contractor'
  currentOrdersRole = 'Koordynator'

  renderShell('/orders-v2/coordinator')

  expect(screen.getByTestId('app-shell-sidebar')).toBeInTheDocument()
  expect(screen.getByTestId('app-shell-role-chip')).toHaveAttribute('data-role', 'Contractor')
  expect(screen.getByTestId('nav-orders-v2-coordinator-calendar')).toBeInTheDocument()
  expect(screen.getByTestId('nav-orders-v2-coordinator-dashboard')).toBeInTheDocument()
  expect(screen.getByTestId('nav-orders-v2-coordinator-cro')).toBeInTheDocument()
  expect(screen.getByTestId('nav-orders-v2-coordinator-subcontractors')).toBeInTheDocument()
  expect(screen.getByTestId('nav-orders-v2-coordinator-workers')).toBeInTheDocument()
  expect(screen.queryByTestId('nav-contractor')).not.toBeInTheDocument()
  expect(screen.queryByTestId('nav-contractor-contracts')).not.toBeInTheDocument()
  expect(screen.queryByTestId('nav-contractor-company')).not.toBeInTheDocument()
  expect(screen.queryByTestId('nav-contractor-foremen')).not.toBeInTheDocument()
  expect(screen.queryByTestId('nav-orders-v2-contractor-coordinators')).not.toBeInTheDocument()
  expectSingleActiveNav('nav-orders-v2-coordinator-dashboard')
})

test('admin session renders only admin navigation', () => {
  currentRole = 'Admin'

  renderShell('/admin')

  expect(screen.getByTestId('app-shell-sidebar')).toBeInTheDocument()
  expect(screen.getByTestId('app-shell-role-chip')).toHaveAttribute('data-role', 'Admin')
  expect(screen.getByTestId('nav-admin')).toBeInTheDocument()
  expect(screen.queryByTestId('nav-client')).not.toBeInTheDocument()
  expect(screen.queryByTestId('nav-contractor')).not.toBeInTheDocument()
  expectSingleActiveNav('nav-admin')
})

test.each([
  ['/client', 'nav-client'],
  ['/client/partnerships', 'nav-client-contracts'],
  ['/client/contracts/contract-1', 'nav-client-contracts'],
  ['/orders-v2/client/personnel/specialists', 'nav-orders-v2-client-specialists'],
])('client navigation has exactly one active item for %s', (path, expectedTestId) => {
  currentRole = 'Client'
  currentOrdersRole = 'Klient'
  renderShell(path)
  expectSingleActiveNav(expectedTestId)
})

test.each([
  ['/contractor', 'nav-contractor'],
  ['/contractor/partnerships', 'nav-contractor-contracts'],
  ['/contractor/contracts/contract-1', 'nav-contractor-contracts'],
  ['/contractor/company', 'nav-contractor-company'],
  ['/contractor/foremen', 'nav-contractor-foremen'],
  ['/orders-v2/contractor/personnel/coordinators', 'nav-orders-v2-contractor-coordinators'],
])('contractor navigation has exactly one active item for %s', (path, expectedTestId) => {
  currentRole = 'Contractor'
  currentOrdersRole = 'Wykonawca'
  renderShell(path)
  expectSingleActiveNav(expectedTestId)
})

test.each([
  ['/orders-v2/specialist', 'nav-orders-v2-specialist-dashboard'],
  ['/orders-v2/specialist/calendar', 'nav-orders-v2-specialist-calendar'],
  ['/orders-v2/specialist/partners', 'nav-orders-v2-specialist-partners'],
  ['/orders-v2/specialist/warehousemen', 'nav-orders-v2-specialist-warehousemen'],
])('specialist navigation has exactly one active item for %s', (path, expectedTestId) => {
  currentRole = 'Client'
  currentOrdersRole = 'Specjalista'
  renderShell(path)
  expectSingleActiveNav(expectedTestId)
})

test.each([
  ['/orders-v2/coordinator/calendar', 'nav-orders-v2-coordinator-calendar'],
  ['/orders-v2/coordinator', 'nav-orders-v2-coordinator-dashboard'],
  ['/orders-v2/orders/order-1?returnTo=coordinator-calendar', 'nav-orders-v2-coordinator-calendar'],
  ['/orders-v2/orders/order-1', 'nav-orders-v2-coordinator-dashboard'],
  ['/orders-v2/coordinator/cro', 'nav-orders-v2-coordinator-cro'],
  ['/orders-v2/coordinator/personnel/subcontractors', 'nav-orders-v2-coordinator-subcontractors'],
  ['/orders-v2/coordinator/personnel/workers', 'nav-orders-v2-coordinator-workers'],
])('coordinator orders navigation has exactly one active item for %s', (path, expectedTestId) => {
  currentRole = 'Contractor'
  currentOrdersRole = 'Koordynator'
  renderShell(path)
  expectSingleActiveNav(expectedTestId)
})

test('subcontractor session renders only subcontractor orders-v2 navigation', () => {
  currentRole = 'Contractor'
  currentOrdersRole = 'Podwykonawca'

  renderShell('/orders-v2/subcontractor')

  expect(screen.getByTestId('nav-orders-v2-subcontractor')).toBeInTheDocument()
  expect(screen.getByTestId('nav-orders-v2-subcontractor-calendar')).toBeInTheDocument()
  expect(screen.getByTestId('nav-orders-v2-subcontractor-workers')).toBeInTheDocument()
  expect(screen.queryByTestId('nav-contractor')).not.toBeInTheDocument()
  expect(screen.queryByTestId('nav-contractor-contracts')).not.toBeInTheDocument()
  expect(screen.queryByTestId('nav-contractor-company')).not.toBeInTheDocument()
  expect(screen.queryByTestId('nav-contractor-foremen')).not.toBeInTheDocument()
  expectSingleActiveNav('nav-orders-v2-subcontractor')
})

test.each([
  ['/orders-v2/subcontractor', 'nav-orders-v2-subcontractor'],
  ['/orders-v2/subcontractor/calendar', 'nav-orders-v2-subcontractor-calendar'],
  ['/orders-v2/subcontractor/workers', 'nav-orders-v2-subcontractor-workers'],
])('subcontractor orders navigation has exactly one active item for %s', (path, expectedTestId) => {
  currentRole = 'Contractor'
  currentOrdersRole = 'Podwykonawca'
  renderShell(path)
  expectSingleActiveNav(expectedTestId)
})

test('worker session does not render legacy contractor navigation', () => {
  currentRole = 'Contractor'
  currentOrdersRole = 'Pracownik'

  renderShell('/')

  expect(screen.queryByTestId('nav-contractor')).not.toBeInTheDocument()
  expect(screen.queryByTestId('nav-contractor-contracts')).not.toBeInTheDocument()
  expect(screen.queryByTestId('nav-contractor-foremen')).not.toBeInTheDocument()
})

test('warehouseman session does not render client or specialist navigation', () => {
  currentRole = 'Client'
  currentOrdersRole = 'Magazynier'

  renderShell('/orders-v2/no-access')

  expect(screen.queryByTestId('nav-client')).not.toBeInTheDocument()
  expect(screen.queryByTestId('nav-client-contracts')).not.toBeInTheDocument()
  expect(screen.queryByTestId('nav-orders-v2-client-specialists')).not.toBeInTheDocument()
  expect(screen.queryByTestId('nav-orders-v2-specialist-dashboard')).not.toBeInTheDocument()
  expect(screen.queryByTestId('nav-orders-v2-specialist-warehousemen')).not.toBeInTheDocument()
})
