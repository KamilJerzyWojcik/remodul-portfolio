import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { OrdersV2WorkersModule } from './OrdersV2WorkersModule'
import * as ordersV2Api from './ordersV2Api'

vi.mock('../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

vi.mock('./ordersV2Api', () => ({
  listWorkers: vi.fn(),
  createWorker: vi.fn(),
  updateWorker: vi.fn(),
  resetWorkerPassword: vi.fn(),
  deactivateWorker: vi.fn(),
  listOwnWorkers: vi.fn(),
  createOwnWorker: vi.fn(),
  updateOwnWorker: vi.fn(),
  resetOwnWorkerPassword: vi.fn(),
  deactivateOwnWorker: vi.fn(),
}))

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(ordersV2Api.listWorkers).mockResolvedValue([])
  vi.mocked(ordersV2Api.listOwnWorkers).mockResolvedValue([])
  vi.mocked(ordersV2Api.createWorker).mockResolvedValue({
    workerId: 'worker-1',
    subcontractorId: null,
    firstName: 'Ala',
    lastName: 'Monter',
    phone: '+48 700 111 222',
    email: 'ala.monter@example.com',
    isActive: true,
    generatedPassword: 'PASS-WORKER-1',
  })
})

test('coordinator workers page is a clean personnel directory without crew presets', async () => {
  render(<OrdersV2WorkersModule mode="coordinator" />)

  await waitFor(() => expect(ordersV2Api.listWorkers).toHaveBeenCalledWith({ includeInactive: true }))
  expect(screen.queryByTestId('orders-v2-workers-presets')).not.toBeInTheDocument()
  expect(screen.queryByTestId(/orders-v2-worker-use-in-crew/)).not.toBeInTheDocument()

  fireEvent.click(screen.getByTestId('orders-v2-worker-add'))
  fireEvent.change(screen.getByTestId('orders-v2-worker-first-name'), { target: { value: 'Ala' } })
  fireEvent.change(screen.getByTestId('orders-v2-worker-last-name'), { target: { value: 'Monter' } })
  fireEvent.change(screen.getByTestId('orders-v2-worker-phone'), { target: { value: '+48 700 111 222' } })
  fireEvent.change(screen.getByTestId('orders-v2-worker-email'), { target: { value: 'ala.monter@example.com' } })
  fireEvent.click(screen.getByTestId('orders-v2-worker-submit'))

  await waitFor(() => expect(ordersV2Api.createWorker).toHaveBeenCalledWith({
    firstName: 'Ala',
    lastName: 'Monter',
    phone: '+48 700 111 222',
    email: 'ala.monter@example.com',
  }))
  await waitFor(() => expect(screen.getByTestId('orders-v2-personnel-generated-password')).toBeVisible())
}, 10_000)
