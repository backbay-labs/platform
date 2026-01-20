"""
Audio API routes (self-hosted bb-audio lane).

Implements the bb-ui `HttpSpeechSynthesisProvider` contract:

- POST /v1/tts
  - body: SpeechSynthesisRequest
  - response: { audioBase64|audioUrl, artifact, proof }
"""

from __future__ import annotations

import structlog
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from cyntra.audio.tts_service import SpeechSynthesisRequest, TtsResponse, get_tts_service

logger = structlog.get_logger(__name__)

router = APIRouter()

class TtsPrewarmRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    voiceId: str = Field(min_length=1)
    phrases: list[str] | None = None
    controls: dict[str, object] | None = None


class TtsPrewarmResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    warmed: int
    requested: int


@router.post("/tts", response_model=TtsResponse)
async def tts(request: SpeechSynthesisRequest) -> TtsResponse:
    """
    Synthesize speech audio and return a verification-first `AudioProof`.

    Notes:
    - Heavy compute runs in a worker thread to avoid blocking the event loop.
    - Semantic/affect/watermark gates are stubbed unless configured in the host.
    """
    import anyio

    service = get_tts_service()
    try:
        return await anyio.to_thread.run_sync(service.synthesize, request)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        logger.exception("tts_failed", err=str(exc))
        raise HTTPException(status_code=500, detail="TTS synthesis failed") from exc


@router.post("/tts/prewarm", response_model=TtsPrewarmResponse)
async def tts_prewarm(request: TtsPrewarmRequest) -> TtsPrewarmResponse:
    """
    Prewarm cache for overlay phrases.

    This is best-effort and intended for ultra-low-latency "overlay lane" cues.
    """
    import anyio

    service = get_tts_service()
    try:
        result = await anyio.to_thread.run_sync(
            service.prewarm,
            voice_id=request.voiceId,
            phrases=request.phrases,
            controls=request.controls,  # type: ignore[arg-type]
        )
        return TtsPrewarmResponse(**result)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        logger.exception("tts_prewarm_failed", err=str(exc))
        raise HTTPException(status_code=500, detail="TTS prewarm failed") from exc
