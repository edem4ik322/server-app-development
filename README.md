# Лабораторная работа №9: Аутентификация и авторизация пользователей (JWT и ролевая модель доступа)

**Дисциплина:** Разработка серверных приложений  
**Вариант №12:** Система учета складских запасов (*WMS / Inventory Management*)  
**Студент:** Рустемов Эдем  
**Стек:** Node.js, TypeScript, Express, Zod, `bcryptjs`, `jsonwebtoken`, PostgreSQL 16, `pg`, Docker Compose, Vitest, Supertest

---

## ЛР 9

### Переменные окружения
В `.env` (см. `.env.example`) добавлены параметры JWT:
- `JWT_SECRET` — секретный ключ подписи токена (обязателен);
- `JWT_TTL` — время жизни токена в секундах (по умолчанию `3600`).

### Роли пользователей
- `STOREKEEPER` — роль по умолчанию при регистрации; чтение каталога товаров, создание алертов дефицита, просмотр/закрытие только собственных алертов.
- `PROCUREMENT_ANALYST` — аналитик закупок; чтение каталога и работа со своими алертами.
- `ADMIN` — администратор; полный доступ к управлению каталогом товаров (`POST`/`PUT`/`DELETE /api/v1/products`) и доступ ко всем алертам.

### Матрица доступа

| Эндпоинт | Аутентификация | Разрешенные роли | Проверка владения (Ownership) |
|---|---|---|---|
| `GET /api/v1/health`, `/health` | Нет (публичный) | Все | — |
| `POST /api/v1/auth/register` | Нет (публичный) | Все | — |
| `POST /api/v1/auth/login` | Нет (публичный) | Все | — |
| `GET /api/v1/products`, `GET /api/v1/products/:id` | JWT (`Bearer`) | Любая авторизованная роль | — |
| `POST /api/v1/products`, `PUT /api/v1/products/:id`, `DELETE /api/v1/products/:id` | JWT (`Bearer`) | `ADMIN` | — |
| `POST /api/v1/alerts` | JWT (`Bearer`) | Любая авторизованная роль | Записывается `created_by` |
| `GET /api/v1/alerts/:id`, `POST /api/v1/alerts/:id/resolve` | JWT (`Bearer`) | Любая авторизованная роль | Только владелец (`created_by`) или `ADMIN` |

### Запуск приложения и тестов
```bash
docker compose up --build
npm test
```

### Пример авторизованного запроса
```bash
curl -i -X POST http://localhost:8080/api/v1/products \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"sku":"SKU-100","name":"Drill","category_id":"<CAT_ID>","min_stock_level":10,"unit_of_measure":"pcs"}'
```
