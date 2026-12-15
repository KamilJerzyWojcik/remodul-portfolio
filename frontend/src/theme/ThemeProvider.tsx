import type React from 'react'
import {
  DEFAULT_THEME,
  ThemeProvider as SharedThemeProvider,
  useTheme,
} from '@remodul/ui-web'
import type { Theme } from '@remodul/ui-web'
import { readStorage, writeStorage } from '../shared/services/localStorageService'

function loadTheme(): Theme | undefined {
  const rawTheme = readStorage('theme')
  return rawTheme === 'dark' || rawTheme === 'light' ? rawTheme : undefined
}

function saveTheme(theme: Theme) {
  writeStorage('theme', theme)
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <SharedThemeProvider
      defaultTheme={DEFAULT_THEME}
      loadTheme={loadTheme}
      saveTheme={saveTheme}
    >
      {children}
    </SharedThemeProvider>
  )
}

export { DEFAULT_THEME, useTheme }
export type { Theme }
