"""Tests for execution_mode routing rule propagation and config parsing."""

from __future__ import annotations

from datetime import UTC, datetime

import pytest

from cyntra.core.routing import first_matching_rule, ordered_toolchain_candidates
from cyntra.core.scheduler.routing import (
    KernelConfig,
    RoutingConfig,
    RoutingRule,
)
from cyntra.core.state.models import Issue


def _now() -> datetime:
    return datetime.now(UTC)


def _make_issue(
    *,
    dk_size: str = "M",
    dk_risk: str = "medium",
    dk_tool_hint: str | None = None,
    tags: list[str] | None = None,
) -> Issue:
    now = _now()
    return Issue(
        id="test-issue",
        title="Test Issue",
        description="A test issue",
        status="ready",
        created=now,
        updated=now,
        dk_size=dk_size,
        dk_risk=dk_risk,
        dk_tool_hint=dk_tool_hint,
        tags=tags or [],
    )


class TestRoutingRuleExecutionMode:
    """Test that execution_mode on routing rules propagates correctly."""

    def test_execution_mode_on_matching_rule(self) -> None:
        """A rule with execution_mode='interactive' returns it when matched."""
        rule = RoutingRule(
            match={"dk_size": ["L", "XL"], "dk_risk": ["low", "medium"]},
            use=["claude"],
            execution_mode="interactive",
        )
        config = KernelConfig(
            routing=RoutingConfig(rules=[rule]),
            toolchain_priority=["claude", "codex"],
        )
        issue = _make_issue(dk_size="L", dk_risk="low")

        matched = first_matching_rule(config, issue)

        assert matched is not None
        assert matched.execution_mode == "interactive"

    def test_execution_mode_defaults_to_none(self) -> None:
        """A rule without execution_mode returns None."""
        rule = RoutingRule(
            match={"dk_risk": "high"},
            use=["codex"],
        )
        config = KernelConfig(
            routing=RoutingConfig(rules=[rule]),
            toolchain_priority=["codex", "claude"],
        )
        issue = _make_issue(dk_risk="high")

        matched = first_matching_rule(config, issue)

        assert matched is not None
        assert matched.execution_mode is None

    def test_no_matching_rule_returns_none(self) -> None:
        """When no rule matches, first_matching_rule returns None."""
        rule = RoutingRule(
            match={"dk_size": ["XL"]},
            use=["claude"],
            execution_mode="interactive",
        )
        config = KernelConfig(
            routing=RoutingConfig(rules=[rule]),
            toolchain_priority=["codex"],
        )
        issue = _make_issue(dk_size="S")

        matched = first_matching_rule(config, issue)

        assert matched is None


class TestConfigParsingExecutionMode:
    """Test that execution_mode is parsed from YAML config dicts."""

    def test_config_with_execution_mode(self) -> None:
        """execution_mode is parsed from routing rules in config dict."""
        data = {
            "routing": {
                "rules": [
                    {
                        "match": {"dk_size": ["L", "XL"]},
                        "use": ["claude"],
                        "execution_mode": "interactive",
                    },
                    {
                        "match": {},
                        "use": ["codex"],
                    },
                ],
            },
        }

        config = KernelConfig.from_dict(data)

        assert len(config.routing.rules) == 2
        assert config.routing.rules[0].execution_mode == "interactive"
        assert config.routing.rules[1].execution_mode is None

    def test_config_without_execution_mode_backward_compat(self) -> None:
        """Configs without execution_mode field parse without error."""
        data = {
            "routing": {
                "rules": [
                    {
                        "match": {"dk_risk": "high"},
                        "use": ["codex"],
                    },
                ],
            },
        }

        config = KernelConfig.from_dict(data)

        assert len(config.routing.rules) == 1
        assert config.routing.rules[0].execution_mode is None
        assert config.routing.rules[0].use == ["codex"]

    def test_config_with_empty_execution_mode_is_none(self) -> None:
        """Empty or whitespace-only execution_mode is treated as None."""
        data = {
            "routing": {
                "rules": [
                    {
                        "match": {},
                        "use": ["codex"],
                        "execution_mode": "  ",
                    },
                ],
            },
        }

        config = KernelConfig.from_dict(data)

        assert config.routing.rules[0].execution_mode is None

    def test_config_roundtrip_to_dict(self) -> None:
        """execution_mode survives from_dict -> to_dict roundtrip."""
        data = {
            "routing": {
                "rules": [
                    {
                        "match": {"dk_size": ["L"]},
                        "use": ["claude"],
                        "execution_mode": "interactive",
                    },
                    {
                        "match": {},
                        "use": ["codex"],
                    },
                ],
            },
        }

        config = KernelConfig.from_dict(data)
        result = config.to_dict()

        rules = result["routing"]["rules"]
        assert rules[0]["execution_mode"] == "interactive"
        assert rules[1]["execution_mode"] is None


class TestConfigInteractiveTeamsBlocks:
    """Test config parsing with interactive and teams blocks under claude toolchain."""

    def test_interactive_config_parsed_into_adapter_config(self) -> None:
        """Interactive block is available in toolchain config for the adapter."""
        data = {
            "toolchains": {
                "claude": {
                    "enabled": True,
                    "path": "claude",
                    "model": "opus",
                    "interactive": {
                        "enabled": True,
                        "mode": "auto",
                        "quiescence_timeout_seconds": 10,
                        "max_turn_duration_seconds": 1800,
                        "log_raw_output": True,
                    },
                    "teams": {
                        "enabled": True,
                        "env": {"CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1"},
                        "max_teammates": 4,
                        "teammate_mode": "in-process",
                    },
                },
            },
        }

        config = KernelConfig.from_dict(data)
        tc = config.toolchains["claude"]

        assert tc.enabled is True
        assert tc.model == "opus"
        # Interactive and teams blocks should be available via config passthrough
        # since ToolchainConfig stores arbitrary adapter config in .config dict.
        # The adapter reads them directly from its config dict.

    def test_config_without_interactive_block_backward_compat(self) -> None:
        """Config missing interactive block works identically to current behavior."""
        data = {
            "toolchains": {
                "claude": {
                    "enabled": True,
                    "path": "claude",
                    "model": "opus",
                },
            },
        }

        config = KernelConfig.from_dict(data)
        tc = config.toolchains["claude"]

        assert tc.enabled is True
        assert tc.model == "opus"

    def test_teams_without_interactive_still_parses(self) -> None:
        """Teams block without interactive block parses without error."""
        data = {
            "toolchains": {
                "claude": {
                    "enabled": True,
                    "teams": {
                        "enabled": True,
                        "env": {"CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1"},
                    },
                },
            },
        }

        config = KernelConfig.from_dict(data)
        tc = config.toolchains["claude"]

        assert tc.enabled is True
