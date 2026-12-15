import { useEffect, useRef, useCallback } from 'react'

const FOCUSABLE_SELECTORS = [
  'a[href]',
  'area[href]',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'button:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  '[contenteditable="true"]',
].join(', ')

interface UseFocusTrapOptions {
  /** Whether the focus trap is active */
  enabled?: boolean
  /** Element to focus when trap activates. Defaults to first focusable element. */
  initialFocus?: React.RefObject<HTMLElement>
  /** Element to return focus to when trap deactivates. Defaults to previously focused element. */
  returnFocus?: React.RefObject<HTMLElement>
  /** Whether to close on Escape key press */
  closeOnEscape?: boolean
  /** Callback when Escape is pressed */
  onEscape?: () => void
}

/**
 * Hook that traps focus within a container element.
 * Useful for modals, dialogs, and other overlay components.
 * 
 * Note: Radix UI Dialog/Sheet components already have built-in focus trapping.
 * Use this hook only for custom overlay implementations.
 */
export function useFocusTrap<T extends HTMLElement>({
  enabled = true,
  initialFocus,
  returnFocus,
  closeOnEscape = true,
  onEscape,
}: UseFocusTrapOptions = {}) {
  const containerRef = useRef<T>(null)
  const previouslyFocusedRef = useRef<HTMLElement | null>(null)

  const getFocusableElements = useCallback((): HTMLElement[] => {
    if (!containerRef.current) return []
    const elements = containerRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTORS)
    return Array.from(elements).filter(
      (el) => el.offsetWidth > 0 && el.offsetHeight > 0 && !el.hasAttribute('disabled')
    )
  }, [])

  const focusFirst = useCallback(() => {
    if (initialFocus?.current) {
      initialFocus.current.focus()
      return
    }
    const focusable = getFocusableElements()
    if (focusable.length > 0) {
      focusable[0].focus()
    }
  }, [getFocusableElements, initialFocus])

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (!enabled || !containerRef.current) return

      // Handle Escape
      if (event.key === 'Escape' && closeOnEscape) {
        event.preventDefault()
        event.stopPropagation()
        onEscape?.()
        return
      }

      // Handle Tab
      if (event.key === 'Tab') {
        const focusable = getFocusableElements()
        if (focusable.length === 0) {
          event.preventDefault()
          return
        }

        const firstElement = focusable[0]
        const lastElement = focusable[focusable.length - 1]
        const activeElement = document.activeElement as HTMLElement

        if (event.shiftKey) {
          // Shift + Tab: Move backwards
          if (activeElement === firstElement || !containerRef.current.contains(activeElement)) {
            event.preventDefault()
            lastElement.focus()
          }
        } else {
          // Tab: Move forwards
          if (activeElement === lastElement || !containerRef.current.contains(activeElement)) {
            event.preventDefault()
            firstElement.focus()
          }
        }
      }
    },
    [enabled, closeOnEscape, getFocusableElements, onEscape]
  )

  // Save previously focused element and set up trap
  useEffect(() => {
    if (!enabled) return

    previouslyFocusedRef.current = document.activeElement as HTMLElement
    const explicitReturnFocus = returnFocus?.current ?? null

    // Focus initial element
    const timeoutId = setTimeout(() => {
      focusFirst()
    }, 0)

    // Add keydown listener
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      clearTimeout(timeoutId)
      document.removeEventListener('keydown', handleKeyDown)

      // Return focus
      const elementToFocus = explicitReturnFocus ?? previouslyFocusedRef.current
      if (elementToFocus && typeof elementToFocus.focus === 'function') {
        elementToFocus.focus()
      }
    }
  }, [enabled, focusFirst, handleKeyDown, returnFocus])

  return {
    containerRef,
    focusFirst,
    getFocusableElements,
  }
}

/**
 * Hook to restore focus to a specific element when a component unmounts.
 */
export function useRestoreFocus(enabled = true) {
  const previouslyFocusedRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!enabled) return
    previouslyFocusedRef.current = document.activeElement as HTMLElement

    return () => {
      if (previouslyFocusedRef.current && typeof previouslyFocusedRef.current.focus === 'function') {
        previouslyFocusedRef.current.focus()
      }
    }
  }, [enabled])

  return previouslyFocusedRef
}
