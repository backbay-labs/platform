"""
Sleeptime Orchestrator - Coordinates background consolidation.

Manages the sleeptime lifecycle:
1. Tracks completion counts and idle time
2. Triggers consolidation when thresholds met
3. Runs skill pipeline: ingest -> distill -> write
4. Updates shared memory blocks

Can run in-process or spawn a background agent.
"""

from __future__ import annotations

import contextlib
import json
import re
import time
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import TYPE_CHECKING, Any

import structlog

if TYPE_CHECKING:
    from cyntra.cognition.sleeptime.config import SleeptimeConfig
    from cyntra.cognition.strategy.profiles import DomainProfileStore
    from cyntra.domain.skills.runner import SkillRunner
    from cyntra.domain.skills.trace import TraceRecorder

logger = structlog.get_logger(__name__)


@dataclass
class SleeptimeState:
    """Persistent state for sleeptime agent."""

    last_run_timestamp: str = ""
    completions_since_last_run: int = 0
    consecutive_failures: int = 0
    total_consolidations: int = 0
    last_patterns_count: int = 0
    last_traps_count: int = 0
    kernelgen_last_catalog_check: str = ""
    kernelgen_last_metrics_check: str = ""
    kernelgen_last_etag: str = ""
    kernelgen_last_modified: str = ""
    kernelgen_pending_catalog_update: bool = False
    kernelgen_pending_metrics_check: bool = False
    consolidations_since_last_evolution: int = 0

    @classmethod
    def load(cls, path: Path) -> SleeptimeState:
        """Load state from file."""
        if not path.exists():
            return cls()
        try:
            data = json.loads(path.read_text())
            return cls(**{k: v for k, v in data.items() if k in cls.__dataclass_fields__})
        except (json.JSONDecodeError, KeyError, TypeError, OSError) as e:
            logger.debug("Failed to load sleeptime state", path=str(path), error=str(e))
            return cls()

    def save(self, path: Path) -> None:
        """Persist state to file."""
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(
            json.dumps(
                {
                    "last_run_timestamp": self.last_run_timestamp,
                    "completions_since_last_run": self.completions_since_last_run,
                    "consecutive_failures": self.consecutive_failures,
                    "total_consolidations": self.total_consolidations,
                    "last_patterns_count": self.last_patterns_count,
                    "last_traps_count": self.last_traps_count,
                    "kernelgen_last_catalog_check": self.kernelgen_last_catalog_check,
                    "kernelgen_last_metrics_check": self.kernelgen_last_metrics_check,
                    "kernelgen_last_etag": self.kernelgen_last_etag,
                    "kernelgen_last_modified": self.kernelgen_last_modified,
                    "kernelgen_pending_catalog_update": self.kernelgen_pending_catalog_update,
                    "kernelgen_pending_metrics_check": self.kernelgen_pending_metrics_check,
                    "consolidations_since_last_evolution": self.consolidations_since_last_evolution,
                },
                indent=2,
            )
        )


@dataclass
class ConsolidationMetrics:
    """Timing and success metrics for consolidation stages."""

    ingest_duration_ms: int = 0
    distill_duration_ms: int = 0
    trap_detect_duration_ms: int = 0
    write_blocks_duration_ms: int = 0
    kernelgen_duration_ms: int = 0
    total_duration_ms: int = 0
    skill_calls: int = 0
    skill_failures: int = 0

    def to_dict(self) -> dict[str, Any]:
        return {
            "ingest_duration_ms": self.ingest_duration_ms,
            "distill_duration_ms": self.distill_duration_ms,
            "trap_detect_duration_ms": self.trap_detect_duration_ms,
            "write_blocks_duration_ms": self.write_blocks_duration_ms,
            "kernelgen_duration_ms": self.kernelgen_duration_ms,
            "total_duration_ms": self.total_duration_ms,
            "skill_calls": self.skill_calls,
            "skill_failures": self.skill_failures,
        }


@dataclass
class ConsolidationResult:
    """Result of a consolidation run."""

    success: bool
    runs_processed: int = 0
    patterns_found: int = 0
    anti_patterns_found: int = 0
    traps_found: int = 0
    blocks_updated: list[str] = field(default_factory=list)
    duration_ms: int = 0
    error: str | None = None
    metrics: ConsolidationMetrics | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "success": self.success,
            "runs_processed": self.runs_processed,
            "patterns_found": self.patterns_found,
            "anti_patterns_found": self.anti_patterns_found,
            "traps_found": self.traps_found,
            "blocks_updated": self.blocks_updated,
            "duration_ms": self.duration_ms,
            "error": self.error,
            "metrics": self.metrics.to_dict() if self.metrics else None,
        }


class SleeptimeOrchestrator:
    """
    Orchestrates background consolidation.

    Usage:
        orchestrator = SleeptimeOrchestrator(config, repo_root)

        # Call after each workcell completes
        orchestrator.on_workcell_complete(success=True)

        # Or check manually
        if orchestrator.should_trigger():
            result = orchestrator.consolidate()
    """

    def __init__(
        self,
        config: SleeptimeConfig,
        repo_root: Path,
    ):
        self.config = config
        self.repo_root = Path(repo_root).resolve()

        # Resolve paths
        self.learned_context_dir = self.repo_root / config.learned_context_dir
        self.sleeptime_state_dir = self.repo_root / config.sleeptime_state_dir
        self.runs_dir = self.repo_root / config.runs_dir
        self.rollouts_dir = self.repo_root / config.rollouts_dir

        # Load state
        self.state_path = self.sleeptime_state_dir / "state.json"
        self.state = SleeptimeState.load(self.state_path)

        # Track idle time
        self._last_activity = time.monotonic()

    def on_workcell_complete(self, success: bool) -> ConsolidationResult | None:
        """
        Called after each workcell completes.

        Returns consolidation result if triggered, None otherwise.
        """
        self._last_activity = time.monotonic()
        self.state.completions_since_last_run += 1

        if success:
            self.state.consecutive_failures = 0
        else:
            self.state.consecutive_failures += 1

        self.state.save(self.state_path)

        if self.should_trigger_on_workcell_complete():
            return self.consolidate()

        return None

    def should_trigger_on_workcell_complete(self) -> bool:
        """
        Lightweight trigger check for the hot path.

        On workcell completion we only trigger consolidation based on completion
        count and failure streak. Idle-triggered and KernelGen-triggered
        consolidation should run during idle periods (see runner watch-mode loop)
        to avoid resetting counters immediately after every completion.
        """
        if not self.config.enabled:
            return False

        triggers = self.config.triggers

        if self.state.completions_since_last_run >= triggers.on_workcell_complete:
            logger.debug(f"Sleeptime trigger: {self.state.completions_since_last_run} completions")
            return True

        if self.state.consecutive_failures >= triggers.on_failure_streak:
            logger.debug(f"Sleeptime trigger: {self.state.consecutive_failures} failures")
            return True

        return False

    def should_trigger(self) -> bool:
        """Check if consolidation should run."""
        if not self.config.enabled:
            return False

        triggers = self.config.triggers

        # Completion count trigger
        if self.state.completions_since_last_run >= triggers.on_workcell_complete:
            logger.debug(f"Sleeptime trigger: {self.state.completions_since_last_run} completions")
            return True

        # Failure streak trigger
        if self.state.consecutive_failures >= triggers.on_failure_streak:
            logger.debug(f"Sleeptime trigger: {self.state.consecutive_failures} failures")
            return True

        # Idle time trigger
        idle_seconds = time.monotonic() - self._last_activity
        if idle_seconds >= triggers.on_idle_seconds:
            logger.debug(f"Sleeptime trigger: {idle_seconds:.0f}s idle")
            return True

        # KernelGen triggers (between-run, trigger-based)
        if getattr(self.config, "kernelgen", None) and self.config.kernelgen.enabled:
            kernelgen_cfg = self.config.kernelgen

            if kernelgen_cfg.on_catalog_update and self.state.kernelgen_pending_catalog_update:
                logger.debug("Sleeptime trigger: pending KernelGen catalog update")
                return True

            if kernelgen_cfg.on_metric_regression and self.state.kernelgen_pending_metrics_check:
                logger.debug("Sleeptime trigger: pending KernelGen metrics check")
                return True

            if kernelgen_cfg.on_catalog_update and self._kernelgen_check_due(
                self.state.kernelgen_last_catalog_check,
                kernelgen_cfg.catalog_check_interval_seconds,
            ):
                # Defer actual sync to consolidation; just mark pending.
                self.state.kernelgen_pending_catalog_update = True
                self.state.kernelgen_last_catalog_check = datetime.now(UTC).isoformat()
                self.state.save(self.state_path)
                logger.debug("Sleeptime trigger: KernelGen catalog check due")
                return True

            if kernelgen_cfg.on_metric_regression and self._kernelgen_check_due(
                self.state.kernelgen_last_metrics_check,
                kernelgen_cfg.metrics_check_interval_seconds,
            ):
                self.state.kernelgen_pending_metrics_check = True
                self.state.kernelgen_last_metrics_check = datetime.now(UTC).isoformat()
                self.state.save(self.state_path)
                logger.debug("Sleeptime trigger: KernelGen metrics check due")
                return True

        return False

    def _kernelgen_check_due(self, last_check: str, interval_seconds: int) -> bool:
        """Return True if KernelGen checks are due based on interval."""
        if interval_seconds <= 0:
            return False
        if not last_check or not last_check.strip():
            return True
        try:
            # Handle multiple ISO formats
            normalized = last_check.strip().replace("Z", "+00:00")
            last_dt = datetime.fromisoformat(normalized)
            if last_dt.tzinfo is None:
                last_dt = last_dt.replace(tzinfo=UTC)
        except ValueError as e:
            logger.warning("Invalid timestamp format", timestamp=last_check, error=str(e))
            return True
        return (datetime.now(UTC) - last_dt) >= timedelta(seconds=interval_seconds)

    def consolidate(self) -> ConsolidationResult:
        """
        Run the full consolidation pipeline.

        1. Ingest recent runs
        2. Distill patterns
        3. Detect traps
        4. Update memory blocks
        """
        start_time = time.monotonic()
        logger.info("Starting sleeptime consolidation")

        try:
            from cyntra.domain.skills.runner import SkillRunner
            from cyntra.domain.skills.trace import TraceRecorder

            runner = SkillRunner()
            trace_recorder = TraceRecorder(self.repo_root / ".cyntra" / "logs" / "psn")

            # PSN canary: run strict example tests for backbone skills and persist
            # InvocationTraces to MemoryDB so the backlog builder can mint issues.
            try:
                canary_run = runner.run(
                    "sleeptime:psn-skill-canary",
                    inputs={
                        # Week-1 hardening: keep canary scoped to the backbone set.
                        # Non-backbone can be enabled later once examples are audited
                        # for safety (e.g. Blender/Godot dependencies).
                        "include_non_backbone": False,
                        "max_non_backbone_skills": 0,
                    },
                    recorder=trace_recorder,
                    workcell_id="sleeptime",
                    raise_on_error=False,
                )
                canary_result = canary_run.output if isinstance(canary_run.output, dict) else None
                if isinstance(canary_result, dict) and not canary_result.get("skipped", False):
                    failures_total = canary_result.get("failures_total")
                    traces_ingested = canary_result.get("traces_ingested")
                    logger.info(
                        f"PSN canary ran: failures={failures_total} traces_ingested={traces_ingested}"
                    )
            except Exception as e:
                # Never fail sleeptime consolidation on canary runs.
                logger.debug("PSN canary failed (non-fatal)", error=str(e))

            # 1. Ingest history
            ingest_run = runner.run(
                "sleeptime:history-ingester",
                inputs={
                    "since_timestamp": None,
                    "include_only": "all",
                    "max_runs": self.config.max_runs_per_batch,
                },
                recorder=trace_recorder,
                workcell_id="sleeptime",
                raise_on_error=False,
            )
            ingest_result = ingest_run.output if isinstance(ingest_run.output, dict) else {}
            run_summaries = ingest_result.get("run_summaries", [])
            if not isinstance(run_summaries, list):
                run_summaries = []
            runs_processed = len(run_summaries)

            # PSN loop: convert failed InvocationTraces → Beads repair backlog.
            try:
                psn_run = runner.run(
                    "sleeptime:psn-backlog-builder",
                    inputs={"dry_run": False, "max_issues": 5},
                    recorder=trace_recorder,
                    workcell_id="sleeptime",
                    raise_on_error=False,
                )
                psn_result = psn_run.output if isinstance(psn_run.output, dict) else None
                created = psn_result.get("issues_created") if isinstance(psn_result, dict) else None
                if isinstance(created, list) and created:
                    logger.info(f"PSN backlog created {len(created)} issue(s)")
            except Exception as e:
                # Never fail sleeptime consolidation on PSN backlog creation.
                logger.debug("PSN backlog builder failed (non-fatal)", error=str(e))

            # 1b. Causal attribution on ingested runs
            try:
                from cyntra.cognition.attribution.engine import AttributionEngine

                attr_engine = AttributionEngine(
                    db_path=self.repo_root / ".cyntra" / "dynamics" / "cyntra.db",
                )
                attr_result = attr_engine.run(run_summaries)
                logger.info(
                    "Attribution: %d attributions, %d persisted",
                    attr_result.attributions_count,
                    attr_result.persisted,
                )
            except Exception as e:
                logger.debug("Attribution engine failed (non-fatal)", error=str(e))

            # 1c. Build/update the compositional knowledge graph from attributions.
            try:
                from cyntra.cognition.knowledge.builder import (
                    update_knowledge_graph_from_attributions,
                )

                kg_result = update_knowledge_graph_from_attributions(
                    db_path=self.repo_root / ".cyntra" / "dynamics" / "cyntra.db",
                    since_timestamp=self.state.last_run_timestamp or None,
                )
                logger.info(
                    "Knowledge graph: scanned=%d ingested=%d nodes+%d edges+%d edges~%d",
                    kg_result.rows_scanned,
                    kg_result.rows_ingested,
                    kg_result.nodes_added,
                    kg_result.edges_added,
                    kg_result.edges_updated,
                )
            except Exception as e:
                logger.debug("Knowledge graph builder failed (non-fatal)", error=str(e))

            # 2. Distill patterns
            patterns: list[dict[str, Any]] = []
            anti_patterns: list[dict[str, Any]] = []
            if runs_processed >= self.config.min_runs_for_patterns:
                distill_run = runner.run(
                    "sleeptime:pattern-distiller",
                    inputs={
                        "run_summaries": run_summaries,
                        "min_frequency": self.config.pattern_min_frequency,
                    },
                    recorder=trace_recorder,
                    workcell_id="sleeptime",
                    raise_on_error=False,
                )
                patterns_result = distill_run.output if isinstance(distill_run.output, dict) else {}
                patterns = patterns_result.get("patterns", [])
                anti_patterns = patterns_result.get("anti_patterns", [])
                if not isinstance(patterns, list):
                    patterns = []
                if not isinstance(anti_patterns, list):
                    anti_patterns = []
            else:
                logger.info(
                    "Only %d runs (< %d); skipping pattern distillation",
                    runs_processed,
                    self.config.min_runs_for_patterns,
                )

            # Best-effort: write scheduler-readable pattern files (aliases).
            # Scheduler currently parses `anti_patterns.md` + `success_patterns.md`.
            try:
                self.learned_context_dir.mkdir(parents=True, exist_ok=True)

                def _keywords_from_signature(signature: str, limit: int = 8) -> list[str]:
                    import re

                    parts = re.split(r"\s*->\s*|[^A-Za-z0-9_]+", signature)
                    tokens = [p for p in parts if p]
                    seen: set[str] = set()
                    out: list[str] = []
                    for token in tokens:
                        key = token.lower()
                        if key in seen:
                            continue
                        seen.add(key)
                        out.append(token)
                        if len(out) >= limit:
                            break
                    return out

                success_tool_chains = [
                    p
                    for p in patterns
                    if isinstance(p, dict)
                    and p.get("pattern_type") == "tool_chains"
                    and float(p.get("confidence") or 0.0) > 0.7
                ]
                gate_failures = [
                    p
                    for p in patterns
                    if isinstance(p, dict) and p.get("pattern_type") == "gate_failures"
                ]

                success_lines = ["# Success Patterns", ""]
                for pat in success_tool_chains[:25]:
                    sig = str(pat.get("signature") or "").strip()
                    if not sig:
                        continue
                    weight = float(pat.get("confidence") or 0.5)
                    keywords = _keywords_from_signature(sig)
                    success_lines.extend(
                        [
                            f"## {sig}",
                            f"- Keywords: {', '.join(keywords)}" if keywords else "- Keywords:",
                            f"- Weight: {weight:.2f}",
                            "",
                        ]
                    )
                (self.learned_context_dir / "success_patterns.md").write_text(
                    "\n".join(success_lines).strip() + "\n",
                    encoding="utf-8",
                )

                anti_lines = ["# Anti Patterns", ""]
                for ap in anti_patterns[:25]:
                    if not isinstance(ap, dict):
                        continue
                    sig = str(ap.get("signature") or "").strip()
                    if not sig:
                        continue
                    weight = float(ap.get("failure_rate") or 0.5)
                    keywords = _keywords_from_signature(sig)
                    anti_lines.extend(
                        [
                            f"## {sig}",
                            f"- Keywords: {', '.join(keywords)}" if keywords else "- Keywords:",
                            f"- Weight: {weight:.2f}",
                            "",
                        ]
                    )

                # Gate failures act as global anti-pattern signals (gate_name keyword).
                for pat in gate_failures[:10]:
                    sig = str(pat.get("signature") or "").strip()
                    if not sig:
                        continue
                    anti_lines.extend(
                        [
                            f"## Gate Failure: {sig}",
                            f"- Keywords: {sig}",
                            "- Weight: 0.60",
                            "",
                        ]
                    )

                (self.learned_context_dir / "anti_patterns.md").write_text(
                    "\n".join(anti_lines).strip() + "\n",
                    encoding="utf-8",
                )
            except Exception:
                logger.debug(
                    "Failed to write scheduler pattern aliases (non-fatal)", exc_info=True
                )

            # 3. Detect traps (requires a current dynamics report)
            dynamics_db_path = self.repo_root / ".cyntra" / "dynamics" / "cyntra.db"
            dynamics_report_path = (
                self.repo_root / ".cyntra" / "dynamics" / "dynamics_report.json"
            )
            try:
                from cyntra.cognition.dynamics.report import write_report

                if dynamics_db_path.exists():
                    write_report(dynamics_db_path, dynamics_report_path)
            except Exception as e:
                logger.debug("Failed to write dynamics report (non-fatal)", error=str(e))

            traps: list[dict[str, Any]] = []
            try:
                (self.repo_root / ".cyntra" / "memory").mkdir(parents=True, exist_ok=True)
                traps_run = runner.run(
                    "sleeptime:trap-detector",
                    inputs={
                        "dynamics_report_path": str(dynamics_report_path),
                        "memory_path": str(self.repo_root / ".cyntra" / "memory"),
                    },
                    recorder=trace_recorder,
                    workcell_id="sleeptime",
                    raise_on_error=False,
                )
                traps_result = traps_run.output if isinstance(traps_run.output, dict) else {}
                traps = traps_result.get("traps_detected")
                if traps is None:
                    # Back-compat for older skill outputs.
                    traps = traps_result.get("traps")
                if not isinstance(traps, list):
                    traps = []
            except Exception as e:
                logger.debug("Trap detection failed (non-fatal)", error=str(e))

            # Persist traps to TransitionDB so scheduler + controller can act on them.
            if traps and dynamics_db_path.exists():
                try:
                    from cyntra.cognition.dynamics.transition_db import TransitionDB

                    db = TransitionDB(dynamics_db_path)
                    try:
                        for trap in traps[:50]:
                            if not isinstance(trap, dict):
                                continue
                            state_id = str(trap.get("state_id") or "").strip()
                            if not state_id:
                                continue
                            db.insert_trap_warning(
                                state_id=state_id,
                                trap_type="low_action" if "low_action" in str(trap.get("reason") or "") else "generic",
                                source="sleeptime:trap-detector",
                                severity="warning",
                                message=str(trap.get("reason") or "").strip() or None,
                                context=trap,
                            )
                    finally:
                        db.close()

                    # Refresh report so it includes trap_state_ids for the controller.
                    with contextlib.suppress(Exception):
                        from cyntra.cognition.dynamics.report import write_report

                        write_report(dynamics_db_path, dynamics_report_path)
                except Exception as e:
                    logger.debug("Failed to persist trap warnings (non-fatal)", error=str(e))

            # 4. Update memory blocks
            blocks_updated = []

            # Write successful patterns
            if patterns:
                successful_entries: list[dict[str, Any]] = []
                for pattern in patterns:
                    if not isinstance(pattern, dict):
                        continue
                    try:
                        confidence = float(pattern.get("confidence") or 0.0)
                    except (TypeError, ValueError):
                        confidence = 0.0
                    if confidence <= 0.7:
                        continue

                    entry = dict(pattern)
                    entry["confidence"] = confidence
                    if "signature" not in entry and "pattern" not in entry:
                        name = entry.get("name") or entry.get("id")
                        if isinstance(name, str) and name.strip():
                            entry["pattern"] = name.strip()
                    successful_entries.append(entry)

                successful_entries.sort(
                    key=lambda e: float(e.get("confidence") or 0.0),
                    reverse=True,
                )

                if successful_entries:
                    runner.run(
                        "sleeptime:memory-block-writer",
                        inputs={
                            "block_name": "successful_patterns",
                            "new_content": {
                                "section": "Successful Patterns",
                                "entries": successful_entries[:10],
                            },
                            "max_block_size": self.config.blocks.max_size,
                        },
                        recorder=trace_recorder,
                        workcell_id="sleeptime",
                        raise_on_error=False,
                    )
                    blocks_updated.append("successful_patterns")

            # Write failure modes
            failure_entries: list[dict[str, Any]] = []
            if patterns:
                failure_entries.extend(
                    [
                        p
                        for p in patterns
                        if isinstance(p, dict) and p.get("pattern_type") in ("error_signatures", "gate_failures")
                    ][:10]
                )
            if anti_patterns:
                failure_entries.extend([p for p in anti_patterns if isinstance(p, dict)][:10])

            if failure_entries:
                runner.run(
                    "sleeptime:memory-block-writer",
                    inputs={
                        "block_name": "failure_modes",
                        "new_content": {
                            "section": "Common Failures",
                            "entries": failure_entries[:20],
                        },
                        "max_block_size": self.config.blocks.max_size,
                    },
                    recorder=trace_recorder,
                    workcell_id="sleeptime",
                    raise_on_error=False,
                )
                blocks_updated.append("failure_modes")

            # Write trap signatures
            if traps:
                trap_entries: list[dict[str, Any]] = []
                for trap in traps[:10]:
                    if not isinstance(trap, dict):
                        continue
                    state_id = str(trap.get("state_id") or "").strip()
                    reason = str(trap.get("reason") or "").strip()
                    recommendation = str(trap.get("recommendation") or "").strip()
                    if not state_id:
                        continue
                    signature = f"{state_id}: {reason}" if reason else state_id
                    entry: dict[str, Any] = {"signature": signature, "confidence": 0.8}
                    if recommendation:
                        entry["mitigation"] = recommendation
                    trap_entries.append(entry)

                runner.run(
                    "sleeptime:memory-block-writer",
                    inputs={
                        "block_name": "trap_signatures",
                        "new_content": {
                            "section": "Confirmed Traps",
                            "entries": trap_entries,
                        },
                        "max_block_size": self.config.blocks.max_size,
                    },
                    recorder=trace_recorder,
                    workcell_id="sleeptime",
                    raise_on_error=False,
                )
                blocks_updated.append("trap_signatures")

            # KernelGen intelligence loop (optional, trigger-based)
            kernelgen_blocks = self._run_kernelgen_pipeline(
                runner=runner,
                trace_recorder=trace_recorder,
            )
            if kernelgen_blocks:
                blocks_updated.extend(kernelgen_blocks)

            # Fit potentials from transition data
            self._try_fit_potentials()

            # Auto-generate topology templates from archived runs
            self._try_generate_topology_templates(runs_processed)

            # Update priority hints for scheduler
            self._update_priority_hints(patterns, anti_patterns)

            # Auto-trigger prompt evolution after N consolidations
            self._try_run_evolution()

            # Self-tasking: detect gaps and generate beads
            self._try_self_tasking()

            # Update state
            self._update_state_after_consolidation(
                runs_processed,
                len(patterns),
                len(traps),
            )

            duration_ms = int((time.monotonic() - start_time) * 1000)
            logger.info(
                f"Sleeptime consolidation complete: "
                f"{runs_processed} runs, {len(patterns)} patterns, "
                f"{len(traps)} traps, {duration_ms}ms"
            )

            result = ConsolidationResult(
                success=True,
                runs_processed=runs_processed,
                patterns_found=len(patterns),
                anti_patterns_found=len(anti_patterns),
                traps_found=len(traps),
                blocks_updated=blocks_updated,
                duration_ms=duration_ms,
            )

            # Update dynamics report to influence exploration controller
            self.update_dynamics_report(result)

            return result

        except Exception as e:
            logger.exception("Sleeptime consolidation failed")
            return ConsolidationResult(
                success=False,
                duration_ms=int((time.monotonic() - start_time) * 1000),
                error=str(e),
            )

    def _update_state_after_consolidation(
        self,
        runs_processed: int,
        patterns_count: int,
        traps_count: int,
    ) -> None:
        """Update state after successful consolidation."""
        self.state.last_run_timestamp = datetime.now(UTC).isoformat()
        self.state.completions_since_last_run = 0
        self.state.consecutive_failures = 0
        self.state.total_consolidations += 1
        self.state.consolidations_since_last_evolution += 1
        self.state.last_patterns_count = patterns_count
        self.state.last_traps_count = traps_count
        self.state.save(self.state_path)

    def _try_fit_potentials(self) -> None:
        """Fit V(state) potentials from transition data if enough states exist."""
        dynamics_db_path = self.repo_root / ".cyntra" / "dynamics" / "cyntra.db"
        if not dynamics_db_path.exists():
            return
        try:
            from cyntra.cognition.dynamics.transition_db import TransitionDB

            db = TransitionDB(dynamics_db_path)
            try:
                states = db.load_states()
                # Cold-start friendly: fit as soon as we have >1 state.
                if len(states) < 2:
                    return

                counts = db.transition_counts()
                if not counts:
                    return

                from cyntra.cognition.dynamics.potential import estimate_potential

                potentials, _stderr, fit_info = estimate_potential(
                    counts=counts,
                    state_ids=set(states.keys()),
                )
                edges_used = int(fit_info.get("edges_used") or 0)
                if edges_used <= 0:
                    # Avoid overwriting any prior fit with an uninformative all-zero solution.
                    return

                persisted = db.set_potentials(potentials)
                logger.info(
                    "Fitted and persisted potentials for %d states (rmse=%.4f, edges=%d)",
                    persisted,
                    fit_info.get("rmse_logratio") or 0.0,
                    edges_used,
                )
            finally:
                db.close()
        except Exception:
            logger.warning("Potential fitting failed", exc_info=True)

    def _try_generate_topology_templates(self, runs_processed: int) -> None:
        """Generate topology templates from archives when enough runs exist."""
        try:
            from cyntra.core.topology.template_generator import TemplateGenerator

            generator = TemplateGenerator(
                archives_dir=self.repo_root / ".cyntra" / "archives",
                runs_dir=self.repo_root / ".cyntra" / "runs",
                topologies_dir=self.repo_root / ".cyntra" / "topologies",
            )
            created = generator.generate()
            if created:
                logger.info(
                    "Auto-generated %d topology template(s)",
                    len(created),
                )
        except Exception:
            logger.debug("Topology template generation failed (non-fatal)", exc_info=True)

    def _collect_failed_rollout_inputs(self, max_rollouts: int = 20) -> tuple[list[str], str]:
        """Collect failed rollout paths plus a best-effort genome id for reflection."""
        roots = [self.rollouts_dir, self.repo_root / ".cyntra" / "archives"]
        candidates: list[tuple[float, Path, str | None]] = []
        seen_paths: set[str] = set()

        for root in roots:
            if not root.exists():
                continue
            for rollout_path in root.rglob("rollout.json"):
                rollout_key = str(rollout_path.resolve())
                if rollout_key in seen_paths:
                    continue
                seen_paths.add(rollout_key)

                try:
                    rollout = json.loads(rollout_path.read_text())
                except (json.JSONDecodeError, OSError):
                    continue

                outcomes = rollout.get("outcomes") if isinstance(rollout, dict) else {}
                verification = outcomes.get("verification") if isinstance(outcomes, dict) else {}
                all_passed = bool(verification.get("all_passed", False))
                if all_passed:
                    continue

                policy = rollout.get("policy") if isinstance(rollout, dict) else {}
                genome_raw = policy.get("prompt_genome_id") if isinstance(policy, dict) else None
                genome_id = (
                    str(genome_raw).strip()
                    if isinstance(genome_raw, str) and str(genome_raw).strip()
                    else None
                )

                try:
                    mtime = rollout_path.stat().st_mtime
                except OSError:
                    mtime = 0.0
                candidates.append((mtime, rollout_path, genome_id))

        candidates.sort(key=lambda item: item[0], reverse=True)
        selected = candidates[: max(1, int(max_rollouts))]

        rollout_paths = [str(path) for _, path, _ in selected]
        genome_id = next((gid for _, _, gid in selected if gid), "unknown")
        return rollout_paths, genome_id

    def _resolve_prompt_genome_path(self, genome_id: str) -> Path | None:
        """Resolve `prompts/<domain>/<toolchain>/<genome_id>.yaml` if present."""
        genome_key = str(genome_id or "").strip()
        if not genome_key or genome_key == "unknown":
            return None

        prompts_root = self.repo_root / "prompts"
        if not prompts_root.exists():
            return None

        for ext in ("yaml", "yml"):
            matches = sorted(prompts_root.glob(f"*/*/{genome_key}.{ext}"))
            if matches:
                return matches[0]
        return None

    def _try_run_evolution(self) -> None:
        """Trigger prompt evolution when consolidation threshold is reached."""
        evo_cfg = getattr(self.config, "evolution", None)
        if not evo_cfg or not evo_cfg.enabled:
            return

        threshold = evo_cfg.consolidation_threshold
        if self.state.consolidations_since_last_evolution < threshold:
            return

        logger.info(
            "Evolution threshold reached (%d consolidations), running prompt evolution",
            self.state.consolidations_since_last_evolution,
        )

        try:
            from cyntra.domain.skills.runner import SkillRunner
            from cyntra.domain.skills.trace import TraceRecorder

            runner = SkillRunner()
            trace_recorder = TraceRecorder(self.repo_root / ".cyntra" / "logs" / "evolution")

            evolved_prompts_dir = self.repo_root / evo_cfg.evolved_prompts_dir
            evolved_prompts_dir.mkdir(parents=True, exist_ok=True)

            rollout_paths, genome_id = self._collect_failed_rollout_inputs(max_rollouts=20)
            if not rollout_paths:
                logger.info("Prompt evolution skipped: no failed rollouts available")
                self.state.consolidations_since_last_evolution = 0
                self.state.save(self.state_path)
                return

            # Step 1: Reflect on failed trajectories
            reflect_run = runner.run(
                "evolution:rollout-reflector",
                inputs={
                    "rollout_paths": rollout_paths,
                    "genome_id": genome_id,
                    "reflection_depth": evo_cfg.reflection_depth,
                },
                recorder=trace_recorder,
                workcell_id="sleeptime-evolution",
                raise_on_error=False,
            )
            reflect_output = reflect_run.output if isinstance(reflect_run.output, dict) else {}
            patches = reflect_output.get("patches") if isinstance(reflect_output, dict) else []
            if not isinstance(patches, list):
                patches = []

            # Step 2: Mutate genome with schema-compatible inputs (best effort)
            mutations: list[dict[str, Any]] = []
            genome_path = self._resolve_prompt_genome_path(genome_id)
            if genome_path is not None:
                mutation_strength = min(1.5, max(0.4, 0.4 + (0.1 * len(patches))))
                mutate_run = runner.run(
                    "evolution:genome-mutator",
                    inputs={
                        "genome_path": str(genome_path),
                        "mutation_type": "random",
                        "mutation_spec": {"mutation_strength": mutation_strength},
                        "output_path": str(evolved_prompts_dir),
                    },
                    recorder=trace_recorder,
                    workcell_id="sleeptime-evolution",
                    raise_on_error=False,
                )
                mutate_output = mutate_run.output if isinstance(mutate_run.output, dict) else {}
                mutated_genome_id = (
                    str(mutate_output.get("genome_id") or "").strip()
                    if isinstance(mutate_output, dict)
                    else ""
                )
                if mutate_run.success and mutated_genome_id:
                    mutations.append(
                        {
                            "genome_id": mutated_genome_id,
                            "quality": min(1.0, 0.5 + (0.05 * len(patches))),
                            "cost": 1.0,
                            "determinism": 0.8,
                        }
                    )
            else:
                logger.info(
                    "Prompt evolution skipped genome mutation: genome path not found",
                    genome_id=genome_id,
                )

            # Step 3: Update Pareto frontier
            if mutations:
                runner.run(
                    "evolution:pareto-frontier-updater",
                    inputs={
                        "frontier_path": str(self.repo_root / evo_cfg.frontier_path),
                        "new_genomes": mutations,
                    },
                    recorder=trace_recorder,
                    workcell_id="sleeptime-evolution",
                    raise_on_error=False,
                )

            # Reset counter
            self.state.consolidations_since_last_evolution = 0
            self.state.save(self.state_path)

            logger.info(
                "Prompt evolution complete: %d rollout patches, %d mutations",
                len(patches),
                len(mutations),
            )
        except Exception:
            logger.debug("Prompt evolution failed (non-fatal)", exc_info=True)

    def _try_self_tasking(self) -> None:
        """Detect capability gaps and synthesize beads when actionable gaps exist."""
        try:
            from cyntra.cognition.self_tasking.bead_synthesizer import BeadSynthesizer
            from cyntra.cognition.self_tasking.gap_analyzer import GapAnalyzer

            # Build profile store (may already be cached)
            profile_store = self._get_profile_store()

            # Build attribution engine handle (lightweight, no DB mutation)
            attribution_engine = None
            db_path = self.repo_root / ".cyntra" / "dynamics" / "cyntra.db"
            if db_path.exists():
                try:
                    from cyntra.cognition.attribution.engine import AttributionEngine

                    attribution_engine = AttributionEngine(db_path=db_path)
                except Exception:
                    pass

            # Build knowledge graph + traversal (optional)
            knowledge_graph = None
            traversal = None
            if db_path.exists():
                try:
                    from cyntra.cognition.dynamics.transition_db import TransitionDB
                    from cyntra.cognition.knowledge.graph import KnowledgeGraph
                    from cyntra.cognition.knowledge.traversal import KnowledgeTraversal

                    tdb = TransitionDB(db_path)
                    knowledge_graph = KnowledgeGraph(tdb.conn)
                    knowledge_graph.load()
                    if knowledge_graph.node_count > 0:
                        traversal = KnowledgeTraversal(knowledge_graph)
                except Exception:
                    pass

            analyzer = GapAnalyzer(
                profile_store=profile_store,
                attribution_engine=attribution_engine,
                knowledge_graph=knowledge_graph,
                knowledge_traversal=traversal,
            )

            gaps = analyzer.analyze()
            if not gaps:
                logger.debug("Self-tasking: no actionable gaps detected")
                return

            beads_dir = self.repo_root / ".beads"
            synthesizer = BeadSynthesizer(beads_dir=beads_dir, max_beads_per_cycle=3)
            existing_ids = synthesizer.load_existing_ids()
            beads = synthesizer.synthesize_batch(gaps, existing_ids=existing_ids)

            if beads:
                written = synthesizer.append_to_issues(beads)
                logger.info(
                    "Self-tasking: %d gaps -> %d beads synthesized, %d written",
                    len(gaps),
                    len(beads),
                    written,
                )
            else:
                logger.debug("Self-tasking: no new beads to create")

        except Exception:
            # Never fail sleeptime consolidation on self-tasking
            logger.debug("Self-tasking failed (non-fatal)", exc_info=True)

    def _get_profile_store(self) -> DomainProfileStore | None:
        """Get or create a DomainProfileStore for gap analysis."""
        try:
            from cyntra.cognition.strategy.profiles import DomainProfileStore

            cache_dir = self.repo_root / ".cyntra" / "state"
            store = DomainProfileStore(cache_dir=cache_dir)
            # If profiles are already cached, they'll load from disk.
            # If not, and we have a transition DB, rebuild.
            if not store.all_profiles():
                db_path = self.repo_root / ".cyntra" / "dynamics" / "cyntra.db"
                if db_path.exists():
                    from cyntra.cognition.dynamics.transition_db import TransitionDB

                    tdb = TransitionDB(db_path)
                    store = DomainProfileStore(
                        transition_db=tdb,
                        cache_dir=cache_dir,
                    )
                    store.rebuild()
            return store
        except Exception:
            logger.debug("Failed to build DomainProfileStore", exc_info=True)
            return None

    def _update_priority_hints(
        self,
        patterns: list[dict[str, Any]],
        anti_patterns: list[dict[str, Any]],
    ) -> None:
        """Write priority hints from consolidated patterns for the scheduler."""
        try:
            from cyntra.core.state.priority_hints import PriorityHint, PriorityHintStore

            store = PriorityHintStore(self.repo_root / ".cyntra" / "state")

            issues = self._load_ready_issues()
            if not issues:
                return

            new_hints: list[PriorityHint] = []

            # Boost issues matching high-confidence success patterns
            import re

            def _keywords_from_signature(signature: str, limit: int = 10) -> list[str]:
                parts = re.split(r"\s*->\s*|[^A-Za-z0-9_]+", signature)
                tokens = [p for p in parts if p]
                seen: set[str] = set()
                out: list[str] = []
                for token in tokens:
                    key = token.lower()
                    if key in seen:
                        continue
                    seen.add(key)
                    out.append(token)
                    if len(out) >= limit:
                        break
                return out

            for pattern in patterns:
                if not isinstance(pattern, dict):
                    continue
                # Only tool chains are treated as "success patterns".
                if pattern.get("pattern_type") != "tool_chains":
                    continue
                confidence = float(pattern.get("confidence") or 0.0)
                if confidence <= 0.7:
                    continue
                keywords = pattern.get("keywords")
                if not isinstance(keywords, list) or not keywords:
                    signature = str(pattern.get("signature") or "")
                    keywords = _keywords_from_signature(signature)
                if not keywords:
                    continue
                for issue in issues:
                    issue_text = f"{issue.get('title', '')} {issue.get('description', '')}".lower()
                    matches = sum(1 for kw in keywords if kw.lower() in issue_text)
                    if matches > 0:
                        weight = -confidence * min(1.0, matches / max(1, len(keywords)))
                        new_hints.append(
                            PriorityHint(
                                issue_id=issue["id"],
                                source="sleeptime",
                                weight=weight,
                                reason=f"success_pattern:{pattern.get('signature', 'unknown')}",
                            )
                        )

            # Deprioritize issues matching anti-patterns
            for pattern in anti_patterns:
                if not isinstance(pattern, dict):
                    continue
                weight_val = float(pattern.get("failure_rate") or pattern.get("weight") or 0.5)
                keywords = pattern.get("keywords")
                if not isinstance(keywords, list) or not keywords:
                    signature = str(pattern.get("signature") or "")
                    keywords = _keywords_from_signature(signature)
                if not keywords:
                    continue
                for issue in issues:
                    issue_text = f"{issue.get('title', '')} {issue.get('description', '')}".lower()
                    matches = sum(1 for kw in keywords if kw.lower() in issue_text)
                    if matches > 0:
                        weight = weight_val * min(1.0, matches / max(1, len(keywords)))
                        new_hints.append(
                            PriorityHint(
                                issue_id=issue["id"],
                                source="sleeptime_anti",
                                weight=weight,
                                reason=f"anti_pattern:{pattern.get('signature', 'unknown')}",
                            )
                        )

            # Gate failures are global anti-pattern signals (gate_name keyword).
            for pattern in patterns:
                if not isinstance(pattern, dict):
                    continue
                if pattern.get("pattern_type") != "gate_failures":
                    continue
                signature = str(pattern.get("signature") or "").strip()
                if not signature:
                    continue
                for issue in issues:
                    issue_text = f"{issue.get('title', '')} {issue.get('description', '')}".lower()
                    if signature.lower() in issue_text:
                        new_hints.append(
                            PriorityHint(
                                issue_id=issue["id"],
                                source="sleeptime_gate",
                                weight=0.6,
                                reason=f"gate_failure:{signature}",
                            )
                        )

            if new_hints:
                store.add_hints(new_hints)
                logger.info("Updated priority hints", count=len(new_hints))

        except Exception:
            logger.debug("Failed to update priority hints", exc_info=True)

    def _load_ready_issues(self) -> list[dict[str, Any]]:
        """Load ready issues as dicts from .beads/issues.jsonl for hint matching."""
        jsonl_path = self.repo_root / ".beads" / "issues.jsonl"
        if not jsonl_path.exists():
            return []
        issues: list[dict[str, Any]] = []
        try:
            for line in jsonl_path.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if not line:
                    continue
                data = json.loads(line)
                if data.get("status") in ("open", "ready"):
                    issues.append(data)
        except (json.JSONDecodeError, OSError):
            pass
        return issues

    def get_learned_context(self, block_names: list[str] | None = None) -> dict[str, str]:
        """
        Read learned context blocks for injection into agent prompts.

        Returns dict mapping block name to content.
        """
        if block_names is None:
            block_names = self.config.blocks.blocks

        context = {}
        for name in block_names:
            path = self.learned_context_dir / f"{name}.md"
            if path.exists():
                context[name] = path.read_text()

        return context

    def inject_context_prompt(self, base_prompt: str) -> str:
        """
        Inject learned context into an agent's system prompt.

        Appends relevant learned context sections.
        """
        context = self.get_learned_context(
            ["failure_modes", "successful_patterns", "kernelgen_catalog"]
        )

        if not context:
            return base_prompt

        additions = ["\n\n## Learned Context\n"]

        if "failure_modes" in context:
            additions.append("### Common Failure Modes\n")
            # Extract just the key points, not full block
            lines = context["failure_modes"].split("\n")
            for line in lines:
                if line.startswith("- **"):
                    additions.append(line + "\n")
                    if len(additions) > 15:  # Limit injection size
                        break

        if "successful_patterns" in context:
            additions.append("\n### Successful Patterns\n")
            lines = context["successful_patterns"].split("\n")
            for line in lines:
                if line.startswith("- **"):
                    additions.append(line + "\n")
                    if len(additions) > 25:
                        break

        if "kernelgen_catalog" in context:
            additions.append("\n### KernelGen Catalog Highlights\n")
            lines = context["kernelgen_catalog"].split("\n")
            for line in lines:
                if line.startswith("- **"):
                    additions.append(line + "\n")
                    if len(additions) > 35:
                        break

        return base_prompt + "".join(additions)

    def _run_kernelgen_pipeline(
        self,
        *,
        runner: SkillRunner,
        trace_recorder: TraceRecorder,
    ) -> list[str]:
        """Run KernelGen sync/distill/benchmark/policy steps when triggered."""
        kernelgen_cfg = getattr(self.config, "kernelgen", None)
        if not kernelgen_cfg or not kernelgen_cfg.enabled:
            return []

        pending_catalog = self.state.kernelgen_pending_catalog_update
        pending_metrics = self.state.kernelgen_pending_metrics_check
        if not pending_catalog and not pending_metrics:
            return []

        blocks_updated: list[str] = []
        updated = False
        metrics: dict[str, Any] | None = None
        regression = False

        if pending_catalog:
            try:
                sync_run = runner.run(
                    "sleeptime:kernelgen-catalog-sync",
                    inputs={
                        "source_url": kernelgen_cfg.source_url,
                        "readme_url": kernelgen_cfg.readme_url,
                        "output_dir": str(kernelgen_cfg.output_dir),
                        "max_entries": kernelgen_cfg.catalog_max_entries,
                    },
                    recorder=trace_recorder,
                    workcell_id="sleeptime",
                    raise_on_error=False,
                )
                sync_output = sync_run.output if isinstance(sync_run.output, dict) else {}
                updated = bool(sync_output.get("updated"))
                if updated:
                    distill_run = runner.run(
                        "sleeptime:kernelgen-catalog-distill",
                        inputs={
                            "catalog_path": sync_output.get(
                                "catalog_path",
                                str(kernelgen_cfg.output_dir / "catalog.json"),
                            ),
                            "max_entries": kernelgen_cfg.distill_max_entries,
                            "max_sections": kernelgen_cfg.distill_max_sections,
                        },
                        recorder=trace_recorder,
                        workcell_id="sleeptime",
                        raise_on_error=False,
                    )
                    distill_output = distill_run.output if isinstance(distill_run.output, dict) else {}
                    entries = distill_output.get("entries", [])
                    if entries:
                        runner.run(
                            "sleeptime:memory-block-writer",
                            inputs={
                                "block_name": "kernelgen_catalog",
                                "new_content": {
                                    "section": "Catalog Highlights",
                                    "entries": entries,
                                },
                                "merge_strategy": "dedupe_append",
                                "max_block_size": self.config.blocks.max_size,
                            },
                            recorder=trace_recorder,
                            workcell_id="sleeptime",
                            raise_on_error=False,
                        )
                        blocks_updated.append("kernelgen_catalog")
            except Exception as exc:
                logger.warning("KernelGen catalog sync failed", error=str(exc))

        if pending_metrics or updated:
            try:
                bench_run = runner.run(
                    "sleeptime:kernelgen-benchmark",
                    inputs={
                        "archives_dir": str(self.repo_root / ".cyntra/archives"),
                        "baseline_path": str(kernelgen_cfg.state_dir / "kernelgen_metrics.json"),
                    },
                    recorder=trace_recorder,
                    workcell_id="sleeptime",
                    raise_on_error=False,
                )
                bench_output = bench_run.output if isinstance(bench_run.output, dict) else {}
                metrics = bench_output.get("metrics", {}) if isinstance(bench_output, dict) else {}
                regression = bool(bench_output.get("regression", False))
            except Exception as exc:
                logger.warning("KernelGen benchmark failed", error=str(exc))

        apply_policy = False
        if updated and kernelgen_cfg.on_catalog_update:
            apply_policy = True
        if regression and kernelgen_cfg.on_metric_regression:
            apply_policy = True

        if apply_policy and metrics:
            try:
                runner.run(
                    "sleeptime:kernelgen-policy-update",
                    inputs={
                        "metrics": metrics,
                        "routing_overrides_path": str(
                            kernelgen_cfg.state_dir / "routing_overrides.json"
                        ),
                        "priority_weights_path": str(
                            self.learned_context_dir / "priority_weights.json"
                        ),
                        "quality_floor": kernelgen_cfg.quality_floor,
                        "speed_target_ms": kernelgen_cfg.speed_target_ms,
                        "cost_target_usd": kernelgen_cfg.cost_target_usd,
                        "bias_scale": kernelgen_cfg.bias_scale,
                        "priority_tag": kernelgen_cfg.priority_tag,
                    },
                    recorder=trace_recorder,
                    workcell_id="sleeptime",
                    raise_on_error=False,
                )
            except Exception as exc:
                logger.warning("KernelGen policy update failed", error=str(exc))

        # Reset pending flags after attempting pipeline
        self.state.kernelgen_pending_catalog_update = False
        self.state.kernelgen_pending_metrics_check = False
        self.state.save(self.state_path)

        return blocks_updated

    def update_dynamics_report(self, result: ConsolidationResult) -> None:
        """
        Update the dynamics report with sleeptime findings.

        This influences the ExplorationController's decisions.
        """
        if not result.success:
            return

        dynamics_dir = self.repo_root / ".cyntra" / "dynamics"
        dynamics_dir.mkdir(parents=True, exist_ok=True)
        report_path = dynamics_dir / "dynamics_report.json"
        dynamics_db_path = dynamics_dir / "cyntra.db"
        if not dynamics_db_path.exists():
            return

        try:
            from cyntra.cognition.dynamics.report import build_report

            report = build_report(dynamics_db_path)
            report["sleeptime"] = {
                "last_consolidation": self.state.last_run_timestamp,
                "total_consolidations": self.state.total_consolidations,
                "patterns_found": result.patterns_found,
                "traps_found": result.traps_found,
                "blocks_updated": result.blocks_updated,
            }
            report_path.write_text(json.dumps(report, indent=2))
            action_summary = report.get("action_summary") if isinstance(report, dict) else None
            action_rate = (
                action_summary.get("global_action_rate") if isinstance(action_summary, dict) else None
            )
            trap_state_ids = report.get("trap_state_ids") if isinstance(report, dict) else None
            trap_count = len(trap_state_ids) if isinstance(trap_state_ids, list) else 0
            logger.info(
                "Updated dynamics report from sleeptime",
                action_rate=action_rate,
                traps=trap_count,
                patterns=result.patterns_found,
            )
        except Exception:
            logger.debug("Failed to update dynamics report (non-fatal)", exc_info=True)

    def update_trap_warnings_db(
        self,
        transition_db: Any,
        result: ConsolidationResult,
    ) -> int:
        """
        Update TransitionDB with trap warnings from consolidation.

        Full-Scale Ralph integration: feeds trap state_ids from sleeptime
        analysis into the dynamics layer so circuit breaker can detect them.

        Args:
            transition_db: TransitionDB instance
            result: Consolidation result with trap data

        Returns:
            Number of trap warnings inserted
        """
        if not result.success or not transition_db:
            return 0

        traps_inserted = 0

        # Read trap signatures from learned context
        trap_path = self.learned_context_dir / "trap_signatures.md"
        if not trap_path.exists():
            return 0

        try:
            trap_content = trap_path.read_text()

            # Parse trap entries from markdown
            # Expected format: - **state_id**: description
            pattern = re.compile(r"-\s+\*\*([^*]+)\*\*:\s*(.+)")
            for match in pattern.finditer(trap_content):
                state_id = match.group(1).strip()
                message = match.group(2).strip()

                # Determine trap type from content
                trap_type = "generic"
                if "oscillat" in message.lower():
                    trap_type = "oscillation"
                elif "stuck" in message.lower() or "loop" in message.lower():
                    trap_type = "stuck"
                elif "high action" in message.lower() or "irrevers" in message.lower():
                    trap_type = "high_action"

                # Set expiration (traps expire after 7 days unless refreshed)
                expires_at = (datetime.now(UTC) + timedelta(days=7)).isoformat()

                transition_db.insert_trap_warning(
                    state_id=state_id,
                    trap_type=trap_type,
                    source="sleeptime",
                    message=message,
                    severity="warning",
                    expires_at=expires_at,
                    context={"consolidation_id": self.state.total_consolidations},
                )
                traps_inserted += 1

            logger.info(
                "Inserted trap warnings from sleeptime",
                traps_inserted=traps_inserted,
            )

        except Exception as e:
            logger.warning(f"Failed to update trap warnings: {e}")

        return traps_inserted

    def notify_ralph(
        self,
        ralph_integration: Any,
        result: ConsolidationResult,
    ) -> None:
        """
        Notify Ralph integration of consolidation completion.

        Full-Scale Ralph integration: triggers pattern refresh and
        trap cache update in Ralph components.

        Args:
            ralph_integration: RalphIntegration instance
            result: Consolidation result
        """
        if not result.success or not ralph_integration:
            return

        try:
            # Refresh response analyzer's learned patterns
            if hasattr(ralph_integration, "response_analyzer"):
                ralph_integration.response_analyzer._refresh_learned_patterns(force=True)
                logger.debug("Refreshed Ralph response analyzer patterns")

            # Refresh circuit breaker's trap cache
            if hasattr(ralph_integration, "circuit_breaker"):
                ralph_integration.circuit_breaker._refresh_known_traps()
                logger.debug("Refreshed Ralph circuit breaker trap cache")

            # Update transition_db with trap warnings
            if hasattr(ralph_integration, "transition_db") and ralph_integration.transition_db:
                traps_inserted = self.update_trap_warnings_db(
                    ralph_integration.transition_db,
                    result,
                )
                logger.debug(f"Inserted {traps_inserted} trap warnings into DB")

            logger.info(
                "Notified Ralph of sleeptime consolidation",
                patterns=result.patterns_found,
                traps=result.traps_found,
                anti_patterns=result.anti_patterns_found,
            )

        except Exception as e:
            logger.warning(f"Failed to notify Ralph: {e}")
