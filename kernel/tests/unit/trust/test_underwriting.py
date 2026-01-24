"""
Tests for Aegis Net Phase 3: Underwriting module.

Tests cover:
- Collateral configuration and deposits
- Coverage products and limits
- Circuit breaker logic
- Tranche configuration and positions
- Loss waterfall allocation
"""

from __future__ import annotations

import pytest
from datetime import UTC, datetime, timedelta

from cyntra.trust.underwriting.collateral import (
    CollateralConfig,
    CollateralDeposit,
    CollateralPool,
    CollateralType,
    calculate_haircut,
    compute_collateral_value,
)
from cyntra.trust.underwriting.products import (
    CircuitBreaker,
    CircuitBreakerConfig,
    CircuitBreakerState,
    CoverageLimit,
    CoverageProduct,
    CoverageType,
    ProductRegistry,
)
from cyntra.trust.underwriting.tranches import (
    LossWaterfall,
    TrancheConfig,
    TranchePosition,
    TrancheSeniority,
    TrancheStatus,
    TranchingEngine,
)


# ============================================================================
# Collateral Tests
# ============================================================================


class TestCollateralConfig:
    """Tests for CollateralConfig."""

    def test_total_haircut_basic(self) -> None:
        """Basic haircut calculation works."""
        config = CollateralConfig(
            collateral_type=CollateralType.ETH,
            base_haircut_bps=0,
            volatility_haircut_bps=500,
        )

        assert config.total_haircut == 0.05
        assert config.total_haircut_bps() == 500

    def test_concentration_haircut(self) -> None:
        """Concentration haircut increases for large positions."""
        config = CollateralConfig(
            collateral_type=CollateralType.AEGIS,
            base_haircut_bps=1000,
            volatility_haircut_bps=500,
            concentration_haircut_bps=1000,
        )

        # Small position - no concentration haircut
        haircut_small = config.total_haircut_bps(concentration_ratio=0.05)
        assert haircut_small == 1500  # Just base + volatility

        # Large position - with concentration haircut
        haircut_large = config.total_haircut_bps(concentration_ratio=0.5)
        assert haircut_large > 1500

    def test_collateral_config_serialization(self) -> None:
        """Config round-trips through dict."""
        config = CollateralConfig(
            collateral_type=CollateralType.USDC,
            base_haircut_bps=100,
            liquidation_threshold_bps=8500,
        )

        data = config.to_dict()
        restored = CollateralConfig.from_dict(data)

        assert restored.collateral_type == CollateralType.USDC
        assert restored.base_haircut_bps == 100
        assert restored.liquidation_threshold_bps == 8500


class TestCollateralPool:
    """Tests for CollateralPool."""

    def test_deposit(self) -> None:
        """Deposits are recorded correctly."""
        pool = CollateralPool()

        deposit = pool.deposit(
            depositor="0x1234567890abcdef",
            collateral_type=CollateralType.ETH,
            amount_wei=1_000_000_000_000_000_000,  # 1 ETH
        )

        assert deposit.amount_wei == 1_000_000_000_000_000_000
        assert deposit.depositor == "0x1234567890abcdef"
        assert deposit.effective_value_wei > 0  # Haircut applied
        assert deposit.effective_value_wei < 1_000_000_000_000_000_000

    def test_withdraw(self) -> None:
        """Withdrawals work correctly."""
        pool = CollateralPool()
        deposit = pool.deposit(
            depositor="0x1234",
            collateral_type=CollateralType.USDC,
            amount_wei=1_000_000_000,  # 1000 USDC
        )

        withdrawn = pool.withdraw(deposit.deposit_id)

        assert withdrawn.is_withdrawn
        assert withdrawn.withdrawn_at is not None

    def test_locked_deposit_cannot_withdraw(self) -> None:
        """Locked deposits cannot be withdrawn."""
        pool = CollateralPool()
        deposit = pool.deposit(
            depositor="0x1234",
            collateral_type=CollateralType.ETH,
            amount_wei=1_000_000_000_000_000_000,
        )

        # Lock the deposit
        pool.lock(deposit.deposit_id, datetime.now(UTC) + timedelta(days=30))

        with pytest.raises(ValueError, match="locked"):
            pool.withdraw(deposit.deposit_id)

    def test_total_effective_value(self) -> None:
        """Total effective value is calculated correctly."""
        pool = CollateralPool()

        pool.deposit(
            depositor="0x1111",
            collateral_type=CollateralType.ETH,
            amount_wei=1_000_000_000_000_000_000,
        )
        pool.deposit(
            depositor="0x2222",
            collateral_type=CollateralType.USDC,
            amount_wei=2_000_000_000,  # 2000 USDC
        )

        total = pool.total_effective_value()
        assert total > 0

    def test_available_value(self) -> None:
        """Available value excludes locked deposits."""
        pool = CollateralPool()

        deposit1 = pool.deposit(
            depositor="0x1111",
            collateral_type=CollateralType.ETH,
            amount_wei=1_000_000_000_000_000_000,
        )
        pool.deposit(
            depositor="0x2222",
            collateral_type=CollateralType.ETH,
            amount_wei=1_000_000_000_000_000_000,
        )

        total = pool.total_effective_value()
        pool.lock(deposit1.deposit_id, datetime.now(UTC) + timedelta(days=7))
        available = pool.available_value()

        assert available < total

    def test_unaccepted_collateral_rejected(self) -> None:
        """Deposits of unaccepted collateral are rejected."""
        pool = CollateralPool()

        # Deactivate a collateral type
        config = pool.get_config(CollateralType.WBTC)
        if config:
            config.is_accepted = False
        else:
            pool.set_config(CollateralConfig(
                collateral_type=CollateralType.WBTC,
                is_accepted=False,
            ))

        with pytest.raises(ValueError, match="not accepted"):
            pool.deposit(
                depositor="0x1234",
                collateral_type=CollateralType.WBTC,
                amount_wei=100_000_000,
            )


class TestHaircutFunctions:
    """Tests for haircut calculation functions."""

    def test_calculate_haircut(self) -> None:
        """Haircut is calculated based on config and concentration."""
        config = CollateralConfig(
            collateral_type=CollateralType.ETH,
            base_haircut_bps=0,
            volatility_haircut_bps=500,
            concentration_haircut_bps=500,
        )

        # First deposit to empty pool
        haircut = calculate_haircut(
            config,
            deposit_amount_wei=1_000_000_000_000_000_000,
            pool_total_wei=0,
        )
        # First deposit is 100% concentration
        assert haircut > 500

    def test_compute_collateral_value(self) -> None:
        """Collateral value after haircut is correct."""
        amount = 1_000_000_000_000_000_000  # 1 ETH
        haircut_bps = 1000  # 10%

        value = compute_collateral_value(amount, haircut_bps)
        assert value == 900_000_000_000_000_000  # 0.9 ETH


# ============================================================================
# Coverage Product Tests
# ============================================================================


class TestCircuitBreaker:
    """Tests for CircuitBreaker."""

    def test_circuit_breaker_starts_closed(self) -> None:
        """Circuit breaker starts in closed state."""
        config = CircuitBreakerConfig(name="test_breaker")
        breaker = CircuitBreaker(config=config)

        assert breaker.state == CircuitBreakerState.CLOSED
        assert breaker.is_accepting_coverage

    def test_circuit_breaker_trips_on_loss_rate(self) -> None:
        """Circuit breaker trips when loss rate exceeds threshold."""
        config = CircuitBreakerConfig(
            name="test_breaker",
            max_loss_rate_bps=100,  # 1% max
        )
        breaker = CircuitBreaker(config=config)

        tripped = breaker.check_and_trip(loss_rate_bps=200)  # 2% - exceeds

        assert tripped
        assert breaker.state == CircuitBreakerState.OPEN
        assert not breaker.is_accepting_coverage

    def test_circuit_breaker_trips_on_consecutive_losses(self) -> None:
        """Circuit breaker trips on consecutive losses."""
        config = CircuitBreakerConfig(
            name="test_breaker",
            max_consecutive_losses=3,
        )
        breaker = CircuitBreaker(config=config)

        # Record consecutive losses
        for i in range(2):
            tripped = breaker.check_and_trip(is_loss=True)
            assert not tripped

        tripped = breaker.check_and_trip(is_loss=True)
        assert tripped
        assert breaker.state == CircuitBreakerState.OPEN

    def test_circuit_breaker_recovery(self) -> None:
        """Circuit breaker can recover."""
        config = CircuitBreakerConfig(
            name="test_breaker",
            cooldown_seconds=0,  # No cooldown for test
            recovery_threshold_tasks=3,
            auto_reset=True,
        )
        breaker = CircuitBreaker(config=config)
        breaker.check_and_trip(loss_rate_bps=1000)  # Trip it

        # Attempt recovery
        recovered = breaker.attempt_recovery()
        assert recovered
        assert breaker.state == CircuitBreakerState.HALF_OPEN

        # Record successful tasks
        for _ in range(3):
            breaker.record_successful_task()

        assert breaker.state == CircuitBreakerState.CLOSED

    def test_circuit_breaker_reset(self) -> None:
        """Circuit breaker can be manually reset."""
        config = CircuitBreakerConfig(name="test")
        breaker = CircuitBreaker(config=config)
        breaker.check_and_trip(loss_rate_bps=1000)

        breaker.reset()

        assert breaker.state == CircuitBreakerState.CLOSED
        assert breaker.consecutive_losses == 0


class TestCoverageProduct:
    """Tests for CoverageProduct."""

    def test_create_product(self) -> None:
        """Coverage product can be created."""
        product = CoverageProduct(
            product_id="test_product",
            name="Test Coverage",
            coverage_type=CoverageType.COMPREHENSIVE,
            premium_rate_bps=100,
        )

        assert product.product_id == "test_product"
        assert product.is_active
        assert product.circuit_breaker is not None

    def test_can_issue_coverage(self) -> None:
        """Coverage eligibility is checked correctly."""
        product = CoverageProduct(
            product_id="test",
            name="Test",
            coverage_type=CoverageType.SLASH_PROTECTION,
            allowed_tiers=[0, 1],
        )

        can_issue, _ = product.can_issue_coverage(
            amount_wei=100_000_000_000_000_000,
            tier=1,
            job_family="test",
        )
        assert can_issue

        can_issue, reason = product.can_issue_coverage(
            amount_wei=100_000_000_000_000_000,
            tier=2,  # Not allowed
            job_family="test",
        )
        assert not can_issue
        assert "not eligible" in reason

    def test_calculate_premium(self) -> None:
        """Premium calculation is correct."""
        product = CoverageProduct(
            product_id="test",
            name="Test",
            coverage_type=CoverageType.COMPREHENSIVE,
            premium_rate_bps=200,  # 2%
        )

        coverage = 1_000_000_000_000_000_000  # 1 ETH
        premium = product.calculate_premium(coverage)

        assert premium == 20_000_000_000_000_000  # 0.02 ETH

    def test_loss_ratio(self) -> None:
        """Loss ratio is calculated correctly."""
        product = CoverageProduct(
            product_id="test",
            name="Test",
            coverage_type=CoverageType.COMPREHENSIVE,
            premium_rate_bps=100,
        )

        # Issue some coverage
        product.issue_coverage(1_000_000_000_000_000_000)
        # Pay a claim
        product.pay_claim(1_000_000_000_000_000_000, 5_000_000_000_000_000)

        # Loss ratio = claims / premiums
        # Premiums = 1% of 1 ETH = 0.01 ETH
        # Claims = 0.005 ETH
        # Loss ratio = 50%
        assert product.loss_ratio_bps == 5000


class TestProductRegistry:
    """Tests for ProductRegistry."""

    def test_register_and_get_product(self) -> None:
        """Products can be registered and retrieved."""
        registry = ProductRegistry()

        product = CoverageProduct(
            product_id="test_product",
            name="Test Product",
            coverage_type=CoverageType.COMPREHENSIVE,
        )
        registry.register(product)

        result = registry.get("test_product")
        assert result is not None
        assert result.name == "Test Product"

    def test_get_active_products(self) -> None:
        """Active products can be listed."""
        registry = ProductRegistry()

        registry.register(CoverageProduct(
            product_id="p1",
            name="Product 1",
            coverage_type=CoverageType.SLASH_PROTECTION,
            is_active=True,
        ))
        registry.register(CoverageProduct(
            product_id="p2",
            name="Product 2",
            coverage_type=CoverageType.DISPUTE_DEFENSE,
            is_active=False,
        ))

        active = registry.get_active()
        assert len(active) == 1
        assert active[0].product_id == "p1"


# ============================================================================
# Tranche Tests
# ============================================================================


class TestTrancheConfig:
    """Tests for TrancheConfig."""

    def test_create_tranche_config(self) -> None:
        """Tranche config can be created."""
        config = TrancheConfig(
            tranche_id="senior",
            name="Senior Tranche",
            seniority=TrancheSeniority.SENIOR,
            attachment_point_bps=5000,
            detachment_point_bps=10000,
            base_yield_bps=300,
        )

        assert config.thickness_bps == 5000
        assert config.base_yield == 0.03

    def test_loss_to_tranche(self) -> None:
        """Loss allocation to tranche is correct."""
        config = TrancheConfig(
            tranche_id="junior",
            name="Junior",
            seniority=TrancheSeniority.JUNIOR,
            attachment_point_bps=0,
            detachment_point_bps=2000,  # First 20% of losses
        )

        # Loss of 10% affects junior tranche
        loss = config.loss_to_tranche(1000)  # 10% total loss
        assert loss == 5000  # 50% of junior tranche (10% / 20%)

        # Loss of 30% wipes out junior tranche
        loss = config.loss_to_tranche(3000)  # 30% total loss
        assert loss == 10000  # 100% of junior tranche


class TestTranchePosition:
    """Tests for TranchePosition."""

    def test_create_position(self) -> None:
        """Position can be created."""
        position = TranchePosition(
            position_id="pos1",
            tranche_id="junior",
            investor="0x1234",
            amount_wei=1_000_000_000_000_000_000,
        )

        assert position.amount_wei == 1_000_000_000_000_000_000
        assert position.is_active
        assert position.current_value_wei == 1_000_000_000_000_000_000

    def test_accrue_yield(self) -> None:
        """Yield accrual works correctly."""
        position = TranchePosition(
            position_id="pos1",
            tranche_id="junior",
            investor="0x1234",
            amount_wei=1_000_000_000_000_000_000,
        )

        position.accrue_yield(10_000_000_000_000_000)  # 0.01 ETH yield

        assert position.accrued_yield_wei == 10_000_000_000_000_000
        assert position.current_value_wei == 1_010_000_000_000_000_000

    def test_absorb_loss(self) -> None:
        """Loss absorption works correctly."""
        position = TranchePosition(
            position_id="pos1",
            tranche_id="junior",
            investor="0x1234",
            amount_wei=1_000_000_000_000_000_000,
        )

        absorbed = position.absorb_loss(100_000_000_000_000_000)  # 0.1 ETH loss

        assert absorbed == 100_000_000_000_000_000
        assert position.loss_absorbed_wei == 100_000_000_000_000_000
        assert position.current_value_wei == 900_000_000_000_000_000

    def test_absorb_loss_capped_at_value(self) -> None:
        """Loss absorption is capped at current value."""
        position = TranchePosition(
            position_id="pos1",
            tranche_id="junior",
            investor="0x1234",
            amount_wei=100_000_000_000_000_000,  # 0.1 ETH
        )

        # Try to absorb more than position value
        absorbed = position.absorb_loss(500_000_000_000_000_000)

        assert absorbed == 100_000_000_000_000_000  # Capped
        assert position.current_value_wei == 0


class TestLossWaterfall:
    """Tests for LossWaterfall."""

    def test_waterfall_allocation(self) -> None:
        """Losses flow through waterfall correctly."""
        tranches = [
            TrancheConfig(
                tranche_id="junior",
                name="Junior",
                seniority=TrancheSeniority.JUNIOR,
                attachment_point_bps=0,
                detachment_point_bps=2000,
            ),
            TrancheConfig(
                tranche_id="mezzanine",
                name="Mezzanine",
                seniority=TrancheSeniority.MEZZANINE,
                attachment_point_bps=2000,
                detachment_point_bps=5000,
            ),
            TrancheConfig(
                tranche_id="senior",
                name="Senior",
                seniority=TrancheSeniority.SENIOR,
                attachment_point_bps=5000,
                detachment_point_bps=10000,
            ),
        ]

        waterfall = LossWaterfall(tranches)

        balances = {
            "junior": 200_000_000_000_000_000,  # 0.2 ETH
            "mezzanine": 300_000_000_000_000_000,  # 0.3 ETH
            "senior": 500_000_000_000_000_000,  # 0.5 ETH
        }

        # 10% loss (100 of 1000 total)
        allocation = waterfall.allocate_loss(
            loss_wei=100_000_000_000_000_000,
            tranche_balances=balances,
        )

        # 10% loss should hit junior (absorbs first 20%) partially
        assert allocation.allocations["junior"] > 0
        # Mezzanine and senior should be unaffected
        assert allocation.allocations.get("mezzanine", 0) == 0
        assert allocation.allocations.get("senior", 0) == 0

    def test_waterfall_wipes_junior_first(self) -> None:
        """Large losses wipe junior tranche first."""
        tranches = [
            TrancheConfig(
                tranche_id="junior",
                name="Junior",
                seniority=TrancheSeniority.JUNIOR,
                attachment_point_bps=0,
                detachment_point_bps=1000,  # First 10%
            ),
            TrancheConfig(
                tranche_id="senior",
                name="Senior",
                seniority=TrancheSeniority.SENIOR,
                attachment_point_bps=1000,
                detachment_point_bps=10000,
            ),
        ]

        waterfall = LossWaterfall(tranches)
        balances = {
            "junior": 100_000_000_000_000_000,  # 0.1 ETH (10%)
            "senior": 900_000_000_000_000_000,  # 0.9 ETH (90%)
        }

        # 15% loss - should wipe junior and hit senior
        allocation = waterfall.allocate_loss(
            loss_wei=150_000_000_000_000_000,
            tranche_balances=balances,
        )

        assert "junior" in allocation.wiped_tranches
        assert "senior" in allocation.impaired_tranches


class TestTranchingEngine:
    """Tests for TranchingEngine."""

    def test_configure_and_deposit(self) -> None:
        """Can configure tranches and make deposits."""
        engine = TranchingEngine()

        engine.configure_tranche(TrancheConfig(
            tranche_id="junior",
            name="Junior",
            seniority=TrancheSeniority.JUNIOR,
            target_size_wei=1_000_000_000_000_000_000,
        ))

        position = engine.deposit(
            tranche_id="junior",
            investor="0x1234",
            amount_wei=100_000_000_000_000_000,
        )

        assert position.amount_wei == 100_000_000_000_000_000
        assert engine.tranche_balance("junior") == 100_000_000_000_000_000

    def test_distribute_yield(self) -> None:
        """Yield distribution works correctly."""
        engine = TranchingEngine()
        engine.configure_tranche(TrancheConfig(
            tranche_id="test",
            name="Test",
            seniority=TrancheSeniority.JUNIOR,
        ))

        # Two investors with equal deposits
        engine.deposit("test", "investor1", 500_000_000_000_000_000)
        engine.deposit("test", "investor2", 500_000_000_000_000_000)

        # Distribute 100 wei yield
        distribution = engine.distribute_yield("test", 100_000_000_000_000_000)

        # Each should get 50%
        assert len(distribution) == 2
        total_distributed = sum(distribution.values())
        assert total_distributed == 100_000_000_000_000_000

    def test_process_loss(self) -> None:
        """Loss processing works through waterfall."""
        engine = TranchingEngine()

        # Configure two tranches
        engine.configure_tranche(TrancheConfig(
            tranche_id="junior",
            name="Junior",
            seniority=TrancheSeniority.JUNIOR,
            attachment_point_bps=0,
            detachment_point_bps=5000,
        ))
        engine.configure_tranche(TrancheConfig(
            tranche_id="senior",
            name="Senior",
            seniority=TrancheSeniority.SENIOR,
            attachment_point_bps=5000,
            detachment_point_bps=10000,
        ))

        # Deposit to both tranches
        engine.deposit("junior", "investor1", 500_000_000_000_000_000)
        engine.deposit("senior", "investor2", 500_000_000_000_000_000)

        # Process a loss
        allocation = engine.process_loss(100_000_000_000_000_000)

        # Junior should absorb first
        assert allocation.allocations["junior"] > 0
        # Check tranche status updated
        assert engine.get_tranche_status("junior") == TrancheStatus.IMPAIRED

    def test_withdrawal_flow(self) -> None:
        """Withdrawal request and completion work."""
        engine = TranchingEngine()
        engine.configure_tranche(TrancheConfig(
            tranche_id="test",
            name="Test",
            seniority=TrancheSeniority.JUNIOR,
            lock_period_days=0,
            withdrawal_notice_days=0,
        ))

        position = engine.deposit("test", "investor", 100_000_000_000_000_000)

        engine.request_withdrawal(position.position_id)
        assert position.withdrawal_requested_at is not None

        engine.complete_withdrawal(position.position_id)
        assert position.is_withdrawn
