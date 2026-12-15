import { render, screen } from '@testing-library/react'
import { DetailsPageHeader } from './DetailsPageHeader'

describe('DetailsPageHeader', () => {
  beforeEach(() => {
    if (!window.matchMedia) {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: vi.fn().mockImplementation((query: string) => ({
          matches: false,
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        })),
      })
    }
  })

  test('renders non-coordinator status, stepper and base info rows', () => {
    render(
      <DetailsPageHeader
        status="MissingEstimate"
        statusLabel="Brak wyceny"
        nextActionLabel="Uzupelnij wycene"
        currentStage="ZbieranieInformacji"
        stepperLabels={{
          Inicjalizacja: 'Init',
          ZbieranieInformacji: 'Collect',
          WRealizacji: 'Execute',
          WystawianieFaktury: 'Invoice',
        }}
        baseInfoRows={[
          { label: 'Numer', value: 'ZL-1', testId: 'orders-v2-details-order-number' },
          { label: 'Etap', value: 'Collect', testId: 'orders-v2-details-form-stage' },
          { label: 'Status', value: <span>Brak wyceny</span>, testId: 'orders-v2-details-business-status' },
        ]}
      />,
    )

    expect(screen.queryByTestId('orders-v2-coordinator-command-center')).not.toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-details-business-status')).toHaveTextContent('Brak wyceny')
    expect(screen.getByTestId('orders-v2-details-order-number')).toHaveTextContent('ZL-1')
    expect(screen.getByTestId('orders-v2-details-form-stage')).toHaveTextContent('Collect')
    expect(screen.getByTestId('orders-v2-stage-step-data-collection')).toHaveTextContent('Collect')
    expect(screen.getByTestId('orders-v2-stage-step-data-collection')).toHaveAttribute('data-state', 'current')
  })
})
