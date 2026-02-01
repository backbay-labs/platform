"""Tests for ShieldManager."""

import pytest

from cyntra.trust.ledger.events import EventType, LedgerEvent
from cyntra.trust.shields.base import Shield
from cyntra.trust.shields.manager import ShieldManager
from cyntra.trust.shields.models import ShieldAction


class DummyInlineShield(Shield):
    name = "dummy_inline"
    mode = "inline"

    def handle_event(self, event, ctx):
        return [
            ShieldAction(
                action="alert_only",
                shield=self.name,
                reason="test",
            )
        ]


class DummyExportShield(Shield):
    name = "dummy_export"
    mode = "export"

    def __init__(self) -> None:
        self.count = 0

    def export_event(self, event, ctx):
        self.count += 1


@pytest.mark.asyncio
async def test_shield_manager_handles_inline_and_export():
    inline = DummyInlineShield()
    export = DummyExportShield()
    manager = ShieldManager([inline, export])

    event = LedgerEvent(type=EventType.RUN_STARTED, run_id="run-1")
    actions = await manager.handle_event(event, ctx=None)

    assert len(actions) == 1
    assert actions[0].shield == "dummy_inline"
    assert export.count == 1
