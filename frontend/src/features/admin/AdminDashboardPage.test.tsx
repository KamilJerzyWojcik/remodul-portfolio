import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AdminDashboardPage } from './AdminDashboardPage'
import * as adminAccountsApi from './adminAccountsApi'
import * as adminPartnershipsApi from './adminPartnershipsApi'

vi.mock('../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({
    session: {      role: 'Admin',
      accountId: 'admin-1',
      companyName: 'Remodul Admin',
    },
  }),
  isApiError: () => false,
}))

vi.mock('./adminAccountsApi', () => ({
  listAccounts: vi.fn(),
  createAccount: vi.fn(),
  resetPassword: vi.fn(),
  deactivateAccount: vi.fn(),
}))

vi.mock('./adminPartnershipsApi', () => ({
  listPartnerships: vi.fn(),
  createPartnership: vi.fn(),
  archivePartnership: vi.fn(),
  restorePartnership: vi.fn(),
}))

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/admin']}>
      <Routes>
        <Route path="/admin" element={<AdminDashboardPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(adminAccountsApi.listAccounts).mockResolvedValue([
    {
      accountId: 'a-1',
      companyName: 'Firma A',
      login: 'firma_a',
      role: 'Client',
      status: 'Active',
    },
  ])
  vi.mocked(adminPartnershipsApi.listPartnerships).mockResolvedValue([])
  vi.mocked(adminAccountsApi.createAccount).mockResolvedValue({
    accountId: 'a-2',
    generatedPassword: 'HASLO123!',
  })
  vi.mocked(adminAccountsApi.resetPassword).mockResolvedValue({ generatedPassword: 'NEW_PASS_1' })
  vi.mocked(adminAccountsApi.deactivateAccount).mockResolvedValue()
  vi.mocked(adminPartnershipsApi.createPartnership).mockResolvedValue({ partnershipId: 'p-1' })
  vi.mocked(adminPartnershipsApi.archivePartnership).mockResolvedValue()
  vi.mocked(adminPartnershipsApi.restorePartnership).mockResolvedValue()
})

test('tworzy konto i pokazuje wygenerowane haslo', async () => {
  renderPage()

  await waitFor(() => expect(screen.getByTestId('admin-accounts-table')).toBeInTheDocument())
  fireEvent.change(screen.getByTestId('admin-create-companyName'), { target: { value: 'Klient ABC' } })
  fireEvent.change(screen.getByTestId('admin-create-login'), { target: { value: 'klient_abc' } })
  fireEvent.click(screen.getByTestId('admin-create-role-client'))
  fireEvent.click(screen.getByTestId('admin-create-submit'))

  await waitFor(() => expect(adminAccountsApi.createAccount).toHaveBeenCalledWith('Client', 'Klient ABC', 'klient_abc'))
  await waitFor(() => expect(screen.getByTestId('admin-generated-password-value')).toHaveTextContent('HASLO123!'))
})
