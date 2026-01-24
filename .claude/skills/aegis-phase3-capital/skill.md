# Aegis Net Phase 3: Capitalization

> **Loss curves, underwriting products, governance, job family expansion**

## Overview

Scale to high-value use cases and allow capital providers to underwrite tiers with empirically grounded risk pricing.

**Duration:** 8-12 weeks equivalent work
**Working directory:** `.worktrees/aegis-phase-3`
**Branch:** `feature/aegis-phase3-capital`

## Prerequisites

- Phase 2 exit criteria met:
  - Challenger participation demonstrated
  - Rubber-stamping detected and punished
  - DA failures block settlement
  - Dispute rates by tier measured and stable

## Workstreams (Execute in Parallel with Subagents)

### Workstream 3A: Loss Curves and Pricing

**Location:** `kernel/src/cyntra/trust/economics/`

Build empirical loss data collection:

```python
# loss_curves.py
@dataclass
class LossCurveData:
    """Empirical loss data for a job family."""

    job_family: str
    tier: int
    observation_period_days: int
    total_tasks: int
    disputed_tasks: int
    upheld_challenges: int  # Verifier was wrong
    rejected_challenges: int  # Challenger was wrong
    dispute_rate: float  # upheld / total
    false_positive_rate: float  # rejected / disputed

@dataclass
class PremiumSchedule:
    """Risk-based premium pricing."""

    job_family: str
    tier: int
    base_premium_bps: int  # Basis points
    coverage_limit_usd: float
    confidence_interval: float  # e.g., 95%
    data_points: int  # Observations supporting this price
```

Tasks:
1. Create loss curve data collection schema
2. Implement dispute rate calculation by job family
3. Add historical loss data aggregation
4. Create premium schedule generation
5. Add `cyntra trust economics loss-curve <job_family>` CLI
6. Create loss curve visualization (markdown table)
7. Tests for loss calculations

### Workstream 3B: Underwriting Products

**Location:** `kernel/src/cyntra/trust/underwriting/`

Implement conservative capital products:

```python
# underwriting.py
@dataclass
class CollateralConfig:
    """Conservative collateral rules."""

    allowlist: list[str]  # ["USDC", "DAI", "ETH"]
    haircuts: dict[str, float]  # {"ETH": 0.20, "USDC": 0.02}
    max_single_asset_pct: float  # e.g., 0.50
    oracle_sources: list[str]  # Price oracle addresses

@dataclass
class CoverageProduct:
    """Bounded coverage offering."""

    product_id: str
    job_family: str
    tier: int
    coverage_limit_usd: float
    premium_bps: int
    deductible_usd: float
    circuit_breaker_threshold: float  # e.g., 0.10 = 10% loss triggers pause
    oracle_failure_policy: str  # "pause" or "use_cached"
```

Tasks:
1. Create collateral configuration schema
2. Implement collateral valuation with haircuts
3. Add oracle integration (price feeds)
4. Create coverage product schema
5. Implement circuit breaker logic
6. Add `cyntra trust underwrite create <config>` CLI
7. Implement fail-closed oracle rules
8. Tests for underwriting logic

### Workstream 3C: Tranching System

**Location:** `kernel/src/cyntra/trust/underwriting/tranches.py`

Implement risk tranching (only if loss data supports):

```python
# tranches.py
@dataclass
class TrancheConfig:
    """Risk tranche configuration."""

    tranche_id: str
    seniority: int  # 0=senior, 1=mezzanine, 2=junior
    attachment_point: float  # e.g., 0.00 for senior
    detachment_point: float  # e.g., 0.05 for senior
    expected_yield_bps: int
    correlation_model: str  # "independent" or "correlated"

class TranchingEngine:
    """Allocate losses across tranches."""

    def calculate_tranche_loss(
        self, total_loss_pct: float, config: TrancheConfig
    ) -> float:
        """Calculate loss absorbed by this tranche."""
```

Tasks:
1. Create tranche configuration schema
2. Implement loss waterfall logic
3. Add correlation model (if data supports)
4. Create tranche pricing based on attachment points
5. Add liquidity mismatch detection
6. Create `cyntra trust tranche simulate <scenario>` CLI
7. Tests for tranching calculations

### Workstream 3D: Governance and Upgrade Safety

**Location:** `kernel/src/cyntra/trust/governance/`

Implement governance controls:

```python
# governance.py
@dataclass
class GovernanceConfig:
    """Protocol governance configuration."""

    pause_authorities: list[str]  # Public keys that can pause
    timelock_hours: int  # For parameter changes
    upgrade_delay_hours: int  # For contract upgrades
    emergency_shutdown_threshold: int  # Multi-sig quorum

@dataclass
class IncidentResponse:
    """Runbook for incident handling."""

    incident_type: str
    severity: str  # "critical", "high", "medium"
    auto_actions: list[str]  # e.g., ["pause_new_tasks"]
    manual_steps: list[str]
    escalation_contacts: list[str]
```

Tasks:
1. Create governance configuration schema
2. Implement pause power with multi-sig
3. Add timelock for parameter changes
4. Create incident response runbooks
5. Implement key management documentation
6. Add `cyntra trust governance pause --reason <msg>` CLI
7. Create audit log for governance actions
8. Tests for governance controls

### Workstream 3E: Job Family Expansion

**Location:** `benchmarks/aegis-net-v2/`

Add new job families with benchmark packs:

```python
# New job families requiring benchmark publication before "high tier"
JOB_FAMILIES = [
    "code_review",      # Phase 1 ✓
    "fab_asset",        # Phase 1 ✓
    "play_session",     # Phase 1 ✓
    "smart_contract_audit",  # New
    "ml_model_training",     # New
    "data_pipeline",         # New
]
```

Tasks:
1. Create `benchmarks/aegis-net-v2/` structure
2. Add smart contract audit job family bundles
3. Add ML model training job family bundles
4. Add data pipeline job family bundles
5. Create replay economics documentation per family
6. Add deterministic harness for each family
7. Publish benchmark packs with expected verdicts
8. Tests for new job families

## Execution Pattern

```
Subagent-driven parallel execution:

Workstream 3A (Loss Curves) ──────┐
Workstream 3B (Underwriting) ─────┤   3B depends on 3A
Workstream 3C (Tranching) ────────┼── 3C depends on 3A, 3B
Workstream 3D (Governance) ───────┤   Independent
Workstream 3E (Expansion) ────────┘   Independent

After all complete:
- Full economic simulation
- Security audit preparation
- Use finishing-a-development-branch
```

## Exit Criteria (Phase 3 Complete)

A credible allocator can underwrite the system with:
- [ ] Measured metrics (dispute rates, loss curves)
- [ ] Clear failure modes + circuit breakers
- [ ] Bounded downside in stress scenarios
- [ ] Published governance runbooks

## Commands

```bash
# Setup worktree
git worktree add .worktrees/aegis-phase-3 -b feature/aegis-phase3-capital

# Run tests
cd .worktrees/aegis-phase-3/kernel
mise run test

# Generate loss curves
cyntra trust economics loss-curve code_review --period 90d

# Simulate tranche losses
cyntra trust tranche simulate --total-loss 0.08 --config tranches.yaml
```

## Key Files

| Component | Path |
|-----------|------|
| Economics | `kernel/src/cyntra/trust/economics/` |
| Underwriting | `kernel/src/cyntra/trust/underwriting/` |
| Governance | `kernel/src/cyntra/trust/governance/` |
| Benchmarks v2 | `benchmarks/aegis-net-v2/` |
| CLI | `kernel/src/cyntra/infra/cli/main.py` |
| Plan | `docs/analysis/aegis-net/three-phase-plan.md` |

## Stress Test Scenarios

From [loop-8-stress-tests](../../docs/analysis/aegis-net/loop-8-stress-tests.md):

1. **Verifier Collusion**: 80% of verifiers rubber-stamp
2. **DA Failure Cascade**: Major storage provider goes offline
3. **Oracle Manipulation**: Price feed compromised
4. **Liquidity Crisis**: Mass redemption requests
5. **Smart Contract Bug**: Critical vulnerability discovered

Each scenario must have documented response and bounded loss.
