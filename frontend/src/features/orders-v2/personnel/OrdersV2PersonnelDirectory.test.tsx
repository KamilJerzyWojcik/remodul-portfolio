import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import {
  OrdersV2PersonnelDirectory,
  type OrdersV2PersonnelDirectoryConfig,
  type OrdersV2PersonnelDirectoryItem,
} from './OrdersV2PersonnelDirectory'

vi.mock('../../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

const activePerson: OrdersV2PersonnelDirectoryItem = {
  id: 'person-1',
  firstName: 'Anna',
  lastName: 'Nowak',
  phone: '+48 700 111 222',
  email: 'anna.nowak@example.com',
  isActive: true,
}

const inactivePerson: OrdersV2PersonnelDirectoryItem = {
  id: 'person-2',
  firstName: 'Jan',
  lastName: 'Kowalski',
  phone: '+48 700 333 444',
  email: 'jan.kowalski@example.com',
  isActive: false,
}

function createConfig(overrides: Partial<OrdersV2PersonnelDirectoryConfig> = {}): OrdersV2PersonnelDirectoryConfig {
  return {
    pageTestId: 'orders-v2-test-personnel-page',
    baseTestId: 'orders-v2-test-personnel',
    titleKey: 'ordersV2.personnel.test.title',
    addKey: 'ordersV2.personnel.test.add',
    emptyKey: 'ordersV2.personnel.test.empty',
    tablePersonKey: 'ordersV2.personnel.test.table.person',
    operations: {
      list: vi.fn().mockResolvedValue([activePerson, inactivePerson]),
      create: vi.fn().mockResolvedValue({ ...activePerson, id: 'person-3', generatedPassword: 'PASS-CREATE-1' }),
      update: vi.fn().mockResolvedValue(activePerson),
      resetPassword: vi.fn().mockResolvedValue({ generatedPassword: 'PASS-RESET-1' }),
      deactivate: vi.fn().mockResolvedValue({ ...activePerson, isActive: false }),
    },
    ...overrides,
  }
}

test('personnel directory filters status and searches by contact fields', async () => {
  render(<OrdersV2PersonnelDirectory config={createConfig()} />)

  await waitFor(() => expect(screen.getByTestId('orders-v2-test-personnel-row-anna.nowak@example.com')).toBeVisible())
  expect(screen.getByTestId('orders-v2-test-personnel-active-count')).toHaveTextContent('1')

  fireEvent.click(screen.getByTestId('orders-v2-test-personnel-filter-inactive'))
  expect(screen.queryByTestId('orders-v2-test-personnel-row-anna.nowak@example.com')).not.toBeInTheDocument()
  expect(screen.getByTestId('orders-v2-test-personnel-row-jan.kowalski@example.com')).toBeVisible()

  fireEvent.click(screen.getByTestId('orders-v2-test-personnel-filter-all'))
  fireEvent.change(screen.getByTestId('orders-v2-test-personnel-search'), { target: { value: '+48 700 111' } })
  expect(screen.getByTestId('orders-v2-test-personnel-row-anna.nowak@example.com')).toBeVisible()
  expect(screen.queryByTestId('orders-v2-test-personnel-row-jan.kowalski@example.com')).not.toBeInTheDocument()
})

test('personnel directory creates person and reveals generated password only on demand', async () => {
  const config = createConfig()
  render(<OrdersV2PersonnelDirectory config={config} />)

  await waitFor(() => expect(config.operations.list).toHaveBeenCalledTimes(1))

  fireEvent.click(screen.getByTestId('orders-v2-test-personnel-add'))
  fireEvent.change(screen.getByTestId('orders-v2-test-personnel-first-name'), { target: { value: 'Ola' } })
  fireEvent.change(screen.getByTestId('orders-v2-test-personnel-last-name'), { target: { value: 'Monter' } })
  fireEvent.change(screen.getByTestId('orders-v2-test-personnel-phone'), { target: { value: '+48 700 555 666' } })
  fireEvent.change(screen.getByTestId('orders-v2-test-personnel-email'), { target: { value: 'ola.monter@example.com' } })
  fireEvent.click(screen.getByTestId('orders-v2-test-personnel-submit'))

  await waitFor(() => expect(config.operations.create).toHaveBeenCalledWith({
    firstName: 'Ola',
    lastName: 'Monter',
    phone: '+48 700 555 666',
    email: 'ola.monter@example.com',
  }))
  await waitFor(() => expect(screen.queryByTestId('orders-v2-test-personnel-first-name')).not.toBeInTheDocument())

  expect(screen.getByTestId('orders-v2-test-personnel-search')).toHaveValue('')
  expect(screen.getByTestId('orders-v2-personnel-generated-password-value')).not.toHaveTextContent('PASS-CREATE-1')
  expect(screen.getByTestId('orders-v2-personnel-generated-password-help')).toHaveTextContent(
    'ordersV2.personnel.generatedPassword.visibleOnce',
  )

  fireEvent.click(screen.getByTestId('orders-v2-personnel-generated-password-toggle'))
  expect(screen.getByTestId('orders-v2-personnel-generated-password-value')).toHaveTextContent('PASS-CREATE-1')
})

test('personnel directory resets and blocks active person from row actions', async () => {
  const config = createConfig()
  render(<OrdersV2PersonnelDirectory config={config} />)

  await waitFor(() => expect(screen.getByTestId('orders-v2-test-personnel-row-anna.nowak@example.com')).toBeVisible())

  fireEvent.click(screen.getByTestId('orders-v2-test-personnel-reset-password-anna.nowak@example.com'))
  await waitFor(() => expect(config.operations.resetPassword).toHaveBeenCalledWith('person-1'))
  fireEvent.click(screen.getByTestId('orders-v2-personnel-generated-password-toggle'))
  expect(screen.getByTestId('orders-v2-personnel-generated-password-value')).toHaveTextContent('PASS-RESET-1')

  fireEvent.click(screen.getByTestId('orders-v2-test-personnel-deactivate-anna.nowak@example.com'))
  await waitFor(() => expect(config.operations.deactivate).toHaveBeenCalledWith('person-1'))
})
