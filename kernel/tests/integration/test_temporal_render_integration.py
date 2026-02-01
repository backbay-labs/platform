"""Integration test for temporal rendering normals output."""

from __future__ import annotations

import os
from pathlib import Path

import pytest

from cyntra.fab.config import load_gate_config
from cyntra.fab.render import find_blender, run_render_harness

RUN_ENV = os.environ.get("CYNTRA_RUN_BLENDER_TESTS") == "1"
SKIP_REASON = "CYNTRA_RUN_BLENDER_TESTS not set or Blender not available"


def can_run_blender() -> bool:
    return RUN_ENV and find_blender() is not None


@pytest.mark.skipif(not can_run_blender(), reason=SKIP_REASON)
def test_temporal_normals_render(tmp_path: Path) -> None:
    asset_path = Path("fab/meshes/meshes/furniture/wooden_chair/wooden_chair.glb")
    if not asset_path.exists():
        pytest.skip("Test asset not found")

    config_path = Path("fab/gates/world_model_v001.yaml")
    if not config_path.exists():
        pytest.skip("world_model_v001.yaml not found")

    config = load_gate_config(config_path)
    config.render.exposure_bracket.enabled = False
    config.render.samples = 1
    config.render.resolution = (320, 240)

    config.render.temporal.enabled = True
    config.render.temporal.mode = "turntable"
    config.render.temporal.frame_start = 1
    config.render.temporal.frame_end = 2
    config.render.temporal.frame_step = 1
    config.render.temporal.fps = 6
    config.render.temporal.depth = True
    config.render.temporal.normal = True
    config.render.temporal.encode_video = False

    result = run_render_harness(
        asset_path=asset_path,
        config=config,
        output_dir=tmp_path,
    )

    assert result.success
    assert result.temporal_normal_frames
    for frame_path in result.temporal_normal_frames:
        assert Path(frame_path).exists()
