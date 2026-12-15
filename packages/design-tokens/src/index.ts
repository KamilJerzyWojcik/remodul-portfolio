import { cssVariableManifest } from './cssVariableManifest.js'
import { designTokens } from './designTokens.js'

export { cssVariableManifest, designTokens }
export type { ColorMode, DesignTokens } from './designTokens.js'

export const breakpoints = designTokens.breakpoints

export function getColor<K extends keyof typeof designTokens.color>(
  key: K,
  mode: 'light' | 'dark' = 'light',
): string {
  const color = designTokens.color[key]
  if (typeof color === 'object' && 'light' in color && 'dark' in color) {
    return color[mode]
  }

  return color as unknown as string
}
