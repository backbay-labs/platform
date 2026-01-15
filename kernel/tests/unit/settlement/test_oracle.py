"""Tests for oracle guardrails."""

from cyntra.core.scheduler.routing import OracleConfig
from cyntra.trust.settlement.oracle import OracleGuardrails


def test_oracle_guardrails_blocks_stale() -> None:
    config = OracleConfig(enabled=True, max_age_seconds=60)
    guard = OracleGuardrails(config)
    result = guard.validate(price=1.0, age_seconds=120, deviation_bps=0)
    assert result.allowed is False
    assert result.reason == "stale_oracle"


def test_oracle_guardrails_allows_valid() -> None:
    config = OracleConfig(enabled=True, max_age_seconds=60, max_deviation_bps=200)
    guard = OracleGuardrails(config)
    result = guard.validate(price=1.0, age_seconds=30, deviation_bps=50)
    assert result.allowed is True
