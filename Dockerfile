# ==========================================
# Этап 1: Сборка приложения (Builder)
# ==========================================
FROM node:20-alpine AS builder

WORKDIR /app

# Копируем файлы описания зависимостей для кэширования слоев
COPY package*.json ./

# Устанавливаем все зависимости (включая devDependencies для сборки TypeScript)
RUN npm ci

# Копируем конфигурацию компилятора и исходный код
COPY tsconfig.json ./
COPY src ./src

# Компилируем TypeScript в JavaScript (код попадает в папку dist)
RUN npm run build

# ==========================================
# Этап 2: Финальный легковесный образ (Production)
# ==========================================
FROM node:20-alpine

WORKDIR /app

# Переменные окружения по умолчанию
ENV NODE_ENV=production \
    APP_ENV=production \
    HTTP_PORT=8080

# Копируем файлы зависимостей и устанавливаем только production-пакеты
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Копируем скомпилированные артефакты из этапа сборки
COPY --from=builder /app/dist ./dist

# Безопасность: переключаемся на непривилегированного пользователя node
USER node

# Документируем порт приложения
EXPOSE 8080

# Команда запуска скомпилированного приложения
CMD ["node", "dist/cmd/main.js"]
