"""
Bead Synthesizer - Turns capability gaps into ready beads.

Generates bead dicts compatible with ``.beads/issues.jsonl`` from
detected ``Gap`` objects. Self-generated beads carry:

    dk_source: "kernel"  — distinguishes them from human-authored beads
    dk_risk: low|medium  — never high/critical (safety constraint)

Optionally appends directly to the issues file via the StateManager,
or returns raw dicts for the caller to handle.
"""

from __future__ import annotations

import json
import logging
import re
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from cyntra.cognition.self_tasking.gap_analyzer import Gap, GapType

logger = logging.getLogger(__name__)

# Maximum number of beads per self-tasking cycle
MAX_BEADS_PER_CYCLE = 3

# Allowed risk levels for self-generated beads
_ALLOWED_RISKS = {"low", "medium"}

# Gap type -> default bead configuration
_GAP_DEFAULTS: dict[GapType, dict[str, Any]] = {
    GapType.SKILL: {
        "dk_priority": "P2",
        "dk_size": "M",
        "dk_risk": "medium",
        "dk_max_attempts": 3,
        "template": "fix-verify",
    },
    GapType.UNDERSTANDING: {
        "dk_priority": "P2",
        "dk_size": "M",
        "dk_risk": "medium",
        "dk_max_attempts": 2,
        "template": "research-implement",
    },
    GapType.TRANSFER: {
        "dk_priority": "P3",
        "dk_size": "S",
        "dk_risk": "low",
        "dk_max_attempts": 2,
        "template": "research-implement",
    },
    GapType.TOOLCHAIN: {
        "dk_priority": "P2",
        "dk_size": "S",
        "dk_risk": "low",
        "dk_max_attempts": 3,
        "template": "fix-verify",
    },
    GapType.FRONTIER: {
        "dk_priority": "P3",
        "dk_size": "M",
        "dk_risk": "medium",
        "dk_max_attempts": 2,
        "template": "research-implement",
    },
    GapType.INFRASTRUCTURE: {
        "dk_priority": "P2",
        "dk_size": "S",
        "dk_risk": "low",
        "dk_max_attempts": 3,
        "template": "fix-verify",
    },
}


class BeadSynthesizer:
    """
    Converts detected gaps into ready beads.

    Usage::

        synthesizer = BeadSynthesizer(beads_dir=Path(".beads"))
        gaps = analyzer.analyze()
        beads = synthesizer.synthesize_batch(gaps)
        count = synthesizer.append_to_issues(beads)
    """

    def __init__(
        self,
        beads_dir: Path | None = None,
        max_beads_per_cycle: int = MAX_BEADS_PER_CYCLE,
    ) -> None:
        self._beads_dir = beads_dir
        self._max_per_cycle = max_beads_per_cycle

    # ------------------------------------------------------------------
    # Single gap -> bead dict
    # ------------------------------------------------------------------

    def synthesize(self, gap: Gap) -> dict[str, Any]:
        """
        Generate a bead dict from a single Gap.

        Returns a dict ready to be serialized as one JSONL line
        in ``.beads/issues.jsonl``.
        """
        defaults = _GAP_DEFAULTS.get(gap.gap_type, _GAP_DEFAULTS[GapType.SKILL])
        now = datetime.now(UTC).isoformat().replace("+00:00", "Z")

        # Sanitize risk: clamp to allowed levels
        risk = gap.suggested_risk if gap.suggested_risk in _ALLOWED_RISKS else "low"

        # Build a slug-style ID from the title
        bead_id = _slugify(f"auto-{gap.gap_type.value}-{gap.title}")

        # Merge suggested tags with defaults
        tags = list(dict.fromkeys([
            "dk_source:kernel",
            f"gap:{gap.gap_type.value}",
            *gap.suggested_tags,
        ]))

        # Build description with evidence
        description = gap.description
        if gap.evidence:
            evidence_lines = [f"- {k}: {v}" for k, v in gap.evidence.items()]
            description += "\n\nEvidence:\n" + "\n".join(evidence_lines)

        return {
            "id": bead_id,
            "title": gap.title,
            "description": description,
            "status": "ready",
            "created": now,
            "updated": now,
            "ready_since": now,
            "tags": tags,
            "dk_priority": defaults["dk_priority"],
            "dk_risk": risk,
            "dk_size": gap.suggested_size or defaults["dk_size"],
            "dk_max_attempts": defaults["dk_max_attempts"],
            "dk_source": "kernel",
            "version": 0,
        }

    # ------------------------------------------------------------------
    # Batch synthesis
    # ------------------------------------------------------------------

    def synthesize_batch(
        self,
        gaps: list[Gap],
        existing_ids: set[str] | None = None,
    ) -> list[dict[str, Any]]:
        """
        Synthesize beads for a prioritized list of gaps.

        Caps at ``max_beads_per_cycle`` and deduplicates against
        ``existing_ids`` (set of already-present bead IDs).

        Args:
            gaps: Prioritized gaps from GapAnalyzer.analyze()
            existing_ids: IDs of beads already in issues.jsonl

        Returns:
            List of bead dicts (at most max_beads_per_cycle).
        """
        existing = existing_ids or set()
        beads: list[dict[str, Any]] = []

        for gap in gaps:
            if len(beads) >= self._max_per_cycle:
                break

            bead = self.synthesize(gap)

            # Skip if a bead with this ID already exists
            if bead["id"] in existing:
                logger.debug("Skipping duplicate bead: %s", bead["id"])
                continue

            beads.append(bead)

        logger.info(
            "Synthesized %d beads from %d gaps (cap=%d)",
            len(beads),
            len(gaps),
            self._max_per_cycle,
        )
        return beads

    # ------------------------------------------------------------------
    # Persistence
    # ------------------------------------------------------------------

    def append_to_issues(self, beads: list[dict[str, Any]]) -> int:
        """
        Append synthesized beads to ``.beads/issues.jsonl``.

        Returns the number of beads successfully written.
        """
        if not beads or self._beads_dir is None:
            return 0

        self._beads_dir.mkdir(parents=True, exist_ok=True)
        issues_path = self._beads_dir / "issues.jsonl"

        # Load existing IDs to avoid duplicates at write time
        existing_ids = self._load_existing_ids(issues_path)

        written = 0
        with open(issues_path, "a", encoding="utf-8") as f:
            for bead in beads:
                if bead["id"] in existing_ids:
                    continue
                f.write(json.dumps(bead, separators=(",", ":")) + "\n")
                existing_ids.add(bead["id"])
                written += 1

        if written:
            logger.info(
                "Appended %d self-generated beads to %s",
                written,
                issues_path,
            )
        return written

    def load_existing_ids(self) -> set[str]:
        """Load existing bead IDs from issues.jsonl."""
        if self._beads_dir is None:
            return set()
        return self._load_existing_ids(self._beads_dir / "issues.jsonl")

    @staticmethod
    def _load_existing_ids(path: Path) -> set[str]:
        """Parse existing bead IDs from an issues.jsonl file."""
        ids: set[str] = set()
        if not path.exists():
            return ids
        try:
            for line in path.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if not line:
                    continue
                try:
                    data = json.loads(line)
                    bead_id = data.get("id")
                    if bead_id:
                        ids.add(str(bead_id))
                except json.JSONDecodeError:
                    continue
        except OSError:
            pass
        return ids


# ------------------------------------------------------------------
# Helpers
# ------------------------------------------------------------------


def _slugify(text: str, max_len: int = 80) -> str:
    """Convert text to a URL-safe slug suitable as a bead ID."""
    slug = text.lower().strip()
    slug = re.sub(r"[^a-z0-9\s-]", "", slug)
    slug = re.sub(r"[\s_]+", "-", slug)
    slug = re.sub(r"-+", "-", slug)
    slug = slug.strip("-")
    return slug[:max_len]
