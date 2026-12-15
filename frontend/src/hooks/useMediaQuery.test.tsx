import { act, renderHook } from '@testing-library/react'
import { useMediaQuery } from './useMediaQuery'

type MatchMediaListener = (event: MediaQueryListEvent) => void

function installMatchMedia(initialMatch = false) {
  let matches = initialMatch
  const listeners = new Set<MatchMediaListener>()

  const matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener: (_event: 'change', listener: MatchMediaListener) => {
      listeners.add(listener)
    },
    removeEventListener: (_event: 'change', listener: MatchMediaListener) => {
      listeners.delete(listener)
    },
    addListener: (listener: MatchMediaListener) => {
      listeners.add(listener)
    },
    removeListener: (listener: MatchMediaListener) => {
      listeners.delete(listener)
    },
    dispatchEvent: () => true,
  }))

  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: matchMedia,
  })

  return {
    emit(next: boolean) {
      matches = next
      const event = { matches: next } as MediaQueryListEvent
      listeners.forEach((listener) => listener(event))
    },
  }
}

describe('useMediaQuery', () => {
  test('zwraca false gdy matchMedia nie jest dostępne', () => {
    const original = window.matchMedia
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: undefined,
    })

    const { result } = renderHook(() => useMediaQuery('(max-width: 768px)'))

    expect(result.current).toBe(false)

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: original,
    })
  })

  test('aktualizuje wartość po zmianie media query', () => {
    const media = installMatchMedia(false)
    const { result } = renderHook(() => useMediaQuery('(max-width: 768px)'))

    expect(result.current).toBe(false)

    act(() => {
      media.emit(true)
    })

    expect(result.current).toBe(true)
  })
})
