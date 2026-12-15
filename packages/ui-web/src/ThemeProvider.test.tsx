import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ThemeProvider, useTheme } from '@remodul/ui-web'

function ThemeProbe() {
  const { theme, setTheme } = useTheme()

  return (
    <button
      type="button"
      data-testid="theme-probe"
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
    >
      {theme}
    </button>
  )
}

test('uses default theme when no loader is provided', () => {
  render(
    <ThemeProvider defaultTheme="dark">
      <ThemeProbe />
    </ThemeProvider>,
  )

  expect(screen.getByTestId('theme-probe')).toHaveTextContent('dark')
  expect(document.documentElement.classList.contains('dark')).toBe(true)
})

test('loads persisted theme and saves updates via adapters', async () => {
  const saveTheme = vi.fn()

  render(
    <ThemeProvider
      defaultTheme="light"
      loadTheme={() => 'dark'}
      saveTheme={saveTheme}
    >
      <ThemeProbe />
    </ThemeProvider>,
  )

  await waitFor(() => {
    expect(screen.getByTestId('theme-probe')).toHaveTextContent('dark')
  })

  fireEvent.click(screen.getByTestId('theme-probe'))

  expect(saveTheme).toHaveBeenCalledWith('light')
  expect(document.documentElement.classList.contains('dark')).toBe(false)
})
