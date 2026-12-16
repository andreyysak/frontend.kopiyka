# Копійка — фронтенд

Веб-клієнт трекера витрат Kopiyka (Angular 22). Бекенд: `../backend.kopiyka`.

```bash
nvm use                # Node 22
npm install
npm start              # http://localhost:4200
```

| Команда                | Що робить                            |
| ---------------------- | ------------------------------------ |
| `npm run test:ci`      | тести з покриттям                    |
| `npm run lint`         | ESLint                               |
| `npm run format`       | Prettier                             |
| `npm run build`        | прод-збірка в `dist/kopiyka/browser` |
| `npm run api:generate` | API-клієнт з `openapi.json` бекенду  |

Адреса API та ім'я Telegram-бота задаються в `src/environments/`.
