import React, { createContext, useContext, useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'

export const DEFAULT_THEME: Theme = 'light'

type ThemeApi = {
  theme: Theme
  setTheme: (theme: Theme) => void
}

type ThemeProviderProps = {
  children: React.ReactNode
  defaultTheme?: Theme
  loadTheme?: () => Theme | null | undefined
  saveTheme?: (theme: Theme) => void
}

const ThemeContext = createContext<ThemeApi | null>(null)

function resolveTheme(rawTheme: Theme | null | undefined, fallbackTheme: Theme): Theme {
  return rawTheme === 'dark' || rawTheme === 'light' ? rawTheme : fallbackTheme
}

function applyThemeToDom(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
}

export function ThemeProvider({
  children,
  defaultTheme = DEFAULT_THEME,
  loadTheme,
  saveTheme,
}: ThemeProviderProps) {
  const [theme, setThemeState] = useState<Theme>(() => resolveTheme(loadTheme?.(), defaultTheme))

  useEffect(() => {
    applyThemeToDom(theme)
  }, [theme])

  function setTheme(nextTheme: Theme) {
    setThemeState(nextTheme)
    saveTheme?.(nextTheme)
    applyThemeToDom(nextTheme)
  }

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeApi {
  const api = useContext(ThemeContext)
  if (!api) {
    throw new Error('useTheme must be used within <ThemeProvider>')
  }

  return api
}
