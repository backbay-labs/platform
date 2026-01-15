"""Smoke test for OTLP/HTTP exporter shield."""

from __future__ import annotations

import json
import pytest

from cyntra.trust.ledger.events import EventType, LedgerEvent
from cyntra.trust.shields.otel_exporter import OtelExporterShield


@pytest.mark.asyncio
async def test_otel_exporter_posts_payload(monkeypatch: pytest.MonkeyPatch) -> None:
    captured: dict[str, object] = {}

    class _DummyResponse:
        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

    def _fake_urlopen(req, timeout=0):  # noqa: ANN001 - matches urllib signature
        captured["url"] = req.full_url
        captured["headers"] = dict(req.header_items())
        captured["body"] = req.data
        captured["timeout"] = timeout
        return _DummyResponse()

    monkeypatch.setattr("cyntra.shields.otel_exporter.request.urlopen", _fake_urlopen)

    shield = OtelExporterShield(
        endpoint="http://collector.local",
        service_name="cyntra-test",
        headers={"X-Test": "1"},
    )
    event = LedgerEvent(type=EventType.RUN_STARTED, run_id="run-123")
    shield.export_event(event, ctx=None)

    assert captured["url"] == "http://collector.local/v1/logs"
    header_map = {k.lower(): v for k, v in captured["headers"].items()}
    assert header_map.get("x-test") == "1"

    payload = json.loads(captured["body"].decode("utf-8"))
    assert "resourceLogs" in payload
    resource = payload["resourceLogs"][0]["resource"]
    attrs = {a["key"]: a["value"] for a in resource["attributes"]}
    assert attrs["service.name"]["stringValue"] == "cyntra-test"
