"""
Sentinel Protocol - Periodic Background Agents for System Health.

Sentinels are branded sleeptime agents that run periodically to:
- Maintain system health and coherence
- Keep documentation/beads in sync with code changes
- Monitor for security, coverage, and performance issues
- Prune and consolidate collective memory

Each sentinel implements a focused responsibility and produces
audit trails of any changes made.

Example sentinels:
- BeadGardener: Update bead descriptions, resolve deps, detect orphans
- DocSync: Keep CLAUDE.md and API docs in sync with code
- SecuritySentinel: Scan for vulnerabilities, secrets, insecure patterns
- CoverageSentinel: Track test coverage gaps, create beads
- MemoryGardener: Prune stale memories, consolidate observations
"""

from __future__ import annotations

import asyncio
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any

import structlog

from cyntra.trust.ledger.writer import JSONLSink, LedgerWriter
from cyntra.core.manifests.schema import ShieldSpec
from cyntra.trust.shields.defaults import register_default_shields
from cyntra.trust.shields.manager import ShieldManager
from cyntra.trust.shields.registry import get_registry

logger = structlog.get_logger()


class SentinelState(Enum):
    """Sentinel execution states."""

    IDLE = "idle"  # Waiting for next scheduled run
    RUNNING = "running"  # Currently executing
    PAUSED = "paused"  # Manually paused
    CIRCUIT_OPEN = "circuit_open"  # Too many failures, backing off


@dataclass
class SentinelSchedule:
    """Cron-style schedule configuration for a sentinel."""

    # Simple interval-based scheduling (cron expression support can be added later)
    interval_seconds: int = 3600  # Default: hourly
    run_on_startup: bool = False  # Run immediately when scheduler starts

    # Time windows (optional)
    only_during_idle: bool = True  # Only run when kernel is idle
    min_idle_seconds: int = 60  # Minimum idle time before running

    # Jitter to prevent thundering herd
    jitter_seconds: int = 30  # Random delay up to this amount


@dataclass
class SentinelConfig:
    """Configuration for sentinel behavior."""

    # Execution limits
    max_runtime_seconds: int = 300  # Kill if running longer than 5 min
    max_changes_per_run: int = 10  # Limit changes to prevent runaway

    # Circuit breaker for runaway sentinels
    failure_threshold: int = 3  # Open circuit after N consecutive failures
    circuit_reset_seconds: int = 1800  # 30 min before retrying after circuit opens

    # Dry run mode
    dry_run: bool = False  # Preview changes without applying

    # Audit settings
    audit_retention_days: int = 30  # How long to keep audit logs


@dataclass
class SentinelChange:
    """Record of a single change made by a sentinel."""

    change_type: str  # "bead_update", "doc_update", "memory_prune", etc.
    target: str  # What was changed (file path, bead ID, memory ID)
    description: str  # Human-readable description
    diff: str | None = None  # Optional diff of the change
    timestamp: float = field(default_factory=time.time)

    def to_dict(self) -> dict[str, Any]:
        return {
            "change_type": self.change_type,
            "target": self.target,
            "description": self.description,
            "diff": self.diff,
            "timestamp": self.timestamp,
        }


@dataclass
class SentinelRunResult:
    """Result of a single sentinel execution."""

    sentinel_name: str
    started_at: float
    finished_at: float
    success: bool
    dry_run: bool
    changes: list[SentinelChange] = field(default_factory=list)
    error: str | None = None

    @property
    def duration_seconds(self) -> float:
        return self.finished_at - self.started_at

    @property
    def change_count(self) -> int:
        return len(self.changes)

    def to_dict(self) -> dict[str, Any]:
        return {
            "sentinel_name": self.sentinel_name,
            "started_at": self.started_at,
            "finished_at": self.finished_at,
            "duration_seconds": self.duration_seconds,
            "success": self.success,
            "dry_run": self.dry_run,
            "change_count": self.change_count,
            "changes": [c.to_dict() for c in self.changes],
            "error": self.error,
        }


@dataclass
class SentinelMetrics:
    """Tracking metrics for a sentinel."""

    total_runs: int = 0
    successful_runs: int = 0
    failed_runs: int = 0
    total_changes: int = 0
    consecutive_failures: int = 0
    last_run_at: float | None = None
    last_success_at: float | None = None
    circuit_opened_at: float | None = None

    def record_success(self, change_count: int) -> None:
        """Record a successful run."""
        self.total_runs += 1
        self.successful_runs += 1
        self.total_changes += change_count
        self.consecutive_failures = 0
        self.last_run_at = time.time()
        self.last_success_at = time.time()
        self.circuit_opened_at = None

    def record_failure(self) -> None:
        """Record a failed run."""
        self.total_runs += 1
        self.failed_runs += 1
        self.consecutive_failures += 1
        self.last_run_at = time.time()

    def open_circuit(self) -> None:
        """Open the circuit breaker."""
        self.circuit_opened_at = time.time()

    def to_dict(self) -> dict[str, Any]:
        return {
            "total_runs": self.total_runs,
            "successful_runs": self.successful_runs,
            "failed_runs": self.failed_runs,
            "success_rate": self.successful_runs / self.total_runs if self.total_runs > 0 else 0,
            "total_changes": self.total_changes,
            "consecutive_failures": self.consecutive_failures,
            "last_run_at": self.last_run_at,
            "last_success_at": self.last_success_at,
            "circuit_opened_at": self.circuit_opened_at,
        }


class BaseSentinel(ABC):
    """
    Base protocol for all sentinels.

    Subclasses must implement:
    - name: Unique identifier for this sentinel
    - description: Human-readable description
    - execute(): The main sentinel logic

    The base class provides:
    - Dry run support
    - Change tracking and audit trail
    - Circuit breaker integration
    - Metrics collection
    """

    def __init__(
        self,
        config: SentinelConfig | None = None,
        schedule: SentinelSchedule | None = None,
        repo_root: Path | None = None,
    ) -> None:
        self.config = config or SentinelConfig()
        self.schedule = schedule or SentinelSchedule()
        self.repo_root = repo_root or Path.cwd()
        self.metrics = SentinelMetrics()
        self.state = SentinelState.IDLE
        self._pending_changes: list[SentinelChange] = []
        self._log = logger.bind(sentinel=self.name)

    @property
    @abstractmethod
    def name(self) -> str:
        """Unique identifier for this sentinel."""
        ...

    @property
    @abstractmethod
    def description(self) -> str:
        """Human-readable description of what this sentinel does."""
        ...

    @abstractmethod
    async def execute(self) -> None:
        """
        Main sentinel logic.

        Use self.propose_change() to record changes.
        In dry_run mode, changes are recorded but not applied.
        """
        ...

    def propose_change(
        self,
        change_type: str,
        target: str,
        description: str,
        diff: str | None = None,
    ) -> SentinelChange:
        """
        Propose a change to be made.

        In dry_run mode, changes are recorded but not applied.
        The sentinel should check self.config.dry_run before
        actually making modifications.

        Returns the change record for reference.
        """
        if len(self._pending_changes) >= self.config.max_changes_per_run:
            self._log.warning(
                "max_changes_reached",
                max_changes=self.config.max_changes_per_run,
            )
            raise SentinelMaxChangesError(
                f"Sentinel {self.name} exceeded max changes per run "
                f"({self.config.max_changes_per_run})"
            )

        change = SentinelChange(
            change_type=change_type,
            target=target,
            description=description,
            diff=diff,
        )
        self._pending_changes.append(change)

        self._log.info(
            "change_proposed",
            change_type=change_type,
            target=target,
            dry_run=self.config.dry_run,
        )

        return change

    async def run(self) -> SentinelRunResult:
        """
        Execute the sentinel with full lifecycle management.

        Handles:
        - State transitions
        - Timeout enforcement
        - Error handling
        - Metrics collection
        - Audit trail generation
        """
        # Check circuit breaker
        if self.state == SentinelState.CIRCUIT_OPEN and self.metrics.circuit_opened_at:
            elapsed = time.time() - self.metrics.circuit_opened_at
            if elapsed < self.config.circuit_reset_seconds:
                self._log.info(
                    "circuit_still_open",
                    remaining_seconds=self.config.circuit_reset_seconds - elapsed,
                )
                return SentinelRunResult(
                    sentinel_name=self.name,
                    started_at=time.time(),
                    finished_at=time.time(),
                    success=False,
                    dry_run=self.config.dry_run,
                    error="Circuit breaker open",
                )
            # Circuit timeout elapsed, try again
            self.state = SentinelState.IDLE

        started_at = time.time()
        self.state = SentinelState.RUNNING
        self._pending_changes = []

        try:
            # Run with timeout
            await asyncio.wait_for(
                self.execute(),
                timeout=self.config.max_runtime_seconds,
            )

            finished_at = time.time()
            self.metrics.record_success(len(self._pending_changes))
            self.state = SentinelState.IDLE

            result = SentinelRunResult(
                sentinel_name=self.name,
                started_at=started_at,
                finished_at=finished_at,
                success=True,
                dry_run=self.config.dry_run,
                changes=self._pending_changes.copy(),
            )

            self._log.info(
                "sentinel_completed",
                duration_seconds=result.duration_seconds,
                change_count=result.change_count,
                dry_run=self.config.dry_run,
            )

            return result

        except TimeoutError:
            finished_at = time.time()
            self.metrics.record_failure()
            self._check_circuit_breaker()

            self._log.error(
                "sentinel_timeout",
                max_runtime=self.config.max_runtime_seconds,
            )

            return SentinelRunResult(
                sentinel_name=self.name,
                started_at=started_at,
                finished_at=finished_at,
                success=False,
                dry_run=self.config.dry_run,
                changes=self._pending_changes.copy(),
                error=f"Timeout after {self.config.max_runtime_seconds}s",
            )

        except SentinelMaxChangesError as e:
            finished_at = time.time()
            self.metrics.record_failure()
            self._check_circuit_breaker()

            return SentinelRunResult(
                sentinel_name=self.name,
                started_at=started_at,
                finished_at=finished_at,
                success=False,
                dry_run=self.config.dry_run,
                changes=self._pending_changes.copy(),
                error=str(e),
            )

        except Exception as e:
            finished_at = time.time()
            self.metrics.record_failure()
            self._check_circuit_breaker()

            self._log.exception("sentinel_error", error=str(e))

            return SentinelRunResult(
                sentinel_name=self.name,
                started_at=started_at,
                finished_at=finished_at,
                success=False,
                dry_run=self.config.dry_run,
                changes=self._pending_changes.copy(),
                error=str(e),
            )

    def _check_circuit_breaker(self) -> None:
        """Check if circuit breaker should open."""
        if self.metrics.consecutive_failures >= self.config.failure_threshold:
            self._log.warning(
                "circuit_breaker_opened",
                consecutive_failures=self.metrics.consecutive_failures,
                threshold=self.config.failure_threshold,
            )
            self.state = SentinelState.CIRCUIT_OPEN
            self.metrics.open_circuit()


class SentinelMaxChangesError(Exception):
    """Raised when a sentinel exceeds max_changes_per_run."""
    pass


class SentinelScheduler:
    """
    Manages periodic execution of sentinels.

    Features:
    - Schedule multiple sentinels with different intervals
    - Respect idle-only constraints
    - Jitter to prevent thundering herd
    - Graceful shutdown
    """

    def __init__(self, repo_root: Path | None = None) -> None:
        self.repo_root = repo_root or Path.cwd()
        self._sentinels: dict[str, BaseSentinel] = {}
        self._running = False
        self._tasks: list[asyncio.Task] = []
        self._log = logger.bind(component="SentinelScheduler")
        self._kernel_idle_since: float | None = None

    def register(self, sentinel: BaseSentinel) -> None:
        """Register a sentinel for scheduling."""
        if sentinel.name in self._sentinels:
            raise ValueError(f"Sentinel {sentinel.name} already registered")
        self._sentinels[sentinel.name] = sentinel
        self._log.info("sentinel_registered", name=sentinel.name)

    def unregister(self, name: str) -> None:
        """Unregister a sentinel."""
        if name in self._sentinels:
            del self._sentinels[name]
            self._log.info("sentinel_unregistered", name=name)

    def set_kernel_idle(self, idle: bool) -> None:
        """Notify scheduler of kernel idle state."""
        if idle and self._kernel_idle_since is None:
            self._kernel_idle_since = time.time()
        elif not idle:
            self._kernel_idle_since = None

    def _is_idle_long_enough(self, sentinel: BaseSentinel) -> bool:
        """Check if kernel has been idle long enough for this sentinel."""
        if not sentinel.schedule.only_during_idle:
            return True
        if self._kernel_idle_since is None:
            return False
        idle_duration = time.time() - self._kernel_idle_since
        return idle_duration >= sentinel.schedule.min_idle_seconds

    async def _run_sentinel_loop(self, sentinel: BaseSentinel) -> None:
        """Run loop for a single sentinel."""
        import random

        # Run on startup if configured
        if sentinel.schedule.run_on_startup:
            await sentinel.run()

        while self._running:
            # Wait for interval with jitter
            jitter = random.uniform(0, sentinel.schedule.jitter_seconds)
            await asyncio.sleep(sentinel.schedule.interval_seconds + jitter)

            if not self._running:
                break

            # Check idle constraint
            if not self._is_idle_long_enough(sentinel):
                self._log.debug(
                    "skipping_not_idle",
                    sentinel=sentinel.name,
                )
                continue

            # Run the sentinel
            await sentinel.run()

    async def start(self) -> None:
        """Start the scheduler."""
        if self._running:
            return

        self._running = True
        self._log.info("scheduler_starting", sentinel_count=len(self._sentinels))

        for sentinel in self._sentinels.values():
            task = asyncio.create_task(
                self._run_sentinel_loop(sentinel),
                name=f"sentinel_{sentinel.name}",
            )
            self._tasks.append(task)

    async def stop(self) -> None:
        """Stop the scheduler gracefully."""
        self._running = False
        self._log.info("scheduler_stopping")

        for task in self._tasks:
            task.cancel()

        if self._tasks:
            await asyncio.gather(*self._tasks, return_exceptions=True)

        self._tasks.clear()
        self._log.info("scheduler_stopped")

    async def run_once(self, name: str) -> SentinelRunResult | None:
        """Run a specific sentinel immediately (bypasses schedule)."""
        sentinel = self._sentinels.get(name)
        if not sentinel:
            self._log.warning("sentinel_not_found", name=name)
            return None
        return await sentinel.run()

    async def run_all(self, dry_run: bool = True) -> list[SentinelRunResult]:
        """Run all sentinels immediately (useful for testing)."""
        results = []
        for sentinel in self._sentinels.values():
            # Temporarily set dry_run if requested
            original_dry_run = sentinel.config.dry_run
            if dry_run:
                sentinel.config.dry_run = True

            result = await sentinel.run()
            results.append(result)

            # Restore original setting
            sentinel.config.dry_run = original_dry_run

        return results

    def get_status(self) -> dict[str, Any]:
        """Get scheduler and sentinel status."""
        return {
            "running": self._running,
            "kernel_idle_since": self._kernel_idle_since,
            "sentinels": {
                name: {
                    "state": sentinel.state.value,
                    "description": sentinel.description,
                    "schedule_interval": sentinel.schedule.interval_seconds,
                    "metrics": sentinel.metrics.to_dict(),
                }
                for name, sentinel in self._sentinels.items()
            },
        }

    def should_run_any(self) -> bool:
        """
        Check if any sentinel is due to run.

        Returns True if at least one sentinel:
        - Is not in circuit-open state
        - Has passed its interval since last run
        - Meets idle constraints (if applicable)
        """
        now = time.time()

        for sentinel in self._sentinels.values():
            # Skip if circuit is open and not expired
            if (
                sentinel.state == SentinelState.CIRCUIT_OPEN
                and sentinel.metrics.circuit_opened_at
            ):
                elapsed = now - sentinel.metrics.circuit_opened_at
                if elapsed < sentinel.config.circuit_reset_seconds:
                    continue
                # Circuit timeout elapsed, can run

            # Check idle constraint
            if not self._is_idle_long_enough(sentinel):
                continue

            # Check if interval has passed
            if sentinel.metrics.last_run_at is None:
                # Never run, should run if run_on_startup or first check
                return True

            elapsed = now - sentinel.metrics.last_run_at
            if elapsed >= sentinel.schedule.interval_seconds:
                return True

        return False

    async def run_due_sentinels(
        self,
        filter_names: list[str] | None = None,
    ) -> list[SentinelRunResult]:
        """
        Run all sentinels that are due for execution.

        Args:
            filter_names: If provided, only run sentinels with these names

        Returns:
            List of results from sentinels that ran
        """
        results = []
        now = time.time()

        for name, sentinel in self._sentinels.items():
            # Apply name filter if provided
            if filter_names and name not in filter_names:
                continue

            # Skip if circuit is open and not expired
            if (
                sentinel.state == SentinelState.CIRCUIT_OPEN
                and sentinel.metrics.circuit_opened_at
            ):
                elapsed = now - sentinel.metrics.circuit_opened_at
                if elapsed < sentinel.config.circuit_reset_seconds:
                    self._log.debug(
                        "skipping_circuit_open",
                        sentinel=name,
                        remaining=sentinel.config.circuit_reset_seconds - elapsed,
                    )
                    continue

            # Check idle constraint
            if not self._is_idle_long_enough(sentinel):
                self._log.debug("skipping_not_idle_enough", sentinel=name)
                continue

            # Check if due (interval passed or never run)
            should_run = False
            if sentinel.metrics.last_run_at is None:
                should_run = True
            else:
                elapsed = now - sentinel.metrics.last_run_at
                if elapsed >= sentinel.schedule.interval_seconds:
                    should_run = True

            if should_run:
                self._log.info("running_due_sentinel", sentinel=name)
                result = await sentinel.run()
                results.append(result)

        return results

    def get_sentinel(self, name: str) -> BaseSentinel | None:
        """Get a registered sentinel by name."""
        return self._sentinels.get(name)


# =============================================================================
# Sentinel Implementations
# =============================================================================


@dataclass
class BeadGardenerConfig:
    """Configuration for BeadGardener sentinel."""

    # Staleness detection
    stale_days_threshold: int = 14  # Beads open > 14 days with no activity
    warn_days_threshold: int = 7  # Warn about beads approaching staleness

    # Events to scan
    events_lookback_hours: int = 24  # Only scan events from last 24 hours

    # What to check
    check_orphaned_beads: bool = True
    check_stale_beads: bool = True
    check_dependency_graph: bool = True
    check_ready_promotions: bool = True  # Promote open→ready when blockers done
    check_completed_updates: bool = True  # Update descriptions from events


class BeadGardenerSentinel(BaseSentinel):
    """
    Watches completed work and maintains bead hygiene.

    Responsibilities:
    - Detect orphaned beads (no parent, not an epic)
    - Detect stale beads (open too long with no activity)
    - Validate dependency graph (circular deps, missing refs)
    - Promote beads to 'ready' when blockers complete
    - Update bead descriptions with implementation learnings
    """

    def __init__(
        self,
        config: SentinelConfig | None = None,
        schedule: SentinelSchedule | None = None,
        repo_root: Path | None = None,
        gardener_config: BeadGardenerConfig | None = None,
    ) -> None:
        super().__init__(config, schedule, repo_root)
        self.gardener_config = gardener_config or BeadGardenerConfig()
        self._state_manager: Any = None

    @property
    def name(self) -> str:
        return "bead_gardener"

    @property
    def description(self) -> str:
        return "Maintains bead hygiene: updates descriptions, resolves deps, detects orphans"

    def _get_state_manager(self) -> Any:
        """Lazy-load StateManager to avoid circular imports."""
        if self._state_manager is None:
            from cyntra.core.state.manager import StateManager
            self._state_manager = StateManager(repo_root=self.repo_root)
        return self._state_manager

    async def execute(self) -> None:
        """Run bead gardening checks."""
        state_mgr = self._get_state_manager()
        graph = state_mgr.load_graph()

        if not graph.issues:
            self._log.info("no_beads_found")
            return

        # Run each check
        if self.gardener_config.check_orphaned_beads:
            await self._check_orphaned_beads(graph)

        if self.gardener_config.check_stale_beads:
            await self._check_stale_beads(graph)

        if self.gardener_config.check_dependency_graph:
            await self._check_dependency_graph(graph)

        if self.gardener_config.check_ready_promotions:
            await self._check_ready_promotions(graph, state_mgr)

        if self.gardener_config.check_completed_updates:
            await self._check_completed_updates(graph, state_mgr)

    async def _check_orphaned_beads(self, graph: Any) -> None:
        """Find beads without parents that aren't epics."""
        orphaned = []

        for issue in graph.issues:
            # Skip if it has a parent
            if issue.dk_parent:
                continue

            # Skip if it's an epic (epics don't need parents)
            if "epic" in issue.tags:
                continue

            # Skip if it's already done
            if issue.status == "done":
                continue

            orphaned.append(issue)

        if orphaned:
            self._log.info("orphaned_beads_found", count=len(orphaned))
            for issue in orphaned[:5]:  # Limit to first 5
                self.propose_change(
                    change_type="orphaned_bead_detected",
                    target=f"bead:{issue.id}",
                    description=f"Orphaned bead '{issue.title}' has no parent epic",
                )

    async def _check_stale_beads(self, graph: Any) -> None:
        """Find beads that have been open too long."""
        from datetime import UTC, datetime

        now = datetime.now(UTC)
        stale_threshold = self.gardener_config.stale_days_threshold
        warn_threshold = self.gardener_config.warn_days_threshold

        stale = []
        warning = []

        for issue in graph.issues:
            # Only check open/ready beads
            if issue.status not in ("open", "ready"):
                continue

            # Calculate age in days
            age_days = (now - issue.updated).days

            if age_days >= stale_threshold:
                stale.append((issue, age_days))
            elif age_days >= warn_threshold:
                warning.append((issue, age_days))

        if stale:
            self._log.info("stale_beads_found", count=len(stale))
            for issue, age in stale[:5]:
                self.propose_change(
                    change_type="stale_bead_detected",
                    target=f"bead:{issue.id}",
                    description=f"Bead '{issue.title}' stale for {age} days - consider closing or updating",
                )

        if warning:
            self._log.debug("beads_approaching_staleness", count=len(warning))

    async def _check_dependency_graph(self, graph: Any) -> None:
        """Validate dependency graph integrity."""
        issues_by_id = {i.id: i for i in graph.issues}
        problems = []

        # Check for missing references
        for dep in graph.deps:
            if dep.from_id not in issues_by_id:
                problems.append(f"Dep references missing bead: {dep.from_id}")
            if dep.to_id not in issues_by_id:
                problems.append(f"Dep references missing bead: {dep.to_id}")

        # Check for circular dependencies (simple cycle detection)
        # Build adjacency list for blocking deps
        blocking_graph: dict[str, list[str]] = {}
        for dep in graph.deps:
            if dep.dep_type == "blocks":
                if dep.from_id not in blocking_graph:
                    blocking_graph[dep.from_id] = []
                blocking_graph[dep.from_id].append(dep.to_id)

        # DFS to find cycles
        visited: set[str] = set()
        rec_stack: set[str] = set()

        def has_cycle(node: str) -> bool:
            visited.add(node)
            rec_stack.add(node)

            for neighbor in blocking_graph.get(node, []):
                if neighbor not in visited:
                    if has_cycle(neighbor):
                        return True
                elif neighbor in rec_stack:
                    return True

            rec_stack.remove(node)
            return False

        for node in blocking_graph:
            if node not in visited and has_cycle(node):
                problems.append(f"Circular dependency detected involving bead {node}")
                break  # One cycle is enough to report

        # Check for self-references
        for dep in graph.deps:
            if dep.from_id == dep.to_id:
                problems.append(f"Self-referencing dependency on bead {dep.from_id}")

        if problems:
            self._log.warning("dependency_graph_problems", count=len(problems))
            for problem in problems[:5]:
                self.propose_change(
                    change_type="dependency_graph_issue",
                    target="deps.jsonl",
                    description=problem,
                )

    async def _check_ready_promotions(self, graph: Any, state_mgr: Any) -> None:
        """Promote beads to 'ready' when all blockers are done."""
        promotable = []

        for issue in graph.issues:
            # Only check 'open' beads (not already ready or done)
            if issue.status != "open":
                continue

            # Get blocking dependencies
            blockers = graph.get_blocking_deps(issue.id)

            # If no blockers, or all blockers are done, can promote
            if not blockers or all(b.status == "done" for b in blockers):
                promotable.append(issue)

        if promotable:
            self._log.info("promotable_beads_found", count=len(promotable))
            for issue in promotable[:5]:
                blocker_info = ""
                blockers = graph.get_blocking_deps(issue.id)
                if blockers:
                    done_titles = [b.title[:30] for b in blockers if b.status == "done"]
                    blocker_info = f" (blockers completed: {', '.join(done_titles[:2])})"

                self.propose_change(
                    change_type="ready_promotion",
                    target=f"bead:{issue.id}",
                    description=f"Bead '{issue.title}' can be promoted to 'ready'{blocker_info}",
                )

                # Actually perform the update if not in dry-run mode
                if not self.config.dry_run:
                    state_mgr.update_issue(issue.id, status="ready")

    async def _check_completed_updates(self, graph: Any, state_mgr: Any) -> None:
        """Scan recent events for completed work and update beads."""
        import json
        from datetime import UTC, datetime

        events_file = self.repo_root / ".cyntra" / "logs" / "events.jsonl"
        if not events_file.exists():
            return

        now = datetime.now(UTC)
        lookback_hours = self.gardener_config.events_lookback_hours
        recent_completions: dict[str, dict] = {}

        # Parse recent events
        try:
            with open(events_file) as f:
                for line in f:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        event = json.loads(line)
                        event_type = event.get("type", "")
                        timestamp_str = event.get("timestamp", "")

                        # Parse timestamp
                        try:
                            ts = datetime.fromisoformat(timestamp_str.rstrip("Z"))
                            ts = ts.replace(tzinfo=UTC)
                        except (ValueError, TypeError):
                            continue

                        # Check if recent enough
                        age_hours = (now - ts).total_seconds() / 3600
                        if age_hours > lookback_hours:
                            continue

                        # Track completions
                        issue_id = event.get("issue_id")
                        if issue_id and event_type in ("issue.completed", "workcell.completed"):
                            recent_completions[issue_id] = event

                    except json.JSONDecodeError:
                        continue
        except OSError:
            return

        if not recent_completions:
            return

        # Check if any completed issues need description updates
        issues_by_id = {i.id: i for i in graph.issues}

        for issue_id, event in recent_completions.items():
            issue = issues_by_id.get(issue_id)
            if not issue:
                continue

            # If issue is now done but description doesn't mention completion
            if issue.status == "done":
                event_data = event.get("data", {})
                toolchain = event_data.get("toolchain", "unknown")

                # Propose adding completion note
                self.propose_change(
                    change_type="completion_annotation",
                    target=f"bead:{issue_id}",
                    description=f"Bead '{issue.title}' completed via {toolchain} - consider adding implementation notes",
                )

        self._log.info(
            "scanned_recent_completions",
            count=len(recent_completions),
        )


@dataclass
class DocSyncConfig:
    """Configuration for DocSyncSentinel."""

    # Which checks to run
    check_directory_structure: bool = True
    check_file_references: bool = True
    check_mise_version_sync: bool = True
    check_mise_task_sync: bool = True
    check_module_existence: bool = True
    check_dead_doc_links: bool = True

    # CLAUDE.md location (relative to repo root)
    claude_md_path: str = "CLAUDE.md"
    mise_toml_path: str = ".mise.toml"

    # Directories to validate from project structure
    expected_directories: list[str] = field(
        default_factory=lambda: [
            "apps/desktop",
            "kernel/src/cyntra",
            "kernel/src/cyntra/kernel",
            "kernel/src/cyntra/adapters",
            "kernel/src/cyntra/workcell",
            "kernel/src/cyntra/state",
            "kernel/src/cyntra/fab",
            "fab/gates",
            "fab/lookdev",
            "docs",
        ]
    )

    # Files that should exist
    expected_files: list[str] = field(
        default_factory=lambda: [
            ".cyntra/config.yaml",
            ".beads/issues.jsonl",
        ]
    )

    # Python modules that should be importable (relative paths)
    expected_modules: list[str] = field(
        default_factory=lambda: [
            "kernel/src/cyntra/kernel/scheduler.py",
            "kernel/src/cyntra/kernel/dispatcher.py",
            "kernel/src/cyntra/kernel/verifier.py",
        ]
    )

    # Doc directories to scan for dead links
    doc_directories: list[str] = field(
        default_factory=lambda: ["docs", "kernel"]
    )


class DocSyncSentinel(BaseSentinel):
    """
    Keeps documentation in sync with code changes.

    Responsibilities:
    - Verify directories in CLAUDE.md project structure exist
    - Check file references in documentation
    - Sync mise.toml versions with CLAUDE.md
    - Validate mise tasks mentioned in docs
    - Check Python modules exist
    - Detect dead documentation links
    """

    def __init__(
        self,
        config: SentinelConfig | None = None,
        doc_config: DocSyncConfig | None = None,
        schedule: SentinelSchedule | None = None,
        repo_root: Path | None = None,
    ) -> None:
        super().__init__(config, schedule, repo_root)
        self.doc_config = doc_config or DocSyncConfig()

    @property
    def name(self) -> str:
        return "doc_sync"

    @property
    def description(self) -> str:
        return "Keeps docs in sync with code: CLAUDE.md, API docs, README examples"

    async def execute(self) -> None:
        """Run all configured doc sync checks."""
        self._log.info("starting_doc_sync")

        if self.doc_config.check_directory_structure:
            await self._check_directory_structure()

        if self.doc_config.check_file_references:
            await self._check_file_references()

        if self.doc_config.check_mise_version_sync:
            await self._check_mise_version_sync()

        if self.doc_config.check_mise_task_sync:
            await self._check_mise_task_sync()

        if self.doc_config.check_module_existence:
            await self._check_module_existence()

        if self.doc_config.check_dead_doc_links:
            await self._check_dead_doc_links()

        self._log.info("doc_sync_complete")

    async def _check_directory_structure(self) -> None:
        """Verify directories mentioned in project structure exist."""
        missing = []

        for dir_path in self.doc_config.expected_directories:
            full_path = self.repo_root / dir_path
            if not full_path.is_dir():
                missing.append(dir_path)

        if missing:
            self._log.warning("missing_directories", count=len(missing))
            for dir_path in missing[:5]:
                self.propose_change(
                    change_type="missing_directory",
                    target=f"dir:{dir_path}",
                    description=(
                        f"Directory '{dir_path}' listed in CLAUDE.md does not exist"
                    ),
                )

    async def _check_file_references(self) -> None:
        """Verify files referenced in documentation exist."""
        missing = []

        for file_path in self.doc_config.expected_files:
            full_path = self.repo_root / file_path
            if not full_path.exists():
                missing.append(file_path)

        if missing:
            self._log.warning("missing_files", count=len(missing))
            for file_path in missing[:5]:
                self.propose_change(
                    change_type="missing_file",
                    target=f"file:{file_path}",
                    description=(
                        f"File '{file_path}' referenced in docs does not exist"
                    ),
                )

    async def _check_mise_version_sync(self) -> None:
        """Compare tool versions in CLAUDE.md with .mise.toml."""
        import re

        claude_md_path = self.repo_root / self.doc_config.claude_md_path
        mise_toml_path = self.repo_root / self.doc_config.mise_toml_path

        if not claude_md_path.exists() or not mise_toml_path.exists():
            self._log.debug("mise_sync_skip", reason="files not found")
            return

        # Parse mise.toml for tool versions
        mise_versions: dict[str, str] = {}
        with open(mise_toml_path) as f:
            mise_content = f.read()
            # Parse [tools] section
            tools_match = re.search(
                r'\[tools\](.*?)(?:\n\[|\Z)', mise_content, re.DOTALL
            )
            if tools_match:
                tools_section = tools_match.group(1)
                for line in tools_section.strip().split('\n'):
                    match = re.match(r'(\w+)\s*=\s*"?([^"\n]+)"?', line.strip())
                    if match:
                        tool, version = match.groups()
                        mise_versions[tool.lower()] = version.strip('"')

        # Parse CLAUDE.md for version comments (in the mise current example)
        claude_versions: dict[str, str] = {}
        with open(claude_md_path) as f:
            claude_content = f.read()
            # Look for patterns like "# python  3.12.12"
            version_pattern = r'#\s*(\w+)\s+([\d.]+)'
            for match in re.finditer(version_pattern, claude_content):
                tool, version = match.groups()
                claude_versions[tool.lower()] = version

        # Compare versions
        mismatches = []
        for tool, mise_ver in mise_versions.items():
            claude_ver = claude_versions.get(tool)
            if claude_ver and not mise_ver.startswith(claude_ver.split('.')[0]):
                # Major version mismatch
                mismatches.append((tool, mise_ver, claude_ver))

        if mismatches:
            self._log.warning("mise_version_mismatch", count=len(mismatches))
            for tool, mise_ver, claude_ver in mismatches[:3]:
                self.propose_change(
                    change_type="version_mismatch",
                    target=f"tool:{tool}",
                    description=(
                        f"Tool '{tool}' version mismatch: "
                        f".mise.toml has {mise_ver}, CLAUDE.md shows {claude_ver}"
                    ),
                )

    async def _check_mise_task_sync(self) -> None:
        """Verify mise tasks mentioned in CLAUDE.md exist in .mise.toml."""
        import re

        claude_md_path = self.repo_root / self.doc_config.claude_md_path
        mise_toml_path = self.repo_root / self.doc_config.mise_toml_path

        if not claude_md_path.exists() or not mise_toml_path.exists():
            return

        # Parse mise.toml for task names
        available_tasks: set[str] = set()
        with open(mise_toml_path) as f:
            mise_content = f.read()
            # Find [tasks.X] sections
            for match in re.finditer(r'\[tasks\.(\w+(?:-\w+)*)\]', mise_content):
                available_tasks.add(match.group(1))

        # Parse CLAUDE.md for "mise run X" commands
        referenced_tasks: set[str] = set()
        with open(claude_md_path) as f:
            claude_content = f.read()
            for match in re.finditer(r'mise\s+run\s+(\w+(?:-\w+)*)', claude_content):
                referenced_tasks.add(match.group(1))

        # Find missing tasks
        missing_tasks = referenced_tasks - available_tasks

        if missing_tasks:
            self._log.warning("missing_mise_tasks", count=len(missing_tasks))
            for task in list(missing_tasks)[:5]:
                self.propose_change(
                    change_type="missing_mise_task",
                    target=f"task:{task}",
                    description=(
                        f"Mise task '{task}' referenced in CLAUDE.md "
                        f"but not defined in .mise.toml"
                    ),
                )

    async def _check_module_existence(self) -> None:
        """Verify Python modules mentioned in docs exist."""
        missing = []

        for module_path in self.doc_config.expected_modules:
            full_path = self.repo_root / module_path
            if not full_path.exists():
                missing.append(module_path)

        if missing:
            self._log.warning("missing_modules", count=len(missing))
            for module_path in missing[:5]:
                self.propose_change(
                    change_type="missing_module",
                    target=f"module:{module_path}",
                    description=(
                        f"Python module '{module_path}' mentioned in docs "
                        f"does not exist"
                    ),
                )

    async def _check_dead_doc_links(self) -> None:
        """Find broken links in markdown files."""
        import re

        dead_links: list[tuple[str, str, str]] = []

        for doc_dir in self.doc_config.doc_directories:
            dir_path = self.repo_root / doc_dir
            if not dir_path.exists():
                continue

            # Find all markdown files
            for md_file in dir_path.rglob("*.md"):
                # Skip node_modules and .venv
                if "node_modules" in str(md_file) or ".venv" in str(md_file):
                    continue

                try:
                    content = md_file.read_text(encoding="utf-8")
                except (OSError, UnicodeDecodeError):
                    continue

                # Find local file links: [text](./path) or [text](path.md)
                link_pattern = r'\[([^\]]+)\]\(([^)]+)\)'
                for match in re.finditer(link_pattern, content):
                    link_text, link_target = match.groups()

                    # Skip external URLs and anchors
                    if link_target.startswith(('http://', 'https://', '#', 'mailto:')):
                        continue

                    # Remove anchor from link
                    link_target = link_target.split('#')[0]
                    if not link_target:
                        continue

                    # Resolve relative to the markdown file's directory
                    if link_target.startswith('/'):
                        # Absolute from repo root
                        target_path = self.repo_root / link_target.lstrip('/')
                    else:
                        # Relative to the markdown file
                        target_path = md_file.parent / link_target

                    # Check if target exists
                    if not target_path.exists():
                        rel_md = md_file.relative_to(self.repo_root)
                        dead_links.append((str(rel_md), link_target, link_text))

        if dead_links:
            self._log.warning("dead_links_found", count=len(dead_links))
            for md_file, target, text in dead_links[:5]:
                self.propose_change(
                    change_type="dead_doc_link",
                    target=f"file:{md_file}",
                    description=(
                        f"Dead link in '{md_file}': [{text}]({target})"
                    ),
                )


@dataclass
class SecurityConfig:
    """Configuration for SecuritySentinel."""

    # Which checks to run
    check_secrets: bool = True
    check_insecure_patterns: bool = True
    check_sensitive_files: bool = True
    check_hardcoded_credentials: bool = True

    # Directories to scan (relative to repo root)
    scan_directories: list[str] = field(
        default_factory=lambda: ["kernel", "apps", "fab", "crates"]
    )

    # File extensions to scan for secrets/patterns
    code_extensions: list[str] = field(
        default_factory=lambda: [
            ".py", ".js", ".ts", ".tsx", ".jsx", ".rs", ".go",
            ".java", ".rb", ".php", ".sh", ".bash", ".yaml", ".yml",
            ".json", ".toml", ".env", ".ini", ".cfg", ".conf",
        ]
    )

    # Files/patterns to exclude from scanning
    exclude_patterns: list[str] = field(
        default_factory=lambda: [
            "node_modules", ".venv", "venv", "__pycache__",
            ".git", "target", "dist", "build", ".pytest_cache",
            "*.min.js", "*.bundle.js", "package-lock.json",
            "yarn.lock", "Cargo.lock", "poetry.lock",
        ]
    )

    # Sensitive files that shouldn't be committed
    sensitive_file_patterns: list[str] = field(
        default_factory=lambda: [
            ".env", ".env.local", ".env.production",
            "credentials.json", "secrets.yaml", "secrets.yml",
            "*.pem", "*.key", "id_rsa", "id_ed25519",
            ".npmrc", ".pypirc", "token.txt",
        ]
    )

    # Maximum file size to scan (bytes) - skip large files
    max_file_size: int = 1_000_000  # 1MB


class SecuritySentinel(BaseSentinel):
    """
    Periodic security scanning.

    Responsibilities:
    - Scan for secrets in code (API keys, tokens, passwords)
    - Detect insecure patterns (SQL injection, command injection, etc.)
    - Check for sensitive files that shouldn't be committed
    - Detect hardcoded credentials
    """

    # Secret patterns to detect
    SECRET_PATTERNS = [
        # API Keys
        (r'(?i)(api[_-]?key|apikey)\s*[=:]\s*["\']?([a-zA-Z0-9_\-]{20,})["\']?', "API key"),
        (r'(?i)(secret[_-]?key|secretkey)\s*[=:]\s*["\']?([a-zA-Z0-9_\-]{20,})["\']?', "Secret key"),
        # AWS
        (r'AKIA[0-9A-Z]{16}', "AWS Access Key ID"),
        (r'(?i)aws[_-]?secret[_-]?access[_-]?key\s*[=:]\s*["\']?([a-zA-Z0-9/+=]{40})["\']?', "AWS Secret Key"),
        # GitHub
        (r'ghp_[a-zA-Z0-9]{36}', "GitHub Personal Access Token"),
        (r'gho_[a-zA-Z0-9]{36}', "GitHub OAuth Token"),
        (r'ghu_[a-zA-Z0-9]{36}', "GitHub User Token"),
        (r'ghs_[a-zA-Z0-9]{36}', "GitHub Server Token"),
        # Slack
        (r'xox[baprs]-[0-9]{10,13}-[0-9]{10,13}-[a-zA-Z0-9]{24}', "Slack Token"),
        # Generic tokens
        (r'(?i)(bearer|token|auth)\s*[=:]\s*["\']?([a-zA-Z0-9_\-\.]{20,})["\']?', "Auth token"),
        # Private keys
        (r'-----BEGIN (RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----', "Private key"),
        # Passwords in config
        (r'(?i)(password|passwd|pwd)\s*[=:]\s*["\']([^"\']{8,})["\']', "Hardcoded password"),
        # Database URLs with credentials
        (r'(?i)(mysql|postgres|postgresql|mongodb|redis)://[^:]+:[^@]+@', "Database URL with credentials"),
        # JWT
        (r'eyJ[a-zA-Z0-9_-]*\.eyJ[a-zA-Z0-9_-]*\.[a-zA-Z0-9_-]*', "JWT Token"),
    ]

    # Insecure code patterns
    INSECURE_PATTERNS = [
        # SQL Injection
        (r'(?i)execute\s*\(\s*["\'].*%s', "python", "Potential SQL injection (use parameterized queries)"),
        (r'(?i)cursor\.execute\s*\(\s*f["\']', "python", "Potential SQL injection with f-string"),
        (r'(?i)\.query\s*\(\s*`.*\$\{', "javascript", "Potential SQL injection with template literal"),
        # Command Injection
        (r'(?i)os\.system\s*\(', "python", "os.system() - use subprocess with shell=False"),
        (r'(?i)subprocess\.\w+\([^)]*shell\s*=\s*True', "python", "subprocess with shell=True"),
        (r'(?i)eval\s*\(', "python", "eval() usage - potential code injection"),
        (r'(?i)exec\s*\(', "python", "exec() usage - potential code injection"),
        # XSS
        (r'innerHTML\s*=', "javascript", "innerHTML assignment - potential XSS"),
        (r'dangerouslySetInnerHTML', "javascript", "dangerouslySetInnerHTML - potential XSS"),
        (r'document\.write\s*\(', "javascript", "document.write() - potential XSS"),
        # Insecure random
        (r'(?i)random\.random\s*\(', "python", "random.random() for security - use secrets module"),
        (r'Math\.random\s*\(', "javascript", "Math.random() for security - use crypto.getRandomValues"),
        # Hardcoded IPs/hosts (may indicate dev config in prod)
        (r'(?i)(localhost|127\.0\.0\.1|0\.0\.0\.0):\d+', "any", "Hardcoded localhost - may leak in production"),
        # Insecure deserialization
        (r'pickle\.loads?\s*\(', "python", "pickle.load() - insecure deserialization"),
        (r'yaml\.load\s*\([^)]*Loader\s*=\s*None', "python", "yaml.load without safe Loader"),
        (r'yaml\.load\s*\([^)]*\)', "python", "yaml.load() - use yaml.safe_load()"),
        # Weak crypto
        (r'(?i)(md5|sha1)\s*\(', "any", "Weak hash algorithm - use SHA-256 or better"),
        (r'(?i)DES|RC4|Blowfish', "any", "Weak encryption algorithm"),
    ]

    def __init__(
        self,
        config: SentinelConfig | None = None,
        security_config: SecurityConfig | None = None,
        schedule: SentinelSchedule | None = None,
        repo_root: Path | None = None,
    ) -> None:
        super().__init__(config, schedule, repo_root)
        self.security_config = security_config or SecurityConfig()

    @property
    def name(self) -> str:
        return "security"

    @property
    def description(self) -> str:
        return "Security scanning: secrets, insecure patterns, sensitive files"

    async def execute(self) -> None:
        """Run all configured security checks."""
        self._log.info("starting_security_scan")

        if self.security_config.check_sensitive_files:
            await self._check_sensitive_files()

        if self.security_config.check_secrets:
            await self._scan_for_secrets()

        if self.security_config.check_insecure_patterns:
            await self._scan_for_insecure_patterns()

        if self.security_config.check_hardcoded_credentials:
            await self._check_hardcoded_credentials()

        self._log.info("security_scan_complete")

    def _should_scan_file(self, file_path: Path) -> bool:
        """Check if file should be scanned."""
        # Check exclusions
        path_str = str(file_path)
        for pattern in self.security_config.exclude_patterns:
            if pattern.startswith("*"):
                if path_str.endswith(pattern[1:]):
                    return False
            elif pattern in path_str:
                return False

        # Check extension
        if file_path.suffix not in self.security_config.code_extensions:
            return False

        # Check file size
        try:
            if file_path.stat().st_size > self.security_config.max_file_size:
                return False
        except OSError:
            return False

        return True

    def _get_files_to_scan(self) -> list[Path]:
        """Get list of files to scan."""
        files = []
        for scan_dir in self.security_config.scan_directories:
            dir_path = self.repo_root / scan_dir
            if not dir_path.exists():
                continue

            for file_path in dir_path.rglob("*"):
                if file_path.is_file() and self._should_scan_file(file_path):
                    files.append(file_path)

        return files

    async def _check_sensitive_files(self) -> None:
        """Check for sensitive files that shouldn't be committed."""
        import fnmatch

        found_sensitive: list[tuple[str, str]] = []

        for scan_dir in self.security_config.scan_directories:
            dir_path = self.repo_root / scan_dir
            if not dir_path.exists():
                continue

            for file_path in dir_path.rglob("*"):
                if not file_path.is_file():
                    continue

                # Check exclusions
                path_str = str(file_path)
                skip = False
                for pattern in self.security_config.exclude_patterns:
                    if pattern in path_str:
                        skip = True
                        break
                if skip:
                    continue

                # Check against sensitive patterns
                file_name = file_path.name
                for pattern in self.security_config.sensitive_file_patterns:
                    if fnmatch.fnmatch(file_name, pattern):
                        rel_path = file_path.relative_to(self.repo_root)
                        found_sensitive.append((str(rel_path), pattern))
                        break

        if found_sensitive:
            self._log.warning("sensitive_files_found", count=len(found_sensitive))
            for file_path, pattern in found_sensitive[:5]:
                self.propose_change(
                    change_type="sensitive_file",
                    target=f"file:{file_path}",
                    description=(
                        f"Sensitive file '{file_path}' matches pattern '{pattern}' - "
                        f"should be in .gitignore"
                    ),
                )

    async def _scan_for_secrets(self) -> None:
        """Scan code files for secrets."""
        import re

        secrets_found: list[tuple[str, int, str, str]] = []
        files = self._get_files_to_scan()

        for file_path in files:
            try:
                content = file_path.read_text(encoding="utf-8", errors="ignore")
            except OSError:
                continue

            lines = content.split('\n')
            for line_num, line in enumerate(lines, 1):
                # Skip comments and empty lines
                stripped = line.strip()
                if not stripped or stripped.startswith('#') or stripped.startswith('//'):
                    continue

                for pattern, secret_type in self.SECRET_PATTERNS:
                    if re.search(pattern, line):
                        rel_path = file_path.relative_to(self.repo_root)
                        # Truncate the line for display
                        display_line = line[:80] + "..." if len(line) > 80 else line
                        secrets_found.append(
                            (str(rel_path), line_num, secret_type, display_line.strip())
                        )
                        break  # One match per line is enough

        if secrets_found:
            self._log.warning("secrets_found", count=len(secrets_found))
            for file_path, line_num, secret_type, _ in secrets_found[:5]:
                self.propose_change(
                    change_type="secret_detected",
                    target=f"file:{file_path}:{line_num}",
                    description=(
                        f"Potential {secret_type} found in '{file_path}' at line {line_num}"
                    ),
                )

    async def _scan_for_insecure_patterns(self) -> None:
        """Scan for insecure code patterns."""
        import re

        issues_found: list[tuple[str, int, str, str]] = []
        files = self._get_files_to_scan()

        for file_path in files:
            try:
                content = file_path.read_text(encoding="utf-8", errors="ignore")
            except OSError:
                continue

            # Determine file type
            ext = file_path.suffix.lower()
            if ext in (".py",):
                file_type = "python"
            elif ext in (".js", ".ts", ".jsx", ".tsx"):
                file_type = "javascript"
            else:
                file_type = "any"

            lines = content.split('\n')
            for line_num, line in enumerate(lines, 1):
                # Skip comments
                stripped = line.strip()
                if stripped.startswith('#') or stripped.startswith('//'):
                    continue

                for pattern, lang, description in self.INSECURE_PATTERNS:
                    # Check if pattern applies to this file type
                    if lang not in ("any", file_type):
                        continue

                    if re.search(pattern, line):
                        rel_path = file_path.relative_to(self.repo_root)
                        issues_found.append(
                            (str(rel_path), line_num, description, line.strip()[:60])
                        )
                        break  # One match per line

        if issues_found:
            self._log.warning("insecure_patterns_found", count=len(issues_found))
            for file_path, line_num, description, _ in issues_found[:5]:
                self.propose_change(
                    change_type="insecure_pattern",
                    target=f"file:{file_path}:{line_num}",
                    description=(
                        f"Insecure pattern in '{file_path}' line {line_num}: {description}"
                    ),
                )

    async def _check_hardcoded_credentials(self) -> None:
        """Check for hardcoded credentials in config files."""
        import re

        # Patterns for credential-like assignments
        credential_patterns = [
            (r'(?i)(password|passwd|pwd|secret|token|api_key|apikey)\s*[=:]\s*["\'][^"\']+["\']',
             "Hardcoded credential"),
            (r'(?i)(username|user|login)\s*[=:]\s*["\'][^"\']+["\'].*'
             r'(password|passwd|pwd)\s*[=:]\s*["\'][^"\']+["\']',
             "Username and password pair"),
        ]

        # Config file extensions
        config_extensions = {".yaml", ".yml", ".json", ".toml", ".ini", ".cfg", ".conf", ".env"}

        issues_found: list[tuple[str, int, str]] = []

        for scan_dir in self.security_config.scan_directories:
            dir_path = self.repo_root / scan_dir
            if not dir_path.exists():
                continue

            for file_path in dir_path.rglob("*"):
                if not file_path.is_file():
                    continue

                if file_path.suffix.lower() not in config_extensions:
                    continue

                # Skip excluded
                path_str = str(file_path)
                skip = False
                for pattern in self.security_config.exclude_patterns:
                    if pattern in path_str:
                        skip = True
                        break
                if skip:
                    continue

                try:
                    content = file_path.read_text(encoding="utf-8", errors="ignore")
                except OSError:
                    continue

                lines = content.split('\n')
                for line_num, line in enumerate(lines, 1):
                    # Skip lines that look like examples or templates
                    if any(x in line.lower() for x in ["example", "changeme", "xxx", "your_"]):
                        continue

                    for pattern, desc in credential_patterns:
                        if re.search(pattern, line):
                            rel_path = file_path.relative_to(self.repo_root)
                            issues_found.append((str(rel_path), line_num, desc))
                            break

        if issues_found:
            self._log.warning("hardcoded_credentials_found", count=len(issues_found))
            for file_path, line_num, desc in issues_found[:5]:
                    self.propose_change(
                        change_type="hardcoded_credential",
                        target=f"file:{file_path}:{line_num}",
                        description=(
                            f"{desc} in '{file_path}' at line {line_num} - "
                            f"use environment variables instead"
                        ),
                    )


@dataclass
class ShieldIngestConfig:
    """Configuration for ShieldIngestSentinel."""

    ledger_path: str | None = None
    ledger_buffer_size: int = 10
    shields: list[ShieldSpec] = field(default_factory=list)


@dataclass
class ShieldIngestContext:
    """Minimal context for building ingest shields."""

    run_id: str
    working_dir: Path | None = None
    manifest: Any = None
    secrets: dict[str, str] = field(default_factory=dict)
    metadata: dict[str, Any] = field(default_factory=dict)


class ShieldIngestSentinel(BaseSentinel):
    """
    Periodic alert ingestion from external shields.

    Responsibilities:
    - Poll ingest shields for alerts
    - Emit normalized shield alert events to the ledger
    """

    def __init__(
        self,
        config: SentinelConfig | None = None,
        ingest_config: ShieldIngestConfig | None = None,
        schedule: SentinelSchedule | None = None,
        repo_root: Path | None = None,
    ) -> None:
        super().__init__(config, schedule, repo_root)
        self.ingest_config = ingest_config or ShieldIngestConfig()
        self._shield_manager = self._build_shield_manager()
        self._ledger_writer = self._build_ledger_writer()

    @property
    def name(self) -> str:
        return "shield_ingest"

    @property
    def description(self) -> str:
        return "Shield alert ingestion and normalization"

    async def execute(self) -> None:
        if not self._shield_manager or not self._shield_manager.shields:
            self._log.info("shield_ingest_no_shields")
            return

        ledger_writer = None if self.config.dry_run else self._ledger_writer
        alerts = await self._shield_manager.ingest_alerts(ledger_writer)
        if ledger_writer:
            await ledger_writer.flush()

        if alerts:
            self._log.info(
                "shield_alerts_ingested",
                count=len(alerts),
                dry_run=self.config.dry_run,
            )

    def _build_shield_manager(self) -> ShieldManager:
        register_default_shields()
        registry = get_registry()

        specs = list(self.ingest_config.shields)
        if not specs:
            specs = [ShieldSpec(name="file_alert_ingest", mode="ingest")]

        ctx = ShieldIngestContext(run_id="shield_ingest", working_dir=self.repo_root)
        shields = []

        for spec in specs:
            if spec.mode and spec.mode != "ingest":
                self._log.warning(
                    "shield_ingest_mode_mismatch",
                    shield=spec.name,
                    requested=spec.mode,
                )
                continue
            try:
                shield = registry.create(spec, ctx)
            except Exception as exc:
                self._log.warning(
                    "shield_ingest_build_failed",
                    shield=spec.name,
                    error=str(exc),
                )
                continue
            if getattr(shield, "mode", None) != "ingest":
                self._log.warning(
                    "shield_ingest_wrong_mode",
                    shield=spec.name,
                    mode=getattr(shield, "mode", None),
                )
                continue
            if not shield.enabled:
                continue
            shields.append(shield)

        return ShieldManager(shields)

    def _build_ledger_writer(self) -> LedgerWriter | None:
        path_value = self.ingest_config.ledger_path
        if isinstance(path_value, str) and not path_value.strip():
            return None
        if path_value is None:
            path = self.repo_root / ".cyntra" / "logs" / "ledger.jsonl"
        else:
            path = Path(path_value)
            if not path.is_absolute():
                path = self.repo_root / path

        buffer_size = max(1, int(self.ingest_config.ledger_buffer_size))
        return LedgerWriter([JSONLSink(path, buffer_size=buffer_size)])


class MemoryGardenerSentinel(BaseSentinel):
    """
    Maintains collective memory health.

    Responsibilities:
    - Prune contradicted/stale memories
    - Consolidate related observations
    - Promote validated learnings
    - Detect memory/code inconsistencies
    """

    @property
    def name(self) -> str:
        return "memory_gardener"

    @property
    def description(self) -> str:
        return "Memory maintenance: prune stale, consolidate, promote validated"

    async def execute(self) -> None:
        # TODO: Implement memory gardening
        # 1. Find stale memories
        # 2. Consolidate related observations
        # 3. Validate against current code state
        pass


# =============================================================================
# Factory Functions
# =============================================================================


def create_sentinel_scheduler_from_config(
    sentinels_config: Any,
    repo_root: Path,
) -> SentinelScheduler:
    """
    Create a SentinelScheduler with sentinels configured from KernelConfig.

    Args:
        sentinels_config: SentinelsConfig from kernel config
        repo_root: Repository root path

    Returns:
        Configured SentinelScheduler with registered sentinels
    """
    scheduler = SentinelScheduler(repo_root=repo_root)

    if not sentinels_config.enabled:
        logger.info("sentinels_disabled")
        return scheduler

    # Global config defaults
    global_dry_run = sentinels_config.dry_run
    global_max_runtime = sentinels_config.max_runtime_seconds
    global_max_changes = sentinels_config.max_changes_per_run

    def _build_sentinel_config(sentinel_data: dict) -> SentinelConfig:
        """Build SentinelConfig from per-sentinel config dict."""
        config_data = sentinel_data.get("config", {})
        return SentinelConfig(
            max_runtime_seconds=config_data.get("max_runtime_seconds", global_max_runtime),
            max_changes_per_run=config_data.get("max_changes_per_run", global_max_changes),
            failure_threshold=config_data.get("failure_threshold", 3),
            circuit_reset_seconds=config_data.get("circuit_reset_seconds", 1800),
            dry_run=config_data.get("dry_run", global_dry_run),
        )

    def _build_schedule(sentinel_data: dict) -> SentinelSchedule:
        """Build SentinelSchedule from per-sentinel config dict."""
        schedule_data = sentinel_data.get("schedule", {})
        return SentinelSchedule(
            interval_seconds=schedule_data.get("interval_seconds", 3600),
            run_on_startup=schedule_data.get("run_on_startup", False),
            only_during_idle=schedule_data.get("only_during_idle", True),
            min_idle_seconds=schedule_data.get("min_idle_seconds", 60),
            jitter_seconds=schedule_data.get("jitter_seconds", 30),
        )

    # BeadGardener
    bead_gardener_data = sentinels_config.bead_gardener or {}
    if bead_gardener_data.get("enabled", True):
        gardener_cfg_data = bead_gardener_data.get("gardener_config", {})
        gardener_config = BeadGardenerConfig(
            stale_days_threshold=gardener_cfg_data.get("stale_days_threshold", 14),
            warn_days_threshold=gardener_cfg_data.get("warn_days_threshold", 7),
            events_lookback_hours=gardener_cfg_data.get("events_lookback_hours", 24),
            check_orphaned_beads=gardener_cfg_data.get("check_orphaned_beads", True),
            check_stale_beads=gardener_cfg_data.get("check_stale_beads", True),
            check_dependency_graph=gardener_cfg_data.get("check_dependency_graph", True),
            check_ready_promotions=gardener_cfg_data.get("check_ready_promotions", True),
            check_completed_updates=gardener_cfg_data.get("check_completed_updates", True),
        )
        scheduler.register(
            BeadGardenerSentinel(
                config=_build_sentinel_config(bead_gardener_data),
                schedule=_build_schedule(bead_gardener_data),
                repo_root=repo_root,
                gardener_config=gardener_config,
            )
        )

    # DocSync
    doc_sync_data = sentinels_config.doc_sync or {}
    if doc_sync_data.get("enabled", True):
        doc_cfg_data = doc_sync_data.get("doc_config", {})
        doc_config = DocSyncConfig(
            check_directory_structure=doc_cfg_data.get("check_directory_structure", True),
            check_file_references=doc_cfg_data.get("check_file_references", True),
            check_mise_version_sync=doc_cfg_data.get("check_mise_version_sync", True),
            check_mise_task_sync=doc_cfg_data.get("check_mise_task_sync", True),
            check_module_existence=doc_cfg_data.get("check_module_existence", True),
            check_dead_doc_links=doc_cfg_data.get("check_dead_doc_links", True),
            expected_directories=doc_cfg_data.get("expected_directories", DocSyncConfig().expected_directories),
            expected_files=doc_cfg_data.get("expected_files", DocSyncConfig().expected_files),
            expected_modules=doc_cfg_data.get("expected_modules", DocSyncConfig().expected_modules),
        )
        scheduler.register(
            DocSyncSentinel(
                config=_build_sentinel_config(doc_sync_data),
                doc_config=doc_config,
                schedule=_build_schedule(doc_sync_data),
                repo_root=repo_root,
            )
        )

    # Security
    security_data = sentinels_config.security or {}
    if security_data.get("enabled", True):
        sec_cfg_data = security_data.get("security_config", {})
        security_config = SecurityConfig(
            check_secrets=sec_cfg_data.get("check_secrets", True),
            check_insecure_patterns=sec_cfg_data.get("check_insecure_patterns", True),
            check_sensitive_files=sec_cfg_data.get("check_sensitive_files", True),
            check_hardcoded_credentials=sec_cfg_data.get("check_hardcoded_credentials", True),
            scan_directories=sec_cfg_data.get("scan_directories", SecurityConfig().scan_directories),
            exclude_patterns=sec_cfg_data.get("exclude_patterns", SecurityConfig().exclude_patterns),
            sensitive_file_patterns=sec_cfg_data.get("sensitive_file_patterns", SecurityConfig().sensitive_file_patterns),
            max_file_size=sec_cfg_data.get("max_file_size", 1_000_000),
        )
        scheduler.register(
            SecuritySentinel(
                config=_build_sentinel_config(security_data),
                security_config=security_config,
                schedule=_build_schedule(security_data),
                repo_root=repo_root,
            )
        )

    # ShieldIngest
    shield_ingest_data = sentinels_config.shield_ingest or {}
    if shield_ingest_data.get("enabled", True):
        ingest_cfg_data = shield_ingest_data.get("shield_ingest_config", {})
        shields: list[ShieldSpec] = []
        shields_data = ingest_cfg_data.get("shields", [])
        if isinstance(shields_data, list):
            for spec in shields_data:
                if isinstance(spec, ShieldSpec):
                    shields.append(spec)
                elif isinstance(spec, dict):
                    shields.append(ShieldSpec.from_dict(spec))

        ingest_config = ShieldIngestConfig(
            ledger_path=ingest_cfg_data.get("ledger_path"),
            ledger_buffer_size=int(ingest_cfg_data.get("ledger_buffer_size", 10)),
            shields=shields,
        )
        scheduler.register(
            ShieldIngestSentinel(
                config=_build_sentinel_config(shield_ingest_data),
                ingest_config=ingest_config,
                schedule=_build_schedule(shield_ingest_data),
                repo_root=repo_root,
            )
        )

    # MemoryGardener
    memory_gardener_data = sentinels_config.memory_gardener or {}
    if memory_gardener_data.get("enabled", False):  # Disabled by default (stub)
        scheduler.register(
            MemoryGardenerSentinel(
                config=_build_sentinel_config(memory_gardener_data),
                schedule=_build_schedule(memory_gardener_data),
                repo_root=repo_root,
            )
        )

    logger.info(
        "sentinel_scheduler_created",
        registered_count=len(scheduler._sentinels),
        sentinels=list(scheduler._sentinels.keys()),
    )

    return scheduler
