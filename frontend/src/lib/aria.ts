/**
 * ARIA utilities and helpers for accessibility.
 * 
 * Usage guidelines:
 * - Always provide accessible names for interactive elements
 * - Use aria-live regions for dynamic content updates
 * - Ensure proper focus management in modals/overlays
 * - Provide skip links for keyboard navigation
 */

/**
 * Generate a unique ID for ARIA relationships.
 */
let idCounter = 0
export function generateAriaId(prefix = 'aria'): string {
  idCounter += 1
  return `${prefix}-${idCounter}`
}

/**
 * Reset ID counter (useful for testing).
 */
export function resetAriaIdCounter(): void {
  idCounter = 0
}

/**
 * Props for aria-describedby relationships.
 */
export interface AriaDescribedByProps {
  id: string
  'aria-describedby': string
}

/**
 * Props for aria-labelledby relationships.
 */
export interface AriaLabelledByProps {
  id: string
  'aria-labelledby': string
}

/**
 * Create related IDs for label/description relationships.
 */
export function createAriaRelation(
  prefix: string
): { elementId: string; labelId: string; descriptionId: string } {
  const base = generateAriaId(prefix)
  return {
    elementId: base,
    labelId: `${base}-label`,
    descriptionId: `${base}-desc`,
  }
}

/**
 * ARIA live region announcement types.
 */
export type AriaLive = 'off' | 'polite' | 'assertive'

/**
 * Announce a message to screen readers.
 * Creates a temporary live region that is removed after announcement.
 */
export function announceToScreenReader(
  message: string,
  priority: AriaLive = 'polite'
): void {
  const announcement = document.createElement('div')
  announcement.setAttribute('role', 'status')
  announcement.setAttribute('aria-live', priority)
  announcement.setAttribute('aria-atomic', 'true')
  announcement.className = 'sr-only'
  announcement.textContent = message

  document.body.appendChild(announcement)

  // Remove after a delay to ensure announcement is read
  setTimeout(() => {
    document.body.removeChild(announcement)
  }, 1000)
}

/**
 * Common ARIA role values.
 */
export const ARIA_ROLES = {
  // Landmark roles
  BANNER: 'banner',
  MAIN: 'main',
  NAVIGATION: 'navigation',
  COMPLEMENTARY: 'complementary',
  CONTENTINFO: 'contentinfo',
  SEARCH: 'search',
  REGION: 'region',

  // Widget roles
  BUTTON: 'button',
  CHECKBOX: 'checkbox',
  DIALOG: 'dialog',
  ALERTDIALOG: 'alertdialog',
  LISTBOX: 'listbox',
  OPTION: 'option',
  MENU: 'menu',
  MENUITEM: 'menuitem',
  PROGRESSBAR: 'progressbar',
  SLIDER: 'slider',
  SPINBUTTON: 'spinbutton',
  TAB: 'tab',
  TABPANEL: 'tabpanel',
  TABLIST: 'tablist',
  TREE: 'tree',
  TREEITEM: 'treeitem',

  // Document structure roles
  ARTICLE: 'article',
  HEADING: 'heading',
  LIST: 'list',
  LISTITEM: 'listitem',
  ROW: 'row',
  ROWGROUP: 'rowgroup',
  TABLE: 'table',
  CELL: 'cell',
  COLUMNHEADER: 'columnheader',
  ROWHEADER: 'rowheader',

  // Live region roles
  ALERT: 'alert',
  LOG: 'log',
  MARQUEE: 'marquee',
  STATUS: 'status',
  TIMER: 'timer',
} as const

/**
 * Props for loading states with ARIA.
 */
export function getLoadingAriaProps(isLoading: boolean, loadingText = 'Loading') {
  return {
    'aria-busy': isLoading,
    'aria-live': 'polite' as AriaLive,
    ...(isLoading && { 'aria-label': loadingText }),
  }
}

/**
 * Props for expandable/collapsible sections.
 */
export function getExpandableAriaProps(isExpanded: boolean, controlsId: string) {
  return {
    'aria-expanded': isExpanded,
    'aria-controls': controlsId,
  }
}

/**
 * Props for selected/current items in a list.
 */
export function getSelectionAriaProps(isSelected: boolean, isCurrent = false) {
  return {
    'aria-selected': isSelected,
    ...(isCurrent && { 'aria-current': 'true' as const }),
  }
}

/**
 * Props for disabled elements.
 */
export function getDisabledAriaProps(isDisabled: boolean) {
  return {
    'aria-disabled': isDisabled,
    ...(isDisabled && { tabIndex: -1 }),
  }
}

/**
 * Props for required form fields.
 */
export function getRequiredAriaProps(isRequired: boolean) {
  return {
    'aria-required': isRequired,
  }
}

/**
 * Props for invalid form fields.
 */
export function getInvalidAriaProps(isInvalid: boolean, errorId?: string) {
  return {
    'aria-invalid': isInvalid,
    ...(isInvalid && errorId && { 'aria-describedby': errorId }),
  }
}

/**
 * Screen reader only CSS class.
 * Content is visually hidden but accessible to screen readers.
 */
export const SR_ONLY_CLASS = 'sr-only'

/**
 * Check if an element should be focusable.
 */
export function isFocusable(element: HTMLElement): boolean {
  if (element.hasAttribute('disabled')) return false
  if (element.getAttribute('tabindex') === '-1') return false
  
  const focusableTags = ['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA']
  if (focusableTags.includes(element.tagName)) return true
  
  const tabIndex = element.getAttribute('tabindex')
  if (tabIndex !== null && parseInt(tabIndex, 10) >= 0) return true
  
  return element.isContentEditable
}
