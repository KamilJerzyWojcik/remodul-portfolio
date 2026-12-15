import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { OrdersV2PartnersPage } from './OrdersV2PartnersPage'
import * as ordersV2Api from './ordersV2Api'

vi.mock('../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

vi.mock('./ordersV2Api', () => ({
  listPartners: vi.fn(),
  createPartner: vi.fn(),
  updatePartner: vi.fn(),
  resetPartnerPassword: vi.fn(),
  deactivatePartner: vi.fn(),
}))

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(ordersV2Api.listPartners).mockResolvedValue([])
  vi.mocked(ordersV2Api.createPartner).mockResolvedValue({
    partnerId: 'partner-1',
    firstName: 'Nowy',
    lastName: 'Partner',
    phone: '+48 700 111 222',
    email: 'nowy.partner@example.com',
    isActive: true,
    generatedPassword: 'PASS-PARTNER-1',
  })
})

test('partners page uses common directory create flow without manual password', async () => {
  render(<OrdersV2PartnersPage />)

  await waitFor(() => expect(ordersV2Api.listPartners).toHaveBeenCalledWith(true))

  fireEvent.click(screen.getByTestId('orders-v2-partner-add'))
  expect(screen.queryByTestId('orders-v2-partner-password')).not.toBeInTheDocument()

  fireEvent.change(screen.getByTestId('orders-v2-partner-first-name'), { target: { value: 'Nowy' } })
  fireEvent.change(screen.getByTestId('orders-v2-partner-last-name'), { target: { value: 'Partner' } })
  fireEvent.change(screen.getByTestId('orders-v2-partner-phone'), { target: { value: '+48 700 111 222' } })
  fireEvent.change(screen.getByTestId('orders-v2-partner-email'), { target: { value: 'nowy.partner@example.com' } })
  fireEvent.click(screen.getByTestId('orders-v2-partner-submit'))

  await waitFor(() => expect(ordersV2Api.createPartner).toHaveBeenCalledWith({
    firstName: 'Nowy',
    lastName: 'Partner',
    phone: '+48 700 111 222',
    email: 'nowy.partner@example.com',
  }))
  const payload = vi.mocked(ordersV2Api.createPartner).mock.calls[0][0] as Record<string, unknown>
  expect(Object.prototype.hasOwnProperty.call(payload, 'password')).toBe(false)

  await waitFor(() => expect(screen.getByTestId('orders-v2-personnel-generated-password')).toBeVisible())
  expect(screen.getByTestId('orders-v2-personnel-generated-password-value')).not.toHaveTextContent('PASS-PARTNER-1')
}, 10_000)
