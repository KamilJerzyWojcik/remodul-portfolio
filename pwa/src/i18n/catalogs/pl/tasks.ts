export const plTasksMessages = {
  "tasks": {
    "title": "Zadania",
    "subtitle": "Wybierz zlecenie w realizacji, żeby szybko przejść do adresu i kontaktu z partnerem.",
    "emptyTitle": "Brak zleceń w realizacji",
    "emptyBody": "Nowe zadanie pojawi się tutaj, gdy zostaniesz przypisany jako brygadzista.",
    "offlineEmptyTitle": "Brak zapisanych danych na tym urządzeniu",
    "offlineEmptyBody": "Aby otworzyć aplikację pierwszy raz, połącz się z internetem i zaloguj.",
    "errorTitle": "Nie udało się pobrać zleceń. Spróbuj ponownie.",
    "errorBody": "Sprawdź połączenie i odśwież listę.",
    "retry": "Spróbuj ponownie",
    "card": {
      "orderLabel": "Numer zadania",
      "typeLabel": "Typ zlecenia"
    },
    "detail": {
      "back": "Wróć",
      "eyebrow": "Zlecenie",
      "typeLabel": "Typ zlecenia",
      "addressLabel": "Adres realizacji",
      "addressMissing": "Brak adresu",
      "dateLabel": "Data wykonania",
      "partnerLabel": "Partner",
      "partnerMissing": "Brak danych partnera",
      "phoneLabel": "Telefon partnera",
      "phoneMissing": "Brak numeru telefonu",
      "navigateAction": "Nawiguj",
      "callAction": "Zadzwoń",
      "offlineMissingTitle": "Szczegóły tego zadania nie są jeszcze zapisane offline",
      "offlineMissingBody": "Wróć do listy i połącz się z internetem, aby przygotować ten detal do pracy offline.",
      "unavailableTitle": "To zadanie nie jest już dostępne",
      "unavailableBody": "Po ostatniej synchronizacji to zadanie zniknęło z Twojej listy.",
      "backToList": "Wróć do listy"
    },
    "unsupportedRoleTitle": "Brak widoku dla tej roli",
    "unsupportedRoleBody": "To konto ma dostęp do PWA, ale nie ma jeszcze przypisanego widoku zadań.",
    "logout": "Wyloguj"
  },
  "coordinatorTasks": {
    "title": "Alerty zleceń",
    "subtitle": "Szybki podgląd zmian w zleceniach.",
    "alertsTitle": "Alerty",
    "activeTitle": "Aktywne zlecenia",
    "alertsEmpty": "Brak alertów.",
    "activeEmpty": "Brak aktywnych zleceń.",
    "errorTitle": "Nie udało się pobrać alertów.",
    "errorBody": "Sprawdź połączenie i odśwież listę.",
    "retry": "Spróbuj ponownie",
    "orderLabel": "Numer zlecenia",
    "locationLabel": "Lokalizacja",
    "dateLabel": "Termin",
    "statusLabel": "Status",
    "detail": {
      "eyebrow": "Zlecenie",
      "unavailableTitle": "To zlecenie nie jest dostępne",
      "unavailableBody": "Nie znaleziono zlecenia w Twoim zakresie.",
      "loadErrorTitle": "Nie udało się pobrać zlecenia.",
      "loadErrorBody": "Sprawdź połączenie i spróbuj ponownie."
    }
  }
} as const
