export const enTasksMessages = {
  "tasks": {
    "title": "Tasks",
    "subtitle": "Pick an in-progress order to jump straight to the address and partner contact.",
    "emptyTitle": "No tasks in progress",
    "emptyBody": "A new task will appear here once you are assigned as the foreman.",
    "offlineEmptyTitle": "No saved data on this device",
    "offlineEmptyBody": "To open the app for the first time, connect to the internet and sign in.",
    "errorTitle": "Could not load tasks. Try again.",
    "errorBody": "Check your connection and refresh the list.",
    "retry": "Try again",
    "card": {
      "orderLabel": "Task number",
      "typeLabel": "Order type"
    },
    "detail": {
      "back": "Back",
      "eyebrow": "Task",
      "typeLabel": "Order type",
      "addressLabel": "Job address",
      "addressMissing": "No address",
      "dateLabel": "Execution date",
      "partnerLabel": "Partner",
      "partnerMissing": "Partner details unavailable",
      "phoneLabel": "Partner phone",
      "phoneMissing": "No phone number",
      "navigateAction": "Navigate",
      "callAction": "Call partner",
      "offlineMissingTitle": "This task detail is not saved offline yet",
      "offlineMissingBody": "Go back to the list and reconnect so the app can save this detail for offline work.",
      "unavailableTitle": "This task is no longer available",
      "unavailableBody": "After the latest sync, this task disappeared from your list.",
      "backToList": "Back to list"
    },
    "unsupportedRoleTitle": "No view for this role",
    "unsupportedRoleBody": "This account can access the PWA, but there is no task view assigned to its role yet.",
    "logout": "Sign out"
  },
  "coordinatorTasks": {
    "title": "Order alerts",
    "subtitle": "Fast view of order changes.",
    "alertsTitle": "Alerts",
    "activeTitle": "Active orders",
    "alertsEmpty": "No alerts.",
    "activeEmpty": "No active orders.",
    "errorTitle": "Could not load alerts.",
    "errorBody": "Check your connection and refresh the list.",
    "retry": "Try again",
    "orderLabel": "Order number",
    "locationLabel": "Location",
    "dateLabel": "Date",
    "statusLabel": "Status",
    "detail": {
      "eyebrow": "Order",
      "unavailableTitle": "This order is not available",
      "unavailableBody": "The order was not found in your scope.",
      "loadErrorTitle": "Could not load the order.",
      "loadErrorBody": "Check your connection and try again."
    }
  }
} as const
