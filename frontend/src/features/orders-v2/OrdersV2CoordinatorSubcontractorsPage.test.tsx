import { render, screen, waitFor } from '@testing-library/react'
import { OrdersV2CoordinatorSubcontractorsPage } from './OrdersV2CoordinatorSubcontractorsPage'
import * as ordersV2Api from './ordersV2Api'

vi.mock('../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

vi.mock('./ordersV2Api', () => ({
  listSubcontractors: vi.fn(),
  createSubcontractor: vi.fn(),
  updateSubcontractor: vi.fn(),
  resetSubcontractorPassword: vi.fn(),
  deactivateSubcontractor: vi.fn(),
}))

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(ordersV2Api.listSubcontractors).mockResolvedValue([
    {
      subcontractorId: 'sub-1',
      firstName: 'Piotr',
      lastName: 'Podwykonawca',
      phone: '+48 700 111 222',
      email: 'piotr@example.com',
      isActive: true,
    },
  ])
})

test('coordinator subcontractors page lists people without crew-use actions', async () => {
  render(<OrdersV2CoordinatorSubcontractorsPage />)

  await waitFor(() => expect(ordersV2Api.listSubcontractors).toHaveBeenCalledWith(true))
  expect(screen.getByTestId('orders-v2-subcontractor-row-piotr@example.com')).toBeVisible()
  expect(screen.queryByTestId('orders-v2-subcontractor-use-in-crew-piotr@example.com')).not.toBeInTheDocument()
})
