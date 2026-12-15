export function normalizePdfFileNameForDisplay(fileName: string): string {
  const trimmed = fileName.trim()
  if (!trimmed) return ''
  return trimmed.replace(/_(\d{17})(\.pdf)$/i, '$2')
}

export function workDocumentationFileNameFromPath(path: string): string {
  if (!path) return ''
  const normalized = path.replace(/\\/g, '/')
  const parts = normalized.split('/')
  return normalizePdfFileNameForDisplay(parts[parts.length - 1] ?? '')
}
