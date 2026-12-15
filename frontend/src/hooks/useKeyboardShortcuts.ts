import { useEffect, useCallback } from 'react'

type ModifierKey = 'ctrl' | 'alt' | 'shift' | 'meta'

interface ShortcutConfig {
  /** The key to listen for (e.g., 'k', 'Enter', 'Escape') */
  key: string
  /** Modifier keys required */
  modifiers?: ModifierKey[]
  /** Callback when shortcut is triggered */
  handler: (event: KeyboardEvent) => void
  /** Whether the shortcut is enabled */
  enabled?: boolean
  /** Prevent default browser behavior */
  preventDefault?: boolean
  /** Stop event propagation */
  stopPropagation?: boolean
  /** Description for accessibility/documentation */
  description?: string
}

interface UseKeyboardShortcutsOptions {
  /** Whether all shortcuts are enabled */
  enabled?: boolean
  /** Target element (defaults to document) */
  target?: EventTarget | null
  /** Event type to listen for */
  eventType?: 'keydown' | 'keyup'
}

/**
 * Hook for managing keyboard shortcuts.
 * 
 * @example
 * useKeyboardShortcuts([
 *   { key: 'k', modifiers: ['ctrl'], handler: () => openSearch() },
 *   { key: 'Escape', handler: () => closeModal() },
 * ])
 */
export function useKeyboardShortcuts(
  shortcuts: ShortcutConfig[],
  options: UseKeyboardShortcutsOptions = {}
) {
  const { enabled = true, target = null, eventType = 'keydown' } = options

  const handleKeyEvent = useCallback(
    (event: KeyboardEvent) => {
      if (!enabled) return

      // Don't trigger shortcuts when typing in input fields
      const targetElement = event.target instanceof HTMLElement ? event.target : null
      const tagName = targetElement?.tagName?.toLowerCase() ?? ''
      const isEditable = targetElement?.isContentEditable ?? false
      const isInput = tagName === 'input' || tagName === 'textarea' || tagName === 'select'
      
      for (const shortcut of shortcuts) {
        if (shortcut.enabled === false) continue

        // Check key match (case-insensitive for letters)
        const keyMatches = 
          event.key.toLowerCase() === shortcut.key.toLowerCase() ||
          event.code.toLowerCase() === shortcut.key.toLowerCase()

        if (!keyMatches) continue

        // Check modifiers
        const modifiers = shortcut.modifiers ?? []
        const ctrlRequired = modifiers.includes('ctrl')
        const altRequired = modifiers.includes('alt')
        const shiftRequired = modifiers.includes('shift')
        const metaRequired = modifiers.includes('meta')

        const ctrlPressed = event.ctrlKey || event.metaKey // Allow Cmd on Mac
        const modifiersMatch =
          ctrlRequired === ctrlPressed &&
          altRequired === event.altKey &&
          shiftRequired === event.shiftKey &&
          metaRequired === event.metaKey

        if (!modifiersMatch) continue

        // Skip if typing in input and no modifiers (allow Ctrl+K in inputs)
        if ((isInput || isEditable) && modifiers.length === 0 && shortcut.key !== 'Escape') {
          continue
        }

        // Execute handler
        if (shortcut.preventDefault !== false) {
          event.preventDefault()
        }
        if (shortcut.stopPropagation) {
          event.stopPropagation()
        }

        shortcut.handler(event)
        return
      }
    },
    [enabled, shortcuts]
  )

  useEffect(() => {
    if (!enabled) return

    const targetElement = target ?? document

    targetElement.addEventListener(eventType, handleKeyEvent as EventListener)

    return () => {
      targetElement.removeEventListener(eventType, handleKeyEvent as EventListener)
    }
  }, [enabled, target, eventType, handleKeyEvent])
}

/**
 * Hook for a single keyboard shortcut.
 * Simpler API when you only need one shortcut.
 */
export function useKeyboardShortcut(
  key: string,
  handler: (event: KeyboardEvent) => void,
  options: Omit<ShortcutConfig, 'key' | 'handler'> & UseKeyboardShortcutsOptions = {}
) {
  const { modifiers, enabled, preventDefault, stopPropagation, ...rest } = options

  useKeyboardShortcuts(
    [{ key, handler, modifiers, enabled, preventDefault, stopPropagation }],
    rest
  )
}

/**
 * Hook for Escape key handler.
 * Common pattern for closing modals/overlays.
 */
export function useEscapeKey(
  handler: () => void,
  enabled = true
) {
  useKeyboardShortcut('Escape', handler, { enabled })
}

/**
 * Hook for Enter key handler.
 * Common pattern for form submission.
 */
export function useEnterKey(
  handler: () => void,
  options: { enabled?: boolean; modifiers?: ModifierKey[] } = {}
) {
  const { enabled = true, modifiers } = options
  useKeyboardShortcut('Enter', handler, { enabled, modifiers })
}

/**
 * Common keyboard shortcuts for the application.
 * Use this as a reference for consistent shortcut patterns.
 */
export const COMMON_SHORTCUTS = {
  // Navigation
  SEARCH: { key: 'k', modifiers: ['ctrl'] as ModifierKey[], description: 'Open search' },
  HOME: { key: 'h', modifiers: ['ctrl', 'shift'] as ModifierKey[], description: 'Go to home' },
  
  // Actions
  SAVE: { key: 's', modifiers: ['ctrl'] as ModifierKey[], description: 'Save' },
  NEW: { key: 'n', modifiers: ['ctrl'] as ModifierKey[], description: 'Create new' },
  DELETE: { key: 'Delete', description: 'Delete selected' },
  
  // Modals
  CLOSE: { key: 'Escape', description: 'Close modal/overlay' },
  CONFIRM: { key: 'Enter', modifiers: ['ctrl'] as ModifierKey[], description: 'Confirm action' },
  
  // Navigation within lists
  NEXT: { key: 'ArrowDown', description: 'Next item' },
  PREVIOUS: { key: 'ArrowUp', description: 'Previous item' },
  FIRST: { key: 'Home', description: 'First item' },
  LAST: { key: 'End', description: 'Last item' },
} as const
