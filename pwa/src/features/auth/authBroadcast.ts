import type { PwaAuthSession } from './authTypes'

type AuthBroadcastMessage =
  | {
      type: 'session-replaced'
      session: PwaAuthSession
      trust: 'cached' | 'verified'
    }
  | {
      type: 'logout'
    }

type AuthBroadcastChannel = {
  post: (message: AuthBroadcastMessage) => void
  subscribe: (listener: (message: AuthBroadcastMessage) => void) => () => void
  close: () => void
}

const AUTH_BROADCAST_CHANNEL_NAME = 'remodul.pwa.auth'

function createNoopAuthBroadcastChannel(): AuthBroadcastChannel {
  return {
    post: () => undefined,
    subscribe: () => () => undefined,
    close: () => undefined,
  }
}

export function createAuthBroadcastChannel(): AuthBroadcastChannel {
  if (typeof BroadcastChannel === 'undefined') {
    return createNoopAuthBroadcastChannel()
  }

  const channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL_NAME)

  return {
    post(message) {
      channel.postMessage(message)
    },
    subscribe(listener) {
      const handleMessage = (event: MessageEvent<AuthBroadcastMessage>) => {
        listener(event.data)
      }

      channel.addEventListener('message', handleMessage as EventListener)

      return () => {
        channel.removeEventListener('message', handleMessage as EventListener)
      }
    },
    close() {
      channel.close()
    },
  }
}
