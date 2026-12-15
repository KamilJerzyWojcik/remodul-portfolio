import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { QuantityStepper } from '@remodul/ui-web'

function Harness({ initial = 1, min = 1, max = 50 }: { initial?: number; min?: number; max?: number }) {
  const [value, setValue] = useState(initial)
  return (
    <>
      <QuantityStepper
        value={value}
        min={min}
        max={max}
        onChange={setValue}
        inputTestId="qs-input"
        decrementTestId="qs-dec"
        incrementTestId="qs-inc"
      />
      <span data-testid="qs-value">{value}</span>
    </>
  )
}

test('increments and decrements via buttons', () => {
  render(<Harness initial={3} />)
  fireEvent.click(screen.getByTestId('qs-inc'))
  expect(screen.getByTestId('qs-input')).toHaveValue(4)
  fireEvent.click(screen.getByTestId('qs-dec'))
  expect(screen.getByTestId('qs-input')).toHaveValue(3)
})

test('disables decrement at min and increment at max', () => {
  render(<Harness initial={1} min={1} max={3} />)
  expect(screen.getByTestId('qs-dec')).toBeDisabled()
  expect(screen.getByTestId('qs-inc')).not.toBeDisabled()
  fireEvent.click(screen.getByTestId('qs-inc'))
  fireEvent.click(screen.getByTestId('qs-inc'))
  expect(screen.getByTestId('qs-input')).toHaveValue(3)
  expect(screen.getByTestId('qs-inc')).toBeDisabled()
})

test('allows temporary empty input and restores on blur', () => {
  render(<Harness initial={7} />)
  const input = screen.getByTestId('qs-input') as HTMLInputElement
  fireEvent.change(input, { target: { value: '' } })
  expect(input.value).toBe('')
  fireEvent.blur(input)
  expect(input).toHaveValue(7)
})

test('clamps over-max value to max on change', () => {
  render(<Harness initial={1} max={50} />)
  const input = screen.getByTestId('qs-input')
  fireEvent.change(input, { target: { value: '99' } })
  expect(input).toHaveValue(50)
})

test('has visible focus + spinner hidden via utility classes', () => {
  render(<Harness initial={1} />)
  const input = screen.getByTestId('qs-input')
  expect(input.className).toMatch(/ui-field-focus/)
  expect(input.className).toMatch(/ui-number-input/)
})
