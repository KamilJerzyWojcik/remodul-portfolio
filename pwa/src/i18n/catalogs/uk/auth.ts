export const ukAuthMessages = {
  "login": {
    "title": "Увійдіть",
    "loginLabel": "Логін",
    "passwordLabel": "Пароль",
    "submit": "Увійти",
    "submitLoading": "Вхід…",
    "offlineEmptyTitle": "На цьому пристрої немає збережених даних",
    "offlineEmptyBody": "Щоб уперше відкрити застосунок, підключіться до інтернету та увійдіть.",
    "notice": {
      "sessionExpiredTitle": "Сесію завершено",
      "sessionExpiredBody": "Увійдіть знову. Збережені робочі дані буде надіслано після відновлення сесії."
    },
    "errors": {
      "invalidCredentials": "Неправильний логін або пароль.",
      "accessDenied": "Цей обліковий запис не має доступу до PWA.",
      "network": "Не вдалося підключитися до сервера. Повторіть спробу.",
      "generic": "Не вдалося увійти. Повторіть спробу за мить."
    }
  },
  "auth": {
    "loading": {
      "title": "Перевірка сесії"
    },
    "retry": {
      "title": "Не вдалося поновити сесію",
      "body": "Повторіть спробу або увійдіть ще раз.",
      "retryAction": "Повторити",
      "logoutAction": "Вийти"
    }
  }
} as const
