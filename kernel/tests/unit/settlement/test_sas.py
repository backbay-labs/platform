"""Tests for SAS gatekeeper."""

from cyntra.kernel.config import SettlementConfig
from cyntra.trust.settlement.sas import SASGatekeeper


def test_sas_gatekeeper_allowlist() -> None:
    config = SettlementConfig(allowlist=["wallet1", "wallet2"])
    gatekeeper = SASGatekeeper(config)
    assert gatekeeper.is_allowed("wallet1") is True
    assert gatekeeper.is_allowed("wallet3") is False
