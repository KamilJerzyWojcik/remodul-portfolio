import { renderHook } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { I18nProvider, useI18n } from './I18nProvider'

describe('I18nProvider', () => {
  test('interpolates typed message templates for the selected language', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <I18nProvider initialLanguage="uk">{children}</I18nProvider>
    )

    const { result } = renderHook(() => useI18n(), { wrapper })

    expect(result.current.tx('workflow.photoEvidence.extraLabel', { index: 2 })).toBe('Додаткове фото 2')
  })
})
