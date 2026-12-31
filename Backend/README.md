# Архитектура бэкенда

```mermaid
flowchart LR
    client[Браузер] -->|HTTP| api[Core API]
    api -->|Подписанная ссылка| client
    client <-->|Загрузка и просмотр снимков| storage[(MinIO)]
    api -->|Пользователи и задания| db[(PostgreSQL)]
    api -->|Задание| jobs[Очередь заданий · RabbitMQ]
    jobs --> worker[ML Service]
    worker <-->|Оригинал и результат| storage
    worker -->|Детекции| results[Очередь результатов · RabbitMQ]
    results --> updater[Prompt Updater]
    updater -->|Статус и детекции| db
    updater -->|WebSocket| client
    api -->|Фоновые задачи| redis[(Redis)]
    redis --> celery[Celery]
    celery -->|Код подтверждения или PDF| mail[SMTP]
    storage -->|Снимки для отчёта| celery
```

[Core](Core/app/internal/services/prompt.py) выдаёт ссылку для загрузки в MinIO. Когда браузер подтверждает загрузку, API проверяет наличие файла, сохраняет задание и отправляет его в RabbitMQ.

[ML Service](ML_Service/app/internal/services/image_processor.py) запускает детекцию, сохраняет изображение с рамками и публикует результат. [Prompt Updater](Prompt_Updater/app/internal/services/prompt.py) обновляет запись в PostgreSQL и отправляет уведомление браузеру.

В [демонстрационной конфигурации](compose.demo.yaml) письма можно открыть в [Mailpit](http://localhost:8025/).

[Запуск приложения](../README.md) · [Настройки окружения](.env.example)
