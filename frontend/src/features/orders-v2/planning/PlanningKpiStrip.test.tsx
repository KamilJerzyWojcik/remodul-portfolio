import { render, screen } from '@testing-library/react'
import { PlanningKpiStrip } from './PlanningKpiStrip'

describe('PlanningKpiStrip', () => {
  test('renders all KPI cards with preserved test ids and values', () => {
    render(
      <PlanningKpiStrip
        counts={{
          today: 3,
          missingDetails: 2,
          missingEstimate: 4,
          readyToStartExecution: 5,
          invoiced: 1,
        }}
        t={(key) => key}
      />,
    )

    expect(screen.getByTestId('orders-v2-planning-kpi-today')).toHaveTextContent('ordersV2.planning.kpi.today')
    expect(screen.getByTestId('orders-v2-planning-kpi-today')).toHaveTextContent('3')
    expect(screen.getByTestId('orders-v2-planning-kpi-missing-details')).toHaveTextContent(
      'ordersV2.planning.kpi.missingDetails',
    )
    expect(screen.getByTestId('orders-v2-planning-kpi-missing-estimate')).toHaveTextContent(
      'ordersV2.planning.kpi.missingEstimate',
    )
    expect(screen.getByTestId('orders-v2-planning-kpi-ready-to-start-execution')).toHaveTextContent(
      'ordersV2.planning.kpi.readyToStartExecution',
    )
    expect(screen.getByTestId('orders-v2-planning-kpi-invoiced')).toHaveTextContent('ordersV2.planning.kpi.invoiced')
    expect(screen.getByTestId('orders-v2-planning-kpi-invoiced')).toHaveTextContent('1')
  })
})
