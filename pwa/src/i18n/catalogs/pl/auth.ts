export const plAuthMessages = {
  "login": {
    "title": "Zaloguj się",
    "loginLabel": "Login",
    "passwordLabel": "Hasło",
    "submit": "Zaloguj się",
    "submitLoading": "Logowanie…",
    "offlineEmptyTitle": "Brak zapisanych danych na tym urządzeniu",
    "offlineEmptyBody": "Aby otworzyć aplikację pierwszy raz, połącz się z internetem i zaloguj.",
    "notice": {
      "sessionExpiredTitle": "Sesja wygasła",
      "sessionExpiredBody": "Zaloguj się ponownie, zapisane dane robocze zostaną wysłane po odzyskaniu sesji."
    },
    "errors": {
      "invalidCredentials": "Nieprawidłowy login lub hasło.",
      "accessDenied": "To konto nie ma dostępu do PWA.",
      "network": "Nie udało się połączyć z serwerem. Spróbuj ponownie.",
      "generic": "Nie udało się zalogować. Spróbuj ponownie za chwilę."
    }
  },
  "auth": {
    "loading": {
      "title": "Sprawdzanie sesji"
    },
    "retry": {
      "title": "Nie udało się odnowić sesji",
      "body": "Spróbuj ponownie albo zaloguj się jeszcze raz.",
      "retryAction": "Spróbuj ponownie",
      "logoutAction": "Wyloguj"
    }
  }
} as const
