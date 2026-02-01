"""Tests for Aegis engine and guards."""

import pytest

from cyntra.trust.aegis.engine import AegisEngine
from cyntra.trust.aegis.guards import (
    EgressAllowlistGuard,
    ForbiddenPathGuard,
    MCPToolGuard,
    SecretLeakGuard,
)
from cyntra.trust.ledger.events import EventType, LedgerEvent
from cyntra.core.manifests.schema import SecurityPolicy


@pytest.mark.asyncio
async def test_forbidden_path_guard_blocks_forbidden_path():
    policy = SecurityPolicy(
        allowed_write_roots=["./"],
        forbidden_paths=["secrets/"],
        on_violation="cancel",
    )
    engine = AegisEngine(policy, guards=[ForbiddenPathGuard()])

    event = LedgerEvent(
        type=EventType.FILE_WRITE,
        run_id="run-1",
        step_id="step-1",
        data={"path": "secrets/token.txt"},
    )

    violations = await engine.handle_event(event)

    assert len(violations) == 1
    assert violations[0].guard_id == "forbidden_path_guard"
    assert violations[0].action == "cancel"


@pytest.mark.asyncio
async def test_mcp_tool_guard_blocks_unlisted_tool():
    policy = SecurityPolicy(allow_tools=["fs.read"], on_violation="escalate")
    engine = AegisEngine(policy, guards=[MCPToolGuard()])

    event = LedgerEvent(
        type=EventType.MCP_TOOL_INVOKED,
        run_id="run-2",
        step_id="step-2",
        data={"tool": "fs.write"},
    )

    violations = await engine.handle_event(event)

    assert len(violations) == 1
    assert violations[0].guard_id == "mcp_tool_guard"
    assert violations[0].action == "escalate"


@pytest.mark.asyncio
async def test_egress_guard_deny_all():
    policy = SecurityPolicy(egress_mode="deny_all", on_violation="cancel")
    engine = AegisEngine(policy, guards=[EgressAllowlistGuard()])

    event = LedgerEvent(
        type=EventType.NET_CONNECT,
        run_id="run-3",
        step_id="step-3",
        data={"domain": "example.com"},
    )

    violations = await engine.handle_event(event)

    assert len(violations) == 1
    assert violations[0].guard_id == "egress_allowlist_guard"
    assert violations[0].action == "cancel"


@pytest.mark.asyncio
async def test_secret_leak_guard_detects_secret():
    policy = SecurityPolicy(on_violation="revoke")
    engine = AegisEngine(policy, guards=[SecretLeakGuard(["supersecret"])])

    event = LedgerEvent(
        type=EventType.BASH_OUTPUT,
        run_id="run-4",
        step_id="step-4",
        data={"output": "token=supersecret"},
    )

    violations = await engine.handle_event(event)

    assert len(violations) == 1
    assert violations[0].guard_id == "secret_leak_guard"
    assert violations[0].action == "revoke"
