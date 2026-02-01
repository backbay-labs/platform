from __future__ import annotations

import json
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any


class MonetLogConversionError(RuntimeError):
    """Raised when Monet log conversion fails."""


@dataclass(frozen=True)
class MonetConversionResult:
    log_path: Path
    episode_id: str
    episode_dir: Path
    events_written: int
    frames_processed: int
    total_playtime_seconds: float


def _load_entries(log_path: Path) -> list[dict[str, Any]]:
    entries: list[dict[str, Any]] = []
    for line in log_path.read_text().splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            data = json.loads(line)
        except Exception:
            continue
        if isinstance(data, dict):
            entries.append(data)
    return entries


def _extract_plan(entry: dict[str, Any]) -> dict[str, Any] | None:
    plan = entry.get("plan")
    if isinstance(plan, dict):
        return plan
    return None


def _extract_gated_action(entry: dict[str, Any]) -> dict[str, Any] | None:
    for key in ("gated_action", "gated"):
        gated = entry.get(key)
        if isinstance(gated, dict):
            return gated
    return None


def _plan_signature(plan: dict[str, Any]) -> str:
    intent = str(plan.get("intent") or "").strip()
    constraints = plan.get("constraints")
    if constraints is None and isinstance(plan.get("active_constraints"), list):
        constraints = plan.get("active_constraints")
    constraint_bits: list[str] = []
    if isinstance(constraints, list):
        for c in constraints:
            if isinstance(c, dict):
                c_type = str(c.get("type") or "").strip()
                action = str(c.get("action") or "").strip()
                if c_type or action:
                    constraint_bits.append(f"{c_type}:{action}".strip(":"))
            elif isinstance(c, str):
                constraint_bits.append(c.strip())
    return "|".join([intent, ",".join(constraint_bits)])


def _format_action_summary(gated: dict[str, Any]) -> tuple[str, dict[str, Any], int]:
    axes = gated.get("axes") if isinstance(gated.get("axes"), dict) else {}
    buttons = gated.get("buttons") if isinstance(gated.get("buttons"), dict) else {}
    triggers = gated.get("triggers") if isinstance(gated.get("triggers"), dict) else {}

    pressed = [k for k, v in buttons.items() if bool(v)]
    axis_bits = []
    for label, key_x, key_y in (("L", "left_x", "left_y"), ("R", "right_x", "right_y")):
        try:
            x = int(axes.get(key_x, 0))
            y = int(axes.get(key_y, 0))
        except Exception:
            x, y = 0, 0
        if abs(x) > 2000 or abs(y) > 2000:
            axis_bits.append(f"{label}({x},{y})")

    try:
        left_trigger = int(triggers.get("left", 0))
    except Exception:
        left_trigger = 0
    try:
        right_trigger = int(triggers.get("right", 0))
    except Exception:
        right_trigger = 0

    parts: list[str] = []
    if pressed:
        parts.append("buttons=" + ",".join(pressed))
    if axis_bits:
        parts.append("axes=" + " ".join(axis_bits))
    if left_trigger or right_trigger:
        parts.append(f"triggers=L{left_trigger},R{right_trigger}")

    description = "Action: " + ("; ".join(parts) if parts else "idle")
    interaction = 1 if pressed or left_trigger or right_trigger else 0
    return description, {"buttons": pressed, "axes": axes, "triggers": triggers}, interaction


def _build_event(
    *,
    event_type: str,
    description: str,
    timestamp_ms: int,
    t: float,
    timestep: int,
    extra: dict[str, Any] | None = None,
    metadata: dict[str, Any] | None = None,
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "event": event_type,
        "event_type": event_type,
        "description": description,
        "timestamp_ms": timestamp_ms,
        "t": t,
        "timestep": timestep,
    }
    if extra:
        payload.update(extra)
    if metadata:
        payload["metadata"] = metadata
    return payload


def convert_monet_log_file(
    log_path: Path,
    output_root: Path,
    *,
    episode_id: str | None = None,
    goal: str | None = None,
    seed: int | None = None,
    policy_provider: str = "monet-nitrogen",
    policy_kind: str = "unknown",
    world_id: str | None = None,
    run_id: str | None = None,
) -> MonetConversionResult:
    entries = _load_entries(log_path)
    if not entries:
        raise MonetLogConversionError(f"No usable log entries found in {log_path}")

    episode_id = episode_id or str(uuid.uuid4())
    output_dir = output_root / episode_id
    output_dir.mkdir(parents=True, exist_ok=True)

    timestamps = [
        e.get("timestamp_ms")
        for e in entries
        if isinstance(e.get("timestamp_ms"), (int, float))
    ]
    if timestamps:
        start_ts = int(min(timestamps))
        end_ts = int(max(timestamps))
    else:
        start_ts = 0
        end_ts = len(entries) * 1000

    events: list[dict[str, Any]] = []
    last_plan_sig = ""
    interactions = 0

    for idx, entry in enumerate(entries):
        ts_raw = entry.get("timestamp_ms")
        timestamp_ms = int(ts_raw) if isinstance(ts_raw, (int, float)) else start_ts + idx * 1000
        t = (timestamp_ms - start_ts) / 1000.0 if start_ts else float(idx)
        frame_id = entry.get("frame_id")
        frame_extra = {"frame_id": frame_id} if frame_id is not None else {}

        plan = _extract_plan(entry)
        if plan:
            sig = _plan_signature(plan)
            if sig and sig != last_plan_sig:
                intent = str(plan.get("intent") or "").strip()
                confidence = plan.get("confidence")
                constraints = plan.get("constraints") if isinstance(plan.get("constraints"), list) else None
                if constraints is None and isinstance(plan.get("active_constraints"), list):
                    constraints = plan.get("active_constraints")
                if constraints is None:
                    constraints = []
                desc = intent or "Plan updated"
                extra = {
                    "plan_intent": intent,
                    "plan_confidence": confidence,
                }
                extra.update(frame_extra)
                events.append(
                    _build_event(
                        event_type="plan_update",
                        description=f"Plan: {desc}",
                        timestamp_ms=timestamp_ms,
                        t=t,
                        timestep=idx,
                        extra=extra,
                        metadata={"constraints": constraints},
                    )
                )
                last_plan_sig = sig

        gated = _extract_gated_action(entry)
        if gated:
            desc, action_meta, interaction = _format_action_summary(gated)
            interactions += interaction
            constraint_source = gated.get("constraint_source")
            extra = {
                "plan_intent": plan.get("intent") if isinstance(plan, dict) else None,
                "constraint_source": constraint_source,
            }
            extra.update(frame_extra)
            events.append(
                _build_event(
                    event_type="action_execute",
                    description=desc,
                    timestamp_ms=timestamp_ms,
                    t=t,
                    timestep=idx,
                    extra=extra,
                    metadata={
                        "action": action_meta,
                        "suppressed": gated.get("suppressed"),
                    },
                )
            )

            suppressed = gated.get("suppressed")
            if isinstance(suppressed, dict):
                suppressed_keys = [k for k, v in suppressed.items() if bool(v)]
                if suppressed_keys:
                    events.append(
                        _build_event(
                            event_type="action_suppressed",
                            description="Suppressed actions: " + ", ".join(suppressed_keys),
                            timestamp_ms=timestamp_ms,
                            t=t,
                            timestep=idx,
                            extra={"constraint_source": constraint_source, **frame_extra},
                            metadata={"suppressed": suppressed_keys},
                        )
                    )

            if constraint_source:
                events.append(
                    _build_event(
                        event_type="constraint_applied",
                        description=f"Constraint source: {constraint_source}",
                        timestamp_ms=timestamp_ms,
                        t=t,
                        timestep=idx,
                        extra=frame_extra,
                        metadata={"constraint_source": constraint_source},
                    )
                )

    events_path = output_dir / "events.jsonl"
    with events_path.open("w", encoding="utf-8") as f:
        for evt in events:
            f.write(json.dumps(evt) + "\n")

    frames_processed = len(entries)
    total_playtime_seconds = max((end_ts - start_ts) / 1000.0, 0.0)
    if not timestamps:
        total_playtime_seconds = float(frames_processed)

    playtest_results = {
        "success": True,
        "episode_id": episode_id,
        "frames_processed": frames_processed,
        "total_playtime_seconds": total_playtime_seconds,
        "stuck_frames": 0,
        "stuck_ratio": 0.0,
        "coverage_estimate": 0.0,
        "interaction_attempts": interactions,
        "jump_attempts": 0,
        "movement_distance": 0.0,
        "positions_visited": 0,
        "frames_sent_to_vla": frames_processed,
        "actions_from_vla": frames_processed,
        "vla_connected": frames_processed > 0,
        "vla_response_rate": 1.0 if frames_processed > 0 else 0.0,
        "event_count": len(events),
        "episode_dir": str(output_dir),
        "events_path": str(events_path),
        "metrics": {
            "policy_provider": policy_provider,
        },
    }
    (output_dir / "playtest_results.json").write_text(
        json.dumps(playtest_results, indent=2), encoding="utf-8"
    )

    created_at = datetime.now(UTC).isoformat().replace("+00:00", "Z")
    goal_desc = goal or "Monet-NitroGen offline session"
    episode_payload = {
        "schema_version": "1.0.0",
        "episode_id": episode_id,
        "created_at": created_at,
        "seed": int(seed or 0),
        "reproducibility": {
            "policy": {
                "kind": policy_kind,
                "provider": policy_provider,
            },
            "world_id": world_id,
            "run_id": run_id,
            "log_source": str(log_path),
        },
        "goal": {
            "type": "offline_monet",
            "description": goal_desc,
            "timeout_seconds": total_playtime_seconds,
        },
        "outcome": {
            "status": "success",
        },
        "artifacts": {
            "playtest_results_path": "playtest_results.json",
            "events_path": "events.jsonl",
        },
        "metrics": {
            "frames_processed": frames_processed,
            "total_playtime_seconds": total_playtime_seconds,
            "stuck_frames": 0,
            "stuck_ratio": 0.0,
            "interaction_attempts": interactions,
            "jump_attempts": 0,
            "movement_distance": 0.0,
            "positions_visited": 0,
            "coverage_estimate": 0.0,
            "nitrogen_timeouts": 0,
        },
    }
    (output_dir / "episode.json").write_text(
        json.dumps(episode_payload, indent=2), encoding="utf-8"
    )

    return MonetConversionResult(
        log_path=log_path,
        episode_id=episode_id,
        episode_dir=output_dir,
        events_written=len(events),
        frames_processed=frames_processed,
        total_playtime_seconds=total_playtime_seconds,
    )


def convert_monet_logs(
    log_paths: list[Path],
    output_root: Path,
    *,
    goal: str | None = None,
    seed: int | None = None,
    policy_provider: str = "monet-nitrogen",
    policy_kind: str = "unknown",
    world_id: str | None = None,
    run_id: str | None = None,
    episode_id: str | None = None,
) -> list[MonetConversionResult]:
    if episode_id and len(log_paths) != 1:
        raise MonetLogConversionError("episode_id can only be used with a single log file")

    results: list[MonetConversionResult] = []
    for path in log_paths:
        results.append(
            convert_monet_log_file(
                path,
                output_root,
                episode_id=episode_id,
                goal=goal,
                seed=seed,
                policy_provider=policy_provider,
                policy_kind=policy_kind,
                world_id=world_id,
                run_id=run_id,
            )
        )
    return results
