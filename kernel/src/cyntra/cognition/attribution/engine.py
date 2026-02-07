"""
Attribution Engine - Causal attribution pipeline.

Integrates with the sleeptime orchestrator as a consolidation step.
Takes raw run summaries, runs the extractor, and stores attributed
observations to the TransitionDB.
"""

from __future__ import annotations

import contextlib
import json
import logging
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from cyntra.cognition.attribution.extractor import Attribution, AttributionExtractor
from cyntra.cognition.attribution.taxonomy import MechanismTaxonomy

logger = logging.getLogger(__name__)


@dataclass
class AttributionResult:
    """Summary of an attribution pipeline run."""

    attributions_count: int = 0
    mechanisms_found: dict[str, int] = field(default_factory=dict)
    confidence_distribution: dict[str, int] = field(default_factory=dict)
    needs_llm_review: int = 0
    persisted: int = 0

    def to_dict(self) -> dict[str, Any]:
        return {
            "attributions_count": self.attributions_count,
            "mechanisms_found": self.mechanisms_found,
            "confidence_distribution": self.confidence_distribution,
            "needs_llm_review": self.needs_llm_review,
            "persisted": self.persisted,
        }


class AttributionEngine:
    """
    Causal attribution pipeline.

    Orchestrates extraction of mechanism tags from run telemetry and
    persists attributed observations to the dynamics database.

    Usage:
        engine = AttributionEngine(db_path=Path(".cyntra/dynamics/cyntra.db"))
        result = engine.run(run_summaries)
    """

    def __init__(
        self,
        db_path: Path | None = None,
        taxonomy: MechanismTaxonomy | None = None,
        extractor: AttributionExtractor | None = None,
    ) -> None:
        self.db_path = db_path
        self.taxonomy = taxonomy or MechanismTaxonomy()
        self.extractor = extractor or AttributionExtractor(taxonomy=self.taxonomy)

    def run(
        self,
        run_summaries: list[dict[str, Any]],
    ) -> AttributionResult:
        """
        Run the full attribution pipeline.

        1. Extract attributions from run summaries
        2. Compute summary statistics
        3. Persist to TransitionDB (if db_path set)
        4. Seed taxonomy into DB (if not already present)
        """
        if not run_summaries:
            return AttributionResult()

        # Extract attributions
        attributions = self.extractor.extract_batch(run_summaries)

        # Enrich evidence with run-level context so downstream systems (knowledge graph,
        # gap analysis) can recover toolchain + gates without re-hydrating full telemetry.
        run_by_id: dict[str, dict[str, Any]] = {}
        for run in run_summaries:
            run_id = run.get("run_id")
            if isinstance(run_id, str) and run_id.strip() and isinstance(run, dict):
                run_by_id[run_id.strip()] = run

        if run_by_id and attributions:
            for attr in attributions:
                run = run_by_id.get(attr.run_id)
                if not isinstance(run, dict):
                    continue
                evidence = dict(attr.evidence or {})
                for key in (
                    "issue_id",
                    "toolchain",
                    "genome_id",
                    "outcome",
                    "duration_ms",
                    "job_type",
                    "tags",
                    "files_modified",
                    "gate_results",
                    "tool_sequence",
                ):
                    value = run.get(key)
                    if value is not None and key not in evidence:
                        evidence[key] = value
                attr.evidence = evidence

        # Compute stats
        result = self._compute_stats(attributions)

        # Persist
        if self.db_path and attributions:
            result.persisted = self._persist(attributions)

        logger.info(
            "Attribution pipeline: %d attributions from %d runs, %d persisted",
            result.attributions_count,
            len(run_summaries),
            result.persisted,
        )

        return result

    def _compute_stats(self, attributions: list[Attribution]) -> AttributionResult:
        """Compute summary statistics from attributions."""
        mechanisms: dict[str, int] = {}
        confidence_buckets: dict[str, int] = {
            "high": 0,    # >= 0.8
            "medium": 0,  # >= 0.5
            "low": 0,     # < 0.5
        }
        needs_review = 0

        for attr in attributions:
            for tag in attr.mechanism_tags:
                mechanisms[tag] = mechanisms.get(tag, 0) + 1

            if attr.confidence >= 0.8:
                confidence_buckets["high"] += 1
            elif attr.confidence >= 0.5:
                confidence_buckets["medium"] += 1
            else:
                confidence_buckets["low"] += 1

            if attr.needs_llm_review:
                needs_review += 1

        return AttributionResult(
            attributions_count=len(attributions),
            mechanisms_found=mechanisms,
            confidence_distribution=confidence_buckets,
            needs_llm_review=needs_review,
        )

    def _persist(self, attributions: list[Attribution]) -> int:
        """Store attributions in the TransitionDB."""
        if not self.db_path:
            return 0

        try:
            from cyntra.cognition.dynamics.transition_db import TransitionDB

            db = TransitionDB(self.db_path)
        except Exception:
            logger.warning("Could not open TransitionDB at %s", self.db_path, exc_info=True)
            return 0

        try:
            # Seed taxonomy tags if needed
            self._seed_taxonomy(db)

            # Insert attributed observations
            now = datetime.now(UTC).isoformat()
            count = 0

            with db.conn:
                for attr in attributions:
                    db.conn.execute(
                        """
                        INSERT INTO attributed_observations (
                            run_id, issue_id, outcome,
                            proximal_cause, structural_cause,
                            mechanism_tags, confidence, evidence,
                            created_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            attr.run_id,
                            attr.issue_id,
                            attr.outcome,
                            attr.proximal_cause,
                            attr.structural_cause,
                            json.dumps(attr.mechanism_tags, separators=(",", ":")),
                            attr.confidence,
                            json.dumps(attr.evidence, sort_keys=True, separators=(",", ":")),
                            now,
                        ),
                    )
                    count += 1

            return count
        except Exception:
            logger.warning("Failed to persist attributions", exc_info=True)
            return 0
        finally:
            with contextlib.suppress(Exception):
                db.close()

    def _seed_taxonomy(self, db: Any) -> None:
        """Insert taxonomy tags into mechanism_tags table if empty."""
        try:
            row = db.conn.execute(
                "SELECT COUNT(*) as cnt FROM mechanism_tags"
            ).fetchone()
            if row and row["cnt"] > 0:
                return
        except Exception:
            # Table might not exist yet if schema hasn't been migrated
            return

        rows = self.taxonomy.to_db_rows()
        with db.conn:
            for tag_id, parent_id, name, description in rows:
                db.conn.execute(
                    """
                    INSERT OR IGNORE INTO mechanism_tags (id, parent_id, name, description)
                    VALUES (?, ?, ?, ?)
                    """,
                    (tag_id, parent_id, name, description),
                )

        logger.info("Seeded %d mechanism tags into TransitionDB", len(rows))
