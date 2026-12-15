// Semantic colors for workDocumentation sections to differentiate them visually
// Each section has a unique hue to help coordinator quickly identify sections
// Light mode: Strong, vibrant colors with good contrast
// Dark mode: Subtle, refined colors that don't strain the eyes

export const sectionColors = {
  before: {
    // Emerald/Teal tones for "BEFORE" - represents initial state
    container: 'bg-teal-50 border-teal-300 shadow-sm dark:bg-teal-950 dark:border-teal-800',
    header: 'text-teal-900 dark:text-teal-100',
    badge: 'bg-teal-100 border-teal-400 text-teal-800 dark:bg-teal-900 dark:border-teal-700 dark:text-teal-200',
    accent: 'bg-gradient-to-r from-teal-500 to-emerald-500',
  },
  during: {
    // Blue tones for "DURING" - represents active work
    container: 'bg-sky-50 border-sky-300 shadow-sm dark:bg-sky-950 dark:border-sky-800',
    header: 'text-sky-900 dark:text-sky-100',
    badge: 'bg-sky-100 border-sky-400 text-sky-800 dark:bg-sky-900 dark:border-sky-700 dark:text-sky-200',
    accent: 'bg-gradient-to-r from-sky-500 to-blue-500',
  },
  after: {
    // Violet tones for "AFTER" - represents completion
    container: 'bg-violet-50 border-violet-300 shadow-sm dark:bg-violet-950 dark:border-violet-800',
    header: 'text-violet-900 dark:text-violet-100',
    badge: 'bg-violet-100 border-violet-400 text-violet-800 dark:bg-violet-900 dark:border-violet-700 dark:text-violet-200',
    accent: 'bg-gradient-to-r from-violet-500 to-purple-500',
  },
  cro: {
    // Amber/Orange tones for "CRO" - represents special handling (gas recovery)
    container: 'bg-amber-50 border-amber-300 shadow-sm dark:bg-amber-950 dark:border-amber-800',
    header: 'text-amber-900 dark:text-amber-100',
    badge: 'bg-amber-100 border-amber-400 text-amber-800 dark:bg-amber-900 dark:border-amber-700 dark:text-amber-200',
    accent: 'bg-gradient-to-r from-amber-500 to-orange-500',
  },
} as const

export type SectionId = keyof typeof sectionColors

// Status colors for badges within sections - refined for both modes
export const statusColors = {
  complete: 'bg-emerald-100 border-emerald-500 text-emerald-800 font-semibold dark:bg-emerald-900 dark:border-emerald-600 dark:text-emerald-200',
  partial: 'bg-amber-100 border-amber-500 text-amber-800 font-semibold dark:bg-amber-900 dark:border-amber-600 dark:text-amber-200',
  pending: 'bg-slate-100 border-slate-400 text-slate-700 dark:bg-slate-800 dark:border-slate-600 dark:text-slate-300',
  error: 'bg-red-100 border-red-500 text-red-800 font-semibold dark:bg-red-900 dark:border-red-600 dark:text-red-200',
}

export type StatusType = keyof typeof statusColors
