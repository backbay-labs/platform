import asyncio
import json

from backend.services.agui_models import sanitize_patch_ops, sanitize_workspace
from backend.services.agui_stream import dev_agui_stream


def test_sanitize_workspace_drops_unknown_panels() -> None:
    workspace = sanitize_workspace(
        {
            "schemaVersion": 1,
            "panels": [
                {
                    "id": "evil_1",
                    "kind": "evil_component",
                    "slot": "primary",
                    "props": {"html": "<script>alert(1)</script>"},
                }
            ],
            "toasts": [],
            "meta": {"createdByUserId": "u1", "scope": "mission"},
        }
    )

    assert workspace is not None
    assert all(panel["kind"] != "evil_component" for panel in workspace["panels"])


def test_sanitize_patch_ops_rejects_unknown_panel_values() -> None:
    ops = sanitize_patch_ops(
        [
            {
                "op": "add",
                "path": "/panels/-",
                "value": {
                    "id": "evil_1",
                    "kind": "evil_component",
                    "slot": "primary",
                    "props": {},
                },
            }
        ]
    )
    assert ops is None


def test_dev_stream_emits_delta_and_sanitizes() -> None:
    async def collect() -> list[dict[str, object]]:
        gen = dev_agui_stream("test-user")
        events: list[dict[str, object]] = []
        try:
            async for frame in gen:
                if not frame.startswith("data: "):
                    continue
                payload = json.loads(frame[len("data: ") :])
                events.append(payload)
                if payload.get("type") == "RUN_FINISHED":
                    break
        finally:
            await gen.aclose()
        return events

    events = asyncio.run(collect())

    assert any(event.get("type") == "ACTIVITY_DELTA" for event in events)
    snapshots = [event for event in events if event.get("type") == "ACTIVITY_SNAPSHOT"]
    assert snapshots

    final_content = snapshots[-1].get("content")  # type: ignore[assignment]
    assert isinstance(final_content, dict)
    panels = final_content.get("panels", [])
    assert isinstance(panels, list)
    assert all(
        isinstance(panel, dict) and panel.get("kind") != "evil_component" for panel in panels
    )
