import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { I18nProvider } from '../../../i18n/I18nProvider'
import { ThemeProvider } from '../../../theme/ThemeProvider'
import { TaskWorkflowCard } from './TaskWorkflowCard'
import type { TaskWorkflowPresentation } from './workflowTypes'

function createPresentation(): TaskWorkflowPresentation {
  return {
    loading: false,
    statusLabel: 'W trakcie pracy',
    statusTone: 'ready',
    helperText: 'Zrób 3 zdjęcia startowe i wyślij je do akceptacji.',
    decisionNote: null,
    syncStatusLabel: null,
    syncStatusTone: null,
    ctaLabel: 'Zacznij',
    ctaDisabled: false,
    stepHref: '/tasks/order-1/workflow/start-work',
    ctaHref: '/tasks/order-1/workflow/start-work',
    waiting: false,
    progressLabel: '3/3 zdjęcia gotowe',
    retrySubmitLabel: null,
    activePhotos: [
      { mediaId: 'media-1', previewUrl: '/preview/1', alt: 'Miejsce pracy', contentType: 'image/jpeg' },
    ],
    steps: [
      { id: 'k1', label: 'Start prac', status: 'current' },
      { id: 'k2', label: 'Demontaż', status: 'locked' },
      { id: 'k3', label: 'Zakończenie', status: 'locked' },
    ],
  }
}

function renderCard(theme: 'light' | 'dark') {
  return render(
    <ThemeProvider initialTheme={theme}>
      <I18nProvider initialLanguage="pl">
        <MemoryRouter>
          <TaskWorkflowCard presentation={createPresentation()} />
        </MemoryRouter>
      </I18nProvider>
    </ThemeProvider>,
  )
}

describe('TaskWorkflowCard', () => {
  afterEach(() => {
    document.documentElement.classList.remove('dark')
  })

  test.each(['light', 'dark'] as const)('uses shared token classes in %s theme instead of hardcoded dark-only colors', (theme) => {
    renderCard(theme)

    const card = screen.getByTestId('pwa-task-workflow-card').firstElementChild as HTMLElement
    const action = screen.getByTestId('pwa-task-workflow-action')

    expect(card.className).toContain('bg-surface')
    expect(card.className).toContain('text-ink')
    expect(card.className).toContain('border-border')
    expect(card.className).not.toContain('text-white')
    expect(card.className).not.toContain('border-0')
    expect(card.className).not.toContain('bg-[linear-gradient(180deg,#101828_0%,#172033_100%)]')

    expect(action.className).toContain('bg-primary')
    expect(action.className).toContain('text-white')
    expect(action.className).not.toContain('text-slate-950')
  })

  test('can hide workflow photo thumbnails when the consumer does not want inline previews', () => {
    render(
      <ThemeProvider initialTheme="light">
        <I18nProvider initialLanguage="pl">
          <MemoryRouter>
            <TaskWorkflowCard presentation={createPresentation()} showPhotos={false} />
          </MemoryRouter>
        </I18nProvider>
      </ThemeProvider>,
    )

    expect(screen.queryAllByTestId('pwa-task-workflow-thumb')).toHaveLength(0)
  })
})
