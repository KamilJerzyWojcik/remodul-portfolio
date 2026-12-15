export async function registerPwaServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null
  }

  try {
    return await navigator.serviceWorker.register('/service-worker.js', { scope: '/' })
  } catch {
    // Keep bootstrap non-blocking; smoke covers successful registration in the built app.
    return null
  }
}
