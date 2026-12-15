import { useSyncExternalStore } from 'react'
import { designTokens } from '../shared/design-tokens'

function getMatchMediaSnapshot(query: string): boolean {
  if (typeof window === 'undefined') return false
  if (typeof window.matchMedia !== 'function') return false

  return window.matchMedia(query).matches
}

function subscribeToMediaQuery(query: string, onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined
  if (typeof window.matchMedia !== 'function') return () => undefined

  const mediaQuery = window.matchMedia(query)

  if (mediaQuery.addEventListener) {
    mediaQuery.addEventListener('change', onChange)
    return () => mediaQuery.removeEventListener('change', onChange)
  }

  mediaQuery.addListener(onChange)
  return () => mediaQuery.removeListener(onChange)
}

/**
 * Hook to detect if a media query matches.
 * 
 * @example
 * const isMobile = useMediaQuery('(max-width: 768px)')
 * const prefersDark = useMediaQuery('(prefers-color-scheme: dark)')
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => subscribeToMediaQuery(query, onChange),
    () => getMatchMediaSnapshot(query),
    () => false,
  )
}

// Convenience hooks for common breakpoints
export function useIsMobile(): boolean {
  return useMediaQuery(`(max-width: ${designTokens.breakpoints.md - 1}px)`)
}

export function useIsTablet(): boolean {
  return useMediaQuery(
    `(min-width: ${designTokens.breakpoints.md}px) and (max-width: ${designTokens.breakpoints.lg - 1}px)`
  )
}

export function useIsDesktop(): boolean {
  return useMediaQuery(`(min-width: ${designTokens.breakpoints.lg}px)`)
}

export function useIsLargeDesktop(): boolean {
  return useMediaQuery(`(min-width: ${designTokens.breakpoints.xl}px)`)
}

// Breakpoint object for more flexible queries
export function useBreakpoints() {
  const isMobile = useIsMobile()
  const isTablet = useIsTablet()
  const isDesktop = useIsDesktop()
  const isLargeDesktop = useIsLargeDesktop()

  return {
    isMobile,
    isTablet,
    isDesktop,
    isLargeDesktop,
    // Computed helpers
    isTabletOrSmaller: isMobile || isTablet,
    isDesktopOrLarger: isDesktop || isLargeDesktop,
  }
}

// Dark mode detection
export function usePrefersDarkMode(): boolean {
  return useMediaQuery('(prefers-color-scheme: dark)')
}

// Reduced motion detection (for accessibility)
export function usePrefersReducedMotion(): boolean {
  return useMediaQuery('(prefers-reduced-motion: reduce)')
}
