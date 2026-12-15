import { render, screen } from '@testing-library/react'
import { Input } from './Input'

test('renders input with stable test id and label', () => {
  render(<Input id="login" label="Login" testId="input-login" />)

  expect(screen.getByTestId('input-login')).toBeInTheDocument()
  expect(screen.getByText('Login')).toBeInTheDocument()
  expect(screen.getByTestId('input-login')).toHaveAttribute('aria-invalid', 'false')
})

test('binds hint and error to aria-describedby when id is provided', () => {
  render(
    <Input
      id="password"
      label="Password"
      testId="input-password"
      hint="Use 8+ chars"
      error="Password is required"
    />,
  )

  const input = screen.getByTestId('input-password')
  expect(input).toHaveAttribute('aria-invalid', 'true')
  expect(input).toHaveAttribute('aria-describedby', 'password-hint password-error')
  expect(input.className).toContain('ui-field-focus')
  expect(input.className).toContain('ui-field-error')
  expect(screen.getByText('Use 8+ chars')).toHaveAttribute('id', 'password-hint')
  expect(screen.getByText('Password is required')).toHaveAttribute('id', 'password-error')
})
