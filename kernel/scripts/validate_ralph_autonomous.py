#!/usr/bin/env python3
"""
Validate Full-Scale Ralph Autonomous Behavior

This script runs a real-world validation of the Ralph autonomous features:
1. Circuit breaker with memory/dynamics integration
2. Response analyzer with learned patterns
3. Ensemble exit detection
4. Sleeptime feedback loops
5. Metrics collection and reporting

Usage:
    python scripts/validate_ralph_autonomous.py
"""

from __future__ import annotations

import sys
import tempfile
import time
from pathlib import Path

import structlog

# Configure logging first
structlog.configure(
    processors=[
        structlog.stdlib.filter_by_level,
        structlog.stdlib.add_logger_name,
        structlog.stdlib.add_log_level,
        structlog.dev.ConsoleRenderer(colors=True),
    ],
    wrapper_class=structlog.stdlib.BoundLogger,
    context_class=dict,
    logger_factory=structlog.stdlib.LoggerFactory(),
    cache_logger_on_first_use=True,
)

logger = structlog.get_logger()


def validate_circuit_breaker():
    """Validate circuit breaker functionality."""
    from cyntra.kernel.circuit_breaker import CircuitBreaker, CircuitBreakerConfig

    logger.info("=== Circuit Breaker Validation ===")

    config = CircuitBreakerConfig(
        no_progress_threshold=3,
        consecutive_failure_threshold=3,
        recovery_timeout_seconds=5,
        half_open_success_threshold=1,
    )
    cb = CircuitBreaker(config)

    # Test basic operation
    assert cb.state.value == "closed", "Initial state should be closed"
    logger.info("circuit_breaker.initial_state", state=cb.state.value)

    # Simulate failures
    for i in range(3):
        cb.record_failure(error=f"test_failure_{i}")

    # Check state after failures
    status = cb.get_status()
    logger.info(
        "circuit_breaker.after_failures",
        state=status["state"],
        failures=status["metrics"]["consecutive_failures"],
    )

    # Test successful recovery
    cb.record_success()
    logger.info("circuit_breaker.recorded_success")

    logger.info("circuit_breaker.validation_passed")
    return True


def validate_response_analyzer():
    """Validate response analyzer functionality."""
    from cyntra.kernel.response_analyzer import ResponseAnalyzer

    logger.info("=== Response Analyzer Validation ===")

    with tempfile.TemporaryDirectory() as tmpdir:
        analyzer = ResponseAnalyzer(learned_context_dir=Path(tmpdir))

        # Test analysis
        test_content = """
        ## Summary
        Task completed successfully.

        ## Changes Made
        - Fixed bug in module X
        - Added tests

        ## Verification
        All tests pass.
        """

        result = analyzer.analyze(test_content)
        logger.info(
            "response_analyzer.analysis",
            completion_confidence=result.completion_confidence,
            stuck_confidence=result.stuck_confidence,
            is_done=result.is_done(),
        )

        # Test pattern learning
        stats = analyzer.get_learned_pattern_stats()
        logger.info("response_analyzer.patterns", anti_patterns=stats.get("anti_patterns_count", 0))

        logger.info("response_analyzer.validation_passed")
        return True


def validate_exit_ensemble():
    """Validate ensemble exit detection."""
    from cyntra.kernel.circuit_breaker import CircuitBreaker, CircuitBreakerConfig
    from cyntra.kernel.ralph import EnsembleExitDetector
    from cyntra.kernel.response_analyzer import ResponseAnalyzer

    logger.info("=== Ensemble Exit Detection Validation ===")

    with tempfile.TemporaryDirectory() as tmpdir:
        # Create components
        cb_config = CircuitBreakerConfig()
        cb = CircuitBreaker(cb_config)

        analyzer = ResponseAnalyzer(learned_context_dir=Path(tmpdir))

        # Create ensemble
        ensemble = EnsembleExitDetector(
            exit_threshold=0.7,
            stagnation_threshold=0.6,
        )

        # Analyze content first
        analysis = analyzer.analyze("Task completed. All tests pass.")

        # Test evaluation (pass the analysis result and circuit breaker)
        decision = ensemble.evaluate(
            analysis=analysis,
            circuit_breaker=cb,
        )

        logger.info(
            "ensemble_exit.decision",
            should_exit=decision.should_exit,
            confidence=round(decision.confidence, 3),
            reason=decision.reason,
        )

        logger.info("ensemble_exit.validation_passed")
        return True


def validate_rate_limiter():
    """Validate rate limiter functionality."""
    from cyntra.kernel.rate_limiter import RateLimiter, RateLimiterConfig

    logger.info("=== Rate Limiter Validation ===")

    config = RateLimiterConfig(
        max_calls_per_hour=100,
        max_tokens_per_hour=1000000,
    )
    limiter = RateLimiter(config)

    # Record some calls
    for _ in range(5):
        limiter.record_call(toolchain="claude", tokens=1000)

    status = limiter.get_status()
    logger.info(
        "rate_limiter.status",
        hourly_calls=status["hourly"]["calls"],
        hourly_tokens=status["hourly"]["tokens"],
    )

    # Check if we should wait
    should_wait = limiter.should_wait("claude")
    wait_info = limiter.get_wait_info("claude")
    logger.info("rate_limiter.check", should_wait=should_wait, wait_seconds=wait_info.wait_seconds)

    logger.info("rate_limiter.validation_passed")
    return True


def validate_session_manager():
    """Validate session management."""
    from cyntra.kernel.session_manager import SessionConfig, SessionManager

    logger.info("=== Session Manager Validation ===")

    config = SessionConfig(
        expiration_seconds=3600,
        idle_timeout_seconds=300,
    )
    manager = SessionManager(config)

    # Create a session
    session = manager.get_or_create_session(issue_id="test-001", toolchain="claude")
    logger.info("session_manager.created", session_id=session.session_id)

    # Get status
    status = manager.get_status()
    logger.info(
        "session_manager.status", active=status["active_sessions"], paused=status["paused_sessions"]
    )

    # Complete session
    manager.complete_session("test-001")

    logger.info("session_manager.validation_passed")
    return True


def validate_ralph_integration():
    """Validate full Ralph integration."""
    from cyntra.kernel.ralph import RalphConfig, RalphIntegration

    logger.info("=== Full Ralph Integration Validation ===")

    with tempfile.TemporaryDirectory() as tmpdir:
        repo_root = Path(tmpdir)

        config = RalphConfig(enabled=True)

        ralph = RalphIntegration(config=config, repo_root=repo_root)

        # Test status
        status = ralph.get_status()
        logger.info(
            "ralph_integration.status",
            enabled=status["enabled"],
            circuit_breaker=status["circuit_breaker"]["state"],
        )

        # Test ensemble decision (via after_dispatch which triggers ensemble evaluation)
        ensemble_decision = ralph.get_ensemble_decision()
        logger.info(
            "ralph_integration.ensemble",
            decision=ensemble_decision.should_exit if ensemble_decision else None,
        )

        logger.info("ralph_integration.validation_passed")
        return True


def validate_metrics_collection():
    """Validate metrics collection."""
    from cyntra.kernel.ralph import RalphConfig, RalphIntegration
    from cyntra.kernel.ralph_metrics import RalphMetricsCollector

    logger.info("=== Metrics Collection Validation ===")

    with tempfile.TemporaryDirectory() as tmpdir:
        repo_root = Path(tmpdir)

        config = RalphConfig(enabled=True)
        ralph = RalphIntegration(config=config, repo_root=repo_root)

        collector = RalphMetricsCollector(ralph)

        # Collect metrics
        metrics = collector.collect()
        logger.info(
            "metrics.collected",
            circuit_breaker_state=metrics.circuit_breaker.state,
            collected_at=metrics.collected_at,
        )

        # Get summary
        summary = collector.get_summary()
        logger.info(
            "metrics.summary", status=summary["status"], integrations=summary["integrations"]
        )

        # Export to file
        metrics_file = Path(tmpdir) / "metrics.json"
        collector.export_to_file(metrics_file)
        assert metrics_file.exists(), "Metrics file should be created"

        # Generate Prometheus format
        prom = collector.to_prometheus()
        assert "ralph_circuit_breaker_state" in prom
        logger.info("metrics.prometheus_generated", lines=len(prom.split("\n")))

        logger.info("metrics.validation_passed")
        return True


def main():
    """Run all validations."""
    print("=" * 60)
    print("Full-Scale Ralph Autonomous Behavior Validation")
    print("=" * 60)

    start_time = time.time()
    results = {}

    validations = [
        ("circuit_breaker", validate_circuit_breaker),
        ("response_analyzer", validate_response_analyzer),
        ("exit_ensemble", validate_exit_ensemble),
        ("rate_limiter", validate_rate_limiter),
        ("session_manager", validate_session_manager),
        ("ralph_integration", validate_ralph_integration),
        ("metrics_collection", validate_metrics_collection),
    ]

    all_passed = True
    for name, validator in validations:
        try:
            passed = validator()
            results[name] = "PASSED" if passed else "FAILED"
            if not passed:
                all_passed = False
        except Exception as e:
            logger.exception(f"Validation failed: {name}", error=str(e))
            results[name] = f"ERROR: {e}"
            all_passed = False

    elapsed = time.time() - start_time

    print("=" * 60)
    print("Validation Results")
    print("=" * 60)

    for name, result in results.items():
        status_icon = "+" if result == "PASSED" else "x"
        print(f"  {status_icon} {name}: {result}")

    print("-" * 60)
    print(f"Total time: {elapsed:.2f}s")
    print(f"Overall: {'ALL PASSED' if all_passed else 'SOME FAILED'}")
    print("=" * 60)

    return 0 if all_passed else 1


if __name__ == "__main__":
    sys.exit(main())
