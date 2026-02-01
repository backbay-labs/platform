from __future__ import annotations

import json
import zipfile
from pathlib import Path

from cyntra.fab.temporal_packager import (
    package_temporal_dir,
    validate_temporal_dataset_manifest,
)


def _write_bytes(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def _write_text(path: Path, data: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(data, encoding="utf-8")


def test_package_temporal_dir_includes_manifest_in_zip(tmp_path: Path) -> None:
    temporal_dir = tmp_path / "temporal"
    _write_bytes(temporal_dir / "frames" / "frame_000001.png", b"png")
    _write_bytes(temporal_dir / "depth" / "frame_000001.exr", b"exr")
    _write_text(
        temporal_dir / "metadata" / "poses.jsonl",
        '{"frame":0,"scene_frame":1,"timestamp_ms":0,"camera_pose":[0,0,0,0,0,0,1]}\n',
    )
    _write_text(temporal_dir / "metadata" / "intrinsics.json", json.dumps({"fx": 1}))
    _write_text(
        temporal_dir / "metadata" / "temporal_manifest.json",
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
    )
    _write_text(temporal_dir / "frames" / "frames.txt", "file 'frame_000001.png'\n")
    _write_bytes(temporal_dir / "video.mp4", b"mp4")

    result = package_temporal_dir(
        temporal_dir,
        zip_name="dataset.zip",
        manifest_name="manifest.json",
        dataset_name="test_dataset",
        include_file_hashes=True,
        include_video=False,
        extra_metadata={"world_id": "test_world"},
    )

    assert result.zip_path.exists()
    assert result.manifest_path.exists()

    manifest = json.loads(result.manifest_path.read_text(encoding="utf-8"))
    assert manifest["dataset_name"] == "test_dataset"
    assert manifest["metadata"]["world_id"] == "test_world"
    assert manifest["counts"]["has_video"] is False
    assert manifest["counts"]["frames"] == 1
    assert manifest["counts"]["files"] == len(manifest["files"])
    assert manifest["counts"]["zip_entries"] == manifest["counts"]["files"] + 1
    assert any("sha256" in entry for entry in manifest["files"])

    validation = validate_temporal_dataset_manifest(result.manifest_path)
    assert validation["valid"] is True

    with zipfile.ZipFile(result.zip_path, "r") as zf:
        names = set(zf.namelist())
        assert "manifest.json" in names
        assert "frames/frame_000001.png" in names
        assert "depth/frame_000001.exr" in names
        assert "metadata/poses.jsonl" in names
        assert "metadata/intrinsics.json" in names
        assert "metadata/temporal_manifest.json" in names
        assert "video.mp4" not in names
        assert "frames/frames.txt" not in names
        assert "dataset.zip" not in names


def test_package_temporal_dir_can_include_video(tmp_path: Path) -> None:
    temporal_dir = tmp_path / "temporal"
    _write_bytes(temporal_dir / "frames" / "frame_000001.png", b"png")
    _write_bytes(temporal_dir / "video.mp4", b"mp4")

    result = package_temporal_dir(
        temporal_dir,
        zip_name="dataset.zip",
        manifest_name="manifest.json",
        dataset_name="test_dataset",
        include_video=True,
    )

    manifest = json.loads(result.manifest_path.read_text(encoding="utf-8"))
    assert manifest["counts"]["has_video"] is True

    with zipfile.ZipFile(result.zip_path, "r") as zf:
        assert "video.mp4" in set(zf.namelist())
