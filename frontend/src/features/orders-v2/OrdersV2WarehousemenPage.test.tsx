import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { OrdersV2WarehousemenPage } from './OrdersV2WarehousemenPage'
import * as ordersV2Api from './ordersV2Api'

vi.mock('../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

vi.mock('./ordersV2Api', () => ({
  listWarehousemen: vi.fn(),
  createWarehouseman: vi.fn(),
  updateWarehouseman: vi.fn(),
  resetWarehousemanPassword: vi.fn(),
  deactivateWarehouseman: vi.fn(),
}))

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(ordersV2Api.listWarehousemen).mockResolvedValue([])
  vi.mocked(ordersV2Api.createWarehouseman).mockResolvedValue({
    warehousemanId: 'warehouseman-1',
    firstName: 'Nowy',
    lastName: 'Magazynier',
    phone: '+48 700 222 333',
    email: 'nowy.magazynier@example.com',
    isActive: true,
    generatedPassword: 'PASS-WAREHOUSE-1',
  })
})

test('warehousemen page uses common directory create flow and generated password panel', async () => {
  render(<OrdersV2WarehousemenPage />)

  await waitFor(() => expect(ordersV2Api.listWarehousemen).toHaveBeenCalledWith(true))

  fireEvent.click(screen.getByTestId('orders-v2-warehouseman-add'))
  fireEvent.change(screen.getByTestId('orders-v2-warehouseman-first-name'), { target: { value: 'Nowy' } })
  fireEvent.change(screen.getByTestId('orders-v2-warehouseman-last-name'), { target: { value: 'Magazynier' } })
  fireEvent.change(screen.getByTestId('orders-v2-warehouseman-phone'), { target: { value: '+48 700 222 333' } })
  fireEvent.change(screen.getByTestId('orders-v2-warehouseman-email'), { target: { value: 'nowy.magazynier@example.com' } })
  fireEvent.click(screen.getByTestId('orders-v2-warehouseman-submit'))

  await waitFor(() => expect(ordersV2Api.createWarehouseman).toHaveBeenCalledWith({
    firstName: 'Nowy',
    lastName: 'Magazynier',
    phone: '+48 700 222 333',
    email: 'nowy.magazynier@example.com',
  }))
  await waitFor(() => expect(screen.getByTestId('orders-v2-personnel-generated-password')).toBeVisible())
})
