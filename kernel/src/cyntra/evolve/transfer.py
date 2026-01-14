"""
Cross-Domain Pattern Transfer.

Identifies patterns that work across multiple domains and transfers
them to improve performance in all domains:

1. Pattern Discovery: Find patterns common to successful traces
2. Transfer Analysis: Determine which patterns generalize
3. Prompt Adaptation: Adapt patterns for target domain context
4. Validation: Verify transferred patterns don't hurt performance

This enables "transfer learning" at the prompt level:
- Planning patterns from code → fab
- Verification patterns from fab → creative
- Tool usage patterns across all domains
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

import structlog

logger = structlog.get_logger()


# Domain-specific adaptations for transferred patterns
DOMAIN_ADAPTATIONS: dict[str, dict[str, str]] = {
    "code": {
        "verification": "Run tests to verify correctness",
        "planning": "Break down the implementation into discrete steps",
        "tool_preference": "Use rg for search, pytest for testing",
    },
    "fab": {
        "verification": "Render preview to verify visual correctness",
        "planning": "Plan the asset pipeline stages before generating",
        "tool_preference": "Use Blender CLI for rendering, fab-gate for validation",
    },
    "creative": {
        "verification": "Review output against acceptance criteria",
        "planning": "Outline creative approach before implementing",
        "tool_preference": "Use iterative refinement with feedback loops",
    },
    "data": {
        "verification": "Validate data quality and schema conformance",
        "planning": "Design data flow before transformation",
        "tool_preference": "Use SQL for queries, pandas for transformation",
    },
}

# Universal patterns that apply across all domains
UNIVERSAL_PATTERNS: dict[str, str] = {
    "explicit_planning": "Always start with an explicit plan before taking action.",
    "structured_thinking": "Think step-by-step through complex problems.",
    "verification_step": "Always verify your work addresses the original requirements.",
    "error_handling": "Anticipate and handle potential errors gracefully.",
    "progress_reporting": "Report progress at each major step.",
}


@dataclass
class PatternOccurrence:
    """Track where a pattern occurs and its success rate."""

    pattern_id: str
    domain: str
    occurrences: int = 0
    successes: int = 0

    @property
    def success_rate(self) -> float:
        """Compute success rate."""
        if self.occurrences == 0:
            return 0.0
        return self.successes / self.occurrences


@dataclass
class TransferablePattern:
    """A pattern identified as transferable across domains."""

    pattern_id: str
    description: str
    source_domains: list[str]
    target_domains: list[str]
    avg_success_rate: float
    confidence: float  # 0-1, based on data quantity
    adaptations: dict[str, str] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "pattern_id": self.pattern_id,
            "description": self.description,
            "source_domains": self.source_domains,
            "target_domains": self.target_domains,
            "avg_success_rate": round(self.avg_success_rate, 3),
            "confidence": round(self.confidence, 3),
            "adaptations": self.adaptations,
        }


@dataclass
class TransferPlan:
    """Plan for transferring patterns to a domain."""

    target_domain: str
    patterns_to_add: list[TransferablePattern]
    instruction_additions: list[str]
    expected_improvement: float

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "target_domain": self.target_domain,
            "patterns_to_add": [p.to_dict() for p in self.patterns_to_add],
            "instruction_additions": self.instruction_additions,
            "expected_improvement": round(self.expected_improvement, 3),
        }


class PatternTransferAnalyzer:
    """
    Analyzes patterns for cross-domain transferability.

    Uses trace data to identify patterns that:
    1. Appear in multiple domains
    2. Correlate with success
    3. Can be adapted to new domains
    """

    # Thresholds
    MIN_OCCURRENCES = 3  # Minimum occurrences to consider a pattern
    MIN_SUCCESS_RATE = 0.6  # Minimum success rate to transfer
    CROSS_DOMAIN_THRESHOLD = 2  # Must appear in 2+ domains to transfer

    def __init__(self):
        """Initialize analyzer."""
        self.pattern_data: dict[str, dict[str, PatternOccurrence]] = {}

    def record_pattern(
        self,
        pattern_id: str,
        domain: str,
        success: bool,
    ) -> None:
        """Record a pattern occurrence."""
        if pattern_id not in self.pattern_data:
            self.pattern_data[pattern_id] = {}

        if domain not in self.pattern_data[pattern_id]:
            self.pattern_data[pattern_id][domain] = PatternOccurrence(
                pattern_id=pattern_id,
                domain=domain,
            )

        occurrence = self.pattern_data[pattern_id][domain]
        occurrence.occurrences += 1
        if success:
            occurrence.successes += 1

    def record_patterns_from_trace(
        self,
        patterns: list[str],
        domain: str,
        success: bool,
    ) -> None:
        """Record multiple patterns from a single trace."""
        for pattern_id in patterns:
            self.record_pattern(pattern_id, domain, success)

    def find_transferable_patterns(self) -> list[TransferablePattern]:
        """
        Find patterns that can be transferred across domains.

        Returns:
            List of transferable patterns.
        """
        transferable = []

        for pattern_id, domain_data in self.pattern_data.items():
            # Check if pattern appears in multiple domains
            if len(domain_data) < self.CROSS_DOMAIN_THRESHOLD:
                continue

            # Check success rate in each domain
            total_occurrences = 0
            total_successes = 0
            source_domains = []

            for domain, occurrence in domain_data.items():
                if occurrence.occurrences < self.MIN_OCCURRENCES:
                    continue

                if occurrence.success_rate >= self.MIN_SUCCESS_RATE:
                    source_domains.append(domain)
                    total_occurrences += occurrence.occurrences
                    total_successes += occurrence.successes

            if len(source_domains) < self.CROSS_DOMAIN_THRESHOLD:
                continue

            # Compute average success rate
            avg_success_rate = total_successes / total_occurrences if total_occurrences > 0 else 0.0

            # Compute confidence based on data quantity
            confidence = min(1.0, total_occurrences / 20)  # Max confidence at 20 occurrences

            # Find target domains (domains where pattern is not yet strong)
            all_domains = set(DOMAIN_ADAPTATIONS.keys())
            target_domains = list(all_domains - set(source_domains))

            # Get description
            description = UNIVERSAL_PATTERNS.get(pattern_id, pattern_id)

            # Generate adaptations for each target domain
            adaptations = {}
            for target in target_domains:
                domain_context = DOMAIN_ADAPTATIONS.get(target, {})
                if pattern_id in domain_context:
                    adaptations[target] = domain_context[pattern_id]
                else:
                    adaptations[target] = description

            transferable.append(TransferablePattern(
                pattern_id=pattern_id,
                description=description,
                source_domains=source_domains,
                target_domains=target_domains,
                avg_success_rate=avg_success_rate,
                confidence=confidence,
                adaptations=adaptations,
            ))

        # Sort by confidence * success_rate (most valuable first)
        transferable.sort(
            key=lambda p: p.confidence * p.avg_success_rate,
            reverse=True,
        )

        return transferable


class CrossDomainTransferManager:
    """
    Manages cross-domain pattern transfer for evolution.

    Coordinates:
    1. Pattern discovery from traces
    2. Transfer plan generation
    3. Genome adaptation
    4. Transfer validation
    """

    def __init__(self, state_path: Path | None = None):
        """
        Initialize transfer manager.

        Args:
            state_path: Path to persist transfer state.
        """
        self.state_path = state_path
        self.analyzer = PatternTransferAnalyzer()
        self.transfer_history: list[dict[str, Any]] = []
        self._load_state()

    def _load_state(self) -> None:
        """Load persisted state."""
        if not self.state_path or not self.state_path.exists():
            return

        try:
            with open(self.state_path) as f:
                data = json.load(f)

            # Load pattern data
            for pattern_id, domain_data in data.get("patterns", {}).items():
                for domain, occ_data in domain_data.items():
                    self.analyzer.pattern_data.setdefault(pattern_id, {})[domain] = PatternOccurrence(
                        pattern_id=pattern_id,
                        domain=domain,
                        occurrences=occ_data.get("occurrences", 0),
                        successes=occ_data.get("successes", 0),
                    )

            self.transfer_history = data.get("history", [])

            logger.info(
                "transfer_state_loaded",
                patterns=len(self.analyzer.pattern_data),
            )

        except Exception as e:
            logger.warning("transfer_state_load_failed", error=str(e))

    def save_state(self) -> None:
        """Persist state."""
        if not self.state_path:
            return

        try:
            self.state_path.parent.mkdir(parents=True, exist_ok=True)

            # Serialize pattern data
            patterns = {}
            for pattern_id, domain_data in self.analyzer.pattern_data.items():
                patterns[pattern_id] = {
                    domain: {
                        "occurrences": occ.occurrences,
                        "successes": occ.successes,
                    }
                    for domain, occ in domain_data.items()
                }

            data = {
                "version": "1.0",
                "updated_at": datetime.now().isoformat(),
                "patterns": patterns,
                "history": self.transfer_history[-100:],  # Keep last 100 transfers
            }

            with open(self.state_path, "w") as f:
                json.dump(data, f, indent=2)

            logger.info("transfer_state_saved")

        except Exception as e:
            logger.warning("transfer_state_save_failed", error=str(e))

    def ingest_trace_feedback(self, feedback: dict[str, Any]) -> None:
        """
        Ingest feedback from trace analysis.

        Args:
            feedback: Feedback from EvolutionFeedbackIntegrator.
        """
        # Extract domain from trace context
        domain = feedback.get("domain", "code")

        # Record patterns from successful traces
        patterns_to_keep = feedback.get("patterns_to_reinforce", [])
        for pattern in patterns_to_keep:
            self.analyzer.record_pattern(pattern, domain, success=True)

        # Record failure patterns
        failure_patterns = feedback.get("failure_patterns", [])
        for pattern in failure_patterns:
            # Extract pattern ID from format like "tool_sequence:Edit->Edit->Edit"
            if ":" in pattern:
                pattern_id = pattern.split(":")[0]
            else:
                pattern_id = pattern
            self.analyzer.record_pattern(pattern_id, domain, success=False)

    def generate_transfer_plans(self) -> dict[str, TransferPlan]:
        """
        Generate transfer plans for each domain.

        Returns:
            Dict of domain -> TransferPlan.
        """
        transferable = self.analyzer.find_transferable_patterns()

        plans: dict[str, TransferPlan] = {}

        for domain in DOMAIN_ADAPTATIONS.keys():
            # Find patterns to transfer to this domain
            patterns_for_domain = [
                p for p in transferable
                if domain in p.target_domains
            ]

            if not patterns_for_domain:
                continue

            # Generate instruction additions
            instruction_additions = []
            for pattern in patterns_for_domain[:3]:  # Limit to top 3
                adaptation = pattern.adaptations.get(domain, pattern.description)
                instruction_additions.append(adaptation)

            # Estimate improvement based on pattern success rates
            avg_success = sum(p.avg_success_rate for p in patterns_for_domain) / len(patterns_for_domain)
            expected_improvement = (avg_success - 0.5) * 0.3  # Scale to realistic range

            plans[domain] = TransferPlan(
                target_domain=domain,
                patterns_to_add=patterns_for_domain[:5],
                instruction_additions=instruction_additions,
                expected_improvement=max(0, expected_improvement),
            )

        return plans

    def apply_transfer_to_genome(
        self,
        genome: dict[str, Any],
        plan: TransferPlan,
    ) -> dict[str, Any]:
        """
        Apply a transfer plan to a genome.

        Args:
            genome: The genome to modify.
            plan: The transfer plan.

        Returns:
            Modified genome.
        """
        from copy import deepcopy

        genome = deepcopy(genome)

        # Add instruction blocks
        blocks = genome.get("instruction_blocks", [])
        if not isinstance(blocks, list):
            blocks = []

        for instruction in plan.instruction_additions:
            # Check if similar instruction exists
            instruction_lower = instruction.lower()
            already_has = any(
                isinstance(b, str) and instruction_lower[:30] in b.lower()
                for b in blocks
            )

            if not already_has:
                blocks.append(instruction)

        genome["instruction_blocks"] = blocks

        # Record transfer
        self.transfer_history.append({
            "timestamp": datetime.now().isoformat(),
            "target_domain": plan.target_domain,
            "patterns_transferred": [p.pattern_id for p in plan.patterns_to_add],
            "instructions_added": len(plan.instruction_additions),
        })

        return genome

    def get_transfer_report(self) -> dict[str, Any]:
        """Generate transfer analysis report."""
        transferable = self.analyzer.find_transferable_patterns()

        # Pattern coverage by domain
        domain_coverage: dict[str, int] = {}
        for pattern_data in self.analyzer.pattern_data.values():
            for domain in pattern_data.keys():
                domain_coverage[domain] = domain_coverage.get(domain, 0) + 1

        return {
            "total_patterns_tracked": len(self.analyzer.pattern_data),
            "transferable_patterns": len(transferable),
            "domain_coverage": domain_coverage,
            "top_transferable": [p.to_dict() for p in transferable[:5]],
            "recent_transfers": self.transfer_history[-10:],
        }


def integrate_transfer_with_evolution(
    transfer_manager: CrossDomainTransferManager,
    feedback: dict[str, Any],
    genomes_by_domain: dict[str, dict[str, Any]],
) -> dict[str, dict[str, Any]]:
    """
    Integrate transfer learning with evolution loop.

    Args:
        transfer_manager: The transfer manager.
        feedback: Feedback from trace analysis.
        genomes_by_domain: Dict of domain -> genome.

    Returns:
        Updated genomes with transfers applied.
    """
    # Ingest new feedback
    transfer_manager.ingest_trace_feedback(feedback)

    # Generate transfer plans
    plans = transfer_manager.generate_transfer_plans()

    # Apply transfers
    updated_genomes = {}
    for domain, genome in genomes_by_domain.items():
        if domain in plans:
            updated_genomes[domain] = transfer_manager.apply_transfer_to_genome(
                genome,
                plans[domain],
            )
        else:
            updated_genomes[domain] = genome

    # Save state
    transfer_manager.save_state()

    return updated_genomes


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Cross-domain transfer CLI")
    parser.add_argument("--state", type=Path, default=".cyntra/transfer_state.json")
    parser.add_argument("--report", action="store_true")
    args = parser.parse_args()

    manager = CrossDomainTransferManager(state_path=args.state)

    if args.report:
        report = manager.get_transfer_report()
        print(json.dumps(report, indent=2))
