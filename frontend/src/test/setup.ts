import '@testing-library/jest-dom/vitest'
import { afterAll, beforeAll, vi } from 'vitest'

let anchorClickSpy: ReturnType<typeof vi.spyOn> | null = null

beforeAll(() => {
  if (typeof HTMLAnchorElement === 'undefined') return
  anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
})

afterAll(() => {
  anchorClickSpy?.mockRestore()
  anchorClickSpy = null
})
