# Лабораторная работа №8: Валидация входных данных и централизованная обработка ошибок

**Дисциплина:** Разработка серверных приложений  
**Вариант №12:** Система учета складских запасов (*WMS / Inventory Management*)  
**Студент:** Рустемов Эдем  
**Стек:** Node.js, TypeScript, Express, Zod, PostgreSQL 16, `pg`, Docker Compose, Vitest, Supertest

---

## ЛР 8

### Запуск приложения
```bash
docker compose up --build
```

### Запуск модульных и HTTP-тестов (без БД)
```bash
npm test
```

### Единый формат ответа об ошибке

Все ошибки API возвращаются в едином JSON-формате с заголовком `X-Request-ID` и полем `requestId`:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "request validation failed",
    "details": [
      { "field": "min_stock_level", "issue": "must be greater than or equal to 0" }
    ],
    "requestId": "946e6624-40bc-4e56-abe0-5ddc60f16423",
    "timestamp": "2026-12-16T13:44:07Z"
  }
}
```

### Коды ошибок

| Код | HTTP-статус | Когда возникает |
|---|---|---|
| `VALIDATION_ERROR` | `400` | Нарушены правила валидации DTO (`POST`/`PUT`) или параметров пути/запроса (`id`, `limit`, `offset`) |
| `MALFORMED_JSON` | `400` | Синтаксическая ошибка JSON, неверный тип значения, неизвестное поле |
| `INVALID_INPUT` | `400` | Нарушено бизнес-правило из сервисного слоя |
| `NOT_FOUND` | `404` | Ресурс не найден или неизвестный путь |
| `CONFLICT` | `409` | Конфликт уникальности, связей или состояния ресурса |
| `INTERNAL_ERROR` | `500` | Непредвиденная внутренняя ошибка (детали пишутся только в журнал с `requestId`) |
