"""
Base Critic Protocol and Result Types

Defines the interface all UI critics must implement.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Protocol, runtime_checkable


@dataclass
class UICriticResult:
    """
    Result from a UI critic evaluation.

    All critics return this unified structure for consistent aggregation.
    """

    # Core scores
    score: float  # Aggregate score 0-1, higher = better
    passed: bool  # Did this critic pass its threshold?

    # Identification
    critic_name: str
    screenshot_path: str

    # Detailed metrics (critic-specific)
    metrics: dict[str, float] = field(default_factory=dict)

    # Failure codes for repair playbook mapping
    fail_codes: list[str] = field(default_factory=list)

    # Human-readable issues found
    issues: list[str] = field(default_factory=list)

    # Suggestions for improvement
    suggestions: list[str] = field(default_factory=list)

    # Determinism tracking
    determinism: dict[str, Any] = field(default_factory=dict)

    # Model/tool info for reproducibility
    model_info: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
        return {
            "score": self.score,
            "passed": self.passed,
            "critic_name": self.critic_name,
            "screenshot_path": self.screenshot_path,
            "metrics": self.metrics,
            "fail_codes": self.fail_codes,
            "issues": self.issues,
            "suggestions": self.suggestions,
            "determinism": self.determinism,
            "model_info": self.model_info,
        }


@runtime_checkable
class CriticProtocol(Protocol):
    """Protocol that all UI critics must implement."""

    @property
    def name(self) -> str:
        """Critic identifier (e.g., 'typography', 'color')."""
        ...

    def evaluate(
        self,
        screenshot_path: Path,
        *,
        html_path: Path | None = None,
        css_data: dict[str, Any] | None = None,
        url: str | None = None,
    ) -> UICriticResult:
        """
        Evaluate a screenshot against this critic's criteria.

        Args:
            screenshot_path: Path to the screenshot image
            html_path: Optional path to captured HTML for deeper analysis
            css_data: Optional extracted CSS data (computed styles, etc.)
            url: Optional URL the screenshot was captured from

        Returns:
            UICriticResult with score, pass/fail, and detailed findings
        """
        ...


class BaseCritic(ABC):
    """
    Abstract base class for UI critics.

    Provides common functionality and enforces the critic protocol.
    """

    def __init__(self, config: Any = None):
        """
        Initialize critic with configuration.

        Args:
            config: Critic-specific configuration dataclass
        """
        self.config = config
        self._initialized = False

    @property
    @abstractmethod
    def name(self) -> str:
        """Critic identifier."""
        ...

    @abstractmethod
    def evaluate(
        self,
        screenshot_path: Path,
        *,
        html_path: Path | None = None,
        css_data: dict[str, Any] | None = None,
        url: str | None = None,
    ) -> UICriticResult:
        """Evaluate screenshot against critic criteria."""
        ...

    def _create_result(
        self,
        score: float,
        passed: bool,
        screenshot_path: Path,
        **kwargs: Any,
    ) -> UICriticResult:
        """Helper to create a UICriticResult with common fields."""
        return UICriticResult(
            score=score,
            passed=passed,
            critic_name=self.name,
            screenshot_path=str(screenshot_path),
            **kwargs,
        )

    def _create_stub_result(self, screenshot_path: Path, reason: str) -> UICriticResult:
        """Create a stub result when dependencies are unavailable."""
        return UICriticResult(
            score=0.5,  # Neutral score
            passed=True,  # Don't block on missing deps
            critic_name=self.name,
            screenshot_path=str(screenshot_path),
            metrics={},
            fail_codes=[],
            issues=[f"Stub mode: {reason}"],
            suggestions=[],
            determinism={"stub_mode": True, "reason": reason},
            model_info={},
        )
