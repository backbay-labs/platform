"""
Tests for Aegis Net Phase 2: Verification Market.

Tests cover:
- Task protocol state machine
- Work product validation
- QC random re-verification
- Challenge flow
- Settlement court
- DA obligations
"""

from __future__ import annotations

import pytest
from datetime import UTC, datetime, timedelta

# ============================================================================
# Task Protocol Tests
# ============================================================================


class TestTaskProtocol:
    """Tests for verification task state machine."""

    def test_task_creation(self) -> None:
        """Task is created in OPEN state."""
        from cyntra.trust.protocol.task_protocol import TaskRegistry, TaskState

        registry = TaskRegistry()
        task = registry.create_task(
            bundle_hash="0xabcdef123456",
            tier=1,
            reward_wei=10_000_000_000_000_000,
        )

        assert task.state == TaskState.OPEN
        assert task.bundle_hash == "0xabcdef123456"
        assert task.tier == 1
        assert task.verifier is None
        assert task.task_id.startswith("task_")

    def test_task_claim(self) -> None:
        """Task transitions from OPEN to CLAIMED."""
        from cyntra.trust.protocol.task_protocol import TaskRegistry, TaskState

        registry = TaskRegistry()
        task = registry.create_task(bundle_hash="0xabcdef", tier=0)

        task.claim("verifier_pubkey_123")

        assert task.state == TaskState.CLAIMED
        assert task.verifier == "verifier_pubkey_123"
        assert task.claimed_at is not None
        assert task.deadline is not None

    def test_task_claim_invalid_state(self) -> None:
        """Cannot claim task not in OPEN state."""
        from cyntra.trust.protocol.task_protocol import (
            TaskRegistry,
            TaskState,
            TaskStateError,
        )

        registry = TaskRegistry()
        task = registry.create_task(bundle_hash="0xabcdef", tier=0)
        task.claim("verifier1")

        with pytest.raises(TaskStateError, match="Cannot claim task in state"):
            task.claim("verifier2")

    def test_task_submit_verdict(self) -> None:
        """Task transitions from CLAIMED to SUBMITTED."""
        from cyntra.trust.protocol.task_protocol import (
            TaskRegistry,
            TaskState,
            Verdict,
            VerdictOutcome,
        )

        registry = TaskRegistry()
        task = registry.create_task(bundle_hash="0xabcdef", tier=0)
        task.claim("verifier")

        verdict = Verdict(
            outcome=VerdictOutcome.PASS,
            receipt_hash_verified=True,
            manifest_hash_verified=True,
            gates_checked=3,
            gates_passed=3,
            gates_failed=0,
            verification_time_ms=150.5,
        )

        task.submit(verdict)

        assert task.state == TaskState.SUBMITTED
        assert task.verdict == verdict
        assert task.submitted_at is not None

    def test_task_finalize(self) -> None:
        """Task transitions from SUBMITTED to FINALIZED."""
        from cyntra.trust.protocol.task_protocol import (
            TaskRegistry,
            TaskState,
            Verdict,
            VerdictOutcome,
        )

        registry = TaskRegistry()
        task = registry.create_task(bundle_hash="0xabcdef", tier=0)
        task.claim("verifier")
        task.submit(
            Verdict(
                outcome=VerdictOutcome.PASS,
                receipt_hash_verified=True,
                manifest_hash_verified=True,
                gates_checked=1,
                gates_passed=1,
                gates_failed=0,
                verification_time_ms=100,
            )
        )

        task.finalize()

        assert task.state == TaskState.FINALIZED
        assert task.finalized_at is not None

    def test_task_dispute(self) -> None:
        """Task transitions from SUBMITTED to DISPUTED."""
        from cyntra.trust.protocol.task_protocol import (
            TaskRegistry,
            TaskState,
            Verdict,
            VerdictOutcome,
        )

        registry = TaskRegistry()
        task = registry.create_task(bundle_hash="0xabcdef", tier=0)
        task.claim("verifier")
        task.submit(
            Verdict(
                outcome=VerdictOutcome.PASS,
                receipt_hash_verified=True,
                manifest_hash_verified=True,
                gates_checked=1,
                gates_passed=1,
                gates_failed=0,
                verification_time_ms=100,
            )
        )

        task.dispute()

        assert task.state == TaskState.DISPUTED

    def test_task_slash_from_claimed(self) -> None:
        """Task can be slashed from CLAIMED state (liveness failure)."""
        from cyntra.trust.protocol.task_protocol import TaskRegistry, TaskState

        registry = TaskRegistry()
        task = registry.create_task(bundle_hash="0xabcdef", tier=0)
        task.claim("verifier")

        task.slash("Liveness deadline exceeded")

        assert task.state == TaskState.SLASHED
        assert task.slashed_at is not None
        assert "Liveness" in (task.slash_reason or "")

    def test_task_slash_from_disputed(self) -> None:
        """Task can be slashed from DISPUTED state (mismatch)."""
        from cyntra.trust.protocol.task_protocol import (
            TaskRegistry,
            TaskState,
            Verdict,
            VerdictOutcome,
        )

        registry = TaskRegistry()
        task = registry.create_task(bundle_hash="0xabcdef", tier=0)
        task.claim("verifier")
        task.submit(
            Verdict(
                outcome=VerdictOutcome.PASS,
                receipt_hash_verified=True,
                manifest_hash_verified=True,
                gates_checked=1,
                gates_passed=1,
                gates_failed=0,
                verification_time_ms=100,
            )
        )
        task.dispute()

        task.slash("Challenge upheld: verdict mismatch")

        assert task.state == TaskState.SLASHED

    def test_task_registry_operations(self) -> None:
        """TaskRegistry CRUD operations work correctly."""
        from cyntra.trust.protocol.task_protocol import TaskRegistry, TaskState

        registry = TaskRegistry()

        # Create tasks
        task1 = registry.create_task(bundle_hash="0xaaa", tier=0)
        task2 = registry.create_task(bundle_hash="0xbbb", tier=1)

        # Get task
        assert registry.get_task(task1.task_id) == task1

        # Get by bundle
        assert len(registry.get_tasks_for_bundle("0xaaa")) == 1

        # Get open tasks
        open_tasks = registry.get_open_tasks()
        assert len(open_tasks) == 2

        # Claim and check
        registry.claim_task(task1.task_id, "verifier1")
        open_tasks = registry.get_open_tasks()
        assert len(open_tasks) == 1

        # Get by verifier
        assert len(registry.get_tasks_for_verifier("verifier1")) == 1


class TestVerdict:
    """Tests for verdict serialization."""

    def test_verdict_to_dict_from_dict(self) -> None:
        """Verdict round-trips through dict."""
        from cyntra.trust.protocol.task_protocol import Verdict, VerdictOutcome

        original = Verdict(
            outcome=VerdictOutcome.PASS,
            receipt_hash_verified=True,
            manifest_hash_verified=True,
            gates_checked=5,
            gates_passed=4,
            gates_failed=1,
            verification_time_ms=250.0,
            transcript_hash="0xabc123",
            notes="Test verdict",
        )

        data = original.to_dict()
        restored = Verdict.from_dict(data)

        assert restored.outcome == original.outcome
        assert restored.gates_checked == original.gates_checked
        assert restored.transcript_hash == original.transcript_hash


# ============================================================================
# Work Product Tests
# ============================================================================


class TestWorkProducts:
    """Tests for tier-dependent work products."""

    def test_tier0_work_product(self) -> None:
        """T0 work product validates hash checks."""
        from cyntra.trust.protocol.work_products import Tier0WorkProduct, WorkProductValidator

        wp = Tier0WorkProduct(
            receipt_hash_verified=True,
            manifest_hash_verified=True,
            verification_time_ms=50.0,
            bundle_hash="0xabcdef",
            verifier_pubkey="verifier123",
        )

        assert wp.is_valid
        assert wp.compute_commitment().startswith("0x")

        validator = WorkProductValidator()
        result = validator.validate_t0(wp)
        assert result.valid

    def test_tier0_invalid(self) -> None:
        """T0 with failed hash check is invalid."""
        from cyntra.trust.protocol.work_products import Tier0WorkProduct, WorkProductValidator

        wp = Tier0WorkProduct(
            receipt_hash_verified=False,  # Failed
            manifest_hash_verified=True,
            verification_time_ms=50.0,
            bundle_hash="0xabcdef",
            verifier_pubkey="verifier123",
        )

        assert not wp.is_valid

        validator = WorkProductValidator()
        result = validator.validate_t0(wp)
        assert not result.valid
        assert "Receipt hash not verified" in result.errors

    def test_tier1_work_product(self) -> None:
        """T1 work product includes gate replays."""
        from cyntra.trust.protocol.work_products import (
            Tier0WorkProduct,
            Tier1WorkProduct,
            GateReplayResult,
            GateOutcome,
            WorkProductValidator,
        )

        t0 = Tier0WorkProduct(
            receipt_hash_verified=True,
            manifest_hash_verified=True,
            verification_time_ms=50.0,
            bundle_hash="0xabcdef",
            verifier_pubkey="verifier123",
        )

        gate_results = [
            GateReplayResult(
                gate_id="gate1",
                gate_type="pytest",
                original_outcome=GateOutcome.PASS,
                replayed_outcome=GateOutcome.PASS,
                match=True,
                replay_time_ms=100.0,
            ),
            GateReplayResult(
                gate_id="gate2",
                gate_type="mypy",
                original_outcome=GateOutcome.PASS,
                replayed_outcome=GateOutcome.PASS,
                match=True,
                replay_time_ms=50.0,
            ),
        ]

        wp = Tier1WorkProduct(
            tier0=t0,
            gates_replayed=gate_results,
            replay_transcript_hash="0x123456",
            total_replay_time_ms=150.0,
            bundle_hash="0xabcdef",
            verifier_pubkey="verifier123",
        )

        assert wp.is_valid
        assert wp.all_gates_match
        assert wp.gates_matched == 2

        validator = WorkProductValidator()
        result = validator.validate_t1(wp)
        assert result.valid

    def test_tier1_mismatch(self) -> None:
        """T1 with gate mismatch is invalid."""
        from cyntra.trust.protocol.work_products import (
            Tier0WorkProduct,
            Tier1WorkProduct,
            GateReplayResult,
            GateOutcome,
            WorkProductValidator,
        )

        t0 = Tier0WorkProduct(
            receipt_hash_verified=True,
            manifest_hash_verified=True,
            verification_time_ms=50.0,
            bundle_hash="0xabcdef",
            verifier_pubkey="verifier123",
        )

        gate_results = [
            GateReplayResult(
                gate_id="gate1",
                gate_type="pytest",
                original_outcome=GateOutcome.PASS,
                replayed_outcome=GateOutcome.FAIL,  # Mismatch
                match=False,
                replay_time_ms=100.0,
            ),
        ]

        wp = Tier1WorkProduct(
            tier0=t0,
            gates_replayed=gate_results,
            replay_transcript_hash="0x123456",
            total_replay_time_ms=100.0,
            bundle_hash="0xabcdef",
            verifier_pubkey="verifier123",
        )

        assert not wp.is_valid
        assert wp.gates_mismatched == 1

        validator = WorkProductValidator()
        result = validator.validate_t1(wp)
        assert not result.valid

    def test_generate_checklist(self) -> None:
        """Checklists are generated for each tier."""
        from cyntra.trust.protocol.work_products import generate_checklist

        checklist_t0 = generate_checklist(0)
        checklist_t1 = generate_checklist(1)
        checklist_t2 = generate_checklist(2)

        assert len(checklist_t0) >= 4
        assert len(checklist_t1) > len(checklist_t0)
        assert len(checklist_t2) > len(checklist_t1)


# ============================================================================
# QC Tests
# ============================================================================


class TestQualityControl:
    """Tests for random re-verification QC."""

    def test_qc_selection_deterministic(self) -> None:
        """QC selection is deterministic with seed."""
        from cyntra.trust.protocol.qc import QualityController, ReVerificationConfig
        from cyntra.trust.protocol.task_protocol import (
            TaskRegistry,
            Verdict,
            VerdictOutcome,
        )

        config = ReVerificationConfig(sample_rate=0.5)
        registry = TaskRegistry()
        qc = QualityController(config=config, task_registry=registry)

        # Create finalized tasks
        for i in range(10):
            task = registry.create_task(bundle_hash=f"0x{i:04x}", tier=0)
            task.claim(f"verifier{i}")
            task.submit(
                Verdict(
                    outcome=VerdictOutcome.PASS,
                    receipt_hash_verified=True,
                    manifest_hash_verified=True,
                    gates_checked=1,
                    gates_passed=1,
                    gates_failed=0,
                    verification_time_ms=100,
                )
            )
            task.finalize()

        # Same seed produces same selection
        result1 = qc.select_for_reverification(seed=42)
        result2 = qc.select_for_reverification(seed=42)

        assert len(result1.selected_tasks) == len(result2.selected_tasks)
        assert [t.task_id for t in result1.selected_tasks] == [
            t.task_id for t in result2.selected_tasks
        ]

    def test_mismatch_detection(self) -> None:
        """QC detects verdict mismatches."""
        from cyntra.trust.protocol.qc import QualityController, MismatchType
        from cyntra.trust.protocol.task_protocol import Verdict, VerdictOutcome

        qc = QualityController()

        original = Verdict(
            outcome=VerdictOutcome.PASS,
            receipt_hash_verified=True,
            manifest_hash_verified=True,
            gates_checked=3,
            gates_passed=3,
            gates_failed=0,
            verification_time_ms=100,
        )

        reverified = Verdict(
            outcome=VerdictOutcome.FAIL,  # Different outcome
            receipt_hash_verified=True,
            manifest_hash_verified=True,
            gates_checked=3,
            gates_passed=2,
            gates_failed=1,
            verification_time_ms=110,
        )

        match, mismatch_type, details = qc.check_for_mismatch(original, reverified)

        assert not match
        assert mismatch_type == MismatchType.OUTCOME_MISMATCH
        assert "pass" in (details or "").lower()
        assert "fail" in (details or "").lower()

    def test_matching_verdicts(self) -> None:
        """QC confirms matching verdicts."""
        from cyntra.trust.protocol.qc import QualityController
        from cyntra.trust.protocol.task_protocol import Verdict, VerdictOutcome

        qc = QualityController()

        original = Verdict(
            outcome=VerdictOutcome.PASS,
            receipt_hash_verified=True,
            manifest_hash_verified=True,
            gates_checked=3,
            gates_passed=3,
            gates_failed=0,
            verification_time_ms=100,
        )

        reverified = Verdict(
            outcome=VerdictOutcome.PASS,
            receipt_hash_verified=True,
            manifest_hash_verified=True,
            gates_checked=3,
            gates_passed=3,
            gates_failed=0,
            verification_time_ms=95,  # Slight time difference OK
        )

        match, mismatch_type, details = qc.check_for_mismatch(original, reverified)

        assert match
        assert mismatch_type is None


# ============================================================================
# Challenge Tests
# ============================================================================


class TestChallenges:
    """Tests for challenge flow."""

    def test_challenge_submission(self) -> None:
        """Challenge can be submitted against a task."""
        from cyntra.trust.protocol.challenges import (
            ChallengeRegistry,
            ChallengeEvidence,
            ChallengeStatus,
        )

        registry = ChallengeRegistry()

        evidence = ChallengeEvidence(
            evidence_hash="0xevidencehash123",
            description="Verdict is incorrect",
        )

        challenge = registry.submit_challenge(
            task_id="task_12345",
            challenger="challenger_pubkey",
            evidence=evidence,
        )

        assert challenge.status == ChallengeStatus.PENDING
        assert challenge.challenger == "challenger_pubkey"
        assert challenge.challenge_id.startswith("ch_")
        assert challenge.challenge_bond_wei > 0

    def test_challenge_uphold(self) -> None:
        """Upheld challenge rewards challenger."""
        from cyntra.trust.protocol.challenges import (
            ChallengeRegistry,
            ChallengeEvidence,
            ChallengeStatus,
        )

        registry = ChallengeRegistry()

        evidence = ChallengeEvidence(evidence_hash="0xevidence")
        challenge = registry.submit_challenge(
            task_id="task_123",
            challenger="challenger",
            evidence=evidence,
        )

        resolved = registry.resolve_challenge(
            challenge_id=challenge.challenge_id,
            upheld=True,
            reason="Evidence verified",
            arbiter="arbiter_key",
        )

        assert resolved.status == ChallengeStatus.UPHELD
        assert resolved.payout_wei > 0

    def test_challenge_reject(self) -> None:
        """Rejected challenge forfeits bond."""
        from cyntra.trust.protocol.challenges import (
            ChallengeRegistry,
            ChallengeEvidence,
            ChallengeStatus,
        )

        registry = ChallengeRegistry()

        evidence = ChallengeEvidence(evidence_hash="0xevidence")
        challenge = registry.submit_challenge(
            task_id="task_123",
            challenger="challenger",
            evidence=evidence,
        )

        resolved = registry.resolve_challenge(
            challenge_id=challenge.challenge_id,
            upheld=False,
            reason="Evidence does not support claim",
        )

        assert resolved.status == ChallengeStatus.REJECTED
        assert resolved.payout_wei == 0


# ============================================================================
# DA Obligation Tests
# ============================================================================


class TestDAObligations:
    """Tests for data availability obligations."""

    def test_obligation_creation(self) -> None:
        """DA obligation is created with computed expiry."""
        from cyntra.trust.availability.obligation import AvailabilityObligation

        obligation = AvailabilityObligation(
            bundle_hash="0xbundle123",
            availability_window_hours=72,
            min_fetchers=3,
            storage_uris=["file:///path/to/bundle", "ipfs://Qm..."],
            da_bond_wei=100_000_000_000_000_000,
        )

        assert obligation.obligation_id.startswith("ob_")
        assert not obligation.is_expired
        assert obligation.expires_at > obligation.created_at

    def test_bond_registry(self) -> None:
        """DA bond registry tracks bonds."""
        from cyntra.trust.availability.obligation import (
            AvailabilityObligation,
            AvailabilityStatus,
            DABondRegistry,
        )

        registry = DABondRegistry()

        obligation = AvailabilityObligation(
            bundle_hash="0xbundle",
            availability_window_hours=72,
            min_fetchers=3,
            storage_uris=["file:///path"],
            da_bond_wei=100_000_000_000_000_000,
        )

        record = registry.register_bond(obligation, provider="provider_pubkey")

        assert record.status == AvailabilityStatus.ACTIVE
        assert registry.total_bonded_wei == 100_000_000_000_000_000

        # Slash bond
        slashed = registry.slash_bond(obligation.obligation_id, "DA failure")
        assert slashed is not None
        assert slashed.status == AvailabilityStatus.SLASHED

    def test_availability_check_result(self) -> None:
        """Availability check aggregates fetcher results."""
        from datetime import UTC, datetime
        from cyntra.trust.availability.obligation import (
            AvailabilityCheck,
            FetcherResult,
        )

        fetchers = [
            FetcherResult(
                fetcher_id="local",
                success=True,
                latency_ms=10.0,
                content_hash_verified=True,
            ),
            FetcherResult(
                fetcher_id="ipfs",
                success=True,
                latency_ms=200.0,
            ),
            FetcherResult(
                fetcher_id="s3",
                success=False,
                latency_ms=500.0,
                error="Timeout",
            ),
        ]

        check = AvailabilityCheck(
            obligation_id="ob_123",
            bundle_hash="0xbundle",
            checked_at=datetime.now(UTC),
            fetchers=fetchers,
            required_fetchers=2,
        )

        assert check.available  # 2 succeeded, 2 required
        assert check.successful_fetchers == 2
        assert check.hash_verified  # One fetcher verified
        assert check.mean_latency_ms == 105.0  # (10 + 200) / 2


# ============================================================================
# Settlement Court Tests
# ============================================================================


class TestSettlementCourt:
    """Tests for settlement court."""

    def test_escrow_operations(self) -> None:
        """Escrow deposits and withdrawals work."""
        from cyntra.trust.settlement.court import SettlementCourt

        court = SettlementCourt()

        # Deposit
        account = court.deposit("user123", 1_000_000)
        assert account.balance_wei == 1_000_000

        # Check balance
        assert court.get_balance("user123") == 1_000_000

    def test_settlement_blocking(self) -> None:
        """DA failure blocks settlement."""
        from cyntra.trust.settlement.court import SettlementCourt

        court = SettlementCourt()

        court.block_settlement("task_123", "DA failure detected")
        assert court.is_settlement_blocked("task_123")

        court.unblock_settlement("task_123")
        assert not court.is_settlement_blocked("task_123")

    def test_court_config(self) -> None:
        """Court configuration is correct."""
        from cyntra.trust.settlement.court import CourtConfig, CourtType

        config = CourtConfig(
            court_type=CourtType.OFFCHAIN,
            arbiter_pubkey="arbiter_key",
            settlement_delay_hours=24,
        )

        assert config.court_type == CourtType.OFFCHAIN
        assert config.arbiter_pubkey == "arbiter_key"


# ============================================================================
# Integration Tests
# ============================================================================


class TestPhase2Integration:
    """Integration tests for Phase 2 components."""

    def test_full_verification_flow(self) -> None:
        """Complete verification flow from task creation to finalization."""
        from cyntra.trust.protocol.task_protocol import (
            TaskRegistry,
            TaskState,
            Verdict,
            VerdictOutcome,
        )
        from cyntra.trust.settlement.court import SettlementCourt

        # Create infrastructure
        registry = TaskRegistry()
        court = SettlementCourt(task_registry=registry)

        # Create task
        task = registry.create_task(
            bundle_hash="0xbundle123",
            tier=1,
            reward_wei=10_000_000_000_000_000,
            stake_wei=100_000_000_000_000_000,
        )

        # Claim
        task.claim("verifier_pubkey")
        assert task.state == TaskState.CLAIMED

        # Submit verdict
        verdict = Verdict(
            outcome=VerdictOutcome.PASS,
            receipt_hash_verified=True,
            manifest_hash_verified=True,
            gates_checked=5,
            gates_passed=5,
            gates_failed=0,
            verification_time_ms=500.0,
        )
        task.submit(verdict)
        assert task.state == TaskState.SUBMITTED

        # In real flow, would wait for challenge period
        # Then finalize
        task.finalize()
        assert task.state == TaskState.FINALIZED

    def test_challenge_dispute_flow(self) -> None:
        """Challenge causes dispute and resolution."""
        from cyntra.trust.protocol.task_protocol import (
            TaskRegistry,
            TaskState,
            Verdict,
            VerdictOutcome,
        )
        from cyntra.trust.protocol.challenges import (
            ChallengeRegistry,
            ChallengeEvidence,
            ChallengeStatus,
        )

        registry = TaskRegistry()
        challenge_registry = ChallengeRegistry(task_registry=registry)

        # Create and submit task
        task = registry.create_task(bundle_hash="0xbundle", tier=0)
        task.claim("verifier")
        task.submit(
            Verdict(
                outcome=VerdictOutcome.PASS,
                receipt_hash_verified=True,
                manifest_hash_verified=True,
                gates_checked=1,
                gates_passed=1,
                gates_failed=0,
                verification_time_ms=100,
            )
        )

        # Submit challenge
        challenge = challenge_registry.submit_challenge(
            task_id=task.task_id,
            challenger="challenger_pubkey",
            evidence=ChallengeEvidence(
                evidence_hash="0xevidence",
                description="Verdict is wrong",
            ),
        )

        assert task.state == TaskState.DISPUTED
        assert challenge.status == ChallengeStatus.PENDING

        # Resolve challenge (reject)
        challenge_registry.resolve_challenge(
            challenge.challenge_id,
            upheld=False,
            reason="Evidence insufficient",
        )

        assert challenge.status == ChallengeStatus.REJECTED
        # Task would be finalized by court in real flow
