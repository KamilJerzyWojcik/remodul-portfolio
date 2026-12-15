import { render, screen } from '@testing-library/react'
import { Select } from './Select'

test('renders the shared select through the touch-safe form control contract', () => {
  render(
    <Select id="city" label="City" testId="shared-select" defaultValue="krk">
      <option value="krk">Krakow</option>
      <option value="waw">Warsaw</option>
    </Select>,
  )

  const select = screen.getByTestId('shared-select')
  expect(select).toBeInTheDocument()
  expect(select.className).toContain('ui-form-control')
  expect(select.className).toContain('ui-field-focus')
  expect(select.className).not.toContain('text-sm')
})
