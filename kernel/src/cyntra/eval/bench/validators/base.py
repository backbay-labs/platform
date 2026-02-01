"""
Base validator class and utilities.
"""

from __future__ import annotations

import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import structlog

from cyntra.eval.bench.schema import (
    ValidatorConfig,
    ValidatorResult,
    ValidatorType,
)

logger = structlog.get_logger()


@dataclass
class ValidatorContext:
    """Context passed to validators for evaluation."""

    # Working directory where the scenario ran
    workdir: Path

    # Scenario ID
    scenario_id: str

    # Events that were executed
    events_executed: list[str] = field(default_factory=list)

    # Any runtime state from the scenario execution
    runtime_state: dict[str, Any] = field(default_factory=dict)

    # Environment variables available during validation
    env: dict[str, str] = field(default_factory=dict)

    # Trajectory of agent actions (for analyzing behavior)
    trajectory: list[dict[str, Any]] = field(default_factory=list)


class Validator(ABC):
    """Base class for all validators."""

    def __init__(self, config: ValidatorConfig):
        self.config = config
        self.name = config.name
        self.weight = config.weight

    @abstractmethod
    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        """
        Run validation and return result.

        Args:
            ctx: Validation context with workdir, state, etc.

        Returns:
            ValidatorResult with pass/fail status and score.
        """
        pass

    def _success(
        self,
        score: float = 1.0,
        message: str = "",
        details: dict[str, Any] | None = None,
        duration_ms: int = 0,
    ) -> ValidatorResult:
        """Create a success result."""
        return ValidatorResult(
            validator_name=self.name,
            passed=True,
            score=score,
            message=message or f"Validator '{self.name}' passed",
            details=details or {},
            duration_ms=duration_ms,
        )

    def _failure(
        self,
        score: float = 0.0,
        message: str = "",
        details: dict[str, Any] | None = None,
        duration_ms: int = 0,
        error: str | None = None,
    ) -> ValidatorResult:
        """Create a failure result."""
        return ValidatorResult(
            validator_name=self.name,
            passed=False,
            score=score,
            message=message or f"Validator '{self.name}' failed",
            details=details or {},
            duration_ms=duration_ms,
            error=error,
        )


def create_validator(config: ValidatorConfig) -> Validator:
    """
    Factory function to create the appropriate validator.

    Args:
        config: Validator configuration.

    Returns:
        Validator instance.

    Raises:
        ValueError: If validator type is unknown.
    """
    # Import here to avoid circular imports
    from cyntra.eval.bench.validators.command import CommandValidator
    from cyntra.eval.bench.validators.file import FileContainsValidator, FileExistsValidator
    from cyntra.eval.bench.validators.python import PythonValidator
    from cyntra.eval.bench.validators.llm_critic import LLMCriticValidator
    from cyntra.eval.bench.validators.fab_validators import (
        GLBExistsValidator,
        GLBBudgetValidator,
        GodotMarkerValidator,
        FabGateValidator,
        MultiSignalCriticValidator,
        PlaytestValidator,
    )

    validators: dict[ValidatorType, type[Validator]] = {
        ValidatorType.COMMAND: CommandValidator,
        ValidatorType.PYTHON: PythonValidator,
        ValidatorType.FILE_EXISTS: FileExistsValidator,
        ValidatorType.FILE_CONTAINS: FileContainsValidator,
        ValidatorType.LLM_CRITIC: LLMCriticValidator,
        # Fab-specific validators
        ValidatorType.GLB_EXISTS: GLBExistsValidator,
        ValidatorType.GLB_BUDGET: GLBBudgetValidator,
        ValidatorType.GODOT_MARKERS: GodotMarkerValidator,
        ValidatorType.FAB_GATE: FabGateValidator,
        ValidatorType.MULTI_SIGNAL_CRITIC: MultiSignalCriticValidator,
        ValidatorType.PLAYTEST: PlaytestValidator,
    }

    # Handle custom validators via validator_class
    if config.type == ValidatorType.CUSTOM:
        if not config.validator_class:
            raise ValueError("Custom validator requires validator_class")
        return _load_custom_validator(config)

    validator_cls = validators.get(config.type)
    if validator_cls is None:
        raise ValueError(f"Unknown validator type: {config.type}")

    return validator_cls(config)


def _load_custom_validator(config: ValidatorConfig) -> Validator:
    """Load a custom validator class by fully qualified name."""
    import importlib

    module_path, class_name = config.validator_class.rsplit(".", 1)
    module = importlib.import_module(module_path)
    validator_cls = getattr(module, class_name)
    return validator_cls(config)


def run_validators(
    configs: list[ValidatorConfig],
    ctx: ValidatorContext,
    *,
    fail_fast: bool = False,
) -> list[ValidatorResult]:
    """
    Run multiple validators and collect results.

    Args:
        configs: List of validator configurations.
        ctx: Validation context.
        fail_fast: Stop on first failure if True.

    Returns:
        List of ValidatorResult objects.
    """
    results: list[ValidatorResult] = []

    for config in configs:
        start_time = time.perf_counter()
        try:
            validator = create_validator(config)
            result = validator.validate(ctx)

            # Update duration if not set
            if result.duration_ms == 0:
                result = ValidatorResult(
                    validator_name=result.validator_name,
                    passed=result.passed,
                    score=result.score,
                    message=result.message,
                    details=result.details,
                    duration_ms=int((time.perf_counter() - start_time) * 1000),
                    error=result.error,
                )

            results.append(result)

            logger.debug(
                "validator_complete",
                validator=config.name,
                passed=result.passed,
                score=result.score,
            )

            if fail_fast and not result.passed:
                break

        except Exception as e:
            duration_ms = int((time.perf_counter() - start_time) * 1000)
            results.append(
                ValidatorResult(
                    validator_name=config.name,
                    passed=False,
                    score=0.0,
                    message=f"Validator error: {e}",
                    duration_ms=duration_ms,
                    error=str(e),
                )
            )
            logger.error(
                "validator_error",
                validator=config.name,
                error=str(e),
            )

            if fail_fast:
                break

    return results


def compute_weighted_score(
    results: list[ValidatorResult],
    configs: list[ValidatorConfig],
) -> float:
    """
    Compute weighted aggregate score from validator results.

    Args:
        results: List of validator results.
        configs: List of validator configs (for weights).

    Returns:
        Weighted score between 0.0 and 1.0.
    """
    if not results:
        return 0.0

    # Build weight lookup
    weights = {c.name: c.weight for c in configs}

    total_weight = 0.0
    weighted_sum = 0.0

    for result in results:
        weight = weights.get(result.validator_name, 1.0)
        total_weight += weight
        weighted_sum += result.score * weight

    if total_weight == 0:
        return 0.0

    return weighted_sum / total_weight
