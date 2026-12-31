import io
import os
from typing import Optional

import cv2
from app.pkg.clients.rabbitmq.producer import RabbitMQProducer
from app.pkg.clients.s3.prompter import S3PrompterClient
from app.pkg.logger import get_logger
from app.pkg.models import RawPromptMessage, ResultPromptMessage
from PIL import Image
from ultralytics import YOLO

logger = get_logger(__name__)


class ImageProcessor:
    s3_prompter_client: S3PrompterClient
    rabbitmq_producer: RabbitMQProducer
    raw_queue_name: str
    results_queue_name: str
    model_file_key: str
    model_local_path: str

    model: Optional[YOLO] = None

    def __init__(
        self,
        s3_prompter_client: S3PrompterClient,
        rabbitmq_producer: RabbitMQProducer,
        raw_queue_name: str,
        results_queue_name: str,
        model_local_path: str,
    ):
        self.s3_prompter_client = s3_prompter_client
        self.rabbitmq_producer = rabbitmq_producer
        self.model_local_path = model_local_path
        self.raw_queue_name = raw_queue_name
        self.results_queue_name = results_queue_name
        self.model = self._get_model()

    def _get_model(self):
        if os.path.exists(self.model_local_path):
            return YOLO(self.model_local_path)
        else:
            raise FileNotFoundError("Model not found: %s", {self.model_local_path})

    async def callback_handle_raw(self, data: RawPromptMessage):
        # Download raw image from S3
        raw_image = await self.s3_prompter_client.download_image(data.raw_key)

        # Processing with ML model
        result_image, inference = self.__get_result(raw_image)

        # S3 interaction
        link = self.s3_prompter_client.parse_path(data.raw_key)
        result_link = self.s3_prompter_client.get_result_prompt_link(
            user_id=link.user_id,
            prompt_id=link.prompt_id,
        )
        await self.s3_prompter_client.upload_image(
            file_key=result_link.key_path,
            data=result_image,
        )

        # Report the successful completion of processing
        await self.rabbitmq_producer.publish_message(
            message=ResultPromptMessage(
                id=data.id,
                result_key=result_link.key_path,
                inference=inference,
            ),
            queue_name=self.results_queue_name,
        )

    def __get_result(self, raw_image: bytes) -> tuple[bytes, dict]:
        with Image.open(io.BytesIO(raw_image)) as image:
            # Match the square padding used for the mixed-size validation batch.
            result = self.model.predict(
                image.convert("RGB"),
                imgsz=640,
                conf=0.25,
                iou=0.5,
                rect=False,
            )[0]
        success, encoded_image = cv2.imencode(".png", result.plot(show=False))
        if not success:
            raise Exception("Image encoding failed")
        detections = []
        boxes = result.obb if result.obb is not None else result.boxes
        if boxes is not None:
            for box in boxes.cpu():
                detections.append({
                    "label": result.names[int(box.cls.item())],
                    "confidence": round(box.conf.item(), 5),
                    "corners": box.xyxyxyxyn[0].tolist() if result.obb is not None else None,
                })
        return encoded_image.tobytes(), {
            "model": self.model.model.yaml.get("yaml_file", os.path.basename(self.model_local_path)),
            "width": result.orig_shape[1],
            "height": result.orig_shape[0],
            "detections": detections,
        }
