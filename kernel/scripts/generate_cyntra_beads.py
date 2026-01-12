#!/usr/bin/env python3
"""
Generate Comprehensive Cyntra Beads Work Graph - AUDITED VERSION

This script creates beads for ACTUAL remaining work, not what's already done.
Based on thorough codebase audit on 2026-01-11.

Usage:
    python scripts/generate_cyntra_beads.py --output ../.beads/issues.jsonl
"""

from __future__ import annotations

import json
import sys
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal


@dataclass
class Bead:
    """A work item in the Beads graph."""

    id: str
    title: str
    description: str
    status: Literal["open", "ready", "done"] = "open"
    dk_priority: Literal["P0", "P1", "P2", "P3"] = "P2"
    dk_risk: Literal["low", "medium", "high", "critical"] = "medium"
    dk_size: Literal["XS", "S", "M", "L", "XL"] = "M"
    dk_tool_hint: str = "any"
    dk_parent: str | None = None
    dk_tags: list[str] = field(default_factory=list)
    dk_blocks: list[str] = field(default_factory=list)
    created: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    updated: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

    def to_jsonl(self) -> str:
        d = {
            "id": self.id,
            "title": self.title,
            "description": self.description,
            "status": self.status,
            "created": self.created,
            "updated": self.updated,
            "dk_priority": self.dk_priority,
            "dk_risk": self.dk_risk,
            "dk_size": self.dk_size,
            "dk_tool_hint": self.dk_tool_hint,
            "dk_tags": self.dk_tags,
        }
        if self.dk_parent:
            d["dk_parent"] = self.dk_parent
        if self.dk_blocks:
            d["dk_blocks"] = self.dk_blocks
        return json.dumps(d)


def generate_beads() -> list[Bead]:
    """Generate beads for ACTUAL remaining work based on audit."""
    beads = []
    next_id = 1

    def add_bead(**kwargs) -> Bead:
        nonlocal next_id
        bead = Bead(id=str(next_id), **kwargs)
        beads.append(bead)
        next_id += 1
        return bead

    # =========================================================================
    # DOMAIN 1: KERNEL CORE - Actual gaps (85% → 95%)
    # Already done: circuit breaker backoff, rate limiting
    # =========================================================================
    epic_kernel = add_bead(
        title="[EPIC] Kernel Core - Remaining Work",
        description="Complete remaining kernel features. Circuit breaker and rate limiting already implemented.",
        dk_priority="P1",
        dk_risk="high",
        dk_size="L",
        dk_tags=["epic", "kernel"],
    )

    add_bead(
        title="Add SIGTERM/SIGINT handlers for graceful shutdown",
        description="Implement signal handlers that wait for running workcells to complete (with timeout), then cleanup git worktrees. Currently missing - no signal handlers in kernel entry points.",
        dk_parent=epic_kernel.id,
        dk_priority="P1",
        dk_risk="medium",
        dk_size="S",
        dk_tool_hint="claude",
        dk_tags=["kernel", "reliability"],
        status="ready",
    )

    add_bead(
        title="Add HTTP /health and /metrics endpoints",
        description="Expose health check and Prometheus metrics via HTTP (not just WebSocket). Currently only WebSocket probes exist. Need standalone HTTP server or FastAPI integration.",
        dk_parent=epic_kernel.id,
        dk_priority="P2",
        dk_risk="low",
        dk_size="S",
        dk_tool_hint="claude",
        dk_tags=["kernel", "observability"],
        status="ready",
    )

    add_bead(
        title="Implement cgroup-based workcell resource limits",
        description="Add memory/CPU/disk limits for workcells using cgroups v2. Prevent runaway agents from consuming system resources.",
        dk_parent=epic_kernel.id,
        dk_priority="P2",
        dk_risk="high",
        dk_size="L",
        dk_tool_hint="codex",
        dk_tags=["kernel", "security"],
    )

    add_bead(
        title="Add distributed kernel coordination via Redis",
        description="Enable multiple kernel instances to coordinate via Redis for multi-machine scaling. Currently single-process only.",
        dk_parent=epic_kernel.id,
        dk_priority="P3",
        dk_risk="high",
        dk_size="XL",
        dk_tool_hint="codex",
        dk_tags=["kernel", "scaling"],
    )

    # =========================================================================
    # DOMAIN 2: FAB PIPELINE - Actual gaps (75% → 90%)
    # Already done: geometry critics, topology/UV analysis
    # =========================================================================
    epic_fab = add_bead(
        title="[EPIC] Fab Pipeline - Remaining Work",
        description="Complete fab pipeline. Geometry critics and topology analysis already implemented.",
        dk_priority="P1",
        dk_risk="medium",
        dk_size="L",
        dk_tags=["epic", "fab"],
    )

    add_bead(
        title="Ensure Blender seed pinning in all Python operations",
        description="Dockerfile has PYTHONHASHSEED=0 but verify all Blender Python scripts use fixed random seeds. Audit and fix any non-deterministic operations.",
        dk_parent=epic_fab.id,
        dk_priority="P1",
        dk_risk="medium",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["fab", "determinism"],
        status="ready",
    )

    add_bead(
        title="Implement automatic mesh LOD generation",
        description="Add LOD chain generation using Blender decimate modifier. Generate LOD0-LOD3 with configurable poly budgets per level.",
        dk_parent=epic_fab.id,
        dk_priority="P1",
        dk_risk="medium",
        dk_size="L",
        dk_tool_hint="codex",
        dk_tags=["fab", "mesh", "optimization"],
    )

    add_bead(
        title="Add texture atlas generation for materials",
        description="Combine multiple small textures into atlases for better GPU batching. Implement with configurable atlas sizes.",
        dk_parent=epic_fab.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="L",
        dk_tool_hint="codex",
        dk_tags=["fab", "materials", "optimization"],
    )

    add_bead(
        title="Add CUDA/OptiX rendering path for cloud GPUs",
        description="Enable GPU rendering on RunPod while maintaining determinism. Dockerfile has CUDA but render.py may need updates.",
        dk_parent=epic_fab.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["fab", "cloud", "rendering"],
    )

    # =========================================================================
    # DOMAIN 3: DESKTOP UI - Actual gaps (65% → 85%)
    # Already done: keyboard shortcuts, log streaming components
    # =========================================================================
    epic_ui = add_bead(
        title="[EPIC] Desktop UI - Remaining Work",
        description="Complete Mission Control UI. Keyboard shortcuts and streaming components exist.",
        dk_priority="P1",
        dk_risk="medium",
        dk_size="L",
        dk_tags=["epic", "ui", "desktop"],
    )

    add_bead(
        title="Complete WebSocket log streaming integration",
        description="Frontend OutputStream.tsx exists but verify full kernel→UI pipeline works. Add search/filter for logs.",
        dk_parent=epic_ui.id,
        dk_priority="P1",
        dk_risk="low",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["ui", "observability"],
        status="ready",
    )

    add_bead(
        title="Add run history with git diff viewer",
        description="Show all kernel runs with ability to view patch diffs, gate results, and rollback options.",
        dk_parent=epic_ui.id,
        dk_priority="P2",
        dk_risk="low",
        dk_size="L",
        dk_tool_hint="claude",
        dk_tags=["ui", "history"],
    )

    add_bead(
        title="Implement visual bead dependency graph editor",
        description="Drag-and-drop editor for creating/editing bead dependencies. Use react-flow or similar.",
        dk_parent=epic_ui.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="L",
        dk_tool_hint="codex",
        dk_tags=["ui", "beads", "visualization"],
    )

    add_bead(
        title="Add cost tracking dashboard",
        description="Show API token usage by toolchain with burn rate projections and budget alerts.",
        dk_parent=epic_ui.id,
        dk_priority="P2",
        dk_risk="low",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["ui", "cost"],
    )

    # =========================================================================
    # DOMAIN 4: SKILLS SYSTEM - Actual gaps (70% → 90%)
    # Already done: exploration controller
    # =========================================================================
    epic_skills = add_bead(
        title="[EPIC] Skills System - Remaining Work",
        description="Expand PSN. Exploration controller already implemented.",
        dk_priority="P1",
        dk_risk="medium",
        dk_size="L",
        dk_tags=["epic", "skills", "psn"],
    )

    add_bead(
        title="Add skill auto-dependency resolution",
        description="Skills should declare prerequisites that auto-invoke before the skill runs. Runner exists but lacks dependency graph.",
        dk_parent=epic_skills.id,
        dk_priority="P1",
        dk_risk="medium",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["skills", "architecture"],
        status="ready",
    )

    add_bead(
        title="Implement dedicated code-generation skill",
        description="Create skill that generates code files with accompanying test scaffolding following project conventions.",
        dk_parent=epic_skills.id,
        dk_priority="P1",
        dk_risk="low",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["skills", "codegen"],
        status="ready",
    )

    add_bead(
        title="Add skill metrics and A/B testing framework",
        description="Track skill success rates, latency, token usage. Enable A/B testing of skill variants.",
        dk_parent=epic_skills.id,
        dk_priority="P2",
        dk_risk="low",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["skills", "metrics"],
    )

    add_bead(
        title="Implement meta-skill composition",
        description="Allow combining multiple skills into higher-level orchestrated workflows.",
        dk_parent=epic_skills.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="L",
        dk_tool_hint="codex",
        dk_tags=["skills", "composition"],
    )

    # =========================================================================
    # DOMAIN 5: MEMORY SYSTEM - Actual gaps (80% → 95%)
    # Already done: deduplication with embeddings
    # =========================================================================
    epic_memory = add_bead(
        title="[EPIC] Memory System - Remaining Work",
        description="Enhance collective memory. Deduplication already implemented.",
        dk_priority="P1",
        dk_risk="medium",
        dk_size="M",
        dk_tags=["epic", "memory"],
    )

    add_bead(
        title="Implement cross-agent memory validation",
        description="Add validation pipeline for promoting individual memories to collective scope. Require 3+ agent validations.",
        dk_parent=epic_memory.id,
        dk_priority="P1",
        dk_risk="high",
        dk_size="L",
        dk_tool_hint="codex",
        dk_tags=["memory", "collective"],
    )

    add_bead(
        title="Add memory graph visualization in UI",
        description="Visualize memory relationships (causes, repairs, supersedes) as interactive graph in Mission Control.",
        dk_parent=epic_memory.id,
        dk_priority="P2",
        dk_risk="low",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["memory", "ui", "visualization"],
    )

    add_bead(
        title="Implement memory export/import for sharing",
        description="Export memory to portable format for team sharing. Include import with conflict resolution.",
        dk_parent=epic_memory.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["memory", "collaboration"],
    )

    # =========================================================================
    # DOMAIN 6: DYNAMICS - Actual gaps (70% → 90%)
    # Already done: exploration/exploitation controller
    # =========================================================================
    epic_dynamics = add_bead(
        title="[EPIC] Dynamics Layer - Remaining Work",
        description="Complete dynamics. Exploration controller already implemented.",
        dk_priority="P1",
        dk_risk="high",
        dk_size="M",
        dk_tags=["epic", "dynamics"],
    )

    add_bead(
        title="Train ML classifier for trap prediction",
        description="Build lightweight classifier on historical trap states to predict traps before entering.",
        dk_parent=epic_dynamics.id,
        dk_priority="P2",
        dk_risk="high",
        dk_size="L",
        dk_tool_hint="codex",
        dk_tags=["dynamics", "ml", "traps"],
    )

    add_bead(
        title="Add Bayesian transition probability refinement",
        description="Improve transition estimates with Bayesian updates and confidence intervals.",
        dk_parent=epic_dynamics.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="M",
        dk_tool_hint="codex",
        dk_tags=["dynamics", "statistics"],
    )

    add_bead(
        title="Add dynamics visualization dashboard",
        description="Create state space, trap regions, exploration progress visualization in Mission Control.",
        dk_parent=epic_dynamics.id,
        dk_priority="P2",
        dk_risk="low",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["dynamics", "ui"],
    )

    # =========================================================================
    # DOMAIN 7: REALMS/WORLDS - Actual gaps (50% → 75%)
    # Already done: universe schema
    # =========================================================================
    epic_realms = add_bead(
        title="[EPIC] Realms & Worlds - Remaining Work",
        description="Build realm system. Universe schema already defined.",
        dk_priority="P1",
        dk_risk="high",
        dk_size="XL",
        dk_tags=["epic", "realms", "worlds"],
    )

    add_bead(
        title="Complete realm-to-Godot scene conversion",
        description="Export infrastructure exists in godot.py but need full realm→scene conversion with marker contracts (SPAWN_PLAYER, COLLIDER_*, etc).",
        dk_parent=epic_realms.id,
        dk_priority="P1",
        dk_risk="medium",
        dk_size="L",
        dk_tool_hint="claude",
        dk_tags=["realms", "godot", "export"],
        status="ready",
    )

    add_bead(
        title="Implement procedural terrain with biomes",
        description="Create procedural terrain system with biome-based generation (forest, desert, tundra) and smooth transitions.",
        dk_parent=epic_realms.id,
        dk_priority="P1",
        dk_risk="medium",
        dk_size="L",
        dk_tool_hint="codex",
        dk_tags=["realms", "terrain", "procedural"],
    )

    add_bead(
        title="Add world state persistence and versioning",
        description="Persist world state with versioning for time-travel debugging and rollback.",
        dk_parent=epic_realms.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="L",
        dk_tool_hint="claude",
        dk_tags=["realms", "persistence"],
    )

    add_bead(
        title="Implement NPC companion generation",
        description="Generate AI NPC companions with procedural behavior trees and basic dialogue.",
        dk_parent=epic_realms.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="XL",
        dk_tool_hint="codex",
        dk_tags=["realms", "npc", "ai"],
    )

    # =========================================================================
    # DOMAIN 8: BACKBAY IMPERIUM - Actual gaps (50% → 75%)
    # =========================================================================
    epic_backbay = add_bead(
        title="[EPIC] Backbay Imperium 4X Game",
        description="Complete the flagship 4X game demonstration.",
        dk_priority="P1",
        dk_risk="high",
        dk_size="XL",
        dk_tags=["epic", "backbay", "game"],
    )

    add_bead(
        title="Generate terrain sprite variants (928 total)",
        description="Complete 58x8x2 terrain sprite generation using fab pipeline with consistent art style.",
        dk_parent=epic_backbay.id,
        dk_priority="P1",
        dk_risk="medium",
        dk_size="L",
        dk_tool_hint="any",
        dk_tags=["backbay", "assets", "terrain"],
        status="ready",
    )

    add_bead(
        title="Generate unit sprites (2304 variants)",
        description="Create all unit sprites using ComfyUI with faction theming and animation frames.",
        dk_parent=epic_backbay.id,
        dk_priority="P1",
        dk_risk="medium",
        dk_size="XL",
        dk_tool_hint="any",
        dk_tags=["backbay", "assets", "units"],
    )

    add_bead(
        title="Integrate assets into Godot game client",
        description="Import generated assets into Godot with proper scene structure and atlas organization.",
        dk_parent=epic_backbay.id,
        dk_priority="P1",
        dk_risk="high",
        dk_size="L",
        dk_tool_hint="claude",
        dk_tags=["backbay", "godot"],
    )

    add_bead(
        title="Port 4X game rules to GDScript",
        description="Implement combat, economy, diplomacy systems in GDScript with proper state management.",
        dk_parent=epic_backbay.id,
        dk_priority="P1",
        dk_risk="high",
        dk_size="XL",
        dk_tool_hint="codex",
        dk_tags=["backbay", "gameplay"],
    )

    add_bead(
        title="Add autonomous playtest loop",
        description="Create automated playtest that plays the game, detects issues, generates bug reports.",
        dk_parent=epic_backbay.id,
        dk_priority="P2",
        dk_risk="high",
        dk_size="L",
        dk_tool_hint="codex",
        dk_tags=["backbay", "playtest"],
    )

    # =========================================================================
    # DOMAIN 9: INFRASTRUCTURE - Actual gaps (70% → 90%)
    # Already done: Docker containerization (fab/runpod/blender/Dockerfile)
    # =========================================================================
    epic_infra = add_bead(
        title="[EPIC] Infrastructure - Remaining Work",
        description="Complete infrastructure. Docker images already exist.",
        dk_priority="P1",
        dk_risk="medium",
        dk_size="L",
        dk_tags=["epic", "infra"],
    )

    add_bead(
        title="Add Docker image for kernel (not just Blender)",
        description="Create Docker image for kernel itself with all Python dependencies. Blender image exists but kernel doesn't.",
        dk_parent=epic_infra.id,
        dk_priority="P1",
        dk_risk="low",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["infra", "docker"],
        status="ready",
    )

    add_bead(
        title="Implement RunPod auto-scaling",
        description="Auto-scale RunPod GPU instances based on fab queue depth. Integrate with rate limiter.",
        dk_parent=epic_infra.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="L",
        dk_tool_hint="codex",
        dk_tags=["infra", "cloud", "scaling"],
    )

    add_bead(
        title="Add Terraform modules for full stack deployment",
        description="Create Terraform for deploying kernel, fab, UI to AWS/GCP with proper networking.",
        dk_parent=epic_infra.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="L",
        dk_tool_hint="claude",
        dk_tags=["infra", "terraform"],
    )

    add_bead(
        title="Integrate HashiCorp Vault for secrets",
        description="Add Vault integration for API keys and secrets across environments.",
        dk_parent=epic_infra.id,
        dk_priority="P1",
        dk_risk="high",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["infra", "security"],
    )

    # =========================================================================
    # DOMAIN 10: DOCUMENTATION - Actual gaps (85% → 98%)
    # =========================================================================
    epic_docs = add_bead(
        title="[EPIC] Documentation - Remaining Work",
        description="Complete documentation gaps identified in audit.",
        dk_priority="P2",
        dk_risk="low",
        dk_size="M",
        dk_tags=["epic", "docs"],
    )

    add_bead(
        title="Write cloud deployment guide",
        description="Comprehensive guide for AWS/GCP/Azure deployment with cost optimization.",
        dk_parent=epic_docs.id,
        dk_priority="P2",
        dk_risk="low",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["docs", "cloud"],
        status="ready",
    )

    add_bead(
        title="Document Blender shader pipeline",
        description="Add docs for material system, shader nodes, rendering constraints for fab.",
        dk_parent=epic_docs.id,
        dk_priority="P2",
        dk_risk="low",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["docs", "fab", "graphics"],
    )

    add_bead(
        title="Document universe music theory system",
        description="The 1,464-line music_theory.py is complex and undocumented. Add comprehensive docs.",
        dk_parent=epic_docs.id,
        dk_priority="P2",
        dk_risk="low",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["docs", "audio"],
    )

    add_bead(
        title="Generate API reference with examples",
        description="Auto-generate API docs with usage examples for all public interfaces.",
        dk_parent=epic_docs.id,
        dk_priority="P2",
        dk_risk="low",
        dk_size="L",
        dk_tool_hint="claude",
        dk_tags=["docs", "api"],
    )

    # =========================================================================
    # DOMAIN 11: SECURITY - Actual gaps
    # =========================================================================
    epic_security = add_bead(
        title="[EPIC] Security Hardening",
        description="Security improvements based on audit.",
        dk_priority="P1",
        dk_risk="critical",
        dk_size="L",
        dk_tags=["epic", "security"],
    )

    add_bead(
        title="Add Pydantic validation for all API inputs",
        description="Currently using dataclasses. Convert to Pydantic BaseModel with strict validation for all external inputs.",
        dk_parent=epic_security.id,
        dk_priority="P1",
        dk_risk="high",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["security", "validation"],
        status="ready",
    )

    add_bead(
        title="Implement seccomp/landlock workcell sandboxing",
        description="Add kernel-level sandboxing for workcells beyond git isolation.",
        dk_parent=epic_security.id,
        dk_priority="P1",
        dk_risk="critical",
        dk_size="L",
        dk_tool_hint="codex",
        dk_tags=["security", "sandboxing"],
    )

    add_bead(
        title="Add audit logging with tamper detection",
        description="Detailed audit logging for security events with cryptographic tamper detection.",
        dk_parent=epic_security.id,
        dk_priority="P1",
        dk_risk="medium",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["security", "audit"],
        status="ready",
    )

    # =========================================================================
    # DOMAIN 12: TESTING - Actual gaps
    # Already done: fab integration tests (15 tests + 36 files)
    # =========================================================================
    epic_testing = add_bead(
        title="[EPIC] Testing - Remaining Work",
        description="Expand test coverage. Fab integration tests already exist.",
        dk_priority="P1",
        dk_risk="low",
        dk_size="M",
        dk_tags=["epic", "testing"],
    )

    add_bead(
        title="Add E2E tests for full kernel workflow",
        description="End-to-end tests: bead creation → dispatch → workcell → gates → merge.",
        dk_parent=epic_testing.id,
        dk_priority="P1",
        dk_risk="low",
        dk_size="L",
        dk_tool_hint="claude",
        dk_tags=["testing", "kernel", "e2e"],
        status="ready",
    )

    add_bead(
        title="Add visual regression tests for UI",
        description="Screenshot-based visual regression testing for Mission Control components.",
        dk_parent=epic_testing.id,
        dk_priority="P2",
        dk_risk="low",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["testing", "ui", "visual"],
    )

    add_bead(
        title="Create performance benchmark suite",
        description="Automated benchmarks for kernel, fab, and critical hot paths.",
        dk_parent=epic_testing.id,
        dk_priority="P2",
        dk_risk="low",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["testing", "performance"],
    )

    # =========================================================================
    # DOMAIN 13: RESEARCH/EXPERIMENTAL - Cutting-Edge Innovations
    # Based on research into autonomous agents, procedural generation,
    # formal verification, and AI software development (2026-01)
    # =========================================================================
    epic_research = add_bead(
        title="[EPIC] Research & Experimental",
        description="Cutting-edge research initiatives based on latest advances in autonomous agents, procedural generation, formal verification, and AI software development.",
        dk_priority="P3",
        dk_risk="high",
        dk_size="XL",
        dk_tags=["epic", "research"],
    )

    # --- Formal Verification & Testing ---
    add_bead(
        title="Integrate Z3/SMT solver for game rule verification",
        description="Use Z3 theorem prover to formally verify game balance invariants (resource bounds, reachability, fairness). Encode Backbay rules as SMT constraints, prove no degenerate strategies exist.",
        dk_parent=epic_research.id,
        dk_priority="P2",
        dk_risk="high",
        dk_size="XL",
        dk_tool_hint="codex",
        dk_tags=["research", "verification", "z3", "games"],
    )

    add_bead(
        title="Add Prusti formal verification for Rust kernel",
        description="Integrate Prusti (Rust formal verifier built on Viper) for critical kernel paths. Prove memory safety, deadlock freedom, and invariant preservation in scheduler/dispatcher.",
        dk_parent=epic_research.id,
        dk_priority="P3",
        dk_risk="high",
        dk_size="L",
        dk_tool_hint="codex",
        dk_tags=["research", "verification", "rust", "prusti"],
    )

    add_bead(
        title="Implement property-based testing with proptest",
        description="Add proptest/hypothesis-style property testing for kernel invariants. Generate random beads, workcell states, gate sequences and verify properties hold across thousands of cases.",
        dk_parent=epic_research.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["research", "testing", "property-based"],
        status="ready",
    )

    add_bead(
        title="Build mutation-guided compliance testing (ACH-style)",
        description="Inspired by Meta ACH: mutate code, verify gates catch regressions. Use mutation score to find blind spots in quality gates. Auto-generate test cases for uncaught mutations.",
        dk_parent=epic_research.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="L",
        dk_tool_hint="codex",
        dk_tags=["research", "testing", "mutation"],
    )

    # --- Advanced Memory & Agent Architecture ---
    add_bead(
        title="Implement Letta-style structured memory blocks",
        description="Based on Letta architecture: replace flat memory with structured blocks (core_memory, archival_memory, working_memory). Add sleep-time consolidation that compresses observations into dense blocks during idle periods.",
        dk_parent=epic_research.id,
        dk_priority="P2",
        dk_risk="high",
        dk_size="L",
        dk_tool_hint="codex",
        dk_tags=["research", "memory", "letta", "architecture"],
    )

    add_bead(
        title="Add co-evolving adversarial failure agent",
        description="Train a 'failure agent' that learns to create hard negative examples - near-valid but subtly broken code, edge cases, adversarial inputs. Use failures to harden quality gates and improve main agents.",
        dk_parent=epic_research.id,
        dk_priority="P3",
        dk_risk="high",
        dk_size="XL",
        dk_tool_hint="codex",
        dk_tags=["research", "adversarial", "co-evolution"],
    )

    add_bead(
        title="Implement Agent Sandbox (K8s-style isolation)",
        description="Based on Zed Agent Sandbox: spawn workcells in ephemeral containers with fine-grained capabilities (network, filesystem, GPU). Add resource quotas and audit trails per agent execution.",
        dk_parent=epic_research.id,
        dk_priority="P2",
        dk_risk="high",
        dk_size="XL",
        dk_tool_hint="codex",
        dk_tags=["research", "isolation", "kubernetes", "security"],
    )

    add_bead(
        title="Build multi-agent swarm with emergent specialization",
        description="Prototype agent swarms where specializations emerge from fitness pressure rather than explicit roles. Agents compete/cooperate on tasks, successful strategies propagate.",
        dk_parent=epic_research.id,
        dk_priority="P3",
        dk_risk="high",
        dk_size="XL",
        dk_tool_hint="codex",
        dk_tags=["research", "swarms", "emergence"],
    )

    # --- Procedural Generation Innovations ---
    add_bead(
        title="Integrate Gaussian Splatting for 3D asset capture",
        description="Add 3D Gaussian Splatting pipeline for real-world object capture. Train splats from phone video, bake to mesh+texture for game-ready assets. Complement generated assets with captured ones.",
        dk_parent=epic_research.id,
        dk_priority="P2",
        dk_risk="high",
        dk_size="XL",
        dk_tool_hint="codex",
        dk_tags=["research", "3d", "gaussian-splatting", "capture"],
    )

    add_bead(
        title="Implement Ubisoft CHORD for PBR material estimation",
        description="Based on Ubisoft research: estimate PBR material parameters (albedo, roughness, metallic, normal) from single photo using neural network. Auto-generate game-ready materials from reference images.",
        dk_parent=epic_research.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="L",
        dk_tool_hint="codex",
        dk_tags=["research", "materials", "pbr", "neural"],
    )

    add_bead(
        title="Add CPPN2WFC for coherent procedural terrain",
        description="Combine CPPNs (Compositional Pattern-Producing Networks) with Wave Function Collapse. CPPN provides global coherence (biome placement, rivers), WFC fills local detail. Better than pure noise or pure WFC.",
        dk_parent=epic_research.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="L",
        dk_tool_hint="codex",
        dk_tags=["research", "terrain", "procedural", "wfc"],
    )

    add_bead(
        title="Implement MaskedMimic physics-based NPC animation",
        description="Based on NVIDIA MaskedMimic: generate physics-based character animations from sparse inputs (keyframes, text prompts). Create natural NPC movement without hand-animating.",
        dk_parent=epic_research.id,
        dk_priority="P3",
        dk_risk="high",
        dk_size="XL",
        dk_tool_hint="codex",
        dk_tags=["research", "animation", "physics", "npc"],
    )

    # --- AI Development Workflow ---
    add_bead(
        title="Add spec-driven task decomposition (GitHub Spec Kit style)",
        description="Before implementation, require structured spec documents that agents can validate against. Auto-decompose specs into atomic tasks with acceptance criteria. Verify implementation matches spec.",
        dk_parent=epic_research.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["research", "workflow", "specifications"],
        status="ready",
    )

    add_bead(
        title="Implement LogicStar autonomous debugging",
        description="Based on LogicStar AI: when gates fail, spawn debugging agent that systematically isolates root cause using bisection, trace analysis, and hypothesis testing. Return structured diagnosis.",
        dk_parent=epic_research.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="L",
        dk_tool_hint="claude",
        dk_tags=["research", "debugging", "autonomous"],
    )

    add_bead(
        title="Implement GEPA prompt evolution with Pareto frontier",
        description="Genetic evolution of prompts across quality/cost/latency dimensions. Maintain Pareto frontier of non-dominated prompt variants. Auto-select optimal prompt per task characteristics.",
        dk_parent=epic_research.id,
        dk_priority="P3",
        dk_risk="medium",
        dk_size="L",
        dk_tool_hint="codex",
        dk_tags=["research", "evolution", "prompts"],
    )

    add_bead(
        title="Train world model for playtest planning (MPC)",
        description="Neural network that predicts game state transitions. Use for Model Predictive Control in autonomous playtest: plan sequences of actions to explore state space efficiently.",
        dk_parent=epic_research.id,
        dk_priority="P3",
        dk_risk="high",
        dk_size="XL",
        dk_tool_hint="codex",
        dk_tags=["research", "ml", "planning", "playtest"],
    )

    # --- Experimental Infrastructure ---
    add_bead(
        title="Build deterministic replay system for agent debugging",
        description="Record all agent inputs (prompts, tool results, timestamps) to enable exact replay. Debug agent behavior by re-running with modified context. Essential for understanding agent failures.",
        dk_parent=epic_research.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["research", "debugging", "replay"],
        status="ready",
    )

    add_bead(
        title="Add OpenTelemetry distributed tracing for agent chains",
        description="Instrument kernel, workcells, and quality gates with OpenTelemetry. Trace requests through multi-agent workflows. Visualize bottlenecks and failure propagation.",
        dk_parent=epic_research.id,
        dk_priority="P2",
        dk_risk="low",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["research", "observability", "tracing"],
        status="ready",
    )

    # =========================================================================
    # DOMAIN 14: SENTINELS - Periodic Background Agents
    # Branded sleeptime agents that maintain system health and coherence
    # =========================================================================
    epic_sentinels = add_bead(
        title="[EPIC] Sentinels - Periodic Background Agents",
        description="Sentinels are branded sleeptime agents that run periodically to maintain system health, sync state, and keep documentation/beads coherent as work progresses.",
        dk_priority="P1",
        dk_risk="medium",
        dk_size="L",
        dk_tags=["epic", "sentinels", "sleeptime"],
    )

    add_bead(
        title="Implement Sentinel base protocol and scheduler",
        description="Create BaseSentinel protocol with: cron-style scheduling, dry-run mode, audit trail, circuit breaker for runaway sentinels. Add SentinelScheduler that manages periodic execution.",
        dk_parent=epic_sentinels.id,
        dk_priority="P1",
        dk_risk="medium",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["sentinels", "architecture"],
        status="ready",
    )

    add_bead(
        title="Implement BeadGardener sentinel",
        description="Watches completed work and maintains bead hygiene: update descriptions with implementation learnings, mark deps resolved, detect orphaned/stale beads, promote successful patterns to new beads.",
        dk_parent=epic_sentinels.id,
        dk_priority="P1",
        dk_risk="medium",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["sentinels", "beads"],
    )

    add_bead(
        title="Implement DocSync sentinel",
        description="Keeps documentation in sync with code: update CLAUDE.md when patterns change, sync API docs with interfaces, keep README examples working, detect doc/code drift and create repair beads.",
        dk_parent=epic_sentinels.id,
        dk_priority="P1",
        dk_risk="low",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["sentinels", "docs"],
    )

    add_bead(
        title="Implement CoverageSentinel",
        description="Monitors test coverage gaps: scan for untested code paths, create beads for coverage improvements, track coverage trends over time, alert on coverage regressions.",
        dk_parent=epic_sentinels.id,
        dk_priority="P2",
        dk_risk="low",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["sentinels", "testing"],
    )

    add_bead(
        title="Implement SecuritySentinel",
        description="Periodic security scanning: check for vulnerable dependencies, scan for secrets in code, detect insecure patterns, create P0 beads for critical vulnerabilities.",
        dk_parent=epic_sentinels.id,
        dk_priority="P1",
        dk_risk="medium",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["sentinels", "security"],
    )

    add_bead(
        title="Implement MemoryGardener sentinel",
        description="Maintains collective memory health: prune contradicted/stale memories, consolidate related observations, promote validated learnings, detect memory/code inconsistencies.",
        dk_parent=epic_sentinels.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["sentinels", "memory"],
    )

    add_bead(
        title="Implement DependencyAuditor sentinel",
        description="Audits bead dependency graph: detect circular dependencies, find orphaned beads, identify blocking chains, suggest dependency optimizations, validate blocking relationships.",
        dk_parent=epic_sentinels.id,
        dk_priority="P2",
        dk_risk="low",
        dk_size="S",
        dk_tool_hint="claude",
        dk_tags=["sentinels", "beads", "graph"],
    )

    add_bead(
        title="Implement SchemaSentinel",
        description="Validates artifacts against schemas: check rollouts, proofs, manifests conform to cyntra schemas. Create repair beads for schema violations. Track schema evolution.",
        dk_parent=epic_sentinels.id,
        dk_priority="P2",
        dk_risk="low",
        dk_size="S",
        dk_tool_hint="claude",
        dk_tags=["sentinels", "schemas"],
    )

    add_bead(
        title="Implement PerformanceSentinel",
        description="Tracks performance health: run periodic benchmarks, detect regressions, monitor kernel latency/throughput, alert on degradation, create optimization beads.",
        dk_parent=epic_sentinels.id,
        dk_priority="P3",
        dk_risk="low",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["sentinels", "performance"],
    )

    add_bead(
        title="Implement IncidentSentinel",
        description="Monitors for anomalies and failures: watch kernel health metrics, detect repeated gate failures, create incident beads with diagnostics, maintain runbook accuracy.",
        dk_parent=epic_sentinels.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="M",
        dk_tool_hint="claude",
        dk_tags=["sentinels", "observability"],
    )

    add_bead(
        title="Add Sentinel dashboard to Mission Control",
        description="UI for sentinel management: view scheduled sentinels, see recent runs and changes, toggle dry-run mode, view audit trails, configure schedules.",
        dk_parent=epic_sentinels.id,
        dk_priority="P2",
        dk_risk="low",
        dk_size="L",
        dk_tool_hint="claude",
        dk_tags=["sentinels", "ui"],
    )

    # =========================================================================
    # DOMAIN 15: AUDIO/MUSIC
    # =========================================================================
    epic_audio = add_bead(
        title="[EPIC] Audio & Music System",
        description="Complete procedural audio generation.",
        dk_priority="P2",
        dk_risk="medium",
        dk_size="L",
        dk_tags=["epic", "audio"],
    )

    add_bead(
        title="Add 3D spatial audio engine",
        description="Spatial audio with occlusion, reverb zones, distance attenuation for 3D worlds.",
        dk_parent=epic_audio.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="L",
        dk_tool_hint="codex",
        dk_tags=["audio", "spatial"],
    )

    add_bead(
        title="Implement dynamic music stem orchestration",
        description="Orchestrate stems based on game state and mood for adaptive soundtracks.",
        dk_parent=epic_audio.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="L",
        dk_tool_hint="codex",
        dk_tags=["audio", "music"],
    )

    add_bead(
        title="Add NPC voice generation",
        description="TTS voice generation for NPC dialogue with emotion and style control.",
        dk_parent=epic_audio.id,
        dk_priority="P2",
        dk_risk="medium",
        dk_size="L",
        dk_tool_hint="codex",
        dk_tags=["audio", "voice"],
    )

    return beads


def main():
    """Generate and write audited beads to file."""
    import argparse

    parser = argparse.ArgumentParser(description="Generate Cyntra beads (audited)")
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("../.beads/issues.jsonl"),
        help="Output path for beads JSONL",
    )
    parser.add_argument("--dry-run", action="store_true", help="Print without writing")

    args = parser.parse_args()

    beads = generate_beads()

    print(f"Generated {len(beads)} beads (AUDITED - actual remaining work):")
    print()

    epics = [b for b in beads if "epic" in b.dk_tags]
    tasks = [b for b in beads if "epic" not in b.dk_tags]
    ready = [b for b in tasks if b.status == "ready"]

    print(f"  Epics: {len(epics)}")
    print(f"  Tasks: {len(tasks)}")
    print(f"  Ready to schedule: {len(ready)}")
    print()

    if args.dry_run:
        print("Dry run - not writing")
        print("\nReady tasks:")
        for b in ready:
            print(f"  [{b.id}] {b.title[:60]}")
    else:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        with open(args.output, "w") as f:
            for bead in beads:
                f.write(bead.to_jsonl() + "\n")
        print(f"Wrote to {args.output}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
