"""
Splunk HEC export helpers.

Used for optional interoperability with Splunk Attack Range telemetry.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Iterable

import httpx


@dataclass
class SplunkHECConfig:
    endpoint: str
    token: str
    index: str | None = None
    source: str | None = None
    sourcetype: str | None = None
    host: str | None = None
    verify_tls: bool = True
    timeout_seconds: float = 10.0


class SplunkHECExporter:
    def __init__(self, config: SplunkHECConfig) -> None:
        self.config = config

    def _parse_time(self, value: str | None) -> float | None:
        if not value:
            return None
        try:
            if value.endswith("Z"):
                value = value[:-1] + "+00:00"
            return datetime.fromisoformat(value).timestamp()
        except ValueError:
            return None

    def _build_payload(self, event: dict[str, Any], timestamp: str | None) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "event": event,
        }
        time_value = self._parse_time(timestamp)
        if time_value is not None:
            payload["time"] = time_value
        if self.config.index:
            payload["index"] = self.config.index
        if self.config.source:
            payload["source"] = self.config.source
        if self.config.sourcetype:
            payload["sourcetype"] = self.config.sourcetype
        if self.config.host:
            payload["host"] = self.config.host
        return payload

    async def send_events(self, events: Iterable[dict[str, Any]]) -> None:
        headers = {
            "Authorization": f"Splunk {self.config.token}",
            "Content-Type": "application/json",
        }
        async with httpx.AsyncClient(
            verify=self.config.verify_tls,
            timeout=self.config.timeout_seconds,
        ) as client:
            for event in events:
                payload = json.dumps(event)
                await client.post(self.config.endpoint, headers=headers, content=payload)

    async def export_range_run(
        self,
        *,
        run_id: str,
        ground_truth: dict[str, Any] | None,
        detections: dict[str, Any] | None,
        scorecard: dict[str, Any] | None,
        metadata: dict[str, Any] | None = None,
    ) -> None:
        events: list[dict[str, Any]] = []
        meta = metadata or {}

        if ground_truth:
            for event in ground_truth.get("events", []):
                payload = {
                    "type": "attack_simulation",
                    "run_id": run_id,
                    "event": event,
                    "meta": meta,
                }
                events.append(self._build_payload(payload, event.get("timestamp")))

        if detections:
            for detection in detections.get("detections", []):
                payload = {
                    "type": "detection",
                    "run_id": run_id,
                    "detection": detection,
                    "meta": meta,
                }
                events.append(self._build_payload(payload, detection.get("timestamp")))

        if scorecard:
            payload = {
                "type": "scorecard",
                "run_id": run_id,
                "scorecard": scorecard,
                "meta": meta,
            }
            events.append(self._build_payload(payload, scorecard.get("generated_at")))

        if events:
            await self.send_events(events)
