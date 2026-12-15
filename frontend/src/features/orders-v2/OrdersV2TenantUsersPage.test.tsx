import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { OrdersV2TenantUsersPage } from './OrdersV2TenantUsersPage'
import * as ordersV2Api from './ordersV2Api'

vi.mock('../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

vi.mock('./ordersV2Api', () => ({
  listSpecialists: vi.fn(),
  createSpecialist: vi.fn(),
  updateSpecialist: vi.fn(),
  resetSpecialistPassword: vi.fn(),
  deactivateSpecialist: vi.fn(),
  listCoordinators: vi.fn(),
  createCoordinator: vi.fn(),
  updateCoordinator: vi.fn(),
  resetCoordinatorPassword: vi.fn(),
  deactivateCoordinator: vi.fn(),
}))

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(ordersV2Api.listSpecialists).mockResolvedValue([])
  vi.mocked(ordersV2Api.listCoordinators).mockResolvedValue([])
  vi.mocked(ordersV2Api.createSpecialist).mockResolvedValue({
    accountId: 'spec-1',
    firstName: 'Anna',
    lastName: 'Specjalistka',
    phone: '+48 700 111 222',
    email: 'anna.specjalistka@example.com',
    ordersRole: 'Specjalista',
    isActive: true,
    generatedPassword: 'PASS-SPEC-1',
  })
})

test('specialists page creates managed user with contact fields and no manual password', async () => {
  render(<OrdersV2TenantUsersPage mode="specialists" />)

  await waitFor(() => expect(ordersV2Api.listSpecialists).toHaveBeenCalledWith(true))

  fireEvent.click(screen.getByTestId('orders-v2-specialist-add'))
  expect(screen.queryByTestId('orders-v2-specialist-password')).not.toBeInTheDocument()
  fireEvent.change(screen.getByTestId('orders-v2-specialist-first-name'), { target: { value: 'Anna' } })
  fireEvent.change(screen.getByTestId('orders-v2-specialist-last-name'), { target: { value: 'Specjalistka' } })
  fireEvent.change(screen.getByTestId('orders-v2-specialist-phone'), { target: { value: '+48 700 111 222' } })
  fireEvent.change(screen.getByTestId('orders-v2-specialist-email'), { target: { value: 'anna.specjalistka@example.com' } })
  fireEvent.click(screen.getByTestId('orders-v2-specialist-submit'))

  await waitFor(() => expect(ordersV2Api.createSpecialist).toHaveBeenCalledWith({
    firstName: 'Anna',
    lastName: 'Specjalistka',
    phone: '+48 700 111 222',
    email: 'anna.specjalistka@example.com',
  }))
  const payload = vi.mocked(ordersV2Api.createSpecialist).mock.calls[0][0] as Record<string, unknown>
  expect(Object.prototype.hasOwnProperty.call(payload, 'password')).toBe(false)
})
