import { render, screen } from '@testing-library/react'
import { Select } from './Select'

test('renders options and stable test id', () => {
  render(
    <Select id="city" label="City" testId="select-city" defaultValue="krk">
      <option value="">-</option>
      <option value="krk">Krakow</option>
      <option value="waw">Warsaw</option>
    </Select>,
  )

  const select = screen.getByTestId('select-city')
  expect(select).toBeInTheDocument()
  expect(select).toHaveValue('krk')
  expect(select).toHaveAttribute('aria-invalid', 'false')
})

test('binds hint and error semantics for select with id', () => {
  render(
    <Select
      id="status"
      label="Status"
      testId="select-status"
      hint="Choose one"
      error="Status is required"
      defaultValue=""
    >
      <option value="">-</option>
      <option value="draft">Draft</option>
    </Select>,
  )

  const select = screen.getByTestId('select-status')
  expect(select).toHaveAttribute('aria-invalid', 'true')
  expect(select).toHaveAttribute('aria-describedby', 'status-hint status-error')
  expect(screen.getByText('Choose one')).toHaveAttribute('id', 'status-hint')
  expect(screen.getByText('Status is required')).toHaveAttribute('id', 'status-error')
})
