import base64
import io
import os
import time
from typing import Optional

import numpy as np
from fastapi import FastAPI, HTTPException, Request
from pydantic import BaseModel
from PIL import Image, ImageFilter
import torch
from torchvision.models.segmentation import (
    deeplabv3_mobilenet_v3_large,
    DeepLabV3_MobileNet_V3_Large_Weights,
)

APP_TITLE = "Avatar Neural Service"
AUTH_TOKEN = os.environ.get("AVATAR_NEURAL_TOKEN")
DEFAULT_CONTENT_TYPE = "image/jpeg"


class RenderRequest(BaseModel):
    sessionId: str
    frameData: str
    timestamp: str
    contentType: Optional[str] = DEFAULT_CONTENT_TYPE


class RenderResponse(BaseModel):
    image: str
    width: int
    height: int
    contentType: str
    latencyMs: int


class NeuralAvatarEngine:
    def __init__(self) -> None:
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        weights = DeepLabV3_MobileNet_V3_Large_Weights.DEFAULT
        self.model = deeplabv3_mobilenet_v3_large(weights=weights).to(self.device).eval()
        self.preprocess = weights.transforms()
        self.person_class_id = 15

    def render(self, image: Image.Image) -> Image.Image:
        input_tensor = self.preprocess(image).unsqueeze(0).to(self.device)
        with torch.no_grad():
            output = self.model(input_tensor)["out"][0]
        mask = output.argmax(0).byte().cpu().numpy()
        person_mask = (mask == self.person_class_id).astype(np.uint8) * 255
        mask_image = Image.fromarray(person_mask, mode="L")
        mask_image = mask_image.filter(ImageFilter.GaussianBlur(radius=4))
        blurred = image.filter(ImageFilter.GaussianBlur(radius=14))
        return Image.composite(image, blurred, mask_image)


engine = NeuralAvatarEngine()
app = FastAPI(title=APP_TITLE)


def _check_token(request: Request) -> None:
    if not AUTH_TOKEN:
        return
    provided = request.headers.get("x-avatar-token")
    if not provided or provided != AUTH_TOKEN:
        raise HTTPException(status_code=401, detail="Unauthorized")


def _decode_image(frame_data: str) -> Image.Image:
    try:
        raw = base64.b64decode(frame_data)
        return Image.open(io.BytesIO(raw)).convert("RGB")
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid frameData payload") from exc


def _encode_image(image: Image.Image) -> tuple[str, int, int]:
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=85)
    return base64.b64encode(buffer.getvalue()).decode("ascii"), image.width, image.height


@app.get("/health")
async def health() -> dict:
    return {"ok": True}


@app.post("/v1/render", response_model=RenderResponse)
async def render(request: Request, payload: RenderRequest) -> RenderResponse:
    _check_token(request)
    started = time.perf_counter()

    image = _decode_image(payload.frameData)
    rendered = engine.render(image)

    encoded, width, height = _encode_image(rendered)
    latency_ms = int((time.perf_counter() - started) * 1000)

    return RenderResponse(
        image=encoded,
        width=width,
        height=height,
        contentType=payload.contentType or DEFAULT_CONTENT_TYPE,
        latencyMs=latency_ms,
    )
