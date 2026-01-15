from __future__ import annotations

from pathlib import Path
from types import SimpleNamespace

import cyntra.fab.world as world_module
import cyntra.fab.world_runner as world_runner


def test_cmd_build_sets_temporal_trajectory_space_default(
    tmp_path: Path, monkeypatch
) -> None:
    trajectory_path = tmp_path / "poses.jsonl"
    trajectory_path.write_text(
        '{"frame":0,"scene_frame":1,"timestamp_ms":0,"camera_pose":[0,0,0,0,0,0,1]}\n',
        encoding="utf-8",
    )

    captured: dict[str, object] = {}

    def fake_run_world(
        *,
        world_path: Path,
        output_dir: Path,
        seed: int | None = None,
        param_overrides: dict[str, object] | None = None,
        until_stage: str | None = None,
        from_stage: str | None = None,
        resume: bool = False,
        prune_intermediates: bool = False,
    ) -> bool:
        captured["param_overrides"] = param_overrides or {}
        captured["output_dir"] = output_dir
        return True

    monkeypatch.setattr(world_runner, "run_world", fake_run_world)

    args = SimpleNamespace(
        world="fab/worlds/dark_dungeon/world.yaml",
        output=str(tmp_path / "run"),
        seed=None,
        param=None,
        until=None,
        prune_intermediates=False,
        temporal_trajectory=str(trajectory_path),
        episode_dir=None,
    )

    exit_code = world_module.cmd_build(args)
    assert exit_code == 0

    overrides = captured["param_overrides"]
    assert overrides["render_temporal.trajectory_space"] == "godot"
    assert overrides["render_temporal.trajectory_path"] == str(trajectory_path.resolve())
