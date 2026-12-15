import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { WorkflowPhotoInput } from './WorkflowPhotoInput'

describe('WorkflowPhotoInput', () => {
  test('uses the shared system photo input configuration', () => {
    render(
      <WorkflowPhotoInput
        inputRef={{ current: null }}
        testId="photo-input"
        onFileSelected={() => {}}
      />,
    )

    const input = screen.getByTestId('photo-input')

    expect(input).toHaveAttribute('type', 'file')
    expect(input).toHaveAttribute('accept', 'image/*')
    expect(input).not.toHaveAttribute('capture')
    expect(input).toHaveClass('hidden')
  })

  test('passes the first selected file and resets the input value', () => {
    const onFileSelected = vi.fn()
    render(
      <WorkflowPhotoInput
        inputRef={{ current: null }}
        testId="photo-input"
        onFileSelected={onFileSelected}
      />,
    )
    const input = screen.getByTestId('photo-input') as HTMLInputElement
    const file = new File(['front'], 'front.jpg', { type: 'image/jpeg' })
    let inputValue = 'C:\\fakepath\\front.jpg'
    Object.defineProperty(input, 'value', {
      configurable: true,
      get: () => inputValue,
      set: (value) => {
        inputValue = value
      },
    })

    fireEvent.change(input, {
      target: {
        files: [file],
      },
    })

    expect(onFileSelected).toHaveBeenCalledWith(file)
    expect(inputValue).toBe('')
  })
})
