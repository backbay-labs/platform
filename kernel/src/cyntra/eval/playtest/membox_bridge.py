"""
Legacy Membox Bridge for Playtest Episodes.

This module targets the older playtest trace format and writes pattern blocks under
.cyntra/memory/blocks. The current Membox pipeline ingests EpisodeTrace directories
into the SQLite Membox store (see cyntra.memory.membox.integration).
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from ..memory.membox.models import EventTrace, Membox, MemboxMessage, TraceLink


@dataclass
class PlaytestPattern:
    """A distilled pattern from playtest episodes."""
    pattern_id: str
    pattern_type: str  # success, failure, anomaly
    topic: str  # terrain, physics, navigation, combat, etc.
    description: str
    evidence: list[str]  # Episode IDs that support this pattern
    confidence: float
    first_seen: str
    last_seen: str
    occurrence_count: int
    metadata: dict = field(default_factory=dict)

    def to_dict(self) -> dict:
        return {
            "pattern_id": self.pattern_id,
            "pattern_type": self.pattern_type,
            "topic": self.topic,
            "description": self.description,
            "evidence": self.evidence,
            "confidence": self.confidence,
            "first_seen": self.first_seen,
            "last_seen": self.last_seen,
            "occurrence_count": self.occurrence_count,
            "metadata": self.metadata,
        }

    @classmethod
    def from_dict(cls, data: dict) -> PlaytestPattern:
        return cls(
            pattern_id=data["pattern_id"],
            pattern_type=data["pattern_type"],
            topic=data["topic"],
            description=data["description"],
            evidence=data.get("evidence", []),
            confidence=data.get("confidence", 0.5),
            first_seen=data.get("first_seen", ""),
            last_seen=data.get("last_seen", ""),
            occurrence_count=data.get("occurrence_count", 1),
            metadata=data.get("metadata", {}),
        )


class PlaytestMemboxBridge:
    """Bridge between playtest episodes and Membox memory system."""

    def __init__(self, memory_dir: Path):
        self.memory_dir = Path(memory_dir)
        self.blocks_dir = self.memory_dir / "blocks"
        self.patterns_file = self.memory_dir / "playtest_patterns.json"

        self.memory_dir.mkdir(parents=True, exist_ok=True)
        self.blocks_dir.mkdir(parents=True, exist_ok=True)

        self.patterns: dict[str, PlaytestPattern] = self._load_patterns()

    def _load_patterns(self) -> dict[str, PlaytestPattern]:
        """Load existing patterns from disk."""
        if not self.patterns_file.exists():
            return {}

        with open(self.patterns_file) as f:
            data = json.load(f)

        return {
            p["pattern_id"]: PlaytestPattern.from_dict(p)
            for p in data.get("patterns", [])
        }

    def _save_patterns(self) -> None:
        """Save patterns to disk."""
        data = {
            "version": "1.0",
            "updated_at": datetime.now(timezone.utc).isoformat(),
            "patterns": [p.to_dict() for p in self.patterns.values()],
        }
        with open(self.patterns_file, "w") as f:
            json.dump(data, f, indent=2)

    def ingest_episode(self, trace_path: Path) -> list[PlaytestPattern]:
        """Ingest an episode trace and extract patterns."""
        with open(trace_path) as f:
            trace = json.load(f)

        episode_id = trace.get("episode", {}).get("id", "unknown")
        new_patterns = []

        # Extract patterns from gate results
        for gate in trace.get("gates", []):
            pattern = self._extract_gate_pattern(gate, episode_id)
            if pattern:
                self._merge_pattern(pattern)
                new_patterns.append(pattern)

        # Extract patterns from statistics
        stats = trace.get("statistics", {})
        stat_patterns = self._extract_statistic_patterns(stats, episode_id)
        for pattern in stat_patterns:
            self._merge_pattern(pattern)
            new_patterns.append(pattern)

        # Extract patterns from physics anomalies
        physics_patterns = self._extract_physics_patterns(trace, episode_id)
        for pattern in physics_patterns:
            self._merge_pattern(pattern)
            new_patterns.append(pattern)

        self._save_patterns()
        self._update_memory_blocks()

        return new_patterns

    def _extract_gate_pattern(self, gate: dict, episode_id: str) -> PlaytestPattern | None:
        """Extract a pattern from a gate result."""
        gate_id = gate.get("gate_id", "unknown")
        result = gate.get("result", "unknown")
        metrics = gate.get("metrics", {})

        if result == "fail":
            pattern_id = f"gate_failure_{gate_id}"
            return PlaytestPattern(
                pattern_id=pattern_id,
                pattern_type="failure",
                topic=self._gate_to_topic(gate_id),
                description=f"Gate {gate_id} failed: {gate.get('errors', [])}",
                evidence=[episode_id],
                confidence=0.8,
                first_seen=datetime.now(timezone.utc).isoformat(),
                last_seen=datetime.now(timezone.utc).isoformat(),
                occurrence_count=1,
                metadata={"gate_id": gate_id, "metrics": metrics},
            )

        return None

    def _gate_to_topic(self, gate_id: str) -> str:
        """Map gate ID to topic."""
        if "physics" in gate_id.lower():
            return "physics"
        if "traversability" in gate_id.lower():
            return "navigation"
        if "completeness" in gate_id.lower():
            return "episode_quality"
        if "frame" in gate_id.lower():
            return "capture"
        if "action" in gate_id.lower():
            return "agent_behavior"
        return "general"

    def _extract_statistic_patterns(self, stats: dict, episode_id: str) -> list[PlaytestPattern]:
        """Extract patterns from episode statistics."""
        patterns = []

        # Low traversal pattern
        distance = stats.get("distance_traveled_m", 0)
        if distance < 5.0:
            patterns.append(PlaytestPattern(
                pattern_id="low_traversal",
                pattern_type="anomaly",
                topic="navigation",
                description=f"Agent traveled less than 5m ({distance:.1f}m)",
                evidence=[episode_id],
                confidence=0.7,
                first_seen=datetime.now(timezone.utc).isoformat(),
                last_seen=datetime.now(timezone.utc).isoformat(),
                occurrence_count=1,
                metadata={"distance_m": distance},
            ))

        # Physics anomaly pattern
        anomalies = stats.get("physics_anomalies", 0)
        if anomalies > 0:
            patterns.append(PlaytestPattern(
                pattern_id="physics_anomalies",
                pattern_type="failure",
                topic="physics",
                description=f"Physics anomalies detected: {anomalies}",
                evidence=[episode_id],
                confidence=0.9,
                first_seen=datetime.now(timezone.utc).isoformat(),
                last_seen=datetime.now(timezone.utc).isoformat(),
                occurrence_count=1,
                metadata={"count": anomalies},
            ))

        return patterns

    def _extract_physics_patterns(self, trace: dict, episode_id: str) -> list[PlaytestPattern]:
        """Extract patterns from physics data in timeline."""
        patterns = []
        penetration_count = 0
        high_impulse_count = 0

        for frame in trace.get("timeline", []):
            physics = frame.get("physics", {})

            for pen in physics.get("penetrations", []):
                if pen.get("depth_m", 0) > 0.05:
                    penetration_count += 1

            for contact in physics.get("contacts", []):
                if contact.get("impulse", 0) > 5000:
                    high_impulse_count += 1

        if penetration_count > 0:
            patterns.append(PlaytestPattern(
                pattern_id="collision_penetrations",
                pattern_type="failure",
                topic="physics",
                description=f"Collision penetrations detected: {penetration_count}",
                evidence=[episode_id],
                confidence=0.85,
                first_seen=datetime.now(timezone.utc).isoformat(),
                last_seen=datetime.now(timezone.utc).isoformat(),
                occurrence_count=1,
                metadata={"count": penetration_count},
            ))

        if high_impulse_count > 5:
            patterns.append(PlaytestPattern(
                pattern_id="physics_explosions",
                pattern_type="failure",
                topic="physics",
                description=f"High-impulse physics events (explosions): {high_impulse_count}",
                evidence=[episode_id],
                confidence=0.8,
                first_seen=datetime.now(timezone.utc).isoformat(),
                last_seen=datetime.now(timezone.utc).isoformat(),
                occurrence_count=1,
                metadata={"count": high_impulse_count},
            ))

        return patterns

    def _merge_pattern(self, new_pattern: PlaytestPattern) -> None:
        """Merge a new pattern with existing patterns."""
        if new_pattern.pattern_id in self.patterns:
            existing = self.patterns[new_pattern.pattern_id]

            # Merge evidence
            evidence = list(set(existing.evidence + new_pattern.evidence))

            # Update confidence based on occurrences
            occurrence_count = existing.occurrence_count + 1
            confidence = min(0.99, existing.confidence + 0.05)

            self.patterns[new_pattern.pattern_id] = PlaytestPattern(
                pattern_id=existing.pattern_id,
                pattern_type=existing.pattern_type,
                topic=existing.topic,
                description=existing.description,
                evidence=evidence,
                confidence=confidence,
                first_seen=existing.first_seen,
                last_seen=new_pattern.last_seen,
                occurrence_count=occurrence_count,
                metadata={**existing.metadata, **new_pattern.metadata},
            )
        else:
            self.patterns[new_pattern.pattern_id] = new_pattern

    def _update_memory_blocks(self) -> None:
        """Update memory block files with current patterns."""
        # Group patterns by topic
        by_topic: dict[str, list[PlaytestPattern]] = {}
        for pattern in self.patterns.values():
            if pattern.topic not in by_topic:
                by_topic[pattern.topic] = []
            by_topic[pattern.topic].append(pattern)

        # Write/update memory blocks
        for topic, patterns in by_topic.items():
            self._write_topic_block(topic, patterns)

    def _write_topic_block(self, topic: str, patterns: list[PlaytestPattern]) -> None:
        """Write a memory block file for a topic."""
        block_path = self.blocks_dir / f"playtest_{topic}.md"

        failures = [p for p in patterns if p.pattern_type == "failure"]
        anomalies = [p for p in patterns if p.pattern_type == "anomaly"]
        successes = [p for p in patterns if p.pattern_type == "success"]

        content = f"""# Playtest Patterns: {topic.title()}

> Auto-generated from playtest episode analysis. Do not edit manually.
> Last updated: {datetime.now(timezone.utc).isoformat()}

## Failure Patterns

"""
        for p in sorted(failures, key=lambda x: -x.confidence):
            content += f"""### {p.pattern_id}
- **Confidence:** {p.confidence:.0%}
- **Occurrences:** {p.occurrence_count}
- **Description:** {p.description}
- **First seen:** {p.first_seen[:10]}
- **Last seen:** {p.last_seen[:10]}

"""

        content += """## Anomaly Patterns

"""
        for p in sorted(anomalies, key=lambda x: -x.confidence):
            content += f"""### {p.pattern_id}
- **Confidence:** {p.confidence:.0%}
- **Occurrences:** {p.occurrence_count}
- **Description:** {p.description}

"""

        if successes:
            content += """## Success Patterns

"""
            for p in sorted(successes, key=lambda x: -x.confidence):
                content += f"""### {p.pattern_id}
- **Confidence:** {p.confidence:.0%}
- **Description:** {p.description}

"""

        with open(block_path, "w") as f:
            f.write(content)

    def get_context_for_task(self, task_keywords: list[str]) -> str:
        """Get relevant memory context for a task based on keywords."""
        relevant_patterns = []

        for pattern in self.patterns.values():
            # Check topic match
            if pattern.topic in task_keywords:
                relevant_patterns.append(pattern)
                continue

            # Check description match
            for keyword in task_keywords:
                if keyword.lower() in pattern.description.lower():
                    relevant_patterns.append(pattern)
                    break

        if not relevant_patterns:
            return ""

        # Sort by confidence and recency
        relevant_patterns.sort(key=lambda p: (-p.confidence, p.last_seen), reverse=True)

        # Format as context
        context_lines = ["## Relevant Playtest Patterns\n"]

        for pattern in relevant_patterns[:5]:  # Limit to top 5
            context_lines.append(f"- **{pattern.pattern_type.upper()}** ({pattern.topic}): {pattern.description}")
            context_lines.append(f"  - Confidence: {pattern.confidence:.0%}, Occurrences: {pattern.occurrence_count}")

        return "\n".join(context_lines)

    def create_membox_from_episode(self, trace_path: Path) -> Membox:
        """Create a Membox from an episode trace for the memory system."""
        with open(trace_path) as f:
            trace = json.load(f)

        episode = trace.get("episode", {})
        episode_id = episode.get("id", "unknown")
        world = trace.get("world", {})
        stats = trace.get("statistics", {})
        gates = trace.get("gates", [])

        # Build summary message
        gate_results = [f"{g['gate_id']}: {g['result']}" for g in gates]
        summary = f"""Episode {episode_id}
World: {world.get('world_id', 'unknown')}
Duration: {episode.get('duration_s', 0):.1f}s
Frames: {stats.get('total_frames', 0)}
Distance: {stats.get('distance_traveled_m', 0):.1f}m
Gates: {', '.join(gate_results)}
Outcome: {episode.get('outcome', 'unknown')}"""

        # Extract keywords
        keywords = [world.get("world_id", "")]
        keywords.extend([g["gate_id"].replace("_v001", "") for g in gates])
        keywords = [k for k in keywords if k]

        # Create events list
        events = [episode_id]
        for gate in gates:
            if gate.get("result") == "fail":
                events.append(f"gate_fail:{gate['gate_id']}")

        # Determine topic
        failed_gates = [g for g in gates if g.get("result") == "fail"]
        if failed_gates:
            topic = f"playtest_failure_{failed_gates[0]['gate_id']}"
        else:
            topic = "playtest_success"

        return Membox(
            id=f"membox_{episode_id}",
            topic=topic,
            keywords=keywords,
            events=events,
            messages=[
                MemboxMessage(
                    role="system",
                    content=summary,
                    source="playtest_runner",
                )
            ],
            metadata={
                "episode_id": episode_id,
                "world_id": world.get("world_id"),
                "outcome": episode.get("outcome"),
            },
        )
