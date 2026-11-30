# Методическая · Диалоги учебного центра

Координатор учебного центра ведёт отдельные диалоги о пробном уроке, переносе занятия и подборе группы.

[Открыть демо](https://chat-vue.templates.bx-shef.by/) · [Возможность Битрикс24: Мессенджер](https://www.bitrix24.ru/features/company/chat/)

## Что попробовать

Создайте диалог, выберите тему и отправьте сообщение. Прямая ссылка открывает диалог в браузере, где он был создан. Переписка хранится в localStorage; доступа к общему серверу сообщений нет.

На телефоне откройте «История диалогов». Создайте диалог, отправьте вопрос и перезагрузите страницу, чтобы проверить сохранение переписки.

Готовая тема сразу открывает переписку. В боковой панели можно найти диалог или начать новый. В меню текущего диалога доступны переименование и удаление.

## Запуск

Node.js 24, Vue и Vite, компоненты Bitrix24 UI. Для демо не нужны токены, портал или персональные данные.

```sh
npm ci
npm run dev
```

Проверка перед публикацией:

```sh
npm run lint
npm run typecheck
npm run build
npm run preview
```

Для прямых ссылок на клиентские маршруты настройте возврат index.html.

## Предпросмотр

![Диалоги учебного центра](screenshots/desktop.png)

[Мобильный экран](screenshots/mobile.png) · [Описание для поисковых ассистентов](https://chat-vue.templates.bx-shef.by/llms.txt)

## Источники и другие примеры

[Исходный шаблон](https://github.com/nuxt-ui-templates/chat-vue/tree/ce4ef47b8dab1018ea6716750a3c6e53e3767967)

[Классная комната](https://starter.templates.bx-shef.by/) · [Дело и слово](https://starter-vue.templates.bx-shef.by/) · [Лавка заказов](https://dashboard.templates.bx-shef.by/) · [Контур мебели](https://dashboard-vue.templates.bx-shef.by/) · [Смена](https://docs.templates.bx-shef.by/) · [Форма дерева](https://landing.templates.bx-shef.by/) · [Маршрут](https://saas.templates.bx-shef.by/) · [Стол сервиса](https://chat.templates.bx-shef.by/) · [Бригада](https://calendar.templates.bx-shef.by/) · [Практика](https://editor.templates.bx-shef.by/)

[UI](https://b24-ui.bx-shef.by/) · [JS SDK](https://b24-js-sdk.bx-shef.by/) · [Icons](https://b24-icons.bx-shef.by/)
