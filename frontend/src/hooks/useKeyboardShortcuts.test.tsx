import { renderHook } from '@testing-library/react'
import { fireEvent } from '@testing-library/react'
import { useKeyboardShortcuts } from './useKeyboardShortcuts'

describe('useKeyboardShortcuts', () => {
  test('używa aktualnego handlera po rerenderze', () => {
    const firstHandler = vi.fn()
    const secondHandler = vi.fn()

    const { rerender } = renderHook(
      ({ handler }) =>
        useKeyboardShortcuts([{ key: 'k', modifiers: ['ctrl'], handler }]),
      {
        initialProps: { handler: firstHandler },
      },
    )

    rerender({ handler: secondHandler })

    fireEvent.keyDown(document, { key: 'k', code: 'KeyK', ctrlKey: true })

    expect(firstHandler).not.toHaveBeenCalled()
    expect(secondHandler).toHaveBeenCalledTimes(1)
  })

  test('nie wywołuje handlera podczas zwykłego wpisywania w input', () => {
    const handler = vi.fn()
    const input = document.createElement('input')
    document.body.appendChild(input)

    renderHook(() => useKeyboardShortcuts([{ key: 'Enter', handler }]))

    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' })

    expect(handler).not.toHaveBeenCalled()

    input.remove()
  })
})
