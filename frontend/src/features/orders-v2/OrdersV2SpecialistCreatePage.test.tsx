import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { OrdersV2SpecialistCreatePage } from './OrdersV2SpecialistCreatePage'
import * as ordersV2Api from './ordersV2Api'

vi.mock('../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({
    session: {      role: 'Client',
      ordersRole: 'Specjalista',
      accountId: 'account-1',
      companyName: 'Client Tenant',
    },
  }),
}))

vi.mock('./ordersV2Api', () => ({
  listExecutorCompanies: vi.fn(),
  listPartners: vi.fn(),
  getOrderDateAvailability: vi.fn(),
  createOrderV2: vi.fn(),
  transitionOrderV2: vi.fn(),
}))

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/orders-v2/specialist/new']}>
      <Routes>
        <Route path="/orders-v2/specialist/new" element={<OrdersV2SpecialistCreatePage />} />
      </Routes>
    </MemoryRouter>,
  )
}

function toIso(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const FIXED_NOW = new Date(2026, 1, 20, 12, 0, 0)

async function waitForInitialLoad() {
  await waitFor(() => expect(ordersV2Api.listExecutorCompanies).toHaveBeenCalledTimes(1))
  await waitFor(() => expect(ordersV2Api.listPartners).toHaveBeenCalledTimes(1))
}

async function fillBasicInfo() {
  await waitForInitialLoad()
  await waitFor(() =>
    expect(screen.getByTestId('orders-v2-create-contractor')).toHaveValue('contractor-1'),
  )
  fireEvent.change(screen.getByTestId('orders-v2-create-location'), {
    target: { value: 'Warszawa' },
  })
  fireEvent.change(screen.getByTestId('orders-v2-create-sap-number'), {
    target: { value: 'SAP-1' },
  })
}

async function goToPartnerStep() {
  await fillBasicInfo()
  fireEvent.click(screen.getByTestId('orders-v2-create-wizard-next'))
  await screen.findByText('Wybierz partnera')
}

async function goToDateStep() {
  await goToPartnerStep()
  fireEvent.click(screen.getByTestId('orders-v2-create-partner-option-partner-1'))
  fireEvent.click(screen.getByTestId('orders-v2-create-wizard-next'))
  await screen.findByText('Termin realizacji')
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(FIXED_NOW)
  vi.clearAllMocks()
  vi.mocked(ordersV2Api.listExecutorCompanies).mockResolvedValue([
    { accountId: 'contractor-1', companyName: 'Wykonawca 1' },
  ])
  vi.mocked(ordersV2Api.listPartners).mockResolvedValue([
    {
      partnerId: 'partner-1',
      firstName: 'Anna',
      lastName: 'Partner',
      phone: '+48 500 400 300',
      email: 'anna.partner@example.com',
      isActive: true,
    },
  ])
  vi.mocked(ordersV2Api.getOrderDateAvailability).mockResolvedValue({
    currentDate: '2026-02-20',
    suggestedDate: '2026-03-03',
    disabledDates: [],
    reasons: [],
  })
  vi.mocked(ordersV2Api.createOrderV2).mockResolvedValue({
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    executionDate: '2026-03-03',
    location: 'Warszawa',
    clientCompanyName: 'Klient Tenant',
    contractorCompanyName: 'Wykonawca 1',
    formStage: 'Inicjalizacja',
    businessStatus: 'Draft',
    exceptionMode: false,
    awaitingExceptionDecision: false,
    subcontractorAssigned: false,
    crewStatus: null,
    stageData: undefined,
  })
  vi.mocked(ordersV2Api.transitionOrderV2).mockResolvedValue({
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    executionDate: '2026-03-03',
    location: 'Warszawa',
    clientCompanyName: 'Klient Tenant',
    contractorCompanyName: 'Wykonawca 1',
    formStage: 'ZbieranieInformacji',
    businessStatus: 'DoUzupelnienia',
    exceptionMode: false,
    awaitingExceptionDecision: false,
    subcontractorAssigned: false,
    crewStatus: null,
    stageData: undefined,
  })
})

afterEach(() => {
  vi.useRealTimers()
})

test('blokuje dropdown firmy wykonawczej przy pojedynczej opcji', async () => {
  renderPage()

  await waitForInitialLoad()
  expect(screen.getByTestId('orders-v2-create-contractor')).toBeDisabled()
  expect(screen.queryByTestId('orders-v2-create-partner-search')).not.toBeInTheDocument()
})

test('nie przeladowuje list firm i partnerow przy zmianie pol formularza', async () => {
  renderPage()

  await fillBasicInfo()

  await waitFor(() => expect(screen.getByTestId('orders-v2-create-location')).toHaveValue('Warszawa'))
  expect(ordersV2Api.listExecutorCompanies).toHaveBeenCalledTimes(1)
  expect(ordersV2Api.listPartners).toHaveBeenCalledTimes(1)
})

test('blokuje przejscie dalej gdy brak wykonawcy z aktywnym kontraktem', async () => {
  vi.mocked(ordersV2Api.listExecutorCompanies).mockResolvedValueOnce([])

  renderPage()

  await waitForInitialLoad()
  expect(screen.getByTestId('orders-v2-create-active-contract-required')).toHaveTextContent(
    'ordersV2.create.activeContractRequired',
  )

  fireEvent.click(screen.getByTestId('orders-v2-create-wizard-next'))

  await waitFor(() => {
    expect(screen.getByText('Podstawowe informacje')).toBeInTheDocument()
    expect(screen.queryByText('Wybierz partnera')).not.toBeInTheDocument()
    expect(screen.getAllByText('ordersV2.create.requiredField').length).toBeGreaterThanOrEqual(2)
  })
})

test('pokazuje pojedyncza walidacje partnera po probie przejscia dalej bez wyboru', async () => {
  renderPage()

  await goToPartnerStep()
  fireEvent.click(screen.getByTestId('orders-v2-create-wizard-next'))

  await waitFor(() => {
    expect(screen.getAllByText('ordersV2.create.requiredField')).toHaveLength(1)
  })
})

test('na pierwszym kroku blokuje nawigacje i pokazuje walidacje pol wymaganych', async () => {
  renderPage()

  await waitForInitialLoad()
  fireEvent.click(screen.getByTestId('orders-v2-create-wizard-next'))

  await waitFor(() => {
    expect(screen.getByText('Podstawowe informacje')).toBeInTheDocument()
    expect(screen.queryByText('Wybierz partnera')).not.toBeInTheDocument()
    expect(screen.getAllByText('ordersV2.create.requiredField').length).toBeGreaterThanOrEqual(2)
  })
})

test('dla daty ponizej 7 dni pokazuje baner akceptacji koordynatora', async () => {
  const base = new Date()
  const lessThanSevenDaysDate = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 2)
  const suggestedDate = new Date(base.getFullYear(), base.getMonth(), 15)
  vi.mocked(ordersV2Api.getOrderDateAvailability).mockResolvedValueOnce({
    currentDate: toIso(base),
    suggestedDate: toIso(suggestedDate),
    disabledDates: [toIso(lessThanSevenDaysDate)],
    reasons: [{ date: toIso(lessThanSevenDaysDate), codes: ['leadTime'] }],
  })

  renderPage()

  await waitFor(() => expect(ordersV2Api.getOrderDateAvailability).toHaveBeenCalledTimes(1))
  await goToDateStep()

  const selectedDay = screen.getByTestId(`orders-v2-create-calendar-day-${toIso(lessThanSevenDaysDate)}`)
  fireEvent.click(selectedDay)

  expect(selectedDay.className).toContain('bg-primary')
  expect(screen.getByTestId('orders-v2-create-exception-approval-banner')).toBeInTheDocument()
  expect(screen.getByTestId('orders-v2-create-calendar')).toBeInTheDocument()
})

test('nie pokazuje banera akceptacji dla daty poza lead time zwroconym przez backend', async () => {
  const base = new Date()
  const lessThanSevenDaysDate = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 2)
  vi.mocked(ordersV2Api.getOrderDateAvailability).mockResolvedValueOnce({
    currentDate: toIso(base),
    suggestedDate: '2026-03-03',
    disabledDates: [],
    reasons: [],
  })

  renderPage()

  await waitFor(() => expect(ordersV2Api.getOrderDateAvailability).toHaveBeenCalledTimes(1))
  await goToDateStep()

  const selectedDay = screen.getByTestId(`orders-v2-create-calendar-day-${toIso(lessThanSevenDaysDate)}`)
  fireEvent.click(selectedDay)

  expect(selectedDay.className).toContain('bg-primary')
  expect(screen.queryByTestId('orders-v2-create-exception-approval-banner')).not.toBeInTheDocument()
})

test('dla daty ponizej 7 dni zapisuje bez uzasadnienia wyjatku', async () => {
  const base = new Date()
  const lessThanSevenDaysDate = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 2)
  vi.mocked(ordersV2Api.getOrderDateAvailability).mockResolvedValueOnce({
    currentDate: toIso(base),
    suggestedDate: '2026-03-03',
    disabledDates: [toIso(lessThanSevenDaysDate)],
    reasons: [{ date: toIso(lessThanSevenDaysDate), codes: ['leadTime'] }],
  })
  vi.mocked(ordersV2Api.createOrderV2).mockResolvedValueOnce({
    orderId: 'order-1',
    orderNumber: 'ZLV2-1',
    executionDate: toIso(lessThanSevenDaysDate),
    location: 'Warszawa',
    clientCompanyName: 'Klient Tenant',
    contractorCompanyName: 'Wykonawca 1',
    formStage: 'Inicjalizacja',
    businessStatus: 'Draft',
    exceptionMode: true,
    awaitingExceptionDecision: true,
    subcontractorAssigned: false,
    crewStatus: null,
    stageData: undefined,
  })

  renderPage()

  await waitFor(() => expect(ordersV2Api.getOrderDateAvailability).toHaveBeenCalledTimes(1))
  await goToDateStep()

  fireEvent.click(screen.getByTestId(`orders-v2-create-calendar-day-${toIso(lessThanSevenDaysDate)}`))
  fireEvent.click(screen.getByTestId('orders-v2-create-save-draft'))

  await waitFor(() => expect(ordersV2Api.createOrderV2).toHaveBeenCalledTimes(1))
  const payload = vi.mocked(ordersV2Api.createOrderV2).mock.calls[0][0]
  expect(payload.executionDate).toBe(toIso(lessThanSevenDaysDate))
  expect(payload.exceptionMode).toBeUndefined()
  expect(Object.prototype.hasOwnProperty.call(payload, 'exceptionJustification')).toBe(false)
  expect(ordersV2Api.transitionOrderV2).not.toHaveBeenCalled()
})

test('kalendarz nie wyswietla dni z przeszlosci', async () => {
  const today = new Date()
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)

  renderPage()

  await waitFor(() => expect(ordersV2Api.getOrderDateAvailability).toHaveBeenCalledTimes(1))
  await goToDateStep()

  const yesterdayCell = screen.queryByTestId(`orders-v2-create-calendar-day-${toIso(yesterday)}`)
  expect(yesterdayCell).not.toBeInTheDocument()
})

test('strzalka nastepnych miesiecy laduje dalszy zakres kalendarza', async () => {
  const today = new Date()
  const expectedFromNextWindow = toIso(new Date(today.getFullYear(), today.getMonth() + 1, 1))

  renderPage()

  await waitFor(() => expect(ordersV2Api.getOrderDateAvailability).toHaveBeenCalledTimes(1))
  await goToDateStep()
  expect(screen.getByTestId('orders-v2-create-calendar-prev-months')).toBeDisabled()

  fireEvent.click(screen.getByTestId('orders-v2-create-calendar-next-months'))

  await waitFor(() => expect(ordersV2Api.getOrderDateAvailability).toHaveBeenCalledTimes(2))
  const secondRequest = vi.mocked(ordersV2Api.getOrderDateAvailability).mock.calls[1][0]
  expect(secondRequest.from).toBe(expectedFromNextWindow)
})

test('na kroku terminu kalendarz jest stale widoczny bez osobnego triggera', async () => {
  renderPage()

  await goToDateStep()

  expect(screen.getByTestId('orders-v2-create-calendar')).toBeInTheDocument()
  expect(screen.queryByTestId('orders-v2-create-execution-date-trigger')).not.toBeInTheDocument()
})

test('baner wyjatku pozostaje widoczny po zmianie zakresu miesiecy kalendarza', async () => {
  const today = new Date()
  const lessThanSevenDaysDate = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  vi.mocked(ordersV2Api.getOrderDateAvailability).mockResolvedValueOnce({
    currentDate: toIso(today),
    suggestedDate: '2026-03-03',
    disabledDates: [toIso(lessThanSevenDaysDate)],
    reasons: [{ date: toIso(lessThanSevenDaysDate), codes: ['leadTime'] }],
  })

  renderPage()

  await waitFor(() => expect(ordersV2Api.getOrderDateAvailability).toHaveBeenCalledTimes(1))
  await goToDateStep()

  fireEvent.click(screen.getByTestId(`orders-v2-create-calendar-day-${toIso(lessThanSevenDaysDate)}`))
  expect(screen.getByTestId('orders-v2-create-exception-approval-banner')).toBeInTheDocument()

  fireEvent.click(screen.getByTestId('orders-v2-create-calendar-next-months'))

  await waitFor(() => expect(ordersV2Api.getOrderDateAvailability).toHaveBeenCalledTimes(2))
  expect(screen.getByTestId('orders-v2-create-exception-approval-banner')).toBeInTheDocument()
})

test('synchronizuje poczatek kalendarza z currentDate zwroconym przez backend', async () => {
  vi.mocked(ordersV2Api.getOrderDateAvailability).mockResolvedValue({
    currentDate: '2026-02-01',
    suggestedDate: '2026-02-08',
    disabledDates: [
      '2026-02-01',
      '2026-02-02',
      '2026-02-03',
      '2026-02-04',
      '2026-02-05',
      '2026-02-06',
      '2026-02-07',
    ],
    reasons: [{ date: '2026-02-07', codes: ['leadTime'] }],
  })

  renderPage()

  await waitFor(() => expect(ordersV2Api.getOrderDateAvailability).toHaveBeenCalledTimes(2))
  const secondRequest = vi.mocked(ordersV2Api.getOrderDateAvailability).mock.calls[1][0]
  expect(secondRequest.from).toBe('2026-02-01')

  await goToDateStep()
  expect(screen.getByTestId('orders-v2-create-calendar-day-2026-02-01')).toBeInTheDocument()
  expect(screen.getByTestId('orders-v2-create-calendar-day-2026-02-07')).toBeInTheDocument()
})
