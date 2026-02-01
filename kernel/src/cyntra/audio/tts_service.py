from __future__ import annotations

import base64
import hashlib
import io
import os
import threading
import time
import wave
from collections import OrderedDict
from datetime import UTC, datetime
from typing import Any, Literal

import structlog
from pydantic import BaseModel, ConfigDict, Field

logger = structlog.get_logger(__name__)


# =============================================================================
# Request / Response Schemas (aligned to bb-ui)
# =============================================================================


class AVO(BaseModel):
    model_config = ConfigDict(extra="forbid")

    valence: float = Field(ge=0, le=1)
    arousal: float = Field(ge=0, le=1)
    openness: float = Field(ge=0, le=1)


class SpeechPolicy(BaseModel):
    model_config = ConfigDict(extra="ignore")

    safetyMode: bool = False
    trustTier: str | None = None
    voiceCloningAllowed: bool = False


class SpeechSynthesisRequest(BaseModel):
    # Allow forward-compatible fields from clients.
    model_config = ConfigDict(extra="ignore")

    traceId: str = Field(min_length=1)
    runId: str | None = None

    text: str = Field(min_length=1)
    language: str | None = None

    voiceId: str = Field(min_length=1)
    targetAffect: AVO
    controls: dict[str, Any] | None = None

    # Optional client policy context (used to populate AudioProof manifest).
    policy: SpeechPolicy | None = None


class AudioArtifact(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1)
    uri: str | None = None
    format: Literal["wav", "pcm_s16le", "opus", "mp3", "flac"]
    sha256: str = Field(min_length=32)
    durationMs: int = Field(ge=1)
    sampleRateHz: int | None = Field(default=None, ge=8000)
    channels: int | None = Field(default=None, ge=1, le=8)


class AudioGateResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    passed: bool
    metrics: dict[str, Any] | None = None
    reason: str | None = None


class AudioGates(BaseModel):
    model_config = ConfigDict(extra="forbid")

    quality: AudioGateResult
    semantic: AudioGateResult
    affect: AudioGateResult

    multimodalConsistency: AudioGateResult | None = None
    watermark: AudioGateResult | None = None
    speakerConsistency: AudioGateResult | None = None
    antiSpoof: AudioGateResult | None = None
    mos: AudioGateResult | None = None
    safetyText: AudioGateResult | None = None
    safetyAudio: AudioGateResult | None = None


class EvidenceRef(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal["run", "run_receipt", "artifact", "ui"]
    runId: str | None = None
    receiptHash: str | None = None
    path: str | None = None
    digest: str | None = None
    componentId: str | None = None
    note: str | None = None


class AudioProof(BaseModel):
    model_config = ConfigDict(extra="forbid")

    version: Literal["1.0"]
    createdAt: str

    manifest: dict[str, Any]
    proof: dict[str, Any]
    verdict: dict[str, Any]


class TtsResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    audioBase64: str | None = None
    audioUrl: str | None = None
    artifact: AudioArtifact
    proof: AudioProof


# =============================================================================
# Overlay phrases (for cache/prewarm)
# =============================================================================


DEFAULT_OVERLAY_PHRASES: dict[str, list[str]] = {
    "ack": ["Got it.", "Okay.", "Understood."],
    "hold": ["One moment.", "Give me a second.", "Hang on."],
    "done": ["Done.", "All set.", "Finished."],
    "error": ["I hit an error.", "Something went wrong.", "I ran into a problem."],
    "warning": ["Careful.", "Heads up.", "Just a note."],
}

_OVERLAY_PHRASE_SET = {p for phrases in DEFAULT_OVERLAY_PHRASES.values() for p in phrases}


def _is_overlay_phrase(text: str) -> bool:
    return text.strip() in _OVERLAY_PHRASE_SET


# =============================================================================
# Engine (Pocket TTS adapter; optional)
# =============================================================================


class PocketTTSEngine:
    """
    Best-effort adapter for Kyutai Pocket TTS.

    This code intentionally avoids a hard dependency so the kernel API can run
    without audio extras installed. If pocket-tts is not installed, synthesis
    will raise a RuntimeError.
    """

    engine_id = "pocket-tts"

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._model: Any | None = None
        self._voice_state_cache: dict[str, Any] = {}
        self._sample_rate_hz: int = int(os.environ.get("CYNTRA_TTS_SAMPLE_RATE_HZ", "24000"))

    def _load_model(self) -> Any:
        try:
            import pocket_tts  # type: ignore
        except Exception as exc:  # noqa: BLE001
            raise RuntimeError(
                "Pocket TTS is not installed. Install and configure Pocket TTS in your bb-audio host."
            ) from exc

        # Common patterns across library variants.
        if hasattr(pocket_tts, "TTSModel"):
            model_cls = pocket_tts.TTSModel
            if hasattr(model_cls, "load_model"):
                return model_cls.load_model()
            return model_cls()

        raise RuntimeError("Unsupported pocket_tts package: missing TTSModel")

    def _get_state_for_voice(self, model: Any, voice_id: str) -> Any:
        if voice_id in self._voice_state_cache:
            return self._voice_state_cache[voice_id]

        # Try a few known patterns.
        if hasattr(model, "get_state_for_audio_prompt"):
            state = model.get_state_for_audio_prompt(voice_id)
        else:
            import pocket_tts  # type: ignore

            if hasattr(pocket_tts, "get_state_for_audio_prompt"):
                state = pocket_tts.get_state_for_audio_prompt(voice_id)
            else:
                raise RuntimeError("Pocket TTS API missing get_state_for_audio_prompt")

        self._voice_state_cache[voice_id] = state
        return state

    def synthesize_wav_bytes(self, *, voice_id: str, text: str, controls: dict[str, Any] | None) -> bytes:
        with self._lock:
            if self._model is None:
                self._model = self._load_model()
            model = self._model
            voice_state = self._get_state_for_voice(model, voice_id)

        # Generate PCM (float or int) via best-effort calls.
        pcm = None
        sample_rate = self._sample_rate_hz

        if hasattr(model, "generate_audio"):
            try:
                pcm = model.generate_audio(voice_state, text, **(controls or {}))
            except TypeError:
                pcm = model.generate_audio(voice_state, text)
        else:
            import pocket_tts  # type: ignore

            if hasattr(pocket_tts, "generate_audio"):
                try:
                    pcm = pocket_tts.generate_audio(voice_state, text, **(controls or {}))
                except TypeError:
                    pcm = pocket_tts.generate_audio(voice_state, text)
            else:
                raise RuntimeError("Pocket TTS API missing generate_audio")

        # Some variants may return (pcm, sample_rate).
        if isinstance(pcm, tuple) and len(pcm) == 2:
            pcm, sample_rate = pcm

        # Convert to int16 mono PCM.
        pcm_int16 = _coerce_to_int16_mono(pcm)
        return _encode_wav_int16(pcm_int16, sample_rate_hz=sample_rate)

    def describe_model(self) -> dict[str, Any]:
        return {"id": self.engine_id}


def _coerce_to_int16_mono(pcm: Any) -> list[int]:
    """
    Coerce a variety of possible model outputs (torch tensor, numpy array, list)
    into a mono int16 sample list.
    """
    try:
        import torch

        if isinstance(pcm, torch.Tensor):
            t = pcm.detach().cpu()
            if t.ndim > 1:
                # Collapse any channel dimension.
                t = t.reshape(-1)
            # Assume float in [-1, 1] or int already.
            if t.dtype.is_floating_point:
                t = torch.clamp(t, -1.0, 1.0) * 32767.0
            t = t.to(torch.int16)
            return t.tolist()
    except Exception:
        pass

    try:
        import numpy as np

        if isinstance(pcm, np.ndarray):
            a = pcm.reshape(-1)
            if np.issubdtype(a.dtype, np.floating):
                a = np.clip(a, -1.0, 1.0) * 32767.0
            a = a.astype(np.int16)
            return a.tolist()
    except Exception:
        pass

    if isinstance(pcm, list):
        if len(pcm) == 0:
            return []
        # Assume float or int.
        if isinstance(pcm[0], float):
            return [int(max(-1.0, min(1.0, x)) * 32767.0) for x in pcm]
        return [int(x) for x in pcm]

    raise RuntimeError("Unsupported PCM output type from TTS engine")


def _encode_wav_int16(samples: list[int], *, sample_rate_hz: int) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate_hz)
        wf.writeframes(_int16_list_to_bytes(samples))
    return buf.getvalue()


def _int16_list_to_bytes(samples: list[int]) -> bytes:
    # Avoid numpy dependency: write little-endian int16 frames.
    import struct

    return struct.pack("<" + "h" * len(samples), *samples)


# =============================================================================
# Verification (quality implemented; semantic/affect optional placeholders)
# =============================================================================


def _analyze_wav_int16(wav_bytes: bytes) -> dict[str, Any]:
    with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
        channels = wf.getnchannels()
        sample_width = wf.getsampwidth()
        sample_rate = wf.getframerate()
        frames = wf.getnframes()
        raw = wf.readframes(frames)

    if sample_width != 2:
        return {
            "channels": channels,
            "sampleRateHz": sample_rate,
            "durationMs": int(round(frames / max(sample_rate, 1) * 1000)),
            "sampleWidthBytes": sample_width,
            "supported": False,
        }

    import array
    import sys

    arr = array.array("h")
    arr.frombytes(raw)
    if sys.byteorder != "little":
        arr.byteswap()

    max_abs = max((abs(x) for x in arr), default=0)
    peak = max_abs / 32768.0
    clipped = max_abs >= 32767

    return {
        "supported": True,
        "channels": channels,
        "sampleRateHz": sample_rate,
        "durationMs": int(round(frames / max(sample_rate, 1) * 1000)),
        "peak": peak,
        "clipped": clipped,
    }


def _scale_wav_int16(wav_bytes: bytes, *, factor: float) -> bytes:
    with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
        channels = wf.getnchannels()
        sample_width = wf.getsampwidth()
        sample_rate = wf.getframerate()
        frames = wf.getnframes()
        raw = wf.readframes(frames)

    if sample_width != 2 or channels != 1:
        return wav_bytes

    import array
    import sys

    arr = array.array("h")
    arr.frombytes(raw)
    if sys.byteorder != "little":
        arr.byteswap()

    scaled: list[int] = []
    for x in arr:
        y = int(round(x * factor))
        if y > 32767:
            y = 32767
        if y < -32768:
            y = -32768
        scaled.append(y)

    return _encode_wav_int16(scaled, sample_rate_hz=sample_rate)


class AudioVerifierStack:
    def __init__(self) -> None:
        self.strict_semantic = os.environ.get("CYNTRA_AUDIO_STRICT_SEMANTIC", "0") == "1"
        self.strict_affect = os.environ.get("CYNTRA_AUDIO_STRICT_AFFECT", "0") == "1"

    def verify(self, *, request: SpeechSynthesisRequest, wav_bytes: bytes, visual_avo: AVO | None = None) -> AudioGates:
        quality = self._verify_quality(wav_bytes)
        semantic = self._verify_semantic(request, wav_bytes)
        affect = self._verify_affect(request, wav_bytes)

        # Optional elite gates (stubbed by default).
        watermark = self._skipped_gate("watermark")

        multimodal = None
        if visual_avo is not None:
            multimodal = self._verify_multimodal_consistency(request.targetAffect, visual_avo)

        return AudioGates(
            quality=quality,
            semantic=semantic,
            affect=affect,
            watermark=watermark,
            multimodalConsistency=multimodal,
        )

    def _verify_quality(self, wav_bytes: bytes) -> AudioGateResult:
        metrics = _analyze_wav_int16(wav_bytes)
        if not metrics.get("supported", False):
            return AudioGateResult(passed=False, metrics=metrics, reason="unsupported_wav_format")

        duration_ms = int(metrics.get("durationMs", 0))
        clipped = bool(metrics.get("clipped", False))
        passed = duration_ms > 0 and not clipped
        reason = None if passed else ("clipped" if clipped else "invalid_duration")
        return AudioGateResult(passed=passed, metrics=metrics, reason=reason)

    def _verify_semantic(self, request: SpeechSynthesisRequest, wav_bytes: bytes) -> AudioGateResult:  # noqa: ARG002
        # Placeholder: integrate ASR (e.g., Whisper/NeMo) in a host-specific deployment.
        if self.strict_semantic:
            return AudioGateResult(
                passed=False,
                metrics={"skipped": True, "available": False},
                reason="asr_not_configured",
            )
        return AudioGateResult(passed=True, metrics={"skipped": True, "available": False}, reason="skipped")

    def _verify_affect(self, request: SpeechSynthesisRequest, wav_bytes: bytes) -> AudioGateResult:  # noqa: ARG002
        # Placeholder: integrate SER (e.g., MERaLiON) in a host-specific deployment.
        if self.strict_affect:
            return AudioGateResult(
                passed=False,
                metrics={"skipped": True, "available": False},
                reason="ser_not_configured",
            )
        return AudioGateResult(passed=True, metrics={"skipped": True, "available": False}, reason="skipped")

    def _verify_multimodal_consistency(self, target: AVO, visual: AVO) -> AudioGateResult:
        # Simple L1 difference over V/A; openess is optional across modalities.
        err_v = abs(target.valence - visual.valence)
        err_a = abs(target.arousal - visual.arousal)
        score = 1.0 - min(1.0, (err_v + err_a) / 2.0)
        passed = score >= 0.5
        return AudioGateResult(
            passed=passed,
            metrics={"errV": err_v, "errA": err_a, "score": score},
            reason=None if passed else "cross_modal_mismatch",
        )

    @staticmethod
    def _skipped_gate(name: str) -> AudioGateResult:
        return AudioGateResult(passed=True, metrics={"skipped": True, "available": False, "name": name}, reason="skipped")


# =============================================================================
# TTS Service (cache + generate→verify→retry + AudioProof)
# =============================================================================


class _CacheEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    created_at_unix_ms: int
    wav_bytes_b64: str
    artifact: AudioArtifact
    proof: AudioProof


class TTSService:
    def __init__(self) -> None:
        self._engine = PocketTTSEngine()
        self._verifier = AudioVerifierStack()
        self._cache_lock = threading.Lock()
        self._cache: "OrderedDict[str, _CacheEntry]" = OrderedDict()
        self._cache_max_items = int(os.environ.get("CYNTRA_AUDIO_CACHE_MAX_ITEMS", "128"))
        self._max_attempts = int(os.environ.get("CYNTRA_AUDIO_MAX_ATTEMPTS", "2"))

        self._prewarm_done = False

    def synthesize(self, request: SpeechSynthesisRequest) -> TtsResponse:
        request_text = request.text.strip()

        cache_key = self._cache_key(request)
        if _is_overlay_phrase(request_text):
            cached = self._cache_get(cache_key)
            if cached is not None:
                return TtsResponse(
                    audioBase64=cached.wav_bytes_b64,
                    artifact=cached.artifact,
                    proof=cached.proof,
                )

        # Lazy prewarm (optional, best-effort).
        self._maybe_prewarm(request.voiceId)

        attempts: list[dict[str, Any]] = []
        artifacts: list[AudioArtifact] = []

        best: dict[str, Any] | None = None

        post_scale = 1.0
        for attempt in range(1, self._max_attempts + 1):
            started = time.time()
            wav_bytes = self._engine.synthesize_wav_bytes(
                voice_id=request.voiceId, text=request_text, controls=request.controls
            )

            if post_scale != 1.0:
                wav_bytes = _scale_wav_int16(wav_bytes, factor=post_scale)

            analysis = _analyze_wav_int16(wav_bytes)
            artifact = AudioArtifact(
                id=f"audio_{request.traceId}_{attempt}",
                format="wav",
                sha256=hashlib.sha256(wav_bytes).hexdigest(),
                durationMs=int(analysis.get("durationMs") or 1),
                sampleRateHz=int(analysis.get("sampleRateHz")) if analysis.get("sampleRateHz") else None,
                channels=int(analysis.get("channels")) if analysis.get("channels") else None,
            )

            gates = self._verifier.verify(request=request, wav_bytes=wav_bytes)
            elapsed_ms = int(round((time.time() - started) * 1000))

            attempt_entry = {
                "attempt": attempt,
                "artifactRef": artifact.id,
                "notes": f"elapsedMs={elapsed_ms}, postScale={post_scale:.3f}",
                "gates": gates.model_dump(),
            }

            attempts.append(attempt_entry)
            artifacts.append(artifact)

            score = _score_gates(gates)
            if best is None or score > float(best["score"]):
                best = {
                    "score": score,
                    "wav_bytes": wav_bytes,
                    "artifact": artifact,
                    "gates": gates,
                }

            if _required_gates_passed(gates):
                best = {
                    "score": score,
                    "wav_bytes": wav_bytes,
                    "artifact": artifact,
                    "gates": gates,
                }
                break

            # Adjustment policy: if clipped, scale down next attempt.
            if gates.quality.reason == "clipped":
                post_scale *= 0.8

        if best is None:
            raise RuntimeError("TTS synthesis failed unexpectedly (no attempts executed)")

        proof = self._build_proof(request=request, best=best, attempts=attempts, artifacts=artifacts)
        audio_b64 = base64.b64encode(best["wav_bytes"]).decode("ascii")

        response = TtsResponse(
            audioBase64=audio_b64,
            artifact=best["artifact"],
            proof=proof,
        )

        if _is_overlay_phrase(request_text):
            self._cache_put(cache_key, response)

        return response

    def prewarm(
        self,
        *,
        voice_id: str,
        phrases: list[str] | None = None,
        controls: dict[str, Any] | None = None,
    ) -> dict[str, int]:
        """
        Best-effort cache warmup for overlay phrases.

        This is intended for the Architecture C "overlay lane" so short acknowledgements
        are low-latency and deterministic.
        """
        controls = controls or {"temperature": 0.2}

        requested_phrases = phrases or sorted(_OVERLAY_PHRASE_SET)
        warmed = 0

        for idx, phrase in enumerate(requested_phrases, start=1):
            try:
                req = SpeechSynthesisRequest(
                    traceId=f"prewarm_{voice_id}_{idx}",
                    text=phrase,
                    voiceId=voice_id,
                    targetAffect=AVO(valence=0.6, arousal=0.25, openness=0.35),
                    controls=controls,
                    policy=SpeechPolicy(safetyMode=True, voiceCloningAllowed=False),
                )
                _ = self.synthesize(req)
                warmed += 1
            except Exception as exc:  # noqa: BLE001
                logger.warning(
                    "audio_prewarm_phrase_failed",
                    voiceId=voice_id,
                    phrase=phrase,
                    err=str(exc),
                )

        return {"warmed": warmed, "requested": len(requested_phrases)}

    def _maybe_prewarm(self, voice_id: str) -> None:
        if self._prewarm_done:
            return
        if os.environ.get("CYNTRA_AUDIO_PREWARM", "0") != "1":
            self._prewarm_done = True
            return

        # Prevent recursion: mark as done before calling synthesize().
        self._prewarm_done = True

        # Best-effort prewarm: generate overlay phrases for this voice and cache them.
        try:
            for phrase in _OVERLAY_PHRASE_SET:
                req = SpeechSynthesisRequest(
                    traceId=f"prewarm_{voice_id}",
                    text=phrase,
                    voiceId=voice_id,
                    targetAffect=AVO(valence=0.6, arousal=0.25, openness=0.35),
                    controls={"temperature": 0.2},
                    policy=SpeechPolicy(safetyMode=True, voiceCloningAllowed=False),
                )
                res = self.synthesize(req)
                _ = res  # cached by overlay detection
        except Exception as exc:  # noqa: BLE001
            logger.warning("audio_prewarm_failed", err=str(exc))

    def _cache_key(self, request: SpeechSynthesisRequest) -> str:
        controls_key = repr(sorted((request.controls or {}).items()))
        return f"{request.voiceId}::{request.text.strip()}::{controls_key}"

    def _cache_get(self, key: str) -> _CacheEntry | None:
        with self._cache_lock:
            entry = self._cache.get(key)
            if entry is None:
                return None
            # Touch for LRU.
            self._cache.move_to_end(key)
            return entry

    def _cache_put(self, key: str, response: TtsResponse) -> None:
        with self._cache_lock:
            proof = response.proof
            entry = _CacheEntry(
                created_at_unix_ms=int(time.time() * 1000),
                wav_bytes_b64=response.audioBase64 or "",
                artifact=response.artifact,
                proof=proof,
            )
            self._cache[key] = entry
            self._cache.move_to_end(key)
            while len(self._cache) > self._cache_max_items:
                self._cache.popitem(last=False)

    def _build_proof(
        self,
        *,
        request: SpeechSynthesisRequest,
        best: dict[str, Any],
        attempts: list[dict[str, Any]],
        artifacts: list[AudioArtifact],
    ) -> AudioProof:
        now = datetime.now(UTC).isoformat()

        policy = request.policy or SpeechPolicy(
            safetyMode=os.environ.get("CYNTRA_AUDIO_SAFETY_MODE", "0") == "1",
            trustTier=os.environ.get("CYNTRA_AUDIO_TRUST_TIER"),
            voiceCloningAllowed=os.environ.get("CYNTRA_AUDIO_VOICE_CLONING_ALLOWED", "0") == "1",
        )

        gates: AudioGates = best["gates"]
        passed = _required_gates_passed(gates)
        score = float(best["score"])

        manifest = {
            "traceId": request.traceId,
            "runId": request.runId,
            "text": request.text,
            "language": request.language,
            "targetAffect": request.targetAffect.model_dump(),
            "policy": policy.model_dump(),
        }

        proof = {
            "synthesis": {
                "providerId": "cyntra-kernel",
                "model": self._engine.describe_model(),
                "voice": {
                    "voiceId": request.voiceId,
                    "licenseCategory": "unknown",
                },
                "controls": request.controls or {},
            },
            "attempts": attempts,
            "artifacts": [a.model_dump() for a in artifacts],
            "gates": gates.model_dump(),
            "evidence": (
                [EvidenceRef(type="run", runId=request.runId).model_dump()]
                if request.runId
                else []
            ),
        }

        verdict = {"passed": passed, "score": score, "reason": None if passed else "verification_failed"}

        return AudioProof(version="1.0", createdAt=now, manifest=manifest, proof=proof, verdict=verdict)


def _score_gates(gates: AudioGates) -> float:
    # Conservative: reward required gates. Optional gates can be added later.
    score = 0.0
    score += 1.0 if gates.quality.passed else 0.0
    score += 1.0 if gates.semantic.passed else 0.0
    score += 1.0 if gates.affect.passed else 0.0
    return score / 3.0


def _required_gates_passed(gates: AudioGates) -> bool:
    return bool(gates.quality.passed and gates.semantic.passed and gates.affect.passed)


_service: TTSService | None = None
_service_lock = threading.Lock()


def get_tts_service() -> TTSService:
    global _service
    with _service_lock:
        if _service is None:
            _service = TTSService()
        return _service
