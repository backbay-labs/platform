"""
Playability Gate - Automated gameplay quality testing with a selectable policy provider.

This module runs a headless Godot session that streams frames to a local policy bridge
and executes the predicted gamepad actions. NitroGen is the default policy provider,
but the bridge can be swapped via config without changing gate logic.

Features:
- Automated playtesting with NitroGen vision-to-action model (default)
- Config-selectable policy bridge for future providers
- Environment-specific threshold tuning
- Metrics collection and historical tracking
- Repair playbook recommendations

Usage:
    from cyntra.fab.playability_gate import run_playability_gate

    result = run_playability_gate(
        project_path=Path("path/to/godot/project"),
        config=gate_config,
    )
"""

from __future__ import annotations

import json
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

import structlog

from cyntra.fab.nitrogen_client import PlaytestMetrics
from cyntra.fab.policy_providers import (
    PolicyProviderError,
    PolicyProviderSpec,
    build_policy_reproducibility,
    check_policy_ready,
    resolve_policy_provider,
)

logger = structlog.get_logger(__name__)


@dataclass
class PlayabilityMetrics:
    """Extended metrics for playability evaluation."""

    # Core metrics (from NitroGen client)
    frames_processed: int = 0
    total_playtime_seconds: float = 0.0
    stuck_frames: int = 0
    interaction_attempts: int = 0
    jump_attempts: int = 0
    movement_distance: float = 0.0

    # Coverage metrics
    coverage_estimate: float = 0.0
    positions_visited: int = 0
    unique_areas_explored: int = 0

    # Failure metrics
    crash_count: int = 0
    respawn_count: int = 0
    nitrogen_timeouts: int = 0

    # Optional realism metrics (EpisodeTrace v0-compatible)
    physics: dict[str, Any] = field(default_factory=dict)
    water: dict[str, Any] = field(default_factory=dict)

    @property
    def stuck_ratio(self) -> float:
        """Ratio of stuck frames to total frames."""
        if self.frames_processed == 0:
            return 1.0
        return self.stuck_frames / self.frames_processed

    @property
    def interaction_rate(self) -> float:
        """Rate of interaction attempts per frame."""
        if self.frames_processed == 0:
            return 0.0
        return self.interaction_attempts / self.frames_processed

    @classmethod
    def from_playtest(cls, pm: PlaytestMetrics, duration: float) -> PlayabilityMetrics:
        """Create from base PlaytestMetrics."""
        return cls(
            frames_processed=pm.frames_processed,
            total_playtime_seconds=duration,
            stuck_frames=pm.stuck_frames,
            interaction_attempts=pm.interaction_attempts,
            jump_attempts=pm.jump_attempts,
            movement_distance=pm.total_movement,
            coverage_estimate=pm.coverage_estimate,
        )


@dataclass
class PlayabilityThresholds:
    """Playability thresholds from gate config."""

    stuck_ratio_max: float = 0.3
    stuck_ratio_warn: float = 0.15
    coverage_min: float = 0.4
    coverage_warn: float = 0.6
    crash_count_max: int = 0
    interaction_rate_min: float = 0.05

    @classmethod
    def from_config(cls, config: dict[str, Any]) -> PlayabilityThresholds:
        """Create thresholds from gate config."""
        thresholds = config.get("thresholds", {})
        return cls(
            stuck_ratio_max=thresholds.get("stuck_ratio_max", 0.3),
            stuck_ratio_warn=thresholds.get("stuck_ratio_warn", 0.15),
            coverage_min=thresholds.get("coverage_min", 0.4),
            coverage_warn=thresholds.get("coverage_warn", 0.6),
            crash_count_max=thresholds.get("crash_count_max", 0),
            interaction_rate_min=thresholds.get("interaction_rate_min", 0.05),
        )


@dataclass
class PlayabilityGateResult:
    """Result of a playability gate evaluation."""

    success: bool = False
    metrics: PlayabilityMetrics = field(default_factory=PlayabilityMetrics)
    failures: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    raw_output: str = ""
    action_log: list[dict] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
        physics_metrics = self.metrics.physics if isinstance(self.metrics.physics, dict) else {}
        water_metrics = self.metrics.water if isinstance(self.metrics.water, dict) else {}
        return {
            "success": self.success,
            "metrics": {
                "frames_processed": self.metrics.frames_processed,
                "total_playtime_seconds": self.metrics.total_playtime_seconds,
                "stuck_frames": self.metrics.stuck_frames,
                "stuck_ratio": self.metrics.stuck_ratio,
                "interaction_attempts": self.metrics.interaction_attempts,
                "interaction_rate": self.metrics.interaction_rate,
                "jump_attempts": self.metrics.jump_attempts,
                "movement_distance": self.metrics.movement_distance,
                "coverage_estimate": self.metrics.coverage_estimate,
                "crash_count": self.metrics.crash_count,
                "nitrogen_timeouts": self.metrics.nitrogen_timeouts,
                "physics": physics_metrics,
                "water": water_metrics,
            },
            "failures": self.failures,
            "warnings": self.warnings,
        }


class EpisodeTraceError(RuntimeError):
    """Raised when the playability gate fails to emit a valid EpisodeTrace v0 artifact."""

    def __init__(self, code: str, *, details: dict[str, Any] | None = None):
        super().__init__(code)
        self.code = code
        self.details = details or {}


def _validate_episode_trace_v0_payload(payload: Any) -> None:
    """
    Validate an EpisodeTrace v0 payload against the normative requirements in
    docs/specs/cyntra-autonomous-playtest-loop.md (Appendix A.1).
    """
    errors: list[str] = []

    if not isinstance(payload, dict):
        raise EpisodeTraceError(
            "PLAY_EPISODE_TRACE_INVALID",
            details={"errors": ["episode.json must be a JSON object"]},
        )

    required = ["schema_version", "episode_id", "created_at", "seed", "goal", "outcome", "metrics"]
    for key in required:
        if key not in payload:
            errors.append(f"missing required field: {key}")

    schema_version = payload.get("schema_version")
    if not isinstance(schema_version, str) or not schema_version.strip():
        errors.append("schema_version must be a non-empty string")

    episode_id = payload.get("episode_id")
    if not isinstance(episode_id, str) or not episode_id.strip():
        errors.append("episode_id must be a non-empty string")
    else:
        try:
            uuid.UUID(episode_id)
        except Exception:
            errors.append("episode_id must be a valid UUID string")

    created_at = payload.get("created_at")
    if not isinstance(created_at, str) or not created_at.strip():
        errors.append("created_at must be a non-empty string")
    else:
        try:
            datetime.fromisoformat(created_at.replace("Z", "+00:00"))
        except Exception:
            errors.append("created_at must be an ISO 8601 date-time string")

    seed = payload.get("seed")
    if isinstance(seed, bool) or not isinstance(seed, int):
        errors.append("seed must be an integer")

    goal = payload.get("goal")
    if not isinstance(goal, dict):
        errors.append("goal must be an object")
    else:
        for key in ("type", "description", "timeout_seconds"):
            if key not in goal:
                errors.append(f"goal missing required field: {key}")
        if isinstance(goal.get("timeout_seconds"), bool) or not isinstance(
            goal.get("timeout_seconds"), (int, float)
        ):
            errors.append("goal.timeout_seconds must be a number")

    outcome = payload.get("outcome")
    if not isinstance(outcome, dict):
        errors.append("outcome must be an object")
    else:
        status = outcome.get("status")
        if not isinstance(status, str) or not status.strip():
            errors.append("outcome.status must be a non-empty string")
        elif status not in {"success", "failure", "timeout", "crash"}:
            errors.append("outcome.status must be one of: success, failure, timeout, crash")

    metrics = payload.get("metrics")
    if not isinstance(metrics, dict):
        errors.append("metrics must be an object")
    else:
        for key in ("frames_processed", "total_playtime_seconds", "stuck_ratio", "coverage_estimate"):
            if key not in metrics or metrics.get(key) is None:
                errors.append(f"metrics missing required field: {key}")

        frames_processed = metrics.get("frames_processed")
        if frames_processed is None:
            pass
        elif isinstance(frames_processed, bool) or not isinstance(frames_processed, int):
            errors.append("metrics.frames_processed must be an integer")
        elif frames_processed < 0:
            errors.append("metrics.frames_processed must be >= 0")

        total_playtime_seconds = metrics.get("total_playtime_seconds")
        if total_playtime_seconds is None:
            pass
        elif isinstance(total_playtime_seconds, bool) or not isinstance(total_playtime_seconds, (int, float)):
            errors.append("metrics.total_playtime_seconds must be a number")
        elif total_playtime_seconds < 0:
            errors.append("metrics.total_playtime_seconds must be >= 0")

        def _check_ratio(name: str) -> None:
            value = metrics.get(name)
            if value is None:
                errors.append(f"metrics.{name} is required")
                return
            if isinstance(value, bool) or not isinstance(value, (int, float)):
                errors.append(f"metrics.{name} must be a number")
                return
            if value < 0 or value > 1:
                errors.append(f"metrics.{name} must be between 0 and 1")

        _check_ratio("stuck_ratio")
        _check_ratio("coverage_estimate")

    if errors:
        raise EpisodeTraceError("PLAY_EPISODE_TRACE_INVALID", details={"errors": errors})


def _validate_episode_trace_v0_dir(episode_dir: Path) -> dict[str, Any]:
    episode_path = episode_dir / "episode.json"
    playtest_results_path = episode_dir / "playtest_results.json"

    missing: list[str] = []
    if not episode_path.exists():
        missing.append(str(episode_path))
    if not playtest_results_path.exists():
        missing.append(str(playtest_results_path))
    if missing:
        raise EpisodeTraceError("PLAY_EPISODE_TRACE_MISSING", details={"missing": missing})

    try:
        payload = json.loads(episode_path.read_text())
    except Exception as e:
        raise EpisodeTraceError(
            "PLAY_EPISODE_TRACE_INVALID",
            details={"error": f"episode.json is not valid JSON: {e}"},
        ) from e

    _validate_episode_trace_v0_payload(payload)

    try:
        playtest_payload = json.loads(playtest_results_path.read_text())
    except Exception as e:
        raise EpisodeTraceError(
            "PLAY_EPISODE_TRACE_INVALID",
            details={"error": f"playtest_results.json is not valid JSON: {e}"},
        ) from e

    if not isinstance(playtest_payload, dict):
        raise EpisodeTraceError(
            "PLAY_EPISODE_TRACE_INVALID",
            details={"errors": ["playtest_results.json must be a JSON object"]},
        )

    playtest_episode_id = str(playtest_payload.get("episode_id") or "").strip()
    if not playtest_episode_id:
        raise EpisodeTraceError(
            "PLAY_EPISODE_TRACE_INVALID",
            details={"errors": ["playtest_results.json missing episode_id"]},
        )

    episode_id = str(payload.get("episode_id") or "").strip()
    if episode_id and playtest_episode_id and episode_id != playtest_episode_id:
        raise EpisodeTraceError(
            "PLAY_EPISODE_TRACE_INVALID",
            details={
                "errors": [
                    "episode_id mismatch between episode.json and playtest_results.json",
                ],
                "episode_id": episode_id,
                "playtest_episode_id": playtest_episode_id,
            },
        )

    artifacts = payload.get("artifacts")
    if isinstance(artifacts, dict):
        playtest_rel = artifacts.get("playtest_results_path")
        if isinstance(playtest_rel, str) and playtest_rel.strip():
            if not (episode_dir / playtest_rel).exists():
                raise EpisodeTraceError(
                    "PLAY_EPISODE_TRACE_MISSING",
                    details={"missing": [str(episode_dir / playtest_rel)]},
                )

    return payload


def find_godot_binary() -> Path | None:
    """Find the Godot executable on the system."""
    import shutil

    candidates = [
        Path("/Applications/Godot.app/Contents/MacOS/Godot"),
        Path("/Applications/Godot_mono.app/Contents/MacOS/Godot"),
        shutil.which("godot4"),
        shutil.which("godot"),
        Path(subprocess.os.environ.get("GODOT_BIN", "")),
    ]

    for candidate in candidates:
        if candidate and isinstance(candidate, str):
            candidate = Path(candidate)
        if candidate and candidate.exists():
            return candidate

    return None


class GodotPlaytestSession:
    """
    Manages a headless Godot session for automated playtesting.

    The Godot project must have FabPlaytest.gd which:
    1. Captures viewport frames (RGB) at a configured resolution
    2. Sends frames to a local VLA policy bridge (TCP/JSON)
    3. Receives gamepad-like actions and applies them to the player
    """

    def __init__(
        self,
        project_path: Path,
        config: dict[str, Any],
        godot_bin: Path | None = None,
    ):
        self.project_path = project_path
        self.config = config
        self.godot_bin = godot_bin or find_godot_binary()
        self.process: subprocess.Popen | None = None

        # Config values
        self.godot_config = config.get("godot", {})
        self.nitrogen_config = config.get("nitrogen", {})
        self.playtest_config = config.get("playtest", {})

    def start(
        self,
        output_dir: Path,
        *,
        vla_host: str,
        vla_port: int,
        episode_dir: Path,
    ) -> bool:
        """Start the Godot playtest session."""
        if self.godot_bin is None:
            return False
        project_path = self.project_path.resolve()
        output_dir = output_dir.resolve()
        episode_dir = episode_dir.resolve()

        test_scene = self.godot_config.get("test_scene", "res://scenes/playtest.tscn")
        duration = self.playtest_config.get("duration_seconds", 60)
        goal = self.playtest_config.get("goal", self.playtest_config.get("goal_description"))
        seed_value = self.config.get("seed", self.playtest_config.get("seed"))
        seed_arg = None
        if seed_value is not None and seed_value != "":
            try:
                seed_arg = str(int(seed_value))
            except Exception:
                seed_arg = None

        godot_args = list(self.godot_config.get("args", []))
        is_headless = self.godot_config.get("headless", True)
        if is_headless and "--headless" not in godot_args:
            godot_args.insert(0, "--headless")

        cmd = [str(self.godot_bin), *godot_args]
        cmd.extend(
            [
                "--path",
                str(project_path),
                test_scene,
                "--",
                f"--duration={duration}",
                f"--playtest-output={output_dir / 'playtest_results.json'}",
                f"--episode-dir={episode_dir}",
                f"--vla-host={vla_host}",
                f"--vla-port={vla_port}",
                "--quit-on-complete",  # Always quit after playtest completes
            ]
        )
        if goal:
            cmd.append(f"--goal={goal}")
        if seed_arg is not None:
            cmd.append(f"--seed={seed_arg}")

        self.process = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            cwd=project_path,
        )
        return True

    def is_running(self) -> bool:
        """Check if the Godot process is still running."""
        if self.process is None:
            return False
        return self.process.poll() is None

    def stop(self) -> str:
        """Stop the Godot process and return output."""
        if self.process is None:
            return ""

        self.process.terminate()
        try:
            stdout, _ = self.process.communicate(timeout=5)
            return stdout or ""
        except subprocess.TimeoutExpired:
            self.process.kill()
            return ""

    def wait(self, timeout: float) -> tuple[int, str]:
        """Wait for process to complete."""
        if self.process is None:
            return -1, ""

        try:
            stdout, _ = self.process.communicate(timeout=timeout)
            return self.process.returncode, stdout or ""
        except subprocess.TimeoutExpired:
            self.process.kill()
            return -1, "TIMEOUT"


def _pick_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _wait_for_port_open(host: str, port: int, *, timeout_s: float) -> None:
    start = time.time()
    while True:
        if time.time() - start > timeout_s:
            raise RuntimeError(f"Timed out waiting for {host}:{port} to accept connections")
        try:
            sock = socket.create_connection((host, port), timeout=0.2)
        except OSError:
            time.sleep(0.05)
            continue
        else:
            sock.close()
            return


def _safe_terminate(proc: subprocess.Popen | None, *, timeout_s: float) -> str:
    if proc is None:
        return ""

    proc.terminate()
    try:
        stdout, _ = proc.communicate(timeout=timeout_s)
        return stdout or ""
    except subprocess.TimeoutExpired:
        proc.kill()
        stdout, _ = proc.communicate(timeout=timeout_s)
        return stdout or ""


def _write_episode_trace_v0(
    *,
    episode_dir: Path,
    repo_root: Path,
    config: dict[str, Any],
    playtest_results: dict[str, Any],
    policy_provider: PolicyProviderSpec,
    world_id: str | None,
    run_id: str | None,
) -> None:
    """
    Emit EpisodeTrace v0 `episode.json` (see docs/specs/cyntra-autonomous-playtest-loop.md).

    Godot currently writes a richer `episode.json` that resembles EpisodeTrace v1; preserve it
    as `episode_v1.json` and write the v0 index file to `episode.json`.
    """
    godot_episode_path = episode_dir / "episode.json"
    episode_v1_path = episode_dir / "episode_v1.json"

    godot_meta: dict[str, Any] = {}
    meta_path: Path | None = None
    if episode_v1_path.exists():
        meta_path = episode_v1_path
    elif godot_episode_path.exists():
        meta_path = godot_episode_path
        if not episode_v1_path.exists():
            try:
                godot_episode_path.rename(episode_v1_path)
                meta_path = episode_v1_path
            except Exception:
                meta_path = godot_episode_path

    if meta_path is not None and meta_path.exists():
        try:
            parsed = json.loads(meta_path.read_text())
        except Exception:
            parsed = {}
        if isinstance(parsed, dict):
            godot_meta = parsed

    episode_id = str(playtest_results.get("episode_id") or godot_meta.get("episode_id") or "")
    created_at = str(godot_meta.get("created_at") or "")
    if not created_at:
        created_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    seed = int(godot_meta.get("seed") or config.get("seed") or 0)

    goal = godot_meta.get("goal") or {
        "type": config.get("playtest", {}).get("exploration_mode", "free_exploration"),
        "description": config.get("playtest", {}).get("goal", "Explore the environment freely"),
        "timeout_seconds": float(config.get("playtest", {}).get("duration_seconds", 60)),
    }

    frames_dir = episode_dir / "frames"
    artifacts: dict[str, Any] = {"playtest_results_path": "playtest_results.json"}
    if (episode_dir / "actions.jsonl").exists():
        artifacts["actions_path"] = "actions.jsonl"
    if (episode_dir / "poses.jsonl").exists():
        artifacts["poses_path"] = "poses.jsonl"
    if (episode_dir / "events.jsonl").exists():
        artifacts["events_path"] = "events.jsonl"
    if frames_dir.exists():
        artifacts["frames_dir"] = "frames/"

    frames_processed = int(playtest_results.get("frames_processed", 0))
    stuck_frames = int(playtest_results.get("stuck_frames", 0))
    if "stuck_ratio" in playtest_results:
        stuck_ratio = float(playtest_results["stuck_ratio"])
    else:
        stuck_ratio = 1.0 if frames_processed == 0 else stuck_frames / frames_processed

    v0_metrics: dict[str, Any] = {
        "frames_processed": frames_processed,
        "total_playtime_seconds": float(playtest_results.get("total_playtime_seconds", 0.0)),
        "stuck_frames": stuck_frames,
        "stuck_ratio": stuck_ratio,
        "interaction_attempts": int(playtest_results.get("interaction_attempts", 0)),
        "jump_attempts": int(playtest_results.get("jump_attempts", 0)),
        "movement_distance": float(playtest_results.get("movement_distance", 0.0)),
        "positions_visited": int(playtest_results.get("positions_visited", 0)),
        "coverage_estimate": float(playtest_results.get("coverage_estimate", 0.0)),
        "nitrogen_timeouts": int(
            max(
                int(playtest_results.get("frames_sent_to_vla", 0))
                - int(playtest_results.get("actions_from_vla", 0)),
                0,
            )
        ),
        "vla_connected": bool(playtest_results.get("vla_connected", False)),
        "vla_response_rate": float(playtest_results.get("vla_response_rate", 0.0)),
        "quality": playtest_results.get("quality", {}),
    }

    physics_metrics = playtest_results.get("physics")
    if isinstance(physics_metrics, dict):
        v0_metrics["physics"] = physics_metrics

    water_metrics = playtest_results.get("water")
    if isinstance(water_metrics, dict):
        v0_metrics["water"] = water_metrics

    outcome = godot_meta.get("outcome") or {"status": "success"}
    if isinstance(outcome, dict) and "status" not in outcome:
        outcome["status"] = "success"

    reproducibility: dict[str, Any] = {
        "world_hash": godot_meta.get("world_hash"),
        "build_hash": godot_meta.get("build_hash"),
        "godot_version": godot_meta.get("godot_version"),
        "policy": build_policy_reproducibility(policy_provider, config),
        "world_id": world_id,
        "run_id": run_id,
    }

    episode_trace_v0 = {
        "schema_version": str(godot_meta.get("schema_version") or "1.0.0"),
        "episode_id": episode_id,
        "created_at": created_at,
        "seed": seed,
        "reproducibility": reproducibility,
        "goal": goal,
        "outcome": outcome,
        "artifacts": artifacts,
        "metrics": v0_metrics,
    }

    _validate_episode_trace_v0_payload(episode_trace_v0)
    (episode_dir / "episode.json").write_text(json.dumps(episode_trace_v0, indent=2))

    try:
        rel_dir = episode_dir.relative_to(repo_root)
    except ValueError:
        rel_dir = episode_dir

    index_entry = {
        "schema_version": "1.0.0",
        "episode_id": episode_id,
        "created_at": created_at,
        "outcome": {"status": outcome.get("status") if isinstance(outcome, dict) else None},
        "metrics": {
            "stuck_ratio": v0_metrics.get("stuck_ratio"),
            "coverage_estimate": v0_metrics.get("coverage_estimate"),
        },
        "paths": {
            "episode_dir": str(rel_dir),
            "episode_json": str(rel_dir / "episode.json"),
            "playtest_results_json": str(rel_dir / "playtest_results.json"),
        },
        "world_id": world_id,
        "run_id": run_id,
    }

    poses_path = episode_dir / "poses.jsonl"
    if poses_path.exists():
        index_entry["paths"]["poses_jsonl"] = str(rel_dir / "poses.jsonl")
    events_path = episode_dir / "events.jsonl"
    if events_path.exists():
        index_entry["paths"]["events_jsonl"] = str(rel_dir / "events.jsonl")

    episodes_root = repo_root / ".cyntra" / "playtest" / "episodes"
    episodes_root.mkdir(parents=True, exist_ok=True)
    with (episodes_root / "index.jsonl").open("a", encoding="utf-8") as f:
        f.write(json.dumps(index_entry) + "\n")


def run_playability_gate(
    project_path: Path,
    config: dict[str, Any],
    godot_bin: Path | None = None,
    output_dir: Path | None = None,
    world_id: str | None = None,
    run_id: str | None = None,
    collect_metrics: bool = True,
) -> PlayabilityGateResult:
    """
    Run a playability gate evaluation.

    Args:
        project_path: Path to the Godot project
        config: Gate configuration dict
        godot_bin: Path to Godot executable (auto-detected if None)
        output_dir: Directory for output files (temp if None)
        world_id: World identifier for metrics collection
        run_id: Run identifier for metrics collection
        collect_metrics: Whether to record metrics to the collector

    Returns:
        PlayabilityGateResult with metrics and pass/fail status
    """
    result = PlayabilityGateResult()
    project_path = project_path.expanduser().resolve()
    gate_config_id = config.get("gate_config_id", "unknown")
    nitrogen_client_metrics: dict[str, Any] = {}

    # Find Godot
    if godot_bin is None:
        godot_bin = find_godot_binary()

    if godot_bin is None or not godot_bin.exists():
        result.failures.append("PLAY_GODOT_MISSING")
        logger.error("Godot binary not found")
        return result

    try:
        policy_provider = resolve_policy_provider(config)
    except PolicyProviderError as exc:
        result.failures.append(exc.code)
        logger.error("Policy provider configuration invalid", error=str(exc), code=exc.code)
        return result

    ready, failure_code = check_policy_ready(policy_provider)
    if not ready:
        result.failures.append(failure_code or "PLAY_POLICY_UNAVAILABLE")
        logger.error(
            "Policy provider not reachable",
            provider=policy_provider.name,
            failure_code=failure_code,
        )
        return result

    # Get config values
    playtest_config = config.get("playtest", {})
    thresholds = PlayabilityThresholds.from_config(config)

    duration = playtest_config.get("duration_seconds", 60)
    warmup = playtest_config.get("warmup_seconds", 5)
    max_retries = playtest_config.get("max_retries", 3)

    # Setup output
    if output_dir is None:
        output_dir = Path(tempfile.mkdtemp(prefix="fab_playability_"))
    output_dir.mkdir(parents=True, exist_ok=True)

    logger.info(
        "Starting playability gate",
        gate_config=gate_config_id,
        world_id=world_id,
        duration=duration,
    )

    # Run playtest with retries
    for attempt in range(max_retries):
        logger.info("Playtest attempt", attempt=attempt + 1, max_retries=max_retries)

        try:
            metrics, nitrogen_client_metrics = _run_single_playtest(
                project_path=project_path,
                config=config,
                godot_bin=godot_bin,
                output_dir=output_dir,
                duration=duration,
                warmup=warmup,
                policy_provider=policy_provider,
                world_id=world_id,
                run_id=run_id,
            )
            result.metrics = metrics
            break

        except EpisodeTraceError as e:
            result.failures.append(e.code)
            if e.details:
                try:
                    details = json.dumps(e.details, sort_keys=True)[:2000]
                except Exception:
                    details = str(e.details)[:2000]
                result.raw_output += f"\n{e.code}: {details}"
            logger.error("EpisodeTrace emission failed", code=e.code, details=e.details)
            break

        except RuntimeError as e:
            result.metrics.crash_count += 1
            result.raw_output += f"\nAttempt {attempt + 1} failed: {e}"
            logger.warning("Playtest attempt failed", attempt=attempt + 1, error=str(e))

            if attempt == max_retries - 1:
                result.failures.append("PLAY_CRASH")
                logger.error("All playtest attempts failed")
                break

    # Evaluate against thresholds
    _evaluate_thresholds(result, thresholds, config)

    # Set success based on failures
    result.success = len(result.failures) == 0

    logger.info(
        "Playability gate complete",
        success=result.success,
        stuck_ratio=f"{result.metrics.stuck_ratio:.1%}",
        coverage=f"{result.metrics.coverage_estimate:.2f}",
        failures=result.failures,
        warnings=result.warnings,
    )

    # Record metrics
    if collect_metrics and world_id:
        try:
            from cyntra.fab.playability_metrics import record_gate_result

            record_gate_result(
                world_id=world_id,
                gate_config_id=gate_config_id,
                result=result,
                run_id=run_id,
                environment_type=config.get("environment_type", ""),
                seed=config.get("seed"),
                nitrogen_metrics=nitrogen_client_metrics,
            )
        except Exception as e:
            logger.warning("Failed to record metrics", error=str(e))

    return result


def _run_single_playtest(
    project_path: Path,
    config: dict[str, Any],
    godot_bin: Path,
    output_dir: Path,
    duration: float,
    warmup: float,
    *,
    policy_provider: PolicyProviderSpec,
    world_id: str | None = None,
    run_id: str | None = None,
) -> tuple[PlayabilityMetrics, dict[str, Any]]:
    """Run a single playtest session.

    Returns:
        Tuple of (PlayabilityMetrics, nitrogen_client_metrics)
    """
    mock_policy = policy_provider.mock_mode

    try:
        from cyntra.infra.indexing.path_rules import discover_repo_root

        try:
            repo_root = discover_repo_root(project_path)
        except FileNotFoundError:
            repo_root = discover_repo_root()
    except Exception:
        repo_root = Path.cwd()

    episodes_root = repo_root / ".cyntra" / "playtest" / "episodes"
    episodes_root.mkdir(parents=True, exist_ok=True)

    vla_host = "127.0.0.1"
    vla_port = _pick_free_port()

    bridge_cmd = policy_provider.build_bridge_command(vla_host=vla_host, vla_port=vla_port)

    bridge_proc: subprocess.Popen | None = None
    try:
        env = None
        try:
            import os

            kernel_src = (repo_root / "kernel" / "src").resolve()
            if kernel_src.exists():
                env = os.environ.copy()
                existing = env.get("PYTHONPATH")
                env["PYTHONPATH"] = (
                    str(kernel_src)
                    if not existing
                    else str(kernel_src) + os.pathsep + existing
                )
        except Exception:
            env = None
        if policy_provider.env:
            try:
                if env is None:
                    import os

                    env = os.environ.copy()
                env.update(policy_provider.env)
            except Exception:
                pass

        bridge_proc = subprocess.Popen(
            bridge_cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            env=env,
        )

        _wait_for_port_open(vla_host, vla_port, timeout_s=10.0)

        godot_cfg = config.get("godot", {})
        test_scene = str(godot_cfg.get("test_scene", "res://scenes/playtest.tscn"))
        if test_scene.startswith("res://"):
            scene_rel = test_scene.removeprefix("res://").lstrip("/")
            if not (project_path / scene_rel).exists():
                raise RuntimeError(f"Playtest scene not found: {test_scene}")

        # Generate unique episode directory before starting Godot
        episode_id = str(uuid.uuid4())
        episode_dir = episodes_root / episode_id
        episode_dir.mkdir(parents=True, exist_ok=True)

        session = GodotPlaytestSession(
            project_path=project_path,
            config=config,
            godot_bin=godot_bin,
        )

        if not session.start(
            output_dir,
            vla_host=vla_host,
            vla_port=vla_port,
            episode_dir=episode_dir,  # Pass the specific episode dir, not root
        ):
            raise RuntimeError("Failed to start Godot playtest session")

        returncode, godot_stdout = session.wait(timeout=duration + warmup + 30.0)
        (output_dir / "godot_playtest.log").write_text(godot_stdout)

        if returncode == -1 and godot_stdout == "TIMEOUT":
            raise RuntimeError("Godot playtest timed out")

        playtest_results_path = output_dir / "playtest_results.json"
        if not playtest_results_path.exists():
            raise EpisodeTraceError(
                "PLAY_EPISODE_TRACE_MISSING",
                details={"missing": [str(playtest_results_path)]},
            )

        try:
            playtest_results = json.loads(playtest_results_path.read_text())
        except Exception as e:
            raise EpisodeTraceError(
                "PLAY_EPISODE_TRACE_INVALID",
                details={"error": f"playtest_results.json is not valid JSON: {e}"},
            ) from e

        if not isinstance(playtest_results, dict):
            raise EpisodeTraceError(
                "PLAY_EPISODE_TRACE_INVALID",
                details={"errors": ["playtest_results.json must be a JSON object"]},
            )

        # Godot may have used a different episode_id if --episode-dir was explicit
        # In that case, use the directory we created
        godot_episode_id = str(playtest_results.get("episode_id", ""))
        if godot_episode_id and godot_episode_id != episode_id:
            # Godot extracted episode_id from the dir name, which is our generated id
            logger.debug(
                "Episode ID from Godot matches generated ID",
                godot_episode_id=godot_episode_id,
                expected_episode_id=episode_id,
            )

        shutil.copyfile(playtest_results_path, episode_dir / "playtest_results.json")
        _write_episode_trace_v0(
            episode_dir=episode_dir,
            repo_root=repo_root,
            config=config,
            playtest_results=playtest_results,
            policy_provider=policy_provider,
            world_id=world_id,
            run_id=run_id,
        )

        _validate_episode_trace_v0_dir(episode_dir)

        # Phase 1: automatic Membox ingestion (best-effort; does not affect gate result).
        try:
            from cyntra.cognition.memory.membox.integration import MemboxKernelBridge
            from cyntra.cognition.memory.membox.membox_store import MemboxStore, MemboxStoreConfig

            store = MemboxStore(
                config=MemboxStoreConfig(
                    db_path=repo_root / ".cyntra" / "memory" / "cyntra-mem.db"
                )
            )
            try:
                bridge = MemboxKernelBridge(store=store)
                bridge.ingest_episode_dir_sync(episode_dir, timeout_s=30.0)
            finally:
                store.close()
        except Exception as e:
            logger.warning(
                "Failed to ingest playtest episode into Membox",
                episode_id=episode_id,
                error=str(e),
            )

        frames_processed = int(playtest_results.get("frames_processed", 0))
        actions_received = int(playtest_results.get("actions_from_vla", 0))
        frames_sent = int(playtest_results.get("frames_sent_to_vla", 0))

        metrics = PlayabilityMetrics(
            frames_processed=frames_processed,
            total_playtime_seconds=float(playtest_results.get("total_playtime_seconds", 0.0)),
            stuck_frames=int(playtest_results.get("stuck_frames", 0)),
            interaction_attempts=int(playtest_results.get("interaction_attempts", 0)),
            jump_attempts=int(playtest_results.get("jump_attempts", 0)),
            movement_distance=float(playtest_results.get("movement_distance", 0.0)),
            coverage_estimate=float(playtest_results.get("coverage_estimate", 0.0)),
            positions_visited=int(playtest_results.get("positions_visited", 0)),
            nitrogen_timeouts=max(frames_sent - actions_received, 0),
            physics=(
                playtest_results.get("physics")
                if isinstance(playtest_results.get("physics"), dict)
                else {}
            ),
            water=(
                playtest_results.get("water")
                if isinstance(playtest_results.get("water"), dict)
                else {}
            ),
        )

        bridge_metrics: dict[str, Any] = {
            "bridge_host": vla_host,
            "bridge_port": vla_port,
            "mock_policy": mock_policy,
            "policy_provider": policy_provider.name,
            "frames_sent_to_vla": frames_sent,
            "actions_from_vla": actions_received,
            "godot_returncode": returncode,
        }
        return metrics, bridge_metrics

    finally:
        bridge_stdout = _safe_terminate(bridge_proc, timeout_s=5.0)
        (output_dir / "gamevla_bridge.log").write_text(bridge_stdout)


def _evaluate_thresholds(
    result: PlayabilityGateResult,
    thresholds: PlayabilityThresholds,
    config: dict[str, Any] | None = None,
) -> None:
    """Evaluate metrics against thresholds and populate failures/warnings."""
    metrics = result.metrics
    config = config or {}

    # Get hard fail codes and warning codes from config
    hard_fail_codes = set(
        config.get(
            "hard_fail_codes",
            [
                "PLAY_STUCK_TOO_LONG",
                "PLAY_NO_EXPLORATION",
                "PLAY_CRASH",
                "PLAY_NITROGEN_TIMEOUT",
                "PHYSICS_MAX_LINEAR_VELOCITY",
                "PHYSICS_MAX_ANGULAR_VELOCITY",
                "PHYSICS_MAX_PENETRATION",
                "PHYSICS_CONTACT_COUNT_PEAK",
                "PHYSICS_SLEEP_RATIO_LOW",
                "WATER_ENTER_COUNT_LOW",
            ],
        )
    )
    warning_codes = set(
        config.get(
            "warning_codes",
            [
                "PLAY_LOW_COVERAGE",
                "PLAY_HIGH_STUCK_RATIO",
                "PLAY_NO_INTERACTIONS",
            ],
        )
    )

    def _as_float(value: Any) -> float | None:
        if value is None or isinstance(value, bool):
            return None
        try:
            return float(value)
        except Exception:
            return None

    def _as_int(value: Any) -> int | None:
        if value is None or isinstance(value, bool):
            return None
        try:
            return int(value)
        except Exception:
            return None

    # Stuck ratio checks
    if metrics.stuck_ratio > thresholds.stuck_ratio_max:
        code = "PLAY_STUCK_TOO_LONG"
        if code in hard_fail_codes:
            result.failures.append(code)
        elif code in warning_codes:
            result.warnings.append(code)
    elif metrics.stuck_ratio > thresholds.stuck_ratio_warn:
        result.warnings.append("PLAY_HIGH_STUCK_RATIO")

    # Coverage checks
    if metrics.coverage_estimate < thresholds.coverage_min:
        code = "PLAY_NO_EXPLORATION"
        if code in hard_fail_codes:
            result.failures.append(code)
        elif code in warning_codes:
            result.warnings.append(code)
    elif metrics.coverage_estimate < thresholds.coverage_warn:
        result.warnings.append("PLAY_LOW_COVERAGE")

    # Crash check
    if metrics.crash_count > thresholds.crash_count_max:
        result.failures.append("PLAY_CRASH")

    # Interaction check
    if metrics.interaction_rate < thresholds.interaction_rate_min:
        code = "PLAY_NO_INTERACTIONS"
        if code in hard_fail_codes:
            result.failures.append(code)
        elif code in warning_codes:
            result.warnings.append(code)

    # Optional: Physics stability thresholds (Tier 0).
    physics_thresholds = config.get("physics_thresholds")
    physics_metrics = metrics.physics if isinstance(metrics.physics, dict) else {}
    if isinstance(physics_thresholds, dict) and physics_thresholds and isinstance(physics_metrics, dict):

        max_linear_limit = _as_float(physics_thresholds.get("max_linear_velocity_mps"))
        max_linear_seen = _as_float(physics_metrics.get("max_linear_velocity_mps"))
        if (
            max_linear_limit is not None
            and max_linear_seen is not None
            and max_linear_seen > max_linear_limit
        ):
            code = "PHYSICS_MAX_LINEAR_VELOCITY"
            if code in hard_fail_codes:
                result.failures.append(code)
            elif code in warning_codes:
                result.warnings.append(code)

        max_angular_limit = _as_float(physics_thresholds.get("max_angular_velocity_rps"))
        max_angular_seen = _as_float(physics_metrics.get("max_angular_velocity_rps"))
        if (
            max_angular_limit is not None
            and max_angular_seen is not None
            and max_angular_seen > max_angular_limit
        ):
            code = "PHYSICS_MAX_ANGULAR_VELOCITY"
            if code in hard_fail_codes:
                result.failures.append(code)
            elif code in warning_codes:
                result.warnings.append(code)

        max_penetration_limit = _as_float(physics_thresholds.get("max_penetration_m"))
        max_penetration_seen = _as_float(physics_metrics.get("max_penetration_m"))
        if (
            max_penetration_limit is not None
            and max_penetration_seen is not None
            and max_penetration_seen > max_penetration_limit
        ):
            code = "PHYSICS_MAX_PENETRATION"
            if code in hard_fail_codes:
                result.failures.append(code)
            elif code in warning_codes:
                result.warnings.append(code)

        contact_peak_limit = _as_int(physics_thresholds.get("contact_count_peak_max"))
        contact_peak_seen = _as_int(
            physics_metrics.get("contact_count_max", physics_metrics.get("contact_count_peak"))
        )
        if (
            contact_peak_limit is not None
            and contact_peak_seen is not None
            and contact_peak_seen > contact_peak_limit
        ):
            code = "PHYSICS_CONTACT_COUNT_PEAK"
            if code in hard_fail_codes:
                result.failures.append(code)
            elif code in warning_codes:
                result.warnings.append(code)

        sleep_ratio_min = _as_float(physics_thresholds.get("sleep_ratio_min"))
        sleep_ratio_seen = _as_float(physics_metrics.get("sleep_ratio"))
        if (
            sleep_ratio_min is not None
            and sleep_ratio_seen is not None
            and sleep_ratio_seen < sleep_ratio_min
        ):
            code = "PHYSICS_SLEEP_RATIO_LOW"
            if code in hard_fail_codes:
                result.failures.append(code)
            elif code in warning_codes:
                result.warnings.append(code)

    # Optional: Water thresholds (Tier 0).
    water_thresholds = config.get("water_thresholds")
    water_metrics = metrics.water if isinstance(metrics.water, dict) else {}
    if isinstance(water_thresholds, dict) and water_thresholds and isinstance(water_metrics, dict):
        enter_min = _as_int(water_thresholds.get("water_enter_count_min"))
        enter_seen = _as_int(water_metrics.get("water_enter_count"))
        if enter_min is not None and enter_seen is not None and enter_seen < enter_min:
            code = "WATER_ENTER_COUNT_LOW"
            if code in hard_fail_codes:
                result.failures.append(code)
            elif code in warning_codes:
                result.warnings.append(code)

    # Log repair playbook recommendations if available
    repair_playbook = config.get("repair_playbook", {})
    for code in result.failures + result.warnings:
        if code in repair_playbook:
            playbook_entry = repair_playbook[code]
            logger.info(
                "Repair playbook recommendation",
                code=code,
                priority=playbook_entry.get("priority", 1),
                instructions=playbook_entry.get("instructions", "")[:200],
            )


def run_from_cli(
    project_path: str,
    config_path: str,
    output_path: str | None = None,
) -> int:
    """CLI entry point for running the playability gate."""
    import yaml

    project = Path(project_path)
    config_file = Path(config_path)

    if not project.exists():
        print(f"Error: Project not found: {project}")
        return 1

    if not config_file.exists():
        print(f"Error: Config not found: {config_file}")
        return 1

    with open(config_file) as f:
        config = yaml.safe_load(f)

    output_dir = Path(output_path) if output_path else None

    result = run_playability_gate(project, config, output_dir=output_dir)

    # Print summary
    print("\n=== Playability Gate Results ===")
    print(f"Success: {result.success}")
    print(f"Frames Processed: {result.metrics.frames_processed}")
    print(f"Playtime: {result.metrics.total_playtime_seconds:.1f}s")
    print(f"Stuck Ratio: {result.metrics.stuck_ratio:.1%}")
    print(f"Coverage: {result.metrics.coverage_estimate:.2f}")
    print(f"Interactions: {result.metrics.interaction_attempts}")

    if result.failures:
        print(f"\nFailures: {', '.join(result.failures)}")

    if result.warnings:
        print(f"\nWarnings: {', '.join(result.warnings)}")

    # Write output if specified
    if output_path:
        output_file = Path(output_path) / "playability_result.json"
        with open(output_file, "w") as f:
            json.dump(result.to_dict(), f, indent=2)
        print(f"\nResults written to: {output_file}")

    return 0 if result.success else 1


if __name__ == "__main__":
    import sys

    if len(sys.argv) < 3:
        print("Usage: python playability_gate.py <project_path> <config_path> [output_dir]")
        sys.exit(1)

    exit_code = run_from_cli(
        sys.argv[1],
        sys.argv[2],
        sys.argv[3] if len(sys.argv) > 3 else None,
    )
    sys.exit(exit_code)
