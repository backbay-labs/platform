"""
Tests for Aegis Net Phase 3: Economics module.

Tests cover:
- Loss curve modeling and interpolation
- Premium schedule calculations
- Dispute rate metrics
- Historical loss aggregation
- Pricing engine operations
"""

from __future__ import annotations

import pytest
from datetime import UTC, datetime, timedelta

from cyntra.trust.economics.loss_curves import (
    LossCurveData,
    LossCurvePoint,
    PremiumSchedule,
    PremiumTier,
    compute_expected_loss,
    interpolate_loss_rate,
)
from cyntra.trust.economics.pricing import (
    DisputeOutcome,
    DisputeRateMetrics,
    DisputeRecord,
    HistoricalLossAggregator,
    JobFamilyPricing,
    PricingConfig,
    PricingEngine,
)


class TestLossCurveData:
    """Tests for LossCurveData."""

    def test_create_loss_curve(self) -> None:
        """Loss curve can be created with points."""
        curve = LossCurveData(
            curve_id="test_curve",
            tier=1,
            job_family="smart_contract_audit",
        )

        curve.add_point(LossCurvePoint(horizon_days=7, loss_rate_bps=30))
        curve.add_point(LossCurvePoint(horizon_days=30, loss_rate_bps=50))
        curve.add_point(LossCurvePoint(horizon_days=90, loss_rate_bps=80))

        assert len(curve.points) == 3
        assert curve.horizons == [7, 30, 90]
        assert curve.max_horizon == 90

    def test_get_loss_rate_at_horizon(self) -> None:
        """Can get exact loss rate at a horizon."""
        curve = LossCurveData(
            curve_id="test_curve",
            tier=1,
            job_family="test",
        )
        curve.add_point(LossCurvePoint(horizon_days=30, loss_rate_bps=50))

        assert curve.get_loss_rate_at_horizon(30) == 0.005
        assert curve.get_loss_rate_at_horizon(7) is None

    def test_loss_curve_point_properties(self) -> None:
        """LossCurvePoint properties work correctly."""
        point = LossCurvePoint(
            horizon_days=30,
            loss_rate_bps=150,
            confidence_lower_bps=100,
            confidence_upper_bps=200,
            sample_size=1000,
        )

        assert point.loss_rate == 0.015
        assert point.confidence_interval == (0.01, 0.02)

    def test_loss_curve_serialization(self) -> None:
        """Loss curve round-trips through dict."""
        curve = LossCurveData(
            curve_id="test",
            tier=0,
            job_family="test_family",
            base_loss_rate_bps=100,
        )
        curve.add_point(LossCurvePoint(horizon_days=30, loss_rate_bps=50))

        data = curve.to_dict()
        restored = LossCurveData.from_dict(data)

        assert restored.curve_id == curve.curve_id
        assert restored.tier == curve.tier
        assert len(restored.points) == 1
        assert restored.base_loss_rate_bps == 100


class TestInterpolateLossRate:
    """Tests for loss rate interpolation."""

    def test_interpolate_between_points(self) -> None:
        """Interpolation works between curve points."""
        curve = LossCurveData(curve_id="test", tier=0, job_family="test")
        curve.add_point(LossCurvePoint(horizon_days=7, loss_rate_bps=30))
        curve.add_point(LossCurvePoint(horizon_days=30, loss_rate_bps=90))

        # Midpoint between 7 and 30 days
        rate_15 = interpolate_loss_rate(curve, 15)
        # Linear interpolation: 30 + (90-30) * (15-7)/(30-7) = 30 + 60 * 8/23 ≈ 50.87
        assert 0.004 < rate_15 < 0.006

    def test_interpolate_exact_point(self) -> None:
        """Interpolation returns exact value at curve point."""
        curve = LossCurveData(curve_id="test", tier=0, job_family="test")
        curve.add_point(LossCurvePoint(horizon_days=30, loss_rate_bps=50))

        rate = interpolate_loss_rate(curve, 30)
        assert rate == 0.005

    def test_extrapolate_below_minimum(self) -> None:
        """Extrapolation below minimum horizon scales down."""
        curve = LossCurveData(curve_id="test", tier=0, job_family="test")
        curve.add_point(LossCurvePoint(horizon_days=30, loss_rate_bps=60))

        rate = interpolate_loss_rate(curve, 15)
        # Should be less than 30-day rate
        assert rate < 0.006

    def test_extrapolate_above_maximum(self) -> None:
        """Extrapolation above maximum horizon applies tail risk."""
        curve = LossCurveData(
            curve_id="test",
            tier=0,
            job_family="test",
            tail_risk_factor=1.5,
        )
        curve.add_point(LossCurvePoint(horizon_days=30, loss_rate_bps=60))

        rate = interpolate_loss_rate(curve, 60)
        # Should be more than 30-day rate due to tail risk
        assert rate > 0.006

    def test_empty_curve_returns_base_rate(self) -> None:
        """Empty curve returns base loss rate."""
        curve = LossCurveData(
            curve_id="test",
            tier=0,
            job_family="test",
            base_loss_rate_bps=100,
        )

        rate = interpolate_loss_rate(curve, 30)
        assert rate == 0.01


class TestComputeExpectedLoss:
    """Tests for expected loss computation."""

    def test_compute_expected_loss(self) -> None:
        """Expected loss is computed correctly."""
        curve = LossCurveData(curve_id="test", tier=0, job_family="test")
        curve.add_point(LossCurvePoint(horizon_days=30, loss_rate_bps=100))  # 1%

        coverage = 1_000_000_000_000_000_000  # 1 ETH
        expected, lower, upper = compute_expected_loss(curve, coverage, 30)

        # Expected loss = 1% of 1 ETH = 0.01 ETH
        assert expected == 10_000_000_000_000_000  # 0.01 ETH
        assert lower < expected
        assert upper > expected


class TestPremiumSchedule:
    """Tests for PremiumSchedule."""

    def test_create_premium_schedule(self) -> None:
        """Premium schedule can be created with tiers."""
        schedule = PremiumSchedule(
            schedule_id="test_schedule",
            job_family="test_family",
        )
        schedule.add_tier(PremiumTier(
            tier_name="basic",
            base_rate_bps=100,  # 1%
            min_coverage_wei=100_000_000_000_000_000,  # 0.1 ETH
        ))

        tier = schedule.get_tier("basic")
        assert tier is not None
        assert tier.base_rate == 0.01

    def test_calculate_premium(self) -> None:
        """Premium calculation is correct."""
        schedule = PremiumSchedule(
            schedule_id="test",
            job_family="test",
        )
        schedule.add_tier(PremiumTier(
            tier_name="standard",
            base_rate_bps=100,  # 1%
        ))

        coverage = 1_000_000_000_000_000_000  # 1 ETH
        premium = schedule.calculate_premium("standard", coverage)

        # 1% of 1 ETH = 0.01 ETH
        assert premium == 10_000_000_000_000_000

    def test_volume_discount(self) -> None:
        """Volume discount is applied correctly."""
        schedule = PremiumSchedule(
            schedule_id="test",
            job_family="test",
            volume_discount_threshold=10,
            volume_discount_rate=0.8,  # 20% discount
        )
        schedule.add_tier(PremiumTier(tier_name="basic", base_rate_bps=100))

        coverage = 1_000_000_000_000_000_000  # 1 ETH
        premium_no_discount = schedule.calculate_premium("basic", coverage, task_count=5)
        premium_with_discount = schedule.calculate_premium("basic", coverage, task_count=15)

        assert premium_with_discount < premium_no_discount
        assert premium_with_discount == int(premium_no_discount * 0.8)

    def test_premium_below_minimum_raises(self) -> None:
        """Coverage below minimum raises error."""
        schedule = PremiumSchedule(schedule_id="test", job_family="test")
        schedule.add_tier(PremiumTier(
            tier_name="basic",
            base_rate_bps=100,
            min_coverage_wei=1_000_000_000_000_000_000,  # 1 ETH min
        ))

        with pytest.raises(ValueError, match="below minimum"):
            schedule.calculate_premium("basic", 100_000_000_000_000_000)  # 0.1 ETH


class TestDisputeRateMetrics:
    """Tests for DisputeRateMetrics."""

    def test_metrics_properties(self) -> None:
        """Metrics properties are computed correctly."""
        metrics = DisputeRateMetrics(
            period_start=datetime.now(UTC) - timedelta(days=30),
            period_end=datetime.now(UTC),
            tier=1,
            job_family="test",
            total_tasks=1000,
            disputed_tasks=20,
            upheld_disputes=5,
            dispute_rate_bps=200,
            loss_rate_bps=50,
            total_stake_wei=100_000_000_000_000_000_000,
            total_slash_wei=5_000_000_000_000_000_000,
        )

        assert metrics.dispute_rate == 0.02
        assert metrics.loss_rate == 0.005
        assert metrics.severity_ratio == 0.05


class TestHistoricalLossAggregator:
    """Tests for HistoricalLossAggregator."""

    def test_add_record(self) -> None:
        """Records can be added to aggregator."""
        aggregator = HistoricalLossAggregator()

        record = DisputeRecord(
            dispute_id="test_dispute",
            task_id="test_task",
            bundle_hash="0xabc",
            tier=1,
            job_family="test_family",
            outcome=DisputeOutcome.UPHELD,
            verifier_pubkey="verifier123",
            slash_amount_wei=1_000_000_000_000_000_000,
        )

        aggregator.add_record(record)
        assert len(aggregator.records) == 1

    def test_compute_metrics(self) -> None:
        """Metrics are computed from records."""
        aggregator = HistoricalLossAggregator()

        # Register tasks
        aggregator.register_tasks(tier=1, job_family="test_family", count=100)

        # Add some disputes
        for i in range(5):
            aggregator.add_record(DisputeRecord(
                dispute_id=f"dispute_{i}",
                task_id=f"task_{i}",
                bundle_hash=f"0x{i:064x}",
                tier=1,
                job_family="test_family",
                outcome=DisputeOutcome.UPHELD if i < 2 else DisputeOutcome.REJECTED,
                verifier_pubkey="verifier",
                stake_wei=100_000_000_000_000_000,
                slash_amount_wei=100_000_000_000_000_000 if i < 2 else 0,
            ))

        # Use a wide time window to include all records
        now = datetime.now(UTC)
        metrics = aggregator.compute_metrics(
            tier=1,
            job_family="test_family",
            period_start=now - timedelta(days=30),
            period_end=now + timedelta(seconds=10),  # Include records just created
        )

        assert metrics.total_tasks == 100
        assert metrics.disputed_tasks == 5
        assert metrics.upheld_disputes == 2
        assert metrics.dispute_rate_bps == 500  # 5/100 = 5%
        assert metrics.loss_rate_bps == 200  # 2/100 = 2%

    def test_build_loss_curve(self) -> None:
        """Loss curve can be built from historical data."""
        aggregator = HistoricalLossAggregator()
        aggregator.register_tasks(tier=0, job_family="test", count=1000)

        # Add some records
        for i in range(10):
            aggregator.add_record(DisputeRecord(
                dispute_id=f"d{i}",
                task_id=f"t{i}",
                bundle_hash=f"0x{i:064x}",
                tier=0,
                job_family="test",
                outcome=DisputeOutcome.UPHELD,
                verifier_pubkey="verifier",
            ))

        curve = aggregator.build_loss_curve(tier=0, job_family="test")

        assert curve.tier == 0
        assert curve.job_family == "test"
        assert len(curve.points) > 0


class TestJobFamilyPricing:
    """Tests for JobFamilyPricing."""

    def test_get_reward(self) -> None:
        """Reward calculation is correct."""
        pricing = JobFamilyPricing(
            job_family="test",
            base_reward_wei=10_000_000_000_000_000,  # 0.01 ETH
            base_stake_wei=100_000_000_000_000_000,  # 0.1 ETH
            coverage_limit_wei=1_000_000_000_000_000_000,  # 1 ETH
        )

        # Tier 0 base reward
        reward_t0 = pricing.get_reward(tier=0)
        assert reward_t0 == 10_000_000_000_000_000

        # Tier 1 with multiplier
        reward_t1 = pricing.get_reward(tier=1)
        assert reward_t1 == 20_000_000_000_000_000  # 2x multiplier

    def test_get_stake(self) -> None:
        """Stake calculation is correct."""
        pricing = JobFamilyPricing(
            job_family="test",
            base_reward_wei=10_000_000_000_000_000,
            base_stake_wei=100_000_000_000_000_000,  # 0.1 ETH
            coverage_limit_wei=1_000_000_000_000_000_000,
        )

        stake_t0 = pricing.get_stake(tier=0)
        assert stake_t0 == 100_000_000_000_000_000

        stake_t2 = pricing.get_stake(tier=2)
        assert stake_t2 == 500_000_000_000_000_000  # 5x multiplier


class TestPricingEngine:
    """Tests for PricingEngine."""

    def test_create_engine(self) -> None:
        """Pricing engine can be created."""
        config = PricingConfig(
            default_reward_wei=10_000_000_000_000_000,
            default_stake_wei=100_000_000_000_000_000,
        )
        engine = PricingEngine(config=config)

        assert engine.config.default_reward_wei == 10_000_000_000_000_000

    def test_register_job_family(self) -> None:
        """Job family pricing can be registered."""
        engine = PricingEngine()
        pricing = JobFamilyPricing(
            job_family="smart_contract_audit",
            base_reward_wei=50_000_000_000_000_000,
            base_stake_wei=500_000_000_000_000_000,
            coverage_limit_wei=10_000_000_000_000_000_000,
        )

        engine.register_job_family(pricing)

        result = engine.get_job_pricing("smart_contract_audit")
        assert result.base_reward_wei == 50_000_000_000_000_000

    def test_calculate_task_pricing(self) -> None:
        """Task pricing is calculated correctly."""
        engine = PricingEngine()
        engine.register_job_family(JobFamilyPricing(
            job_family="test",
            base_reward_wei=10_000_000_000_000_000,
            base_stake_wei=100_000_000_000_000_000,
            coverage_limit_wei=1_000_000_000_000_000_000,
        ))

        pricing = engine.calculate_task_pricing(tier=1, job_family="test")

        assert "reward_wei" in pricing
        assert "stake_wei" in pricing
        assert "coverage_limit_wei" in pricing

    def test_calculate_premium(self) -> None:
        """Premium is calculated correctly."""
        engine = PricingEngine()

        # Add some historical data
        engine.loss_aggregator.register_tasks(tier=0, job_family="test", count=1000)
        for i in range(10):
            engine.loss_aggregator.add_record(DisputeRecord(
                dispute_id=f"d{i}",
                task_id=f"t{i}",
                bundle_hash=f"0x{i:064x}",
                tier=0,
                job_family="test",
                outcome=DisputeOutcome.UPHELD,
                verifier_pubkey="verifier",
            ))

        premium_info = engine.calculate_premium(
            tier=0,
            job_family="test",
            coverage_wei=1_000_000_000_000_000_000,
            horizon_days=30,
        )

        assert "premium_wei" in premium_info
        assert "expected_loss_wei" in premium_info
        assert premium_info["coverage_wei"] == 1_000_000_000_000_000_000

    def test_circuit_breaker_check(self) -> None:
        """Circuit breaker check works."""
        engine = PricingEngine(config=PricingConfig(max_loss_rate_bps=100))

        # Create a curve with high loss rate
        curve = LossCurveData(
            curve_id="test",
            tier=0,
            job_family="test",
        )
        curve.add_point(LossCurvePoint(horizon_days=30, loss_rate_bps=200))  # 2% > 1% max
        engine.register_loss_curve(curve)

        ok, reason = engine.check_circuit_breakers(tier=0, job_family="test")

        assert not ok
        assert "exceeds max" in reason
