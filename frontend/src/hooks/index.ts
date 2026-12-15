export { useToast, toast, toastSuccess, toastError, toastWarning, toastInfo } from './useToast'
export {
  useMediaQuery,
  useIsMobile,
  useIsTablet,
  useIsDesktop,
  useIsLargeDesktop,
  useBreakpoints,
  usePrefersDarkMode,
  usePrefersReducedMotion,
} from './useMediaQuery'

// Focus management (Phase 6)
export { useFocusTrap, useRestoreFocus } from './useFocusTrap'

// Keyboard shortcuts (Phase 6)
export {
  useKeyboardShortcuts,
  useKeyboardShortcut,
  useEscapeKey,
  useEnterKey,
  COMMON_SHORTCUTS,
} from './useKeyboardShortcuts'
