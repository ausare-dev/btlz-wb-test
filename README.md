# Сервис мониторинга тарифов Wildberries

Сервис для автоматического получения информации о тарифах Wildberries и обновления данных в Google-таблицах.

## Описание

Приложение выполняет две основные задачи:

1. **Регулярное получение информации о тарифах WB** - каждые 60 минут запрашивает данные из API Wildberries и сохраняет их в PostgreSQL
2. **Регулярное обновление Google-таблиц** - каждые 30 минут обновляет данные в указанных Google-таблицах актуальными тарифами

Данные о тарифах накапливаются в БД для каждого дня. Информация, получаемая ежечасно в течение одного дня, обновляет уже имеющиеся на этот день данные. Данные в Google-таблицах отсортированы по возрастанию коэффициента.

## Технологии

- **Node.js** с TypeScript
- **PostgreSQL** - база данных
- **Knex.js** - работа с БД и миграции
- **Google Sheets API** - обновление Google-таблиц
- **Docker** и **Docker Compose** - контейнеризация

## Структура проекта

```
.
├── src/
│   ├── app.ts                    # Точка входа приложения
│   ├── config/
│   │   ├── env/
│   │   │   └── env.ts           # Конфигурация переменных окружения
│   │   └── knex/
│   │       └── knexfile.ts      # Конфигурация Knex
│   ├── postgres/
│   │   ├── knex.ts              # Инициализация Knex
│   │   ├── migrations/          # Миграции БД
│   │   └── seeds/               # Seeds БД
│   └── services/
│       ├── wbApi.ts             # Сервис для работы с WB API
│       ├── tariffsService.ts    # Сервис для работы с тарифами в БД
│       ├── googleSheets.ts      # Сервис для работы с Google Sheets
│       └── scheduler.ts         # Планировщик задач
├── compose.yaml                 # Docker Compose конфигурация
├── Dockerfile                   # Dockerfile для приложения
├── package.json                 # Зависимости проекта
├── tsconfig.json                # TypeScript конфигурация
└── example.env                  # Пример файла с переменными окружения
```

## Требования

- Docker и Docker Compose
- Токен WB API (получается на hh.ru после подтверждения готовности)
- Google Service Account (опционально, для работы с Google Sheets)

## Быстрый старт

### 1. Клонирование репозитория

```bash
git clone <repository-url>
cd <repository-directory>
```

### 2. Настройка переменных окружения

Скопируйте файл `example.env` в `.env`:

```bash
cp example.env .env
```

Отредактируйте файл `.env` и укажите необходимые значения:

```env
POSTGRES_PORT=5432
POSTGRES_DB=postgres
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres

APP_PORT=5000

# Токен WB API (обязательно)
WB_API_TOKEN=your_wb_api_token_here

# Google Service Account credentials (опционально)
GOOGLE_SERVICE_ACCOUNT_EMAIL=your-service-account@project-id.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----\nYour private key here\n-----END PRIVATE KEY-----
```

**Важно:** 
- Файл `.env` не должен попадать в репозиторий (уже добавлен в `.gitignore`)
- Для работы с Google Sheets необходимо настроить Service Account

### 3. Настройка Google Sheets (опционально)

Если вы хотите использовать обновление Google-таблиц:

1. Создайте проект в [Google Cloud Console](https://console.cloud.google.com/)
2. Включите Google Sheets API
3. Создайте Service Account и скачайте JSON-ключ
4. Извлеките `client_email` и `private_key` из JSON-файла
5. Добавьте `client_email` в переменную `GOOGLE_SERVICE_ACCOUNT_EMAIL` в `.env`
6. Добавьте `private_key` в переменную `GOOGLE_PRIVATE_KEY` в `.env` (замените `\n` на реальные переносы строк или используйте `\\n`)

### 4. Добавление Google-таблиц в БД

После запуска приложения добавьте идентификаторы Google-таблиц в таблицу `spreadsheets`:

```sql
INSERT INTO spreadsheets (spreadsheet_id) VALUES 
  ('your-spreadsheet-id-1'),
  ('your-spreadsheet-id-2');
```

Идентификатор таблицы можно найти в URL:
```
https://docs.google.com/spreadsheets/d/SPREADSHEET_ID/edit
```

**Важно:** Поделитесь Google-таблицей с email Service Account (дайте доступ на редактирование).

### 5. Запуск приложения

Запустите приложение одной командой:

```bash
docker compose up
```

Приложение автоматически:
- Соберет Docker-образы при первом запуске
- Создаст и запустит контейнер PostgreSQL
- Выполнит миграции БД
- Выполнит seeds
- Запустит планировщики для получения тарифов и обновления Google-таблиц

**Примечание:** Для запуска в фоновом режиме используйте `docker compose up -d`. Для остановки используйте `docker compose down`.

## Проверка работы приложения

### Просмотр логов

```bash
docker compose logs -f app
```

### Проверка подключения к БД

```bash
docker compose exec postgres psql -U postgres -d postgres
```

### Проверка данных в БД

```sql
-- Посмотреть все тарифы на сегодня
SELECT * FROM tariffs WHERE date = CURRENT_DATE ORDER BY coef ASC;

-- Посмотреть количество тарифов по дням
SELECT date, COUNT(*) as count FROM tariffs GROUP BY date ORDER BY date DESC;

-- Посмотреть список настроенных Google-таблиц
SELECT * FROM spreadsheets;
```

### Проверка структуры таблиц

```sql
-- Описание таблицы тарифов
\d tariffs

-- Описание таблицы spreadsheets
\d spreadsheets
```

## Расписание задач

- **Получение тарифов из WB API**: каждые 60 минут (1 час)
- **Обновление Google-таблиц**: каждые 30 минут

При первом запуске обе задачи выполняются сразу.

## Структура базы данных

### Таблица `tariffs`

Хранит информацию о тарифах по дням:

| Поле | Тип | Описание |
|------|-----|----------|
| `id` | INTEGER | Уникальный идентификатор |
| `date` | DATE | Дата тарифа (YYYY-MM-DD) |
| `box_id` | INTEGER | ID короба |
| `box_name` | VARCHAR(255) | Название короба |
| `coef` | DECIMAL(10,4) | Коэффициент тарифа |
| `raw_data` | JSONB | Полные данные из API |
| `created_at` | TIMESTAMP | Дата создания записи |
| `updated_at` | TIMESTAMP | Дата последнего обновления |

**Индексы:**
- Уникальный индекс на `(date, box_id)` - предотвращает дублирование тарифов на один день
- Индекс на `(date, coef)` - для быстрой сортировки по коэффициенту

### Таблица `spreadsheets`

Хранит идентификаторы Google-таблиц для обновления:

| Поле | Тип | Описание |
|------|-----|----------|
| `spreadsheet_id` | VARCHAR | Уникальный идентификатор Google-таблицы |

## Структура данных в Google Sheets

При обновлении Google-таблиц создается/обновляется лист `stocks_coefs` со следующей структурой:

| Дата | ID короба | Название короба | Коэффициент |
|------|-----------|-----------------|-------------|
| 2025-01-28 | 1 | Box 1 | 1.25 |
| 2025-01-28 | 2 | Box 2 | 1.50 |

Данные отсортированы по возрастанию коэффициента.

## API Endpoint

Приложение использует следующий endpoint для получения тарифов:

```
GET https://common-api.wildberries.ru/api/v1/tariffs/box?date=YYYY-MM-DD
Authorization: Bearer <WB_API_TOKEN>
```

## Остановка приложения

```bash
docker compose down
```

Для полной очистки (включая volumes):

```bash
docker compose down --volumes
```

## Разработка

### Локальная разработка без Docker

1. Установите зависимости:

```bash
npm install
```

2. Настройте PostgreSQL локально или используйте Docker только для БД:

```bash
docker compose up -d postgres
```

3. Настройте `.env` файл

4. Выполните миграции:

```bash
npm run knex:dev migrate latest
```

5. Запустите приложение:

```bash
npm run dev
```

### Выполнение миграций

```bash
# Выполнить все миграции
npm run knex:dev migrate latest

# Откатить последнюю миграцию
npm run knex:dev migrate rollback

# Список миграций
npm run knex:dev migrate list
```

### Выполнение seeds

```bash
# Выполнить все seeds
npm run knex:dev seed run
```

## Troubleshooting

### Проблема: Приложение не может подключиться к БД

**Решение:** Убедитесь, что контейнер PostgreSQL запущен и здоров:

```bash
docker compose ps
docker compose logs postgres
```

### Проблема: Ошибка при получении данных из WB API

**Решение:** 
- Проверьте, что токен `WB_API_TOKEN` установлен корректно
- Убедитесь, что токен не истек
- Проверьте логи приложения

### Проблема: Ошибка при обновлении Google Sheets

**Решение:**
- Убедитесь, что Google Service Account настроен правильно
- Проверьте, что Service Account имеет доступ к таблицам (поделитесь таблицей с email Service Account)
- Убедитесь, что `private_key` правильно отформатирован (замените `\n` на реальные переносы строк)

### Проблема: Таблицы не обновляются

**Решение:**
- Проверьте, что идентификаторы таблиц добавлены в таблицу `spreadsheets`
- Убедитесь, что лист `stocks_coefs` существует или будет создан автоматически
- Проверьте логи приложения на наличие ошибок

## Логирование

Приложение использует `log4js` для логирования. Все логи выводятся в консоль с уровнем `info` по умолчанию.

## Безопасность

- ✅ Токены и пароли хранятся в переменных окружения
- ✅ Файл `.env` не попадает в репозиторий
- ✅ Чувствительные данные не хранятся в коде
- ✅ Используется Service Account для доступа к Google Sheets
