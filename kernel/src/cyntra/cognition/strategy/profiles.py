"""
Domain-specific strategy profiles - aggregate patterns across issues.

Groups historical execution data by domain tags and issue type to build
aggregate profiles that inform topology planning and scheduling.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from cyntra.cognition.dynamics.transition_db import TransitionDB

logger = logging.getLogger(__name__)


@dataclass
class DomainProfile:
    """Aggregate strategy profile for a domain/issue-type combination."""

    domain: str
    issue_type: str  # bugfix, feature, refactor, general

    # Execution statistics
    total_runs: int = 0
    success_count: int = 0
    avg_tokens: float = 0.0
    avg_duration_ms: float = 0.0
    avg_gate_pass_rate: float = 0.0

    # Preferred toolchain (most successful)
    preferred_toolchain: str | None = None
    toolchain_success_rates: dict[str, float] = field(default_factory=dict)

    # Dominant strategy dimensions (from strategy_profiles table)
    dominant_patterns: dict[str, str] = field(default_factory=dict)

    @property
    def success_rate(self) -> float:
        if self.total_runs == 0:
            return 0.0
        return self.success_count / self.total_runs

    def to_dict(self) -> dict[str, Any]:
        return {
            "domain": self.domain,
            "issue_type": self.issue_type,
            "total_runs": self.total_runs,
            "success_count": self.success_count,
            "success_rate": self.success_rate,
            "avg_tokens": self.avg_tokens,
            "avg_duration_ms": self.avg_duration_ms,
            "avg_gate_pass_rate": self.avg_gate_pass_rate,
            "preferred_toolchain": self.preferred_toolchain,
            "toolchain_success_rates": self.toolchain_success_rates,
            "dominant_patterns": self.dominant_patterns,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> DomainProfile:
        return cls(
            domain=data["domain"],
            issue_type=data["issue_type"],
            total_runs=data.get("total_runs", 0),
            success_count=data.get("success_count", 0),
            avg_tokens=data.get("avg_tokens", 0.0),
            avg_duration_ms=data.get("avg_duration_ms", 0.0),
            avg_gate_pass_rate=data.get("avg_gate_pass_rate", 0.0),
            preferred_toolchain=data.get("preferred_toolchain"),
            toolchain_success_rates=data.get("toolchain_success_rates", {}),
            dominant_patterns=data.get("dominant_patterns", {}),
        )


def _profile_key(domain: str, issue_type: str) -> str:
    return f"{domain}::{issue_type}"


class DomainProfileStore:
    """
    Builds and queries domain-specific strategy profiles.

    Reads from TransitionDB's strategy_profiles table and aggregates
    by domain + issue_type. Results are cached to disk as JSON.
    """

    def __init__(
        self,
        transition_db: TransitionDB | None = None,
        cache_dir: Path | None = None,
    ) -> None:
        self._db = transition_db
        self._cache_dir = cache_dir
        self._profiles: dict[str, DomainProfile] = {}
        if cache_dir:
            self._load_cache()

    def rebuild(self) -> int:
        """Rebuild all domain profiles from TransitionDB. Returns count built."""
        if self._db is None:
            return 0

        self._profiles.clear()
        buckets: dict[str, list[dict[str, Any]]] = {}

        rows = self._db.get_profiles(limit=5000)
        for row in rows:
            profile_data = row.get("profile", {})
            toolchain = row.get("toolchain") or "unknown"
            outcome = row.get("outcome") or "unknown"

            # Infer domain and issue_type from profile metadata or issue tags
            domain = _infer_domain(row, profile_data)
            issue_type = _infer_issue_type(row, profile_data)
            key = _profile_key(domain, issue_type)

            buckets.setdefault(key, []).append({
                "toolchain": toolchain,
                "outcome": outcome,
                "profile": profile_data,
                "row": row,
            })

        for key, entries in buckets.items():
            domain, issue_type = key.split("::", 1)
            dp = _aggregate_entries(domain, issue_type, entries)
            self._profiles[key] = dp

            # Fetch dominant patterns from TransitionDB's dimension analytics
            if self._db is not None:
                try:
                    # Get optimal patterns for the most successful toolchain
                    optimal = self._db.get_optimal_strategy_for(
                        toolchain=dp.preferred_toolchain,
                        outcome="passed",
                    )
                    dp.dominant_patterns = optimal
                except Exception:
                    pass

        if self._cache_dir:
            self._save_cache()

        logger.info("Rebuilt %d domain profiles", len(self._profiles))
        return len(self._profiles)

    def get(self, domain: str, issue_type: str) -> DomainProfile | None:
        """Get the aggregate profile for a domain + issue type."""
        return self._profiles.get(_profile_key(domain, issue_type))

    def get_for_domain(self, domain: str) -> list[DomainProfile]:
        """Get all profiles for a domain (across issue types)."""
        return [
            p for p in self._profiles.values()
            if p.domain == domain
        ]

    def estimate_tokens(self, domain: str, issue_type: str) -> int | None:
        """Estimate token usage for a domain+type from historical data."""
        dp = self.get(domain, issue_type)
        if dp and dp.total_runs >= 2:
            return int(dp.avg_tokens)
        # Fall back to domain-level average
        domain_profiles = self.get_for_domain(domain)
        if domain_profiles:
            total = sum(p.avg_tokens * p.total_runs for p in domain_profiles)
            count = sum(p.total_runs for p in domain_profiles)
            if count > 0:
                return int(total / count)
        return None

    def preferred_toolchain(self, domain: str, issue_type: str) -> str | None:
        """Get the preferred toolchain for a domain+type."""
        dp = self.get(domain, issue_type)
        if dp:
            return dp.preferred_toolchain
        return None

    def all_profiles(self) -> list[DomainProfile]:
        return list(self._profiles.values())

    def _load_cache(self) -> None:
        if not self._cache_dir:
            return
        cache_file = self._cache_dir / "domain_profiles.json"
        if not cache_file.exists():
            return
        try:
            data = json.loads(cache_file.read_text(encoding="utf-8"))
            for entry in data:
                dp = DomainProfile.from_dict(entry)
                self._profiles[_profile_key(dp.domain, dp.issue_type)] = dp
            logger.debug("Loaded %d cached domain profiles", len(self._profiles))
        except Exception as e:
            logger.warning("Failed to load domain profile cache: %s", e)

    def _save_cache(self) -> None:
        if not self._cache_dir:
            return
        self._cache_dir.mkdir(parents=True, exist_ok=True)
        cache_file = self._cache_dir / "domain_profiles.json"
        data = [dp.to_dict() for dp in self._profiles.values()]
        cache_file.write_text(
            json.dumps(data, indent=2, sort_keys=True),
            encoding="utf-8",
        )


def _infer_domain(row: dict[str, Any], profile_data: dict[str, Any]) -> str:
    """Infer domain from issue metadata or profile context."""
    issue_id = row.get("issue_id") or ""
    # Domain hints from issue ID prefix
    for prefix in ("kernel", "frontend", "infra", "fab", "research", "aegis"):
        if issue_id.startswith(prefix) or f"-{prefix}-" in issue_id:
            return prefix
    # Check profile context for domain field
    context = profile_data.get("context", {})
    if isinstance(context, dict):
        domain = context.get("domain")
        if domain:
            return str(domain)
    return "general"


def _infer_issue_type(row: dict[str, Any], profile_data: dict[str, Any]) -> str:
    """Infer issue type from metadata."""
    issue_id = row.get("issue_id") or ""
    if issue_id.startswith("fix") or "bugfix" in issue_id:
        return "bugfix"
    if issue_id.startswith("feat") or "feature" in issue_id:
        return "feature"
    if issue_id.startswith("refactor") or "refactor" in issue_id:
        return "refactor"
    return "general"


def _aggregate_entries(
    domain: str,
    issue_type: str,
    entries: list[dict[str, Any]],
) -> DomainProfile:
    """Aggregate a list of profile entries into a DomainProfile."""
    total = len(entries)
    successes = [e for e in entries if e["outcome"] == "passed"]

    # Compute toolchain success rates
    toolchain_total: dict[str, int] = {}
    toolchain_passed: dict[str, int] = {}
    for e in entries:
        tc = e["toolchain"]
        toolchain_total[tc] = toolchain_total.get(tc, 0) + 1
        if e["outcome"] == "passed":
            toolchain_passed[tc] = toolchain_passed.get(tc, 0) + 1

    toolchain_success_rates = {
        tc: toolchain_passed.get(tc, 0) / count
        for tc, count in toolchain_total.items()
        if count > 0
    }

    # Pick preferred toolchain: highest success rate with >= 2 runs
    preferred = None
    best_rate = -1.0
    for tc, rate in toolchain_success_rates.items():
        if toolchain_total.get(tc, 0) >= 2 and rate > best_rate:
            best_rate = rate
            preferred = tc

    # Avg confidence from profiles as a proxy for gate pass rate
    confidences = []
    for e in entries:
        profile = e.get("profile") or {}
        avg_conf = profile.get("average_confidence")
        if avg_conf is not None:
            confidences.append(float(avg_conf))

    return DomainProfile(
        domain=domain,
        issue_type=issue_type,
        total_runs=total,
        success_count=len(successes),
        avg_gate_pass_rate=sum(confidences) / len(confidences) if confidences else 0.0,
        preferred_toolchain=preferred,
        toolchain_success_rates=toolchain_success_rates,
    )
