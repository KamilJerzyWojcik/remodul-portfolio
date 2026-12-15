import { apiFetch, ApiError } from './apiClient'

function parseFileName(contentDisposition: string | null, fallbackFileName: string): string {
  const raw = contentDisposition ?? ''
  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(raw)
  if (utf8Match?.[1]) {
    return decodeURIComponent(utf8Match[1])
  }

  const asciiMatch = /filename="?([^";]+)"?/i.exec(raw)
  if (asciiMatch?.[1]) {
    return asciiMatch[1]
  }

  return fallbackFileName
}

export async function downloadFile(
  path: string,
  fallbackFileName: string,
  accept = 'application/octet-stream',
): Promise<{ blob: Blob; fileName: string }> {
  const response = await apiFetch(path, {
    method: 'GET',
    headers: {
      Accept: accept,
    },
  })

  if (!response.ok) {
    throw new ApiError(`Failed to download file: ${response.status}`, response.status)
  }

  const fileName = parseFileName(response.headers.get('content-disposition'), fallbackFileName)
  const bytes = await response.arrayBuffer()
  const blob = new Blob([bytes], { type: response.headers.get('content-type') ?? accept })
  return { blob, fileName }
}

export async function downloadPdf(
  path: string,
  fallbackFileName: string,
): Promise<{ blob: Blob; fileName: string }> {
  return downloadFile(path, fallbackFileName, 'application/pdf')
}

export function saveBlobAsFile(blob: Blob, fileName: string) {
  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
}
