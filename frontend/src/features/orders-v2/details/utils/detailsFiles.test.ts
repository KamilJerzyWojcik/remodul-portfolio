import {
  normalizePdfFileNameForDisplay,
  workDocumentationFileNameFromPath,
} from './detailsFiles'

describe('detailsFiles', () => {
  test('removes generated timestamp suffix from pdf file name', () => {
    expect(normalizePdfFileNameForDisplay('work-documentation_20260313001234567.pdf')).toBe('work-documentation.pdf')
    expect(normalizePdfFileNameForDisplay(' work-documentation.pdf ')).toBe('work-documentation.pdf')
  })

  test('extracts pdf file name from windows and posix paths', () => {
    expect(workDocumentationFileNameFromPath('C:\\RemodulFiles\\order-1\\work-documentation_20260313001234567.pdf')).toBe('work-documentation.pdf')
    expect(workDocumentationFileNameFromPath('/tmp/order-1/work-documentation.pdf')).toBe('work-documentation.pdf')
  })

  test('returns empty string for empty path', () => {
    expect(workDocumentationFileNameFromPath('')).toBe('')
  })
})
