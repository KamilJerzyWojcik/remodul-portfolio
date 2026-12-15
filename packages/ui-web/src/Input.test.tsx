import { render, screen } from '@testing-library/react'
import { Input } from './Input'

test('renders the shared input through the touch-safe form control contract', () => {
  render(<Input id="login" label="Login" testId="shared-input" />)

  const input = screen.getByTestId('shared-input')
  expect(input).toBeInTheDocument()
  expect(input.className).toContain('ui-form-control')
  expect(input.className).toContain('ui-field-focus')
  expect(input.className).not.toContain('text-sm')
})

test('binds hint and error to aria-describedby when id is provided', () => {
  render(
    <Input
      id="password"
      label="Password"
      testId="shared-password-input"
      hint="Use 8+ chars"
      error="Password is required"
    />,
  )

  const input = screen.getByTestId('shared-password-input')
  expect(input).toHaveAttribute('aria-invalid', 'true')
  expect(input).toHaveAttribute('aria-describedby', 'password-hint password-error')
  expect(input.className).toContain('ui-form-control')
  expect(input.className).toContain('ui-field-error')
  expect(screen.getByText('Use 8+ chars')).toHaveAttribute('id', 'password-hint')
  expect(screen.getByText('Password is required')).toHaveAttribute('id', 'password-error')
})
