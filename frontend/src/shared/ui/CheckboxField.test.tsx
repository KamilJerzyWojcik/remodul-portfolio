import { fireEvent, render, screen } from '@testing-library/react'
import { CheckboxField } from './CheckboxField'

describe('CheckboxField', () => {
  test('renderuje label i hint oraz przekazuje zmiane checked', () => {
    const onChange = vi.fn()

    render(
      <CheckboxField
        testId="checkbox-field"
        label="Czy w tym zleceniu zbieramy gaz do CRO?"
        hint="Ta decyzja wplywa na przygotowanie realizacji i komunikacje z ekipa."
        checked={false}
        onChange={onChange}
      />,
    )

    expect(screen.getByText('Czy w tym zleceniu zbieramy gaz do CRO?')).toBeInTheDocument()
    expect(
      screen.getByText('Ta decyzja wplywa na przygotowanie realizacji i komunikacje z ekipa.'),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('checkbox-field'))

    expect(onChange).toHaveBeenCalledWith(true)
  })
})
