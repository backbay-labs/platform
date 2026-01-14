"""Tests for treasury bot scaffolding."""

from cyntra.kernel.config import OrcaConfig, TreasuryConfig
from cyntra.settlement.orca import OrcaClient
from cyntra.settlement.treasury import TreasuryBot


def test_treasury_bot_noop_when_disabled() -> None:
    bot = TreasuryBot(
        config=TreasuryConfig(enabled=False),
        orca_client=OrcaClient(OrcaConfig()),
    )
    bot.run_once()
