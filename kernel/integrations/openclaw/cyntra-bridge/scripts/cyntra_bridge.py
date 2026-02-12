#!/usr/bin/env python3
"""
Local Cyntra bridge runner for OpenClaw plugin tools.

This runner is intentionally narrow and operator-focused:
- status
- ready
- schedule
- events
- dispatch_safe
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def _default_kernel_root() -> Path:
    # .../platform/kernel/integrations/openclaw/cyntra-bridge/scripts/cyntra_bridge.py
    # parents[4] -> .../platform/kernel
    return Path(__file__).resolve().parents[4]


def _default_config_path(kernel_root: Path) -> Path:
    return (kernel_root.parent / ".cyntra" / "config.yaml").resolve()


def _print_json(payload: dict[str, Any], exit_code: int = 0) -> None:
    sys.stdout.write(json.dumps(payload, indent=2))
    sys.stdout.write("\n")
    raise SystemExit(exit_code)


def _load_payload(payload_json: str | None) -> dict[str, Any]:
    if not payload_json:
        return {}
    try:
        parsed = json.loads(payload_json)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass
    return {}


def _bootstrap(kernel_root: Path, config_path: Path):
    src_path = (kernel_root / "src").resolve()
    if str(src_path) not in sys.path:
        sys.path.insert(0, str(src_path))

    from cyntra.core.scheduler import Scheduler, SchedulingSignals
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.core.state.manager import StateManager
    from cyntra.infra.observability.events import EventReader

    config = KernelConfig.load(config_path)
    state = StateManager(config)
    scheduler = Scheduler(config)
    events = EventReader(config.logs_dir)
    return config, state, scheduler, events, SchedulingSignals


def _status(state, scheduler, events, config, SchedulingSignals) -> dict[str, Any]:
    graph = state.load_graph()
    plan = scheduler.schedule(graph, SchedulingSignals.empty())
    stats = events.get_stats()
    return {
        "ok": True,
        "timestamp": datetime.now(tz=timezone.utc).isoformat(),
        "config_path": str(config.config_path),
        "kernel_dir": str(config.kernel_dir),
        "issues_total": len(graph.issues),
        "issues_open": len([issue for issue in graph.issues if issue.status == "open"]),
        "issues_done": len([issue for issue in graph.issues if issue.status == "done"]),
        "ready_count": len(plan.ready_issue_ids),
        "scheduled_count": len(plan.scheduled),
        "stats": stats,
    }


def _ready(state, scheduler, SchedulingSignals) -> dict[str, Any]:
    graph = state.load_graph()
    plan = scheduler.schedule(graph, SchedulingSignals.empty())
    issue_by_id = {issue.id: issue for issue in graph.issues}
    items = [
        issue_by_id[issue_id].to_dict()
        for issue_id in plan.ready_issue_ids
        if issue_id in issue_by_id
    ]
    return {
        "ok": True,
        "count": len(items),
        "items": items,
    }


def _schedule(state, scheduler, SchedulingSignals) -> dict[str, Any]:
    graph = state.load_graph()
    plan = scheduler.schedule(graph, SchedulingSignals.empty())
    issue_by_id = {issue.id: issue for issue in graph.issues}
    scheduled = []
    for issue_plan in plan.scheduled:
        issue = issue_by_id.get(issue_plan.issue_id)
        scheduled.append(
            {
                "id": issue_plan.issue_id,
                "title": issue.title if issue else "",
                "priority": issue.dk_priority if issue else "P2",
                "risk": issue.dk_risk if issue else "medium",
                "speculate": issue_plan.run_mode == "speculate",
                "parallelism": issue_plan.parallelism,
            }
        )
    return {
        "ok": True,
        "ready_count": len(plan.ready_issue_ids),
        "scheduled_count": len(plan.scheduled),
        "critical_path": list(plan.critical_path_ids),
        "scheduled": scheduled,
    }


def _events(events, payload: dict[str, Any]) -> dict[str, Any]:
    raw_limit = payload.get("limit", 25)
    try:
        limit = int(raw_limit)
    except (TypeError, ValueError):
        limit = 25
    limit = max(1, min(limit, 200))

    items = events.read_recent(limit)
    return {
        "ok": True,
        "limit": limit,
        "count": len(items),
        "events": items,
    }


def _dispatch_safe(state, scheduler, SchedulingSignals, payload: dict[str, Any]) -> dict[str, Any]:
    issue_id = str(payload.get("issue_id", "")).strip()
    target_status = str(payload.get("status", "in_progress")).strip() or "in_progress"
    force = bool(payload.get("force", False))
    reason = payload.get("reason")

    if not issue_id:
        return {
            "ok": False,
            "dispatched": False,
            "error": "issue_id is required",
        }

    graph = state.load_graph()
    issue = graph.get_issue(issue_id)
    if issue is None:
        return {
            "ok": False,
            "dispatched": False,
            "error": f"issue not found: {issue_id}",
        }

    plan = scheduler.schedule(graph, SchedulingSignals.empty())
    ready_set = set(plan.ready_issue_ids)
    is_ready = issue_id in ready_set

    if not is_ready and not force:
        return {
            "ok": False,
            "dispatched": False,
            "denied": True,
            "reason": "issue not in ready set",
            "issue_id": issue_id,
            "status": issue.status,
            "ready_ids": list(plan.ready_issue_ids),
            "hint": "run cyntra_ready and resolve dependencies, or retry with force=true after operator review",
        }

    updated = state.update_issue_status(issue_id, target_status)
    if not updated:
        return {
            "ok": False,
            "dispatched": False,
            "error": "update_issue_status returned false",
            "issue_id": issue_id,
            "requested_status": target_status,
        }

    return {
        "ok": True,
        "dispatched": True,
        "issue_id": issue_id,
        "status": target_status,
        "was_ready": is_ready,
        "forced": force and not is_ready,
        "reason": reason,
        "next_steps": [
            "Monitor run progress via cyntra_events",
            "Re-check scheduling pressure with cyntra_schedule",
        ],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Cyntra bridge runner for OpenClaw")
    parser.add_argument("--action", required=True, choices=["status", "ready", "schedule", "events", "dispatch_safe"])
    parser.add_argument("--payload-json", default=None)
    parser.add_argument("--kernel-root", default=str(_default_kernel_root()))
    parser.add_argument("--config-path", default=None)
    args = parser.parse_args()

    payload = _load_payload(args.payload_json)
    kernel_root = Path(args.kernel_root).expanduser().resolve()
    config_path = (
        Path(args.config_path).expanduser().resolve()
        if args.config_path
        else _default_config_path(kernel_root)
    )

    try:
        config, state, scheduler, events, SchedulingSignals = _bootstrap(
            kernel_root=kernel_root,
            config_path=config_path,
        )

        if args.action == "status":
            _print_json(_status(state, scheduler, events, config, SchedulingSignals))
        if args.action == "ready":
            _print_json(_ready(state, scheduler, SchedulingSignals))
        if args.action == "schedule":
            _print_json(_schedule(state, scheduler, SchedulingSignals))
        if args.action == "events":
            _print_json(_events(events, payload))
        if args.action == "dispatch_safe":
            _print_json(_dispatch_safe(state, scheduler, SchedulingSignals, payload))

        _print_json({"ok": False, "error": f"unknown action: {args.action}"}, exit_code=2)
    except Exception as exc:  # pragma: no cover - operational boundary
        _print_json(
            {
                "ok": False,
                "error": str(exc),
                "action": args.action,
                "kernel_root": str(kernel_root),
                "config_path": str(config_path),
            },
            exit_code=1,
        )


if __name__ == "__main__":
    main()
