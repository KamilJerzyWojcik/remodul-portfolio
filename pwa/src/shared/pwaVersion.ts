export type AppVersionManifest = {
  releaseId: string
  gitSha: string
  builtAtUtc: string
}

declare const __REMODUL_PWA_BUILD__: AppVersionManifest

export const CURRENT_PWA_VERSION: AppVersionManifest = __REMODUL_PWA_BUILD__

export async function fetchLatestPwaVersion(fetchImpl: typeof fetch = fetch): Promise<AppVersionManifest | null> {
  try {
    const response = await fetchImpl('/app-version.json', {
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
      },
    })

    if (!response.ok) {
      return null
    }

    return (await response.json()) as AppVersionManifest
  } catch {
    return null
  }
}
