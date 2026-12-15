import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ContractorDashboardPage } from './ContractorDashboardPage'

vi.mock('../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({
    session: {      role: 'Contractor',
      accountId: 'contractor-1',
      companyName: 'Wykonawca XYZ',
    },
  }),
}))

vi.mock('../dashboard/DashboardEventsPanel', () => ({
  DashboardEventsPanel: () => <div data-testid="dashboard-events" />,
}))

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/contractor']}>
      <Routes>
        <Route path="/contractor" element={<ContractorDashboardPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

test('dashboard wykonawcy renderuje panel zdarzen', () => {
  renderPage()

  expect(screen.getByTestId('contractor-page')).toBeInTheDocument()
  expect(screen.getByTestId('dashboard-events')).toBeInTheDocument()
})
