export const plRuntimeMessages = {
  "sync": {
    "offline": {
      "title": "Jesteś offline",
      "body": "Możesz kontynuować pracę. Wyślemy dane po odzyskaniu połączenia."
    },
    "preparing": {
      "title": "Przygotowujemy dane do pracy bez internetu",
      "body": "Pobieramy listę i szczegóły zadań, żeby były dostępne offline po utracie zasięgu."
    },
    "reconnecting": {
      "title": "Połączenie wróciło",
      "body": "Sprawdzamy sesję i odświeżamy zadania."
    },
    "synced": {
      "title": "Dane aktualne",
      "body": "Masz najnowszą listę zadań."
    },
    "error": {
      "title": "Nie udało się pobrać nowych danych",
      "body": "Nadal pokazujemy zapisane dane. Odśwież szczegóły, żeby sprawdzić najnowszy status.",
      "action": "Odśwież"
    },
    "storageUnavailable": {
      "title": "Dane offline nie będą zapisane na tym urządzeniu",
      "body": "To urządzenie nie pozwala zapisać danych offline. Aplikacja działa teraz tylko online."
    },
    "lastSync": "Ostatnia aktualizacja"
  },
  "push": {
    "title": "Powiadomienia o aktualizacjach",
    "enableBody": "Możemy dać znać, gdy pojawi się nowa wersja aplikacji.",
    "iosInstallTitle": "Dodaj aplikację do ekranu głównego",
    "iosInstallBody": "Na iPhonie powiadomienia działają po dodaniu aplikacji do ekranu głównego.",
    "settingsBody": "Powiadomienia są zablokowane. Włącz je w ustawieniach przeglądarki.",
    "waitingBrowserBody": "Edge pokaże pytanie o zgodę. Jeśli go nie widzisz, sprawdź ikonę powiadomień przy pasku adresu.",
    "slowBrowserBody": "To trwa za długo. Edge prawdopodobnie ukrył pytanie o zgodę przy pasku adresu.",
    "enableAction": "Włącz",
    "retryAction": "Spróbuj ponownie",
    "laterAction": "Później",
    "settingsDismiss": "Zamknij",
    "error": "Nie udało się włączyć powiadomień. Spróbuj ponownie za chwilę."
  },
  "update": {
    "waitingWorkerTitle": "Aktualizacja gotowa",
    "waitingWorkerBody": "Włącz teraz, aby przejść na najnowszą wersję.",
    "waitingWorkerApplyAction": "Aktualizuj",
    "newReleaseTitle": "Dostępna nowa wersja",
    "newReleaseBody": "Odśwież aplikację, aby pobrać najnowszą wersję.",
    "newReleaseApplyAction": "Odśwież",
    "applyError": "Nie udało się odświeżyć aplikacji. Spróbuj ponownie.",
    "laterAction": "Później",
    "bannerAction": "Opcje"
  }
} as const
