export const enAuthMessages = {
  "login": {
    "title": "Sign in",
    "loginLabel": "Login",
    "passwordLabel": "Password",
    "submit": "Sign in",
    "submitLoading": "Signing in…",
    "offlineEmptyTitle": "No saved data on this device",
    "offlineEmptyBody": "To open the app for the first time, connect to the internet and sign in.",
    "notice": {
      "sessionExpiredTitle": "Session expired",
      "sessionExpiredBody": "Sign in again. Saved work data will be sent after the session is restored."
    },
    "errors": {
      "invalidCredentials": "Incorrect login or password.",
      "accessDenied": "This account cannot access the PWA.",
      "network": "Unable to reach the server. Try again.",
      "generic": "Unable to sign in right now. Try again in a moment."
    }
  },
  "auth": {
    "loading": {
      "title": "Checking session"
    },
    "retry": {
      "title": "Could not renew session",
      "body": "Try again or sign in once more.",
      "retryAction": "Try again",
      "logoutAction": "Sign out"
    }
  }
} as const
