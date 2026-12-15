import { createContext, useContext, useState, useCallback, type ReactNode } from 'react'

/**
 * PDF Mode Context
 * 
 * Provides a way to toggle PDF export mode throughout the application.
 * When PDF mode is active, components should:
 * - Remove animations and transitions
 * - Use solid colors instead of gradients
 * - Remove backdrop-filter effects
 * - Use PDF-safe fonts and colors
 * - Apply page break controls
 */

interface PdfModeContextValue {
  /** Whether PDF export mode is currently active */
  isPdfMode: boolean
  /** Enable PDF mode */
  enterPdfMode: () => void
  /** Disable PDF mode */
  exitPdfMode: () => void
  /** Toggle PDF mode */
  togglePdfMode: () => void
  /** Wrapper function to run code in PDF mode and then restore normal mode */
  withPdfMode: <T>(fn: () => Promise<T>) => Promise<T>
}

const PdfModeContext = createContext<PdfModeContextValue | null>(null)

export function PdfModeProvider({ children }: { children: ReactNode }) {
  const [isPdfMode, setIsPdfMode] = useState(false)

  const enterPdfMode = useCallback(() => {
    setIsPdfMode(true)
    document.documentElement.classList.add('pdf-mode-active')
  }, [])

  const exitPdfMode = useCallback(() => {
    setIsPdfMode(false)
    document.documentElement.classList.remove('pdf-mode-active')
  }, [])

  const togglePdfMode = useCallback(() => {
    setIsPdfMode((prev) => {
      const next = !prev
      if (next) {
        document.documentElement.classList.add('pdf-mode-active')
      } else {
        document.documentElement.classList.remove('pdf-mode-active')
      }
      return next
    })
  }, [])

  const withPdfMode = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    enterPdfMode()
    // Small delay to allow React to re-render with PDF mode
    await new Promise((resolve) => setTimeout(resolve, 100))
    try {
      return await fn()
    } finally {
      exitPdfMode()
    }
  }, [enterPdfMode, exitPdfMode])

  return (
    <PdfModeContext.Provider
      value={{
        isPdfMode,
        enterPdfMode,
        exitPdfMode,
        togglePdfMode,
        withPdfMode,
      }}
    >
      {children}
    </PdfModeContext.Provider>
  )
}

/**
 * Hook to access PDF mode state and controls
 */
export function usePdfMode(): PdfModeContextValue {
  const context = useContext(PdfModeContext)
  if (!context) {
    // Return a default non-PDF mode context for components outside the provider
    return {
      isPdfMode: false,
      enterPdfMode: () => {},
      exitPdfMode: () => {},
      togglePdfMode: () => {},
      withPdfMode: async (fn) => fn(),
    }
  }
  return context
}

/**
 * Hook that returns true if we're in PDF mode
 * Simpler version for components that just need to check the mode
 */
export function useIsPdfMode(): boolean {
  const context = useContext(PdfModeContext)
  return context?.isPdfMode ?? false
}

/**
 * Utility function to conditionally apply PDF-safe classes
 */
export function pdfClass(normalClass: string, pdfClass: string, isPdfMode: boolean): string {
  return isPdfMode ? pdfClass : normalClass
}

/**
 * Utility to get PDF-safe variant of a component variant
 */
export function getPdfSafeVariant<T extends string>(
  variant: T,
  isPdfMode: boolean,
  pdfVariantMap?: Partial<Record<T, T>>
): T {
  if (!isPdfMode) return variant
  return pdfVariantMap?.[variant] ?? variant
}
