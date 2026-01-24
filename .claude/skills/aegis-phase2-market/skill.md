# Aegis Net Phase 2: Verification Market

> **Data availability, task protocol, challenger incentives, settlement court**

## Overview

Turn the evidence substrate into a functioning market where verifiers and challengers exist economically, and where the protocol does not rot into rubber-stamping.

**Duration:** 6-8 weeks equivalent work
**Working directory:** `.worktrees/aegis-phase-2`
**Branch:** `feature/aegis-phase2-market`

## Prerequisites

- Phase 1 exit criteria met:
  - 50+ bundles in corpus
  - Verifier harness for 3+ job families
  - Published distributions

## Workstreams (Execute in Parallel with Subagents)

### Workstream 2A: Data Availability Layer

**Location:** `kernel/src/cyntra/trust/availability/`

Implement bundle availability obligations:

```python
# da_obligation.py
@dataclass
class AvailabilityObligation:
    """Bundle availability requirements."""

    bundle_hash: str
    availability_window_hours: int  # e.g., 72 hours
    min_fetchers: int  # e.g., 3 independent fetchers
    storage_uris: list[str]  # IPFS, S3, Arweave
    da_bond_wei: int  # Collateral for DA guarantee
    created_at: datetime
    expires_at: datetime

@dataclass
class AvailabilityCheck:
    """Result of multi-fetcher availability check."""

    bundle_hash: str
    checked_at: datetime
    fetchers: list[FetcherResult]
    available: bool  # All fetchers succeeded
    latency_ms: dict[str, float]
```

Tasks:
1. Create `AvailabilityObligation` schema
2. Implement multi-fetcher availability checker
3. Add DA bond tracking (in-memory or DB)
4. Create `cyntra trust check-da <bundle>` CLI
5. Add DA failure detection (triggers bond slash)
6. Implement fail-closed behavior (DA failure blocks settlement)
7. Tests for DA obligations

### Workstream 2B: Verifier Task Protocol

**Location:** `kernel/src/cyntra/trust/protocol/`

Implement verification task state machine:

```python
# task_protocol.py
class TaskState(Enum):
    OPEN = "open"          # Available for claiming
    CLAIMED = "claimed"    # Verifier has claimed, clock running
    SUBMITTED = "submitted"  # Verifier submitted verdict
    FINALIZED = "finalized"  # Verdict accepted, payout ready
    DISPUTED = "disputed"   # Challenge in progress
    SLASHED = "slashed"    # Verifier failed (liveness or mismatch)

@dataclass
class VerificationTask:
    """A verification task in the protocol."""

    task_id: str
    bundle_hash: str
    tier: int  # 0=spot-check, 1=full replay, 2=multi-verifier
    state: TaskState
    verifier: str | None  # Public key of claimer
    claimed_at: datetime | None
    deadline: datetime | None  # Liveness deadline
    verdict: Verdict | None
    submitted_at: datetime | None
    finalized_at: datetime | None
```

Tasks:
1. Create `TaskState` enum and `VerificationTask` dataclass
2. Implement state machine transitions with validation
3. Add liveness rules (only claimed tasks slashable)
4. Create task registry (DB-backed)
5. Add `cyntra trust task claim <id>` CLI
6. Add `cyntra trust task submit <id> --verdict <path>` CLI
7. Implement task expiry and auto-slash
8. Tests for state machine

### Workstream 2C: Verifier Work Product Requirements

**Location:** `kernel/src/cyntra/trust/protocol/work_products.py`

Define tier-dependent verification deliverables:

```python
# work_products.py
@dataclass
class Tier0WorkProduct:
    """Spot-check: hash verification only."""

    receipt_hash_verified: bool
    manifest_hash_verified: bool
    verification_time_ms: float

@dataclass
class Tier1WorkProduct:
    """Full replay: gate re-execution."""

    tier0: Tier0WorkProduct
    gates_replayed: list[GateReplayResult]
    replay_transcript_hash: str
    total_replay_time_ms: float

@dataclass
class Tier2WorkProduct:
    """Multi-verifier: quorum with anti-correlation."""

    tier1_results: list[Tier1WorkProduct]
    quorum_size: int
    agreement_ratio: float
    verifier_pubkeys: list[str]
```

Tasks:
1. Create work product dataclasses for each tier
2. Add work product validation logic
3. Create `cyntra trust workproduct validate <path>` CLI
4. Implement transcript commitment generation
5. Add checklist generation for manual verification
6. Tests for work product validation

### Workstream 2D: Re-verification Quality Control

**Location:** `kernel/src/cyntra/trust/protocol/qc.py`

Implement random re-verification with penalties:

```python
# qc.py
@dataclass
class ReVerificationConfig:
    """Quality control configuration."""

    sample_rate: float  # e.g., 0.05 = 5% of PASS verdicts
    mismatch_penalty_wei: int
    anti_correlation_window_hours: int  # Prevent same verifier
    min_re_verifiers: int  # For T2+ quorum

class QualityController:
    """Random re-verification of PASS verdicts."""

    def select_for_reverification(self, finalized_tasks: list) -> list:
        """Select random sample for QC."""

    def check_for_mismatch(self, original: Verdict, reverified: Verdict) -> bool:
        """Detect rubber-stamping."""
```

Tasks:
1. Create QC configuration schema
2. Implement random sampling for re-verification
3. Add mismatch detection and penalty logic
4. Implement anti-correlation constraints for T2+ quorum
5. Create `cyntra trust qc run --sample-rate 0.05` CLI
6. Add QC report generation
7. Tests for QC logic

### Workstream 2E: Challenger Incentives

**Location:** `kernel/src/cyntra/trust/protocol/challenges.py`

Implement challenge economics:

```python
# challenges.py
@dataclass
class ChallengeConfig:
    """Challenge incentive configuration."""

    challenge_bond_wei: int  # Spam prevention
    reward_multiplier: float  # e.g., 2x bond on success
    challenge_window_hours: int
    max_challenges_per_task: int

@dataclass
class Challenge:
    """A challenge against a verification verdict."""

    challenge_id: str
    task_id: str
    challenger: str  # Public key
    challenge_bond_wei: int
    evidence_hash: str  # Hash of challenger's evidence bundle
    status: ChallengeStatus  # pending, upheld, rejected
    created_at: datetime
    resolved_at: datetime | None
    payout_wei: int | None
```

Tasks:
1. Create challenge schema and configuration
2. Implement challenge submission logic
3. Add challenge bond escrow (in-memory or DB)
4. Create challenge resolution logic
5. Implement reward distribution on successful challenge
6. Add `cyntra trust challenge submit <task> --evidence <path>` CLI
7. Tests for challenge flow

### Workstream 2F: Settlement Court

**Location:** `kernel/src/cyntra/trust/settlement/`

Implement single-court settlement:

```python
# court.py
@dataclass
class CourtConfig:
    """Settlement court configuration."""

    court_type: str  # "offchain", "ethereum", "solana"
    escrow_address: str | None  # For on-chain
    arbiter_pubkey: str | None  # For off-chain
    finality_blocks: int  # For on-chain

class SettlementCourt:
    """Single authoritative court for disputes and payouts."""

    def finalize_verdict(self, task: VerificationTask) -> SettlementReceipt:
        """Finalize verdict and trigger payout."""

    def resolve_dispute(self, challenge: Challenge) -> DisputeResolution:
        """Resolve challenge and distribute funds."""
```

Tasks:
1. Create court configuration schema
2. Implement off-chain settlement (first iteration)
3. Add settlement receipt generation
4. Implement dispute resolution flow
5. Create `cyntra trust settle <task>` CLI
6. Add settlement audit log
7. Tests for settlement flow
8. (Optional) Ethereum escrow contract integration

## Execution Pattern

```
Subagent-driven parallel execution:

Workstream 2A (DA Layer) ─────────┐
Workstream 2B (Task Protocol) ────┤
Workstream 2C (Work Products) ────┼── Run in parallel (mostly)
Workstream 2D (QC) ───────────────┤   2D depends on 2B
Workstream 2E (Challenges) ───────┤   2E depends on 2B
Workstream 2F (Settlement) ───────┘   2F depends on 2B, 2E

After all complete:
- Integration testing with mock scenarios
- Use finishing-a-development-branch
```

## Exit Criteria (Gate to Phase 3)

- [ ] Challenger participation exists (not altruism)
- [ ] Verifier rubber-stamping is detected and punished
- [ ] DA failures prevent settlement finality (fail-closed)
- [ ] Dispute rates by tier are measured and stable enough to model

## Commands

```bash
# Setup worktree
git worktree add .worktrees/aegis-phase-2 -b feature/aegis-phase2-market

# Run tests
cd .worktrees/aegis-phase-2/kernel
mise run test

# Test verification flow
cyntra trust task claim <id>
cyntra trust task submit <id> --verdict verdict.json
cyntra trust settle <id>
```

## Key Files

| Component | Path |
|-----------|------|
| DA Layer | `kernel/src/cyntra/trust/availability/` |
| Protocol | `kernel/src/cyntra/trust/protocol/` |
| Settlement | `kernel/src/cyntra/trust/settlement/` |
| CLI | `kernel/src/cyntra/infra/cli/main.py` |
| Plan | `docs/analysis/aegis-net/three-phase-plan.md` |
