import { render, screen } from '@testing-library/react'
import { TextareaAutoGrow } from './TextareaAutoGrow'

test('renders the shared textarea through the touch-safe form control contract', () => {
  render(<TextareaAutoGrow id="notes" label="Notes" testId="shared-textarea" />)

  const textarea = screen.getByTestId('shared-textarea')
  expect(textarea).toBeInTheDocument()
  expect(textarea.className).toContain('ui-form-control')
  expect(textarea.className).toContain('ui-field-focus')
  expect(textarea.className).toContain('resize-none')
  expect(textarea.className).not.toContain('text-sm')
})
