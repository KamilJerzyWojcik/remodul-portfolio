import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ContractorCompanyProfilePage } from './ContractorCompanyProfilePage'
import * as contractorCompanyProfileApi from './contractorCompanyProfileApi'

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

vi.mock('../auth/authErrors', () => ({
  isApiError: () => false,
}))

vi.mock('./contractorCompanyProfileApi', () => ({
  getCompanyProfile: vi.fn(),
  updateCompanyProfile: vi.fn(),
  uploadCompanyLogo: vi.fn(),
  removeCompanyLogo: vi.fn(),
}))

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/contractor/company']}>
      <Routes>
        <Route path="/contractor/company" element={<ContractorCompanyProfilePage />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(contractorCompanyProfileApi.getCompanyProfile).mockResolvedValue({
    companyName: 'Remodul Studio Pro',
    hasLogo: true,
    logoDataUrl: 'data:image/png;base64,AAA=',
    logoUpdatedAtUtc: '2026-04-01T18:00:00.0000000Z',
  })
  vi.mocked(contractorCompanyProfileApi.updateCompanyProfile).mockResolvedValue({
    companyName: 'Remodul Studio Pro',
    hasLogo: true,
    logoDataUrl: 'data:image/png;base64,AAA=',
    logoUpdatedAtUtc: '2026-04-01T18:00:00.0000000Z',
  })
  vi.mocked(contractorCompanyProfileApi.uploadCompanyLogo).mockResolvedValue({
    companyName: 'Remodul Studio Pro',
    hasLogo: true,
    logoDataUrl: 'data:image/png;base64,BBB=',
    logoUpdatedAtUtc: '2026-04-01T18:10:00.0000000Z',
  })
  vi.mocked(contractorCompanyProfileApi.removeCompanyLogo).mockResolvedValue(undefined)
})

test('renders loaded company profile with branding preview', async () => {
  renderPage()

  await waitFor(() => expect(contractorCompanyProfileApi.getCompanyProfile).toHaveBeenCalledWith())
  expect(screen.getByTestId('contractor-company-page')).toBeInTheDocument()
  expect(screen.getByTestId('contractor-company-name')).toHaveValue('Remodul Studio Pro')
  const logoPreview = screen.getByTestId('contractor-company-logo-preview')
  expect(logoPreview).toHaveAttribute('src', 'data:image/png;base64,AAA=')
  expect(logoPreview).toHaveClass('object-contain')
  expect(logoPreview).not.toHaveClass('h-14')
  expect(logoPreview).not.toHaveClass('w-14')
})

test('keeps rectangular branding preview stable when logo is missing', async () => {
  vi.mocked(contractorCompanyProfileApi.getCompanyProfile).mockResolvedValue({
    companyName: 'Remodul Studio Pro',
    hasLogo: false,
    logoDataUrl: null,
    logoUpdatedAtUtc: null,
  })

  renderPage()

  await waitFor(() => expect(screen.getByTestId('contractor-company-name')).toHaveValue('Remodul Studio Pro'))
  const fallback = screen.getByTestId('contractor-company-logo-fallback')
  expect(fallback).toHaveClass('h-16')
  expect(fallback).toHaveClass('w-32')
  expect(fallback).not.toHaveClass('w-14')
})

test('updates company name, uploads logo and removes existing logo', async () => {
  renderPage()

  await waitFor(() => expect(screen.getByTestId('contractor-company-name')).toHaveValue('Remodul Studio Pro'))

  fireEvent.change(screen.getByTestId('contractor-company-name'), {
    target: { value: 'Remodul Studio Premium' },
  })
  fireEvent.click(screen.getByTestId('contractor-company-save'))

  await waitFor(() =>
    expect(contractorCompanyProfileApi.updateCompanyProfile).toHaveBeenCalledWith({
      companyName: 'Remodul Studio Premium',
    }),
  )

  const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'logo.png', { type: 'image/png' })
  fireEvent.change(screen.getByTestId('contractor-company-logo-input'), {
    target: { files: [file] },
  })

  await waitFor(() => expect(contractorCompanyProfileApi.uploadCompanyLogo).toHaveBeenCalledWith(file))

  fireEvent.click(screen.getByTestId('contractor-company-remove-logo'))

  await waitFor(() => expect(contractorCompanyProfileApi.removeCompanyLogo).toHaveBeenCalledWith())
})
