"""Minimal ComfyUI HTTP client used by Fab stages.

This is intentionally small and synchronous so it can be used from stage
executors (which may run in a thread via `asyncio.to_thread`).
"""

from __future__ import annotations

import time
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx


@dataclass(frozen=True)
class ComfyUIConfig:
    endpoint: str | None = None
    host: str = "localhost"
    port: int = 8188
    timeout_seconds: int = 600
    scheme: str = "http"

    @property
    def base_url(self) -> str:
        if self.endpoint:
            return str(self.endpoint).rstrip("/")
        return f"{self.scheme}://{self.host}:{self.port}"


class ComfyUIError(RuntimeError):
    pass


class ComfyUIClient:
    def __init__(self, config: ComfyUIConfig) -> None:
        self._config = config

    def upload_file(self, path: Path, *, subfolder: str | None = None) -> str:
        if not path.exists():
            raise ComfyUIError(f"Upload file not found: {path}")

        url = f"{self._config.base_url}/upload/image"
        data: dict[str, Any] = {"overwrite": "true"}
        if subfolder:
            data["subfolder"] = subfolder

        with httpx.Client(timeout=self._config.timeout_seconds) as client:
            with path.open("rb") as f:
                files = {"image": (path.name, f)}
                resp = client.post(url, data=data, files=files)
            if resp.status_code >= 400:
                raise ComfyUIError(f"Upload failed ({resp.status_code}): {resp.text}")
            payload = resp.json()
        name = payload.get("name") if isinstance(payload, dict) else None
        if not isinstance(name, str) or not name:
            raise ComfyUIError(f"Unexpected upload response: {payload}")
        return name

    def queue_prompt(self, prompt: dict[str, Any], *, client_id: str | None = None) -> str:
        url = f"{self._config.base_url}/prompt"
        if client_id is None:
            client_id = str(uuid.uuid4())

        payload = {"prompt": prompt, "client_id": client_id}
        with httpx.Client(timeout=self._config.timeout_seconds) as client:
            resp = client.post(url, json=payload)
            if resp.status_code >= 400:
                raise ComfyUIError(f"Queue failed ({resp.status_code}): {resp.text}")
            data = resp.json()
        prompt_id = data.get("prompt_id") if isinstance(data, dict) else None
        if not isinstance(prompt_id, str) or not prompt_id:
            raise ComfyUIError(f"Unexpected queue response: {data}")
        return prompt_id

    def wait_for_history(self, prompt_id: str, *, timeout_seconds: int | None = None) -> dict[str, Any]:
        timeout = int(timeout_seconds or self._config.timeout_seconds)
        url = f"{self._config.base_url}/history/{prompt_id}"

        start = time.time()
        with httpx.Client(timeout=self._config.timeout_seconds) as client:
            while True:
                resp = client.get(url)
                if resp.status_code >= 400:
                    raise ComfyUIError(f"History failed ({resp.status_code}): {resp.text}")
                payload = resp.json()
                entry: dict[str, Any] | None = None
                if isinstance(payload, dict):
                    if prompt_id in payload and isinstance(payload.get(prompt_id), dict):
                        entry = payload.get(prompt_id)
                    elif "status" in payload and isinstance(payload.get("status"), dict):
                        # Some setups return the entry directly (not keyed by prompt_id).
                        entry = payload

                if isinstance(entry, dict):
                    status = entry.get("status")
                    if isinstance(status, dict):
                        completed = status.get("completed")
                        status_str = status.get("status_str")
                        if completed is True or status_str in ("success", "error"):
                            return payload

                    outputs = entry.get("outputs")
                    if isinstance(outputs, dict) and outputs:
                        return payload
                if (time.time() - start) > timeout:
                    raise ComfyUIError(f"Timed out waiting for prompt history: {prompt_id}")
                time.sleep(0.5)

    def download_view(self, *, filename: str, subfolder: str = "", file_type: str = "output") -> bytes:
        url = f"{self._config.base_url}/view"
        params = {"filename": filename, "subfolder": subfolder, "type": file_type}
        with httpx.Client(timeout=self._config.timeout_seconds) as client:
            resp = client.get(url, params=params)
            if resp.status_code >= 400:
                raise ComfyUIError(f"Download failed ({resp.status_code}): {resp.text}")
            return resp.content


__all__ = [
    "ComfyUIClient",
    "ComfyUIConfig",
    "ComfyUIError",
]
