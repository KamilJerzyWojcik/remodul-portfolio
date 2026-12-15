import type React from 'react'
import {
  DEFAULT_THEME,
  ThemeProvider as SharedThemeProvider,
  useTheme,
  type Theme,
} from '@remodul/ui-web'
import { PWA_STORAGE_KEYS, writePwaStateValue } from '../shared/pwaStorage'
import { useOptionalPwaBootstrap } from '../providers/PwaBootstrapProvider'

export function ThemeProvider({
  children,
  initialTheme,
}: {
  children: React.ReactNode
  initialTheme?: Theme
}) {
  const bootstrap = useOptionalPwaBootstrap()
  const bootstrappedTheme = bootstrap?.snapshot.theme

  return (
    <SharedThemeProvider
      defaultTheme={DEFAULT_THEME}
      loadTheme={() => initialTheme ?? bootstrappedTheme}
      saveTheme={(theme) => {
        void writePwaStateValue(PWA_STORAGE_KEYS.theme, theme)
      }}
    >
      {children}
    </SharedThemeProvider>
  )
}

export { DEFAULT_THEME, useTheme }
export type { Theme }
