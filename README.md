[Карта проекта](docs/project-map.md)

# Chat Vue · Bitrix24 UI

Чат с ИИ на Vue 3, Vite и Bitrix24 UI — шаблон для команд, которым нужен свой чат с потоковыми ответами, историей диалогов и подключением модели на сервере.

[![Chat Vue — готовый шаблон приложения](screenshots/readme-cover.webp)](https://chat-vue.templates.bx-shef.by/)

![Vue + Vite](https://img.shields.io/badge/Vue%20%2B%20Vite-TypeScript-4B3CD0) ![Node.js](https://img.shields.io/badge/Node.js-24-4B3CD0) [![MIT](https://img.shields.io/badge/license-MIT-4B3CD0)](LICENSE)

[Каталог шаблонов](https://b24-ui.bx-shef.by/templates/) · [Открыть демо](https://chat-vue.templates.bx-shef.by/) · [Мобильный экран](screenshots/mobile.png) · [Архитектура, MCP, Skills и промпт для адаптации](AGENTS.md) · [Исходный шаблон](https://github.com/nuxt-ui-templates/chat-vue/tree/ce4ef47b8dab1018ea6716750a3c6e53e3767967)

Рабочий порт Chat Vue из Nuxt UI с файловыми маршрутами Vite, сервером Nitro и историей в SQLite. Введите свой вопрос, дождитесь потокового ответа и продолжите диалог. В меню сообщения можно исправить вопрос, оценить или повторить ответ. Владелец может переименовать чат и открыть его для чтения по ссылке. [Открыть чат](https://chat-vue.templates.bx-shef.by/) · [Исходная ревизия Nuxt UI](https://github.com/nuxt-ui-templates/chat-vue/tree/ce4ef47b8dab1018ea6716750a3c6e53e3767967)

## Запуск

Требуется Node.js 24. Для OpenAI или DeepSeek задайте ключ провайдера и отдельный код доступа для пользователей. Код вводят в интерфейсе, нажав кнопку «Доступ к модели» под полем сообщения. Ключ провайдера передаётся только серверному процессу.

```sh
git clone --branch main https://github.com/bx-shef/b24-ui-template-chat-vue.git
cd b24-ui-template-chat-vue
npm ci
cp .env.example .env
npm run dev
```

Для production переменные передают контейнеру во время запуска. После сборки Nitro слушает порт 3000. Каталог SQLite и секрета сессий должен быть доступен для записи пользователю контейнера и сохраняться в томе между запусками.

```sh
npm run lint
npm run build
npm run typecheck
node --env-file=.env .output/server/index.mjs
```

| Переменная | Назначение |
| --- | --- |
| `CHAT_PROVIDER` | `openai` использует Responses API, `deepseek` и `compatible` используют Chat Completions |
| `CHAT_MODEL` | Имя модели из `GET https://api.deepseek.com/models` с вашим ключом. На 09.12.2026 у DeepSeek это `deepseek-flash` и `deepseek-v4-pro`; `deepseek-chat` и `deepseek-reasoner` сняты с 24.07.2026 |
| `CHAT_MODELS` | Дополнительные имена моделей этого провайдера через запятую |
| `CHAT_API_KEY` | Секрет провайдера |
| `CHAT_OPERATOR_TOKEN` | Код доступа к генерации и диктовке. После его смены операторы вводят новый код |
| `CHAT_PUBLIC_ACCESS` | `1` — открытое демо: ответ модели без кода доступа, `CHAT_OPERATOR_TOKEN` не нужен. Оператор с кодом идёт без лимитов, остальные ограничены переменными ниже |
| `CHAT_LIMIT_VISITOR_PER_HOUR` | Ответов в час на посетителя (адрес из `X-Forwarded-For` и сеанс), по умолчанию 20 |
| `CHAT_LIMIT_STAND_PER_DAY` | Ответов в сутки на весь стенд, по умолчанию 400 |
| `CHAT_LIMIT_PROMPT_CHARS` | Длина вопроса, по умолчанию 2000. Вложения в открытом демо не принимаются (400) |
| `CHAT_LIMIT_CHAT_MESSAGES` | Сообщений в одном разговоре, по умолчанию 40 |
| `CHAT_LIMIT_OUTPUT_TOKENS` | Длина ответа на шаг, включая рассуждения модели, по умолчанию 4000 |
| `CHAT_LIMIT_MODEL_TIMEOUT_MS` | Сколько ждать ответ провайдера, мс, по умолчанию 120000 |
| `CHAT_BASE_URL` | Корневой API-адрес совместимого сервера при необходимости |
| `CHAT_DATA_DIR` | Постоянный каталог данных, в Docker — `/app/data` |
| `SESSION_SECRET` | Опциональный секрет сессий длиной не менее 32 символов. Без него сервер создаёт секрет в каталоге данных |
| `GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET` | Опциональный вход через GitHub. Callback — `/auth/github` |
| `GITHUB_OAUTH_REDIRECT_URI` | Полный адрес callback, зарегистрированный в приложении GitHub OAuth |
| `AI_GATEWAY_API_KEY` | Модели Claude, Gemini и OpenAI через AI Gateway. Для диктовки дополнительно требуется вход через GitHub |

Передача параметров OpenAI-совместимому прокси BitrixGPT возможна, если у установки есть совместимый HTTP endpoint. Поддержка вложений и рассуждений зависит от модели. Поиск доступен через OpenAI Responses и через поддерживаемые модели AI Gateway. Карточка погоды демонстрирует интерфейс на сгенерированных примерах данных. До подключения сервера интерфейс сообщает о требуемой настройке. В открытом режиме превышение лимита приходит ответом 429 (413 и 409 для длины) с русским пояснением и `Retry-After`; сбой модели (нет средств, отказ ключа, перегрузка, тайм-аут) показывается понятным сообщением без текста провайдера (диагностику провайдера библиотека ИИ может писать в журнал сервера, ключ — нет). Лимит расходуют и неудачные обращения к модели. Отказ по лимиту, длине или вложению возвращает вопрос в поле ввода; «Повторить» остаётся для сбоя самой модели. Код оператора в открытом режиме вводится только через `POST /api/operator` (поле кода скрыто), диктовка без него недоступна. Счётчики лимитов хранятся в памяти и обнуляются при перезапуске. Прокси перед стендом должен задавать `X-Forwarded-For` (`proxy_set_header X-Forwarded-For $remote_addr`), иначе лимит на посетителя работает только по сеансу.

## Проверка

После `npm run build` выполните `npm test`. Тесты запускают Nitro с временной SQLite и локальными ответами провайдеров. Команда `npm run test:provider-browser` проверяет пользовательские сценарии в Chromium. Установка Playwright и браузера приведена в [workflow](.github/workflows/verify.yml). Для проверки со своим провайдером задайте переменные из [.env.example](.env.example).

При отправке клиент передаёт последнее сообщение. Сервер проверяет право оператора, загружает историю из SQLite и передаёт её выбранной модели.

## Предпросмотр

![Главный экран чата](screenshots/desktop.png)

[Мобильный экран](screenshots/mobile.png) · [Переписка на компьютере](screenshots/conversation-desktop.png) · [Переписка на телефоне](screenshots/conversation-mobile.png)

## Деплой в Битрикс24 Вайбкод

Для шаблона `chat-vue` используйте профиль `catalog`. Добавьте его в корневой `vibecode.json`, сохранив другие профили, и закоммитьте файл. GitHub Action читает конфигурацию из HEAD.

```json
{
  "catalog": {
    "runtime": "node24",
    "directory": ".output",
    "start": "node server/index.mjs",
    "healthPath": "/"
  }
}
```

На Linux с Node.js 24 выполните `npm ci` и `npm run build`. В корень архива попадает содержимое `.output`. Из корня архива сервер запускается командой `node server/index.mjs` на порту 3000.

[Скопируйте workflow из Starter](https://github.com/bx-shef/b24-ui-template-starter/blob/343b5c5d4dae949ec00beeef75dd35ca901beb8b/docs/VIBECODE.md#пример-workflow-для-каталога). Сначала проверьте упаковку с выключенным `deploy`. Для отправки в приватное приложение Galaxy укажите VIBE_SERVER_ID и передайте VIBE_API_KEY и полный VIBE_ENV_JSON только защищённому шагу публикации. При обновлении укажите версию снимка в `base`.

Настройте на сервере `CHAT_PROVIDER`, `CHAT_API_KEY`, `CHAT_MODEL`, `CHAT_DATA_DIR`, `SESSION_SECRET`. Для каталога данных требуется постоянное хранилище с правом записи. Храните ключи в секретах приложения, исключите их из клиентской сборки и логов.

После публикации проверьте `/`. Оставьте npm postbuild включённым. Он переносит миграции в `.output`. Убедитесь, что `/api/provider` возвращает JSON. Публикация одного `dist` лишит чат API. С настроенным провайдером отправьте вопрос и проверьте потоковый ответ.

[Быстрый старт](https://vibecode.bitrix24.tech/docs/quickstart) · [Deploy API](https://vibecode.bitrix24.tech/docs/infra/deploy/deploy) · [Секреты приложения](https://vibecode.bitrix24.tech/docs/applications/app-secrets)

## Источники и другие примеры

[Исходный шаблон](https://github.com/nuxt-ui-templates/chat-vue/tree/ce4ef47b8dab1018ea6716750a3c6e53e3767967)

[Классная комната](https://starter.templates.bx-shef.by/) · [Дело и слово](https://starter-vue.templates.bx-shef.by/) · [Лавка заказов](https://dashboard.templates.bx-shef.by/) · [Контур мебели](https://dashboard-vue.templates.bx-shef.by/) · [Смена](https://docs.templates.bx-shef.by/) · [Форма дерева](https://landing.templates.bx-shef.by/) · [Маршрут](https://saas.templates.bx-shef.by/) · [Стол сервиса](https://chat.templates.bx-shef.by/) · [Бригада](https://calendar.templates.bx-shef.by/) · [Практика](https://editor.templates.bx-shef.by/)

[UI](https://b24-ui.bx-shef.by/) · [JS SDK](https://b24-js-sdk.bx-shef.by/) · [Icons](https://b24-icons.bx-shef.by/)

## Сборка и статистика

Меню «О шаблоне» ведёт в каталог и к запуску GitHub Actions, собравшему образ. В самостоятельной копии значения берутся из `template-build.json`. В каталоге staging CI формирует этот файл перед сборкой.

Публичные идентификаторы счётчиков задаются переменными GitHub Actions `TEMPLATES_GA4_ID` и `TEMPLATES_METRIKA_ID`. В локальной копии им соответствуют поля `ga4` и `metrika` в `template-build.json`. Пустые значения отключают интеграции. Посетитель может включить сбор событий и отозвать согласие в меню «О шаблоне». Счётчики получают тип маршрута, название действия, идентификатор шаблона и SHA сборки. Поля форм, текст документов, параметры URL и идентификаторы диалогов исключены.

## Проверка настоящего AI-провайдера

Запустите отдельную тестовую сборку с разрешённой моделью, ключом провайдера и кодом оператора. Укажите адрес этой сборки в `CHAT_SMOKE_URL`, а её код оператора передайте через окружение `CHAT_SMOKE_OPERATOR_TOKEN`. Затем выполните:

```sh
node tests/live-provider.cjs
```

Проверка создаёт новый диалог, читает поток SSE, отправляет уточнение с опорой на предыдущий ответ, сверяет сохранённую историю и удаляет тестовый диалог. Провайдер тарифицирует обращения по правилам модели, включая возможную генерацию заголовка.

В GitHub Actions выберите ревизию в **Run workflow** и включите `live_provider`. Задайте переменные репозитория `CHAT_SMOKE_PROVIDER` и `CHAT_SMOKE_MODEL`, секрет `CHAT_SMOKE_API_KEY` и, для совместимого API, переменную `CHAT_SMOKE_BASE_URL`. Workflow запускает собранный сервер на loopback. В обычных проверках pull request этот шаг пропускается.

Создание диалогов в открытом демо ограничено 40 на посетителя и 600 на стенд за час. Лимит генерации отдельный. Счётчик действует на один серверный процесс и сбрасывается при перезапуске. При превышении API возвращает HTTP 429 с Retry-After.
