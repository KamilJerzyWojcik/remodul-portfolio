export type UiTone =
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'muted'
  | 'brand'
  | 'accent'

const toneClasses: Record<UiTone, string> = {
  success: 'tone-success',
  warning: 'tone-warning',
  danger: 'tone-danger',
  info: 'tone-info',
  muted: 'tone-muted',
  brand: 'tone-brand',
  accent: 'tone-accent',
}

export function getToneClassName(tone: UiTone): string {
  return toneClasses[tone]
}
