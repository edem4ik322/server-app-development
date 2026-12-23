# WMS Inventory Management API (Система учета складских запасов)

**Дисциплина:** Разработка серверных приложений (Итоговый проект, ЛР №1–№10)  
**Вариант №12:** Система учета складских запасов (*WMS / Inventory Management*)  
**Студент:** Рустемов Эдем  

---

## Описание предметной области

Серверная часть системы управления складом (WMS), реализующая:
- регистрацию и JWT-аутентификацию сотрудников с ролевой моделью доступа (`STOREKEEPER`, `PROCUREMENT_ANALYST`, `ADMIN`);
- управление номенклатурой товаров (`/api/v1/products`) с пагинацией и декларативной валидацией;
- работу с алертами дефицита (`/api/v1/alerts`) и проверкой бизнес-правил и владения ресурсом (Ownership);
- структурированное JSON-логирование запросов с `requestId` и диагностический `/api/v1/health`.

---

## Стек технологий

- **Runtime / Язык:** Node.js 20, TypeScript 5
- **Web-фреймворк:** Express 4
- **Валидация:** Zod
- **Безопасность:** `bcryptjs`, `jsonwebtoken` (HS256)
- **СУБД и миграции:** PostgreSQL 16, `pg` (Pool), `golang-migrate`
- **Контейнеризация:** Docker, Docker Compose
- **Тестирование:** Vitest, Supertest
- **Спецификация API:** OpenAPI 3.0.3 ([`openapi.yaml`](./openapi.yaml))

---

## Архитектура

Проект построен по многослойной архитектуре с разделением ответственности и инверсией зависимостей:
- `src/internal/domain/` — доменные модели и ошибки предметной области;
- `src/internal/repository/` — интерфейсы репозиториев и PostgreSQL-реализации;
- `src/internal/service/` — бизнес-логика, транзакционные/временные правила (`Clock`), аутентификация и JWT;
- `src/internal/controller/` — middleware (`requestIdMiddleware`, `accessLogMiddleware`, `authenticate`, `requireRoles`, `errorHandler`), DTO-схемы и HTTP-контроллеры;
- `src/cmd/main.ts` — точка входа, подключение пула БД, сборка зависимостей и graceful shutdown.

Подробное описание архитектуры и диаграммы находятся в [`ARCHITECTURE.md`](./ARCHITECTURE.md).

---

## Переменные окружения

| Переменная | Обязательна | По умолчанию | Назначение |
|---|---|---|---|
| `APP_NAME` | Нет | `WMS Inventory Management API` | Название сервиса в `/health` |
| `APP_ENV` | Нет | `development` | Среда выполнения (`development`/`production`) |
| `APP_VERSION` | Нет | `1.0.0` | Версия приложения |
| `HTTP_PORT` | Нет | `8080` | Внешний и внутренний HTTP-порт |
| `DB_HOST` | Да | — | Хост PostgreSQL (`db` в Compose, `localhost` локально) |
| `DB_PORT` | Нет | `5432` | Порт PostgreSQL |
| `DB_USER` | Да | — | Пользователь БД |
| `DB_PASSWORD` | Да | — | Пароль пользователя БД |
| `DB_NAME` | Да | — | Имя базы данных |
| `DB_MAX_CONNS` | Нет | `10` | Максимум соединений в пуле `pg` |
| `DB_HOST_PORT` | Нет | `5432` | Порт БД на хост-машине |
| `JWT_SECRET` | Да | — | Секретный ключ подписи JWT |
| `JWT_TTL` | Нет | `3600` | Время жизни JWT в секундах |

---

## Запуск с чистого листа (Docker Compose)

1. Скопируйте шаблон переменных окружения:
   ```bash
   cp .env.example .env
   ```
   *(Укажите рабочие `DB_PASSWORD` и `JWT_SECRET` в `.env`.)*

2. Соберите и запустите все сервисы с чистого листа:
   ```bash
   docker compose down -v && docker compose up --build -d
   ```

3. Проверьте статус контейнеров и `/api/v1/health`:
   ```bash
   docker compose ps
   curl -i http://localhost:8080/api/v1/health
   ```

---

## Запуск автотестов

### Все модульные и HTTP-тесты (без БД)
```bash
npm run test:unit
```

### Полный прогон всех тестов (включая интеграционные тесты БД и E2E-сценарий)
1. Создайте тестовую БД и примените миграции:
   ```bash
   docker compose exec db psql -U wms_user -d wms_db -c "CREATE DATABASE wms_test;"
   docker compose run --rm migrate -path=/migrations -database "postgres://wms_user:wms_secret_pass_2026@db:5432/wms_test?sslmode=disable" up
   ```
2. Запустите все тесты одной командой:
   ```powershell
   $env:TEST_DATABASE_URL="postgres://wms_user:wms_secret_pass_2026@localhost:5432/wms_test?sslmode=disable"
   npm test
   ```

---

## Примеры `curl`-запросов

```bash
# Проверка состояния сервиса и БД
curl -i http://localhost:8080/api/v1/health

# Регистрация сотрудника
curl -i -X POST http://localhost:8080/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"worker@warehouse.ru","password":"Password123!","full_name":"Ivanov"}'

# Вход и получение JWT
curl -i -X POST http://localhost:8080/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"worker@warehouse.ru","password":"Password123!"}'

# Получение списка товаров с токеном
curl -i "http://localhost:8080/api/v1/products?limit=20&offset=0" \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```
