#!/usr/bin/env python3
"""
Cyntra Roadmap CLI (Skill)

Read-only helper to navigate the Cyntra 3-phase roadmap:
- Prints plan pointers and phase checklists
- Performs lightweight repository checks for expected artifacts (best-effort)
- Prints recommended worktree/branch commands

This tool is intentionally conservative: it does not mutate the repo.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any


REPO_ROOT = Path(__file__).resolve().parents[2]


DOCS = {
    "roadmap": REPO_ROOT / "kernel" / "docs" / "architecture" / "three-phase-roadmap.md",
    "framing": REPO_ROOT
    / "kernel"
    / "docs"
    / "architecture"
    / "decision-theoretic-framing.md",
    "mdp": REPO_ROOT / "kernel" / "docs" / "architecture" / "kernel-mdp-spec.md",
    "speculation": REPO_ROOT
    / "kernel"
    / "docs"
    / "architecture"
    / "speculation-budgeting.md",
    "hsm_learning": REPO_ROOT
    / "kernel"
    / "docs"
    / "architecture"
    / "hsm-policy-learning.md",
    "stability": REPO_ROOT
    / "kernel"
    / "docs"
    / "architecture"
    / "closed-loop-stability.md",
}


SKILLS = {
    "executor": REPO_ROOT / ".claude" / "skills" / "cyntra-roadmap" / "SKILL.md",
    "phase1": REPO_ROOT / ".claude" / "skills" / "cyntra-roadmap-phase1" / "SKILL.md",
    "phase2": REPO_ROOT / ".claude" / "skills" / "cyntra-roadmap-phase2" / "SKILL.md",
    "phase3": REPO_ROOT / ".claude" / "skills" / "cyntra-roadmap-phase3" / "SKILL.md",
}


@dataclass(frozen=True)
class PhaseSpec:
    id: str
    name: str
    goals: list[str]
    expected_markers: list[str]
    docs: list[Path]


PHASES: dict[str, PhaseSpec] = {
    "1": PhaseSpec(
        id="1",
        name="Measurement + invariants + decision records",
        goals=[
            "Define objective + hard invariants",
            "Log AttemptDecisionRecord (dispatch-level)",
            "Log StepDecisionRecord (cycle/HSM-level)",
            "Offline replay + canary regression harness",
            "Feature flags: off/log/enforce",
        ],
        expected_markers=[
            "AttemptDecisionRecord",
            "StepDecisionRecord",
            "off|log|enforce",
        ],
        docs=[DOCS["roadmap"], DOCS["mdp"]],
    ),
    "2": PhaseSpec(
        id="2",
        name="Budgeted speculation + stability guardrails",
        goals=[
            "Multi-stage speculation (probe → full) with deterministic survivor selection",
            "Correlation device (swarm_role + swarm_seed) propagated into manifests",
            "Stability guardrails (hysteresis/smoothing/rate limits) + observability",
        ],
        expected_markers=[
            "probe",
            "swarm_seed",
            "swarm_role",
            "hysteresis",
        ],
        docs=[DOCS["roadmap"], DOCS["speculation"], DOCS["stability"]],
    ),
    "3": PhaseSpec(
        id="3",
        name="Constrained learning (scoring + HSM guard tuning)",
        goals=[
            "Learned scoring (P(success), E(cost), E(progress)) in log mode",
            "Safe enforcement behind flags with abstention + fallback",
            "Canary/A-B rollout + auto rollback on invariant/tail regressions",
        ],
        expected_markers=[
            "learned_scoring",
            "abstain",
            "canary",
        ],
        docs=[DOCS["roadmap"], DOCS["hsm_learning"]],
    ),
}


def _exists(path: Path) -> bool:
    try:
        return path.exists()
    except OSError:
        return False


def _rg(pattern: str, root: Path) -> bool:
    try:
        proc = subprocess.run(
            ["rg", "-n", pattern, str(root)],
            capture_output=True,
            text=True,
            check=False,
        )
        return proc.returncode == 0
    except FileNotFoundError:
        # Fallback to grep if rg not available
        try:
            proc = subprocess.run(
                ["grep", "-R", "-n", pattern, str(root)],
                capture_output=True,
                text=True,
                check=False,
            )
            return proc.returncode == 0
        except FileNotFoundError:
            return False


def _phase_payload(spec: PhaseSpec) -> dict[str, Any]:
    kernel_src = REPO_ROOT / "kernel" / "src"
    markers = {
        marker: _rg(marker, kernel_src) if kernel_src.exists() else False
        for marker in spec.expected_markers
    }
    return {
        "id": spec.id,
        "name": spec.name,
        "goals": list(spec.goals),
        "docs": [str(p.relative_to(REPO_ROOT)) for p in spec.docs],
        "markers_found_in_kernel_src": markers,
    }


def _print_worktrees() -> str:
    lines = [
        "# Recommended phase worktrees (one per phase)",
        "",
        "git worktree add -b feature/cyntra-roadmap-phase1 .worktrees/cyntra-roadmap-phase1 HEAD",
        "git worktree add -b feature/cyntra-roadmap-phase2 .worktrees/cyntra-roadmap-phase2 HEAD",
        "git worktree add -b feature/cyntra-roadmap-phase3 .worktrees/cyntra-roadmap-phase3 HEAD",
        "",
        "# After implementation, verify",
        "mise run test",
        "mise run kernel-py",
        "",
        "# Claude commands (skills)",
        "/cyntra-roadmap status",
        "/cyntra-roadmap phase1",
        "/cyntra-roadmap phase2",
        "/cyntra-roadmap phase3",
    ]
    return "\n".join(lines)


def execute(command: str, phase: str | None = None) -> dict[str, Any]:
    command = str(command).strip().lower()
    phase = str(phase).strip() if phase else None

    # Basic existence checks
    missing_docs = [k for k, p in DOCS.items() if not _exists(p)]
    missing_skills = [k for k, p in SKILLS.items() if not _exists(p)]

    selected_phases: list[str]
    if phase:
        if phase not in PHASES:
            return {
                "ok": False,
                "message": f"Unknown phase: {phase} (expected 1, 2, or 3)",
                "phases": {},
            }
        selected_phases = [phase]
    else:
        selected_phases = ["1", "2", "3"]

    phases_payload = {pid: _phase_payload(PHASES[pid]) for pid in selected_phases}

    if command == "plan":
        return {
            "ok": True,
            "message": "Roadmap pointers + docs",
            "phases": phases_payload,
            "docs": {k: str(p.relative_to(REPO_ROOT)) for k, p in DOCS.items()},
            "skills": {k: str(p.relative_to(REPO_ROOT)) for k, p in SKILLS.items()},
            "missing_docs": missing_docs,
            "missing_skills": missing_skills,
        }

    if command == "status":
        msg = "OK"
        if missing_docs or missing_skills:
            msg = "Missing artifacts (see missing_docs/missing_skills)"
        return {
            "ok": True,
            "message": msg,
            "phases": phases_payload,
            "missing_docs": missing_docs,
            "missing_skills": missing_skills,
        }

    if command == "worktrees":
        return {
            "ok": True,
            "message": "Recommended worktree/verification commands",
            "phases": phases_payload,
            "worktrees": _print_worktrees(),
        }

    return {
        "ok": False,
        "message": f"Unknown command: {command} (expected plan, status, or worktrees)",
        "phases": {},
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Cyntra roadmap helper")
    parser.add_argument("command", choices=["plan", "status", "worktrees"])
    parser.add_argument("--phase", choices=["1", "2", "3"], default=None)
    parser.add_argument("--json", action="store_true", help="Emit JSON only")
    args = parser.parse_args()

    result = execute(args.command, args.phase)

    if args.json:
        print(json.dumps(result, indent=2))
    else:
        print(json.dumps(result, indent=2))
        if args.command == "worktrees" and isinstance(result.get("worktrees"), str):
            print("\n" + result["worktrees"])

    sys.exit(0 if result.get("ok") else 1)


if __name__ == "__main__":
    main()

