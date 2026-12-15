import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { DestinationToggle, type DestinationToggleValue } from '@remodul/ui-web'

function Harness({ initial = 'warehouse' as DestinationToggleValue }) {
  const [value, setValue] = useState<DestinationToggleValue>(initial)
  return (
    <>
      <DestinationToggle value={value} onChange={setValue} testId="dt" />
      <span data-testid="dt-value">{value}</span>
    </>
  )
}

test('renders as role=switch with aria-checked reflecting warehouse state', () => {
  render(<Harness initial="warehouse" />)
  const toggle = screen.getByTestId('dt')
  expect(toggle).toHaveAttribute('role', 'switch')
  expect(toggle).toHaveAttribute('aria-checked', 'true')
  expect(toggle).toHaveTextContent('Do magazynu')
})

test('renders aria-checked=false and disposal label when value is disposal', () => {
  render(<Harness initial="disposal" />)
  const toggle = screen.getByTestId('dt')
  expect(toggle).toHaveAttribute('aria-checked', 'false')
  expect(toggle).toHaveTextContent('Utylizacja')
})

test('click toggles between warehouse and disposal', () => {
  render(<Harness initial="warehouse" />)
  const toggle = screen.getByTestId('dt')
  fireEvent.click(toggle)
  expect(screen.getByTestId('dt-value')).toHaveTextContent('disposal')
  fireEvent.click(toggle)
  expect(screen.getByTestId('dt-value')).toHaveTextContent('warehouse')
})

test('arrow keys snap to explicit values', () => {
  render(<Harness initial="warehouse" />)
  const toggle = screen.getByTestId('dt')
  fireEvent.keyDown(toggle, { key: 'ArrowRight' })
  expect(screen.getByTestId('dt-value')).toHaveTextContent('disposal')
  fireEvent.keyDown(toggle, { key: 'ArrowLeft' })
  expect(screen.getByTestId('dt-value')).toHaveTextContent('warehouse')
})

test('disabled state blocks click', () => {
  function DisabledHarness() {
    const [value, setValue] = useState<DestinationToggleValue>('warehouse')
    return <DestinationToggle value={value} onChange={setValue} disabled testId="dt-disabled" />
  }
  render(<DisabledHarness />)
  const toggle = screen.getByTestId('dt-disabled')
  expect(toggle).toBeDisabled()
})
