from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

from cyntra.fab.temporal_packager import package_temporal_dir
from cyntra.eval.playtest.temporal_dataset import (
    TemporalZipEpisode,
    TemporalZipTransitionDataset,
    build_temporal_dataset_index,
)


def _write_png(path: Path, *, size: tuple[int, int] = (8, 8)) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    img = (np.random.rand(size[1], size[0], 3) * 255).astype("uint8")
    Image.fromarray(img).save(path)


def test_temporal_zip_episode_loads_actions(tmp_path: Path) -> None:
    temporal_dir = tmp_path / "temporal"
    _write_png(temporal_dir / "frames" / "frame_000001.png")
    _write_png(temporal_dir / "frames" / "frame_000002.png")

    (temporal_dir / "metadata").mkdir(parents=True, exist_ok=True)
    (temporal_dir / "metadata" / "poses.jsonl").write_text(
        "\n".join(
            [
                json.dumps(
                    {
                        "frame": 0,
                        "scene_frame": 1,
                        "timestamp_ms": 0,
                        "camera_pose": [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0],
                    }
                ),
                json.dumps(
                    {
                        "frame": 1,
                        "scene_frame": 2,
                        "timestamp_ms": 100,
                        "camera_pose": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0],
                    }
                ),
                "",
            ]
        ),
        encoding="utf-8",
    )
    (temporal_dir / "metadata" / "actions.jsonl").write_text(
        json.dumps({"timestep": 0, "move_vector": [0.0, 0.0, 1.0]}) + "\n",
        encoding="utf-8",
    )
    (temporal_dir / "metadata" / "intrinsics.json").write_text(
        json.dumps({"fx": 100.0, "fy": 100.0, "cx": 4.0, "cy": 4.0, "width": 8, "height": 8}),
        encoding="utf-8",
    )
    (temporal_dir / "metadata" / "temporal_manifest.json").write_text(
        json.dumps(
            {
                "mode": "trajectory",
                "fps": 24,
                "frame_start": 1,
                "frame_end": 2,
                "frame_step": 1,
                "frames_rendered": 2,
            }
        ),
        encoding="utf-8",
    )

    result = package_temporal_dir(temporal_dir)

    episode = TemporalZipEpisode.load(result.zip_path)
    assert episode.actions_by_timestep[0]["move_vector"] == [0.0, 0.0, 1.0]

    dataset = TemporalZipTransitionDataset.from_dataset_root(tmp_path, load_depth=False)
    assert len(dataset) == 1
    sample = dataset[0]
    assert sample["timestep"] == 0
    assert sample["action_t"]["timestep"] == 0
    assert sample["rgb_t"].shape[-1] == 3


def test_build_temporal_dataset_index(tmp_path: Path) -> None:
    temporal_dir = tmp_path / "temporal"
    _write_png(temporal_dir / "frames" / "frame_000001.png")
    (temporal_dir / "metadata").mkdir(parents=True, exist_ok=True)
    (temporal_dir / "metadata" / "poses.jsonl").write_text(
        json.dumps(
            {
                "frame": 0,
                "scene_frame": 1,
                "timestamp_ms": 0,
                "camera_pose": [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0],
            }
        )
        + "\n",
        encoding="utf-8",
    )
    (temporal_dir / "metadata" / "temporal_manifest.json").write_text(
        json.dumps(
            {
                "mode": "trajectory",
                "fps": 24,
                "frame_start": 1,
                "frame_end": 1,
                "frame_step": 1,
                "frames_rendered": 1,
            }
        ),
        encoding="utf-8",
    )

    package_temporal_dir(temporal_dir)
    # Create a duplicate handle (symlink) to ensure index builder de-dupes.
    dataset_zip = temporal_dir / "temporal_dataset.zip"
    link_path = tmp_path / "temporal_dataset.zip"
    try:
        link_path.symlink_to(dataset_zip)
    except (OSError, NotImplementedError):
        pytest.skip("Symlinks not supported in this environment")

    index_path = build_temporal_dataset_index(tmp_path)
    lines = [line for line in index_path.read_text(encoding="utf-8").splitlines() if line.strip()]
    assert len(lines) == 1
