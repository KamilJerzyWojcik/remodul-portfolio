export {
  breakpoints,
  designTokens,
  getColor,
} from '@remodul/design-tokens'
export type {
  ColorMode,
  DesignTokens,
} from '@remodul/design-tokens'

export const orderStatusColors = {
  'missing-details': 'warning',
  'missing-estimate': 'warning',
  ready: 'info',
  'in-progress': 'brand',
  'awaiting-modernization-protocol': 'warning',
  complete: 'muted',
  invoiced: 'success',
} as const

export type OrderStatus = keyof typeof orderStatusColors

export const statusTailwindClasses = {
  success: {
    bg: 'bg-green-500/10 dark:bg-green-500/15',
    border: 'border-green-400/40 dark:border-green-500/35',
    text: 'text-green-700 dark:text-green-300',
    all: 'bg-green-500/10 border-green-400/40 text-green-700 dark:bg-green-500/15 dark:border-green-500/35 dark:text-green-300',
  },
  warning: {
    bg: 'bg-amber-500/10 dark:bg-amber-500/15',
    border: 'border-amber-400/40 dark:border-amber-500/35',
    text: 'text-amber-700 dark:text-amber-300',
    all: 'bg-amber-500/10 border-amber-400/40 text-amber-700 dark:bg-amber-500/15 dark:border-amber-500/35 dark:text-amber-300',
  },
  danger: {
    bg: 'bg-red-500/10 dark:bg-red-500/15',
    border: 'border-red-400/40 dark:border-red-500/35',
    text: 'text-red-700 dark:text-red-300',
    all: 'bg-red-500/10 border-red-400/40 text-red-700 dark:bg-red-500/15 dark:border-red-500/35 dark:text-red-300',
  },
  info: {
    bg: 'bg-blue-500/10 dark:bg-blue-500/15',
    border: 'border-blue-400/40 dark:border-blue-500/35',
    text: 'text-blue-700 dark:text-blue-300',
    all: 'bg-blue-500/10 border-blue-400/40 text-blue-700 dark:bg-blue-500/15 dark:border-blue-500/35 dark:text-blue-300',
  },
  muted: {
    bg: 'bg-slate-500/10 dark:bg-slate-500/15',
    border: 'border-slate-400/30 dark:border-slate-500/25',
    text: 'text-slate-600 dark:text-slate-300',
    all: 'bg-slate-500/10 border-slate-400/30 text-slate-600 dark:bg-slate-500/15 dark:border-slate-500/25 dark:text-slate-300',
  },
  brand: {
    bg: 'bg-primary/10 dark:bg-primary/15',
    border: 'border-primary/30 dark:border-primary/35',
    text: 'text-primary',
    all: 'bg-primary/10 border-primary/30 text-primary dark:bg-primary/15 dark:border-primary/35',
  },
  accent: {
    bg: 'bg-orange-500/10 dark:bg-orange-500/15',
    border: 'border-orange-400/40 dark:border-orange-500/35',
    text: 'text-orange-700 dark:text-orange-300',
    all: 'bg-orange-500/10 border-orange-400/40 text-orange-700 dark:bg-orange-500/15 dark:border-orange-500/35 dark:text-orange-300',
  },
} as const

export type StatusTone = keyof typeof statusTailwindClasses

export const mobileStatusColors = {
  success: {
    light: { bg: 'rgba(34, 197, 94, 0.12)', border: 'rgba(34, 197, 94, 0.3)', text: '#166534' },
    dark: { bg: 'rgba(34, 197, 94, 0.15)', border: 'rgba(34, 197, 94, 0.35)', text: '#86efac' },
  },
  warning: {
    light: { bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.35)', text: '#92400e' },
    dark: { bg: 'rgba(245, 158, 11, 0.15)', border: 'rgba(245, 158, 11, 0.4)', text: '#fcd34d' },
  },
  danger: {
    light: { bg: 'rgba(239, 68, 68, 0.1)', border: 'rgba(239, 68, 68, 0.3)', text: '#b91c1c' },
    dark: { bg: 'rgba(239, 68, 68, 0.15)', border: 'rgba(239, 68, 68, 0.35)', text: '#fca5a5' },
  },
  info: {
    light: { bg: 'rgba(59, 130, 246, 0.1)', border: 'rgba(59, 130, 246, 0.3)', text: '#1d4ed8' },
    dark: { bg: 'rgba(59, 130, 246, 0.15)', border: 'rgba(59, 130, 246, 0.4)', text: '#93c5fd' },
  },
  muted: {
    light: { bg: 'rgba(100, 116, 139, 0.1)', border: 'rgba(100, 116, 139, 0.25)', text: '#475569' },
    dark: { bg: 'rgba(100, 116, 139, 0.15)', border: 'rgba(100, 116, 139, 0.3)', text: '#cbd5e1' },
  },
} as const
