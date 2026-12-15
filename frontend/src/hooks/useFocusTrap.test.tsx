import { act, fireEvent, render, screen } from '@testing-library/react'
import { useRef, useState, type RefObject } from 'react'
import { useFocusTrap } from './useFocusTrap'

function FocusTrapHarness({
  returnFocusRef,
}: {
  returnFocusRef?: RefObject<HTMLElement>
}) {
  const { containerRef } = useFocusTrap<HTMLDivElement>({
    returnFocus: returnFocusRef,
  })

  return (
    <div ref={containerRef}>
      <button type="button">Pierwszy</button>
      <button type="button">Drugi</button>
    </div>
  )
}

function FocusTrapWithExplicitTarget() {
  const targetRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(true)

  return (
    <>
      <button ref={targetRef} type="button">
        Powrot
      </button>
      <button type="button" onClick={() => setOpen(false)}>
        Ukryj trap
      </button>
      {open ? <FocusTrapHarness returnFocusRef={targetRef as RefObject<HTMLElement>} /> : null}
    </>
  )
}

describe('useFocusTrap', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get: () => 120,
    })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get: () => 40,
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test('po unmount przywraca focus do poprzednio aktywnego elementu', () => {
    render(<button type="button">Start</button>)
    const startButton = screen.getByRole('button', { name: 'Start' })
    startButton.focus()

    const { unmount } = render(<FocusTrapHarness />)

    act(() => {
      vi.runAllTimers()
    })

    expect(screen.getByRole('button', { name: 'Pierwszy' })).toHaveFocus()

    unmount()

    expect(startButton).toHaveFocus()
  })

  test('po unmount zwraca focus do jawnie wskazanego targetu', () => {
    render(<FocusTrapWithExplicitTarget />)
    const returnButton = screen.getByRole('button', { name: 'Powrot' })

    act(() => {
      vi.runAllTimers()
    })

    expect(screen.getByRole('button', { name: 'Pierwszy' })).toHaveFocus()

    fireEvent.click(screen.getByRole('button', { name: 'Ukryj trap' }))

    expect(returnButton).toHaveFocus()
  })
})
