# Лабораторная работа №5: Интеграция серверного приложения с СУБД PostgreSQL, миграции схемы базы данных и оркестрация сервисов с помощью Docker Compose

**Дисциплина:** Разработка серверных приложений  
**Вариант №12:** Система учета складских запасов (*WMS / Inventory Management*)  
**Студент:** Рустемов Эдем  
**Стек:** Node.js, TypeScript, Express, PostgreSQL 16, `pg` (Pool), `golang-migrate`, Docker Compose  

---

## 📌 Цель работы

Подключить серверное приложение к реляционной СУБД PostgreSQL через пул соединений с повторными попытками подключения, перевести ERD-схему предметной области (3NF) в версионируемые SQL-миграции и организовать совместный запуск приложения, базы данных и мигратора через Docker Compose.

---

## 📂 Структура проекта

```text
5/
├── migrations/
│   ├── 000001_init_schema.up.sql      # Создание таблиц, ограничений и индексов (3NF)
│   └── 000001_init_schema.down.sql    # Откат схемы в обратном порядке зависимостей
├── src/
│   ├── cmd/
│   │   └── main.ts                    # Точка входа, graceful shutdown, /health
│   └── internal/
│       ├── config/
│       │   └── config.ts              # Валидация и загрузка переменных окружения
│       ├── database/
│       │   └── postgres.ts            # Пул соединений pg.Pool и retry-логика
│       ├── controller/
│       │   └── health.controller.ts   # HTTP 200 (db up) / 503 (db down)
│       ├── service/
│       │   └── health.service.ts
│       └── repository/
│           └── health.repository.ts   # Проверка SELECT 1 с таймаутом
├── .env                               # Локальные секреты (не попадает в Git)
├── .env.example                       # Шаблон переменных окружения для Git
├── .dockerignore
├── .gitignore
├── Dockerfile
├── docker-compose.yml                 # Оркестрация: db, migrate, app
├── package.json
└── tsconfig.json
```

---

## 🚀 Запуск и проверка (шаги по методичке)

> 💡 Перед запуском убедитесь, что запущен **Docker Desktop**.

### 1. Подготовка переменных окружения
При клонировании проекта создайте `.env` из шаблона:
```bash
cp .env.example .env
```

### 2. Сборка и запуск всех сервисов
```bash
docker compose up --build -d
docker compose ps -a
```
Ожидаемое состояние:
* `db` — `Up (healthy)`
* `migrate` — `Exited (0)`
* `app` — `Up`

### 3. Проверка логов
```bash
docker compose logs migrate
docker compose logs -f app
```

### 4. Проверка таблиц и версии миграции в PostgreSQL
```bash
docker compose exec db psql -U wms_user -d wms_db -c "\dt"
docker compose exec db psql -U wms_user -d wms_db -c "SELECT version, dirty FROM schema_migrations;"
```
Должны отобразиться все 8 таблиц (`roles`, `users`, `warehouses`, `categories`, `products`, `stock_items`, `stock_transactions`, `reorder_alerts`) и `schema_migrations` (`version = 1`, `dirty = f`).

### 5. Проверка `/health` (200 OK и 503 Service Unavailable)
```bash
curl -i http://localhost:8080/health
docker compose stop db
curl -i http://localhost:8080/health
docker compose start db
```

### 6. Проверка ограничений целостности (`CHECK`)
```bash
docker compose exec db psql -U wms_user -d wms_db -c "INSERT INTO warehouses (name, address) VALUES ('Main Warehouse', 'Moscow');"
docker compose exec db psql -U wms_user -d wms_db -c "INSERT INTO categories (name) VALUES ('Tools');"
docker compose exec db psql -U wms_user -d wms_db -c "INSERT INTO products (sku, name, category_id, min_stock_level) SELECT 'SKU-001', 'Drill', id, -5 FROM categories WHERE name='Tools';"
```
Третий запрос должен завершиться ошибкой нарушения ограничения `CHECK (min_stock_level >= 0)`.

### 7. Проверка сохранности данных после удаления контейнеров
```bash
docker compose down
docker compose up -d
docker compose exec db psql -U wms_user -d wms_db -c "SELECT name FROM warehouses;"
```
Запись `'Main Warehouse'` сохраняется благодаря именованному тому `pgdata`.

### 8. Проверка отката и повторного применения миграций
```bash
docker compose run --rm migrate -path=/migrations -database "postgres://wms_user:wms_secret_pass_2026@db:5432/wms_db?sslmode=disable" down 1
docker compose exec db psql -U wms_user -d wms_db -c "\dt"
docker compose run --rm migrate -path=/migrations -database "postgres://wms_user:wms_secret_pass_2026@db:5432/wms_db?sslmode=disable" up
```
После `down 1` остается только `schema_migrations`, после `up` все 8 таблиц возвращаются.
