import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ContractorForemenPage } from './ContractorForemenPage'
import * as contractorForemenApi from './contractorForemenApi'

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
  isApiError: () => false,
}))

vi.mock('./contractorForemenApi', () => ({
  listForemen: vi.fn(),
  createForeman: vi.fn(),
  listAvailability: vi.fn(),
}))

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/contractor/foremen']}>
      <Routes>
        <Route path="/contractor/foremen" element={<ContractorForemenPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(contractorForemenApi.listForemen).mockResolvedValue([
    { foremanId: 'f-1', firstName: 'Jan', lastName: 'Kowalski', phone: '+48 600 100 200', fullName: 'Jan Kowalski' },
  ])
  vi.mocked(contractorForemenApi.createForeman).mockResolvedValue({ foremanId: 'f-2' })
  vi.mocked(contractorForemenApi.listAvailability).mockResolvedValue([
    { foremanId: 'f-1', fullName: 'Jan Kowalski', selectable: true },
  ])
})

test('strona foremen renderuje tabele i pozwala sprawdzic dostepnosc', async () => {
  renderPage()

  await waitFor(() => expect(screen.getByTestId('contractor-foremen-table')).toBeInTheDocument())
  await waitFor(() => expect(screen.getByTestId('contractor-foreman-row')).toBeInTheDocument())
  expect(screen.getByTestId('contractor-foreman-row')).toHaveAttribute('data-full-name', 'Jan Kowalski')

  fireEvent.change(screen.getByTestId('contractor-availability-date'), { target: { value: '2026-02-23' } })
  fireEvent.click(screen.getByTestId('contractor-availability-check'))

  await waitFor(() => expect(contractorForemenApi.listAvailability).toHaveBeenCalledWith('2026-02-23'))
  await waitFor(() => expect(screen.getByTestId('contractor-availability-row')).toBeInTheDocument())
})
