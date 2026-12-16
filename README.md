# Лабораторная работа №7: Реализация слоя бизнес-логики (Service Layer) и CRUD-операций REST API

**Дисциплина:** Разработка серверных приложений  
**Вариант №12:** Система учета складских запасов (*WMS / Inventory Management*)  
**Студент:** Рустемов Эдем  
**Стек:** Node.js, TypeScript, Express, PostgreSQL 16, `pg`, `golang-migrate`, Docker Compose, Vitest

---

## ЛР 7

### Запуск приложения
```bash
docker compose up --build
```

### Запуск модульных тестов (без БД)
```bash
npm test
```

### Запуск интеграционных тестов репозиториев (требуется тестовая БД)
```powershell
$env:TEST_DATABASE_URL="postgres://wms_user:wms_secret_pass_2026@localhost:5432/wms_test?sslmode=disable"
npm run test:integration
```

---

## Реализованные эндпоинты

| Метод | Путь | Назначение | Успешный код | Коды ошибок |
|---|---|---|---|---|
| `POST` | `/api/v1/products` | Создание товара | `201 Created` + `Location` | `400`, `409` |
| `GET` | `/api/v1/products/:id` | Получение товара по ID | `200 OK` | `400`, `404` |
| `GET` | `/api/v1/products?limit=&offset=` | Список товаров с пагинацией | `200 OK` | `400` |
| `PUT` | `/api/v1/products/:id` | Полное обновление товара | `200 OK` | `400`, `404`, `409` |
| `DELETE` | `/api/v1/products/:id` | Удаление товара | `204 No Content` | `400`, `404`, `409` |
| `POST` | `/api/v1/alerts` | Создание алерта дефицита | `201 Created` + `Location` | `400`, `404`, `409` |
| `GET` | `/api/v1/alerts/:id` | Получение алерта по ID | `200 OK` | `400`, `404` |
| `POST` | `/api/v1/alerts/:id/resolve` | Закрытие алерта (`RESOLVED`) | `200 OK` | `400`, `404`, `409` |

---

## Бизнес-правила (`AlertService`)

| № | Бизнес-правило | Ошибка предметной области | HTTP-код |
|---|---|---|---|
| 1 | `current_qty` должен быть целым неотрицательным числом | `ErrInvalidInput` | `400 Bad Request` |
| 2 | `observed_at` (если передано) не может быть в будущем относительно `Clock` | `ErrInvalidInput` | `400 Bad Request` |
| 3 | Товар с `product_id` должен существовать в каталоге | `ErrNotFound` | `404 Not Found` |
| 4 | `current_qty` должен быть строго ниже порога `product.minStockLevel` | `ErrInvalidInput` | `400 Bad Request` |
| 5 | Нельзя создать второй активный (`NEW`/`IN_PROGRESS`/`ORDERED`) алерт для товара | `ErrConflict` | `409 Conflict` |
| 6 | Нельзя повторно закрыть (`resolve`) уже закрытый (`RESOLVED`) алерт | `ErrConflict` | `409 Conflict` |
