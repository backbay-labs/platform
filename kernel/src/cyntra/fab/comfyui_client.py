"""Async ComfyUI HTTP client used by Fab stages and adapters."""

from __future__ import annotations

import asyncio
import copy
import json
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import httpx


@dataclass(frozen=True)
class ComfyUIConfig:
    endpoint: str | None = None
    host: str = "localhost"
    port: int = 8188
    timeout_seconds: float = 300.0
    poll_interval_seconds: float = 1.0
    scheme: str = "http"

    @property
    def base_url(self) -> str:
        if self.endpoint:
            return str(self.endpoint).rstrip("/")
        return f"{self.scheme}://{self.host}:{self.port}"


class ComfyUIError(RuntimeError):
    """Base error for ComfyUI client."""


class ComfyUIConnectionError(ComfyUIError):
    """Connection or transport error."""


class ComfyUIExecutionError(ComfyUIError):
    """Workflow execution or validation error."""

    def __init__(self, message: str, node_errors: dict[str, str] | None = None) -> None:
        super().__init__(message)
        self.node_errors = node_errors or {}


class ComfyUITimeoutError(ComfyUIError):
    """Execution timed out."""


@dataclass
class ComfyUIResult:
    prompt_id: str
    status: str
    outputs: dict[str, list[Path]] = field(default_factory=dict)
    execution_time_ms: int = 0
    error: str | None = None
    node_errors: dict[str, str] = field(default_factory=dict)


class ComfyUIClient:
    """Async ComfyUI client with workflow helpers."""

    def __init__(self, config: ComfyUIConfig | None = None) -> None:
        self.config = config or ComfyUIConfig()
        self._client: httpx.AsyncClient | None = None

    async def __aenter__(self) -> ComfyUIClient:
        await self._ensure_client()
        return self

    async def __aexit__(self, exc_type, exc, tb) -> None:
        await self.close()

    async def close(self) -> None:
        if self._client is not None and not self._client.is_closed:
            await self._client.aclose()
        self._client = None

    async def _ensure_client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(
                base_url=self.config.base_url,
                timeout=self.config.timeout_seconds,
            )
        return self._client

    async def health_check(self) -> bool:
        try:
            client = await self._ensure_client()
            resp = await client.get("/system_stats", timeout=5.0)
            return resp.status_code == 200
        except httpx.ConnectError:
            return False

    async def interrupt(self) -> bool:
        try:
            client = await self._ensure_client()
            resp = await client.post("/interrupt")
            return resp.status_code == 200
        except httpx.ConnectError:
            return False

    async def queue_prompt(self, workflow: dict[str, Any], *, client_id: str | None = None) -> str:
        if not isinstance(workflow, dict):
            raise ComfyUIExecutionError("Invalid workflow: not a JSON object")

        if client_id is None:
            client_id = str(uuid.uuid4())

        payload = {"prompt": workflow, "client_id": client_id}
        try:
            client = await self._ensure_client()
            resp = await client.post("/prompt", json=payload)
        except httpx.ConnectError as exc:
            raise ComfyUIConnectionError(str(exc)) from exc

        if resp.status_code >= 400:
            message = "Invalid workflow"
            node_errors: dict[str, str] = {}
            try:
                data = resp.json()
                if isinstance(data, dict):
                    err = data.get("error")
                    if isinstance(err, dict) and err.get("message"):
                        message = f"Invalid workflow: {err.get('message')}"
                    if isinstance(data.get("node_errors"), dict):
                        node_errors = {str(k): str(v) for k, v in data["node_errors"].items()}
            except Exception:
                pass
            raise ComfyUIExecutionError(message, node_errors=node_errors)

        data = resp.json()
        prompt_id = data.get("prompt_id") if isinstance(data, dict) else None
        if not isinstance(prompt_id, str) or not prompt_id:
            raise ComfyUIExecutionError(f"Unexpected queue response: {data}")
        return prompt_id

    async def get_history(self, prompt_id: str) -> dict[str, Any] | None:
        try:
            client = await self._ensure_client()
            resp = await client.get(f"/history/{prompt_id}")
        except httpx.ConnectError as exc:
            raise ComfyUIConnectionError(str(exc)) from exc

        if resp.status_code == 404:
            return None
        resp.raise_for_status()
        payload = resp.json()
        if isinstance(payload, dict) and prompt_id in payload:
            entry = payload.get(prompt_id)
            return entry if isinstance(entry, dict) else None
        if isinstance(payload, dict) and "status" in payload:
            return payload
        return None

    async def get_queue_status(self) -> dict[str, Any]:
        try:
            client = await self._ensure_client()
            resp = await client.get("/queue")
            resp.raise_for_status()
            data = resp.json()
        except httpx.ConnectError as exc:
            raise ComfyUIConnectionError(str(exc)) from exc
        return data if isinstance(data, dict) else {}

    async def wait_for_completion(self, prompt_id: str, *, timeout: float | None = None) -> ComfyUIResult:
        poll_interval = max(self.config.poll_interval_seconds, 0.01)
        timeout_seconds = float(timeout or self.config.timeout_seconds)
        start = time.monotonic()

        while True:
            entry = await self.get_history(prompt_id)
            if entry:
                status = entry.get("status") if isinstance(entry, dict) else None
                status_str = status.get("status_str") if isinstance(status, dict) else None
                if status_str == "error":
                    error_msg, node_errors = _extract_errors(status.get("messages"))
                    return ComfyUIResult(
                        prompt_id=prompt_id,
                        status="failed",
                        outputs={},
                        execution_time_ms=_extract_execution_time_ms(status),
                        error=error_msg or "ComfyUI execution failed",
                        node_errors=node_errors,
                    )
                if status_str == "success" or entry.get("outputs"):
                    outputs = _extract_outputs(entry.get("outputs"))
                    return ComfyUIResult(
                        prompt_id=prompt_id,
                        status="completed",
                        outputs=outputs,
                        execution_time_ms=_extract_execution_time_ms(status),
                    )

            if (time.monotonic() - start) > timeout_seconds:
                raise ComfyUITimeoutError(f"Timed out waiting for prompt {prompt_id}")
            await asyncio.sleep(poll_interval)

    async def download_outputs(
        self, result: ComfyUIResult, output_dir: Path
    ) -> dict[str, list[Path]]:
        output_dir.mkdir(parents=True, exist_ok=True)
        downloaded: dict[str, list[Path]] = {}
        client = await self._ensure_client()

        for node_id, files in result.outputs.items():
            node_paths: list[Path] = []
            for file_path in files:
                subfolder = ""
                if file_path.parent and str(file_path.parent) not in (".", ""):
                    subfolder = str(file_path.parent)
                params = {
                    "filename": file_path.name,
                    "subfolder": subfolder,
                    "type": "output",
                }
                resp = await client.get("/view", params=params)
                resp.raise_for_status()
                target = output_dir / file_path
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(resp.content)
                node_paths.append(target)
            downloaded[node_id] = node_paths
        return downloaded

    @staticmethod
    def inject_seed(workflow: dict[str, Any], seed: int) -> dict[str, Any]:
        updated = copy.deepcopy(workflow)
        for node in updated.values():
            if not isinstance(node, dict):
                continue
            class_type = str(node.get("class_type") or "")
            if "KSampler" in class_type:
                inputs = node.setdefault("inputs", {})
                if not isinstance(inputs, dict):
                    continue
                if class_type == "KSamplerAdvanced":
                    inputs["noise_seed"] = seed
                else:
                    inputs["seed"] = seed
                    inputs["control_after_generate"] = "fixed"
        return updated

    @staticmethod
    def inject_params(workflow: dict[str, Any], params: dict[str, Any]) -> dict[str, Any]:
        updated = copy.deepcopy(workflow)

        def _maybe_set_text(node_id: str, node: dict[str, Any], target: str, key: str) -> None:
            if target not in params:
                return
            title = ""
            meta = node.get("_meta")
            if isinstance(meta, dict):
                title = str(meta.get("title") or "")
            if target == "positive_prompt":
                if node_id == "positive_prompt" or "positive" in title.lower():
                    node.setdefault("inputs", {})["text"] = params[target]
            if target == "negative_prompt":
                if node_id == "negative_prompt" or "negative" in title.lower():
                    node.setdefault("inputs", {})["text"] = params[target]

        for node_id, node in updated.items():
            if not isinstance(node, dict):
                continue
            class_type = str(node.get("class_type") or "")
            inputs = node.get("inputs")
            if not isinstance(inputs, dict):
                inputs = {}
                node["inputs"] = inputs

            _maybe_set_text(str(node_id), node, "positive_prompt", "text")
            _maybe_set_text(str(node_id), node, "negative_prompt", "text")

            if "KSampler" in class_type:
                for key in ("steps", "cfg", "denoise"):
                    if key in params:
                        inputs[key] = params[key]

            if class_type == "EmptyLatentImage":
                for key in ("width", "height"):
                    if key in params:
                        inputs[key] = params[key]

            if class_type == "CheckpointLoaderSimple" and "checkpoint" in params:
                inputs["ckpt_name"] = params["checkpoint"]

        return updated

    @staticmethod
    def load_workflow(path: Path) -> dict[str, Any]:
        if not path.exists():
            raise FileNotFoundError(path)
        return json.loads(path.read_text(encoding="utf-8"))


def _extract_execution_time_ms(status: dict[str, Any] | None) -> int:
    if not isinstance(status, dict):
        return 0
    messages = status.get("messages")
    if isinstance(messages, list):
        for entry in messages:
            if not (isinstance(entry, list) and len(entry) == 2):
                continue
            if entry[0] == "execution_start" and isinstance(entry[1], dict):
                value = entry[1].get("execution_time")
                if isinstance(value, (int, float)):
                    return int(value * 1000)
    return 0


def _extract_errors(messages: Any) -> tuple[str | None, dict[str, str]]:
    node_errors: dict[str, str] = {}
    if not isinstance(messages, list):
        return None, node_errors
    for entry in messages:
        if not (isinstance(entry, list) and len(entry) == 2):
            continue
        kind, payload = entry
        if kind != "execution_error" or not isinstance(payload, dict):
            continue
        msg = payload.get("exception_message") or payload.get("message")
        node_id = payload.get("node_id")
        if node_id is not None and msg:
            node_errors[str(node_id)] = str(msg)
    error_msg = next(iter(node_errors.values()), None)
    return error_msg, node_errors


def _extract_outputs(outputs: Any) -> dict[str, list[Path]]:
    if not isinstance(outputs, dict):
        return {}
    extracted: dict[str, list[Path]] = {}
    for node_id, node_output in outputs.items():
        if not isinstance(node_output, dict):
            continue
        files: list[Path] = []
        for key in ("images", "videos", "gifs"):
            items = node_output.get(key)
            if not isinstance(items, list):
                continue
            for item in items:
                if not isinstance(item, dict):
                    continue
                filename = item.get("filename")
                if not isinstance(filename, str) or not filename:
                    continue
                subfolder = item.get("subfolder")
                if isinstance(subfolder, str) and subfolder:
                    files.append(Path(subfolder) / filename)
                else:
                    files.append(Path(filename))
        if files:
            extracted[str(node_id)] = files
    return extracted


__all__ = [
    "ComfyUIClient",
    "ComfyUIConfig",
    "ComfyUIError",
    "ComfyUIConnectionError",
    "ComfyUIExecutionError",
    "ComfyUITimeoutError",
    "ComfyUIResult",
]
