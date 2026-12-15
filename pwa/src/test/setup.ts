import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach } from 'vitest'
import { PWA_STORAGE_KEYS, removePwaStateValue } from '../shared/pwaStorage'

const PWA_INDEXED_DB_NAMES = ['remodul-pwa']
const PWA_APP_STATE_KEYS_TO_CLEAR = Object.values(PWA_STORAGE_KEYS)

class MockBroadcastChannel {
  private static channels = new Map<string, Set<MockBroadcastChannel>>()

  readonly name: string
  onmessage: ((event: MessageEvent) => void) | null = null
  private readonly listeners = new Set<(event: MessageEvent) => void>()

  constructor(name: string) {
    this.name = name
    const peers = MockBroadcastChannel.channels.get(name) ?? new Set<MockBroadcastChannel>()
    peers.add(this)
    MockBroadcastChannel.channels.set(name, peers)
  }

  postMessage(data: unknown) {
    const peers = MockBroadcastChannel.channels.get(this.name) ?? new Set<MockBroadcastChannel>()
    for (const peer of peers) {
      if (peer === this) {
        continue
      }

      const event = new MessageEvent('message', { data })
      peer.onmessage?.(event)
      for (const listener of peer.listeners) {
        listener(event)
      }
    }
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    if (type !== 'message') {
      return
    }

    const callback = typeof listener === 'function'
      ? listener as (event: MessageEvent) => void
      : (event: MessageEvent) => listener.handleEvent(event)
    this.listeners.add(callback)
  }

  removeEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    if (type !== 'message') {
      return
    }

    const callback = typeof listener === 'function'
      ? listener as (event: MessageEvent) => void
      : (event: MessageEvent) => listener.handleEvent(event)
    this.listeners.delete(callback)
  }

  close() {
    const peers = MockBroadcastChannel.channels.get(this.name)
    peers?.delete(this)
    if (peers?.size === 0) {
      MockBroadcastChannel.channels.delete(this.name)
    }
    this.listeners.clear()
    this.onmessage = null
  }

  static reset() {
    for (const peers of MockBroadcastChannel.channels.values()) {
      for (const peer of peers) {
        peer.close()
      }
    }
    MockBroadcastChannel.channels.clear()
  }
}

async function deleteIndexedDb(name: string) {
  if (typeof indexedDB === 'undefined') {
    return
  }

  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(name)
    request.onsuccess = () => resolve()
    request.onerror = () => resolve()
    request.onblocked = () => resolve()
  })
}

Object.defineProperty(globalThis, 'BroadcastChannel', {
  configurable: true,
  writable: true,
  value: MockBroadcastChannel,
})

beforeEach(async () => {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return
  }

  window.localStorage.clear()
  window.sessionStorage.clear()
  document.documentElement.className = ''
  document.documentElement.lang = 'pl'
  MockBroadcastChannel.reset()
  await Promise.all(PWA_INDEXED_DB_NAMES.map((name) => deleteIndexedDb(name)))
  await Promise.all(PWA_APP_STATE_KEYS_TO_CLEAR.map((key) => removePwaStateValue(key)))
})

afterEach(async () => {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return
  }

  window.localStorage.clear()
  window.sessionStorage.clear()
  document.documentElement.className = ''
  document.documentElement.lang = 'pl'
  MockBroadcastChannel.reset()
  await Promise.all(PWA_INDEXED_DB_NAMES.map((name) => deleteIndexedDb(name)))
  await Promise.all(PWA_APP_STATE_KEYS_TO_CLEAR.map((key) => removePwaStateValue(key)))
})
