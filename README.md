# Лабораторная работа №6: Реализация слоя доступа к данным (паттерн Repository)

**Дисциплина:** Разработка серверных приложений  
**Вариант №12:** Система учета складских запасов (*WMS / Inventory Management*)  
**Студент:** Рустемов Эдем  
**Стек:** Node.js, TypeScript, Express, PostgreSQL 16, `pg` (Pool), `golang-migrate`, Docker Compose, Vitest

---

## Цель работы

Освоить паттерн Repository для изоляции кода работы с базой данных от бизнес-логики; реализовать CRUD-операции с помощью параметризованных запросов, исключающих SQL-инъекции; корректно преобразовывать ошибки СУБД в доменные ошибки предметной области и проверить слой доступа к данным интеграционными тестами.

---

## Структура проекта

```text
6/
├── migrations/
│   ├── 000001_init_schema.up.sql
│   └── 000001_init_schema.down.sql
├── src/
│   ├── cmd/
│   │   └── main.ts                              # Инициализация пула и репозиториев
│   └── internal/
│       ├── config/
│       │   └── config.ts
│       ├── database/
│       │   └── postgres.ts
│       ├── domain/
│       │   ├── errors.ts                        # ErrNotFound, ErrAlreadyExists, ErrConflict, ErrInvalidInput
│       │   ├── user.ts                          # Модель User (passwordHash скрыт в toJSON)
│       │   ├── warehouse.ts                     # Модель Warehouse
│       │   ├── product.ts                       # Модель Product
│       │   └── stock.ts                         # Модели StockItem и StockTransaction
│       ├── repository/
│       │   ├── repository.ts                    # Интерфейсы репозиториев
│       │   ├── health.repository.ts
│       │   └── postgres/
│       │       ├── db.ts                        # DBTX, mapPgError, withTx, normalizePagination
│       │       ├── user.repo.ts                 # Реализация UserRepository
│       │       ├── warehouse.repo.ts            # Реализация WarehouseRepository
│       │       ├── product.repo.ts              # Реализация ProductRepository
│       │       ├── stock.repo.ts                # Реализация StockRepository + SELECT ... FOR UPDATE
│       │       └── repo.test.ts                 # Интеграционные тесты репозиториев
│       ├── service/
│       │   └── health.service.ts
│       └── controller/
│           └── health.controller.ts
├── docker-compose.yml
├── Dockerfile
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

---

## Запуск и проверка интеграционных тестов

### 1. Запуск БД и применение миграций (Docker Desktop должен быть запущен)
```bash
docker compose up --build -d
```

### 2. Создание отдельной тестовой БД `wms_test` и накат миграций
```bash
docker compose exec db psql -U wms_user -d wms_db -c "CREATE DATABASE wms_test;"
docker compose run --rm migrate -path=/migrations -database "postgres://wms_user:wms_secret_pass_2026@db:5432/wms_test?sslmode=disable" up
```

### 3. Запуск интеграционных тестов

**PowerShell (Windows):**
```powershell
$env:TEST_DATABASE_URL="postgres://wms_user:wms_secret_pass_2026@localhost:5432/wms_test?sslmode=disable"
npm run test:integration
```

**Bash (Linux / macOS / Git Bash):**
```bash
TEST_DATABASE_URL="postgres://wms_user:wms_secret_pass_2026@localhost:5432/wms_test?sslmode=disable" npm run test:integration
```

---

## Соответствие ошибок СУБД, доменных ошибок и HTTP-статусов

| Ситуация | Признак в PostgreSQL / `pg` | Доменная ошибка | HTTP-статус |
|---|---|---|---|
| Запись не найдена | `rows.length === 0` или `rowCount === 0` при `UPDATE`/`DELETE` | `ErrNotFound` | `404 Not Found` |
| Нарушение уникальности (`email`, `sku`, `name`) | `SQLSTATE 23505` (`unique_violation`) | `ErrAlreadyExists` | `409 Conflict` |
| Нарушение внешнего ключа или остаток < списания | `SQLSTATE 23503` (`foreign_key_violation`) / проверка остатка | `ErrConflict` | `409 Conflict` |
| Нарушение `CHECK`, `NOT NULL` или неверный UUID | `SQLSTATE 23514`, `22P02`, `23502` | `ErrInvalidInput` | `400 Bad Request` |
| Прочие ошибки (сеть, таймаут) | Любые другие ошибки | Обычная `Error` с сохранением `cause` | `500 Internal Server Error` |
