# YOLO11s-OBB · Детекция судов

[Ноутбук для Google Colab](YOLO11s_OBB_v3.ipynb) · [Валидация по классам](validation.csv) · [Офлайн-демо](../demo/index.html)

Веса для демо и итоговой валидации можно скачать из [папки Google Drive](https://drive.google.com/drive/folders/1EUdic4XU0ws46h-zaKB4N4TflO-xD6wZ?usp=sharing). Сохраните [`yolo11s_obb_3.pt`](https://drive.google.com/file/d/1RgeN01LTTuclxIbeYA73RI-1gZfAmWaa/view?usp=sharing) в корень проекта. Это файл `best.pt` из эксперимента v3.

<a id="training"></a>
## Обучение

Откройте ноутбук в Colab с GPU. В разделе 3 ноутбук загружает [Ship Detection v3 из Roboflow](https://app.roboflow.com/oneman-clan/ship-detection-yr46o-qh4rs/3) в формате `yolov8-obb`. Для загрузки нужен доступ к проекту. Передайте ключ через переменную окружения `ROBOFLOW_API_KEY` или введите его по запросу. Для запуска без резервного копирования на Google Drive установите `USE_GOOGLE_DRIVE = False`.

1. Выполните разделы 0–6 для загрузки OBB-разметки, подсчёта объектов и поиска координат за пределами снимка. При наличии проблемных строк ноутбук сохраняет отчёт в `quality_reports/out_of_bounds_labels.csv`.
2. Выполните разделы 7–9 для обучения. Используются предобученные веса `yolo11s-obb.pt`, размер входа 640, batch 16, AdamW, косинусное расписание learning rate и взвешивание классов `cls_pw=0.5`. Лимит обучения — 150 эпох, patience — 30.
3. Раздел 10 нужен для продолжения прерванного обучения из `last.pt`. В разделе 11 проверьте `best.pt` на валидации. Раздел 13 запускает отдельную оценку на тестовой выборке.

[validation.csv](validation.csv) содержит вывод итоговой валидации `best.pt` в конце обучения v3. Строка `all` объединяет 767 снимков и 3 952 объекта. Один снимок может содержать несколько классов. Локальные примеры в демо служат для визуальной проверки.

<a id="inference"></a>
## Предсказание на своём снимке

Для запуска из корня проекта установите `ultralytics==8.4.71` и укажите путь к снимку вместо `port.png`.

```python
from ultralytics import YOLO

model = YOLO("yolo11s_obb_3.pt")
result = model.predict("port.png", imgsz=640, conf=0.25, iou=0.5)[0]
result.save(filename="prediction.png")

for box in result.obb:
    print(result.names[int(box.cls.item())], round(box.conf.item(), 3), box.xyxyxyxy.tolist())
```

В ноутбуке после раздела 9 можно загрузить собственные веса через `YOLO(str(BEST_MODEL_PATH))`.

## Подключение весов к приложению

Для запуска через `compose.demo.yaml` укажите в `Backend/.env` переменную `ORION_WEIGHTS`. Она задаёт путь на компьютере. В `.env.example` задан путь `../yolo11s_obb_3.pt` относительно каталога `Backend`. Контейнер читает файл по пути `/weights/best.pt`. После замены файла примените изменения из каталога `Backend`:

```bash
docker compose -f compose.demo.yaml up -d --no-deps --force-recreate worker
```

[Настройки запуска](../Backend/.env.example) · [Код инференса](../Backend/ML_Service/app/internal/services/image_processor.py)

## Предыдущие эксперименты

- [Исследование набора данных](EDA.ipynb)
- [YOLOv8x-OBB](Ship_detection.ipynb)
- [YOLO11x-OBB](learning_yolov11_obb.ipynb)
