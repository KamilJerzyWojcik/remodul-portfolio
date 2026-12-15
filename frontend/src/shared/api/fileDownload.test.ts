import { afterEach, expect, test, vi } from 'vitest'
import { saveBlobAsFile } from './fileDownload'

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

test('saveBlobAsFile triggers native browser download without early object URL revoke', () => {
  const blob = new Blob(['%PDF-1.4'])
  const createObjectUrlMock = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test-url')
  const revokeObjectUrlMock = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
  const clickMock = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)

  saveBlobAsFile(blob, 'work-documentation.pdf')

  expect(createObjectUrlMock).toHaveBeenCalledWith(blob)
  expect(clickMock).toHaveBeenCalledTimes(1)
  expect(revokeObjectUrlMock).not.toHaveBeenCalled()
})
