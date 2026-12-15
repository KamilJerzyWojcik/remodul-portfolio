export const enRuntimeMessages = {
  "sync": {
    "offline": {
      "title": "You are offline",
      "body": "You can keep working. We will send the data after the connection returns."
    },
    "preparing": {
      "title": "Preparing data for offline work",
      "body": "Downloading the task list and details so they stay available after losing signal."
    },
    "reconnecting": {
      "title": "Connection restored",
      "body": "Checking your session and refreshing tasks."
    },
    "synced": {
      "title": "Data is up to date",
      "body": "You have the latest task list."
    },
    "error": {
      "title": "Could not download fresh data",
      "body": "Still showing the saved data. Refresh the details to check the latest status.",
      "action": "Refresh"
    },
    "storageUnavailable": {
      "title": "Offline data cannot be saved on this device",
      "body": "This device does not allow the app to save offline data. The app is currently running online only."
    },
    "lastSync": "Last updated"
  },
  "push": {
    "title": "Update notifications",
    "enableBody": "We can let you know when a new app version is ready.",
    "iosInstallTitle": "Add the app to your home screen",
    "iosInstallBody": "On iPhone, notifications work after adding the app to the home screen.",
    "settingsBody": "Notifications are blocked. Enable them in your browser settings.",
    "waitingBrowserBody": "Edge will ask for permission. If you do not see it, check the notification icon near the address bar.",
    "slowBrowserBody": "This is taking too long. Edge probably hid the permission prompt near the address bar.",
    "enableAction": "Enable",
    "retryAction": "Try again",
    "laterAction": "Later",
    "settingsDismiss": "Close",
    "error": "Unable to enable notifications right now. Try again in a moment."
  },
  "update": {
    "waitingWorkerTitle": "Update ready",
    "waitingWorkerBody": "Apply now to switch to the latest version.",
    "waitingWorkerApplyAction": "Update",
    "newReleaseTitle": "New version available",
    "newReleaseBody": "Refresh the app to load the latest version.",
    "newReleaseApplyAction": "Refresh",
    "applyError": "Could not refresh the app. Try again.",
    "laterAction": "Later",
    "bannerAction": "Options"
  }
} as const
