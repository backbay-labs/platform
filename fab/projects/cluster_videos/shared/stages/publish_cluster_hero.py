"""
Publish Cluster Hero Video (Python stage)

Copies the final hero video and a poster frame into:
  `apps/backbay/client/web/public/...`

Inputs:
- `inputs["hero_video"]`: Path to the enhanced hero mp4 (from `enhance` stage)

Outputs (written to `stage_dir`):
- `published.txt` (paths + probe metadata)
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any, Dict, Mapping


def _find_repo_root(start: Path) -> Path:
    for candidate in [start.resolve(), *start.resolve().parents]:
        if (candidate / ".git").exists():
            return candidate
    return start.resolve()


def _is_relative_to(path: Path, parent: Path) -> bool:
    try:
        path.resolve().relative_to(parent.resolve())
        return True
    except Exception:
        return False


def _ffmpeg() -> str:
    return os.environ.get("FFMPEG_BIN") or "ffmpeg"


def _ffprobe() -> str:
    return os.environ.get("FFPROBE_BIN") or "ffprobe"


def _run(cmd: list[str], *, cwd: Path | None = None) -> tuple[int, str]:
    proc = subprocess.run(cmd, cwd=str(cwd) if cwd else None, capture_output=True, text=True)
    out = (proc.stdout or "") + (proc.stderr or "")
    return proc.returncode, out


def _probe_video(path: Path) -> dict[str, Any]:
    cmd = [
        _ffprobe(),
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "format=duration:stream=width,height,avg_frame_rate,r_frame_rate,nb_frames",
        "-of",
        "json",
        str(path),
    ]
    code, out = _run(cmd)
    if code != 0:
        raise RuntimeError(out.strip() or "FFPROBE_FAILED")
    return json.loads(out)


def _parse_fraction(value: Any) -> float | None:
    if not isinstance(value, str) or not value.strip():
        return None
    if "/" in value:
        num, denom = value.split("/", 1)
        try:
            n = float(num)
            d = float(denom)
            if d == 0:
                return None
            return n / d
        except Exception:
            return None
    try:
        return float(value)
    except Exception:
        return None


def _remux_faststart(src: Path, dst: Path) -> str | None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        _ffmpeg(),
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(src),
        "-map",
        "0:v:0",
        "-an",
        "-c",
        "copy",
        "-movflags",
        "+faststart",
        str(dst),
    ]
    code, out = _run(cmd)
    return None if code == 0 else out.strip() or "FFMPEG_REMUX_FAILED"


def _extract_poster(video_path: Path, poster_path: Path, *, time_seconds: float, quality: int) -> str | None:
    poster_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        _ffmpeg(),
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-ss",
        f"{float(time_seconds):.3f}",
        "-i",
        str(video_path),
        "-frames:v",
        "1",
        "-q:v",
        str(int(quality)),
        str(poster_path),
    ]
    code, out = _run(cmd)
    return None if code == 0 else out.strip() or "FFMPEG_POSTER_FAILED"


def execute(
    *,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Any],
    params: Dict[str, Any],
    manifest: Dict[str, Any],
) -> Dict[str, Any]:
    stage_dir.mkdir(parents=True, exist_ok=True)

    errors: list[str] = []
    metadata: dict[str, Any] = {}

    cluster_id = str(params.get("cluster_id") or "").strip().lower()
    if not re.match(r"^[a-z][a-z0-9_]*$", cluster_id):
        return {"success": False, "outputs": [], "metadata": {}, "errors": [f"Invalid cluster_id: {cluster_id!r}"]}

    publish = params.get("publish") or {}
    hero = params.get("hero") or {}
    if not isinstance(publish, dict):
        publish = {}
    if not isinstance(hero, dict):
        hero = {}

    enabled = bool(publish.get("enabled", True))
    public_subdir = str(publish.get("public_subdir") or "apps/backbay/client/web/public/videos/clusters").strip()

    published_txt = stage_dir / "published.txt"
    if not enabled:
        published_txt.write_text(
            json.dumps({"enabled": False, "cluster_id": cluster_id}, indent=2, ensure_ascii=True),
            encoding="utf-8",
        )
        return {"success": True, "outputs": [str(published_txt)], "metadata": {"enabled": False}, "errors": []}

    hero_video = inputs.get("hero_video")
    if not isinstance(hero_video, Path) or not hero_video.exists():
        return {"success": False, "outputs": [], "metadata": {}, "errors": ["Missing hero_video input"]}

    repo_root = _find_repo_root(Path(__file__).resolve())
    allowed_root = (repo_root / "apps" / "backbay" / "client" / "web" / "public").resolve()
    dest_dir = (repo_root / public_subdir).resolve()
    if not _is_relative_to(dest_dir, allowed_root):
        return {
            "success": False,
            "outputs": [],
            "metadata": {"dest_dir": str(dest_dir), "allowed_root": str(allowed_root)},
            "errors": [f"Refusing to publish outside {allowed_root} (got {dest_dir})"],
        }

    dest_dir.mkdir(parents=True, exist_ok=True)
    video_dest = dest_dir / f"{cluster_id}.mp4"
    poster_dest = dest_dir / f"{cluster_id}-poster.jpg"

    validate = bool(publish.get("validate", True))
    if validate:
        expected_seconds = float(publish.get("expected_duration_seconds") or hero.get("duration_seconds") or 30)
        tolerance_seconds = float(publish.get("duration_tolerance_seconds") or 0.5)
        expected_fps = publish.get("expected_fps") or hero.get("fps")
        expected_res = publish.get("expected_resolution") or hero.get("resolution")

        try:
            probe = _probe_video(hero_video)
        except Exception as exc:
            return {"success": False, "outputs": [], "metadata": {}, "errors": [f"ffprobe failed: {exc}"]}

        stream = None
        streams = probe.get("streams") if isinstance(probe, dict) else None
        if isinstance(streams, list) and streams and isinstance(streams[0], dict):
            stream = streams[0]
        fmt = probe.get("format") if isinstance(probe, dict) else None
        duration = None
        if isinstance(fmt, dict):
            try:
                duration = float(fmt.get("duration"))
            except Exception:
                duration = None

        if duration is not None:
            if abs(duration - expected_seconds) > tolerance_seconds:
                errors.append(
                    f"Duration mismatch: got {duration:.3f}s, expected {expected_seconds:.3f}s ± {tolerance_seconds:.3f}s"
                )
        else:
            errors.append("Could not read duration from ffprobe")

        if isinstance(stream, dict):
            width = stream.get("width")
            height = stream.get("height")
            avg_fps = _parse_fraction(stream.get("avg_frame_rate")) or _parse_fraction(stream.get("r_frame_rate"))
            metadata["probe"] = {"duration": duration, "width": width, "height": height, "fps": avg_fps}

            if expected_fps is not None and avg_fps is not None:
                try:
                    exp_fps = float(expected_fps)
                    if abs(avg_fps - exp_fps) > 0.1:
                        errors.append(f"FPS mismatch: got {avg_fps:.3f}, expected {exp_fps:.3f}")
                except Exception:
                    pass

            if isinstance(expected_res, (list, tuple)) and len(expected_res) == 2:
                try:
                    exp_w = int(expected_res[0])
                    exp_h = int(expected_res[1])
                    if isinstance(width, int) and isinstance(height, int):
                        if width != exp_w or height != exp_h:
                            errors.append(f"Resolution mismatch: got {width}x{height}, expected {exp_w}x{exp_h}")
                except Exception:
                    pass
        else:
            metadata["probe"] = probe

        if errors and bool(publish.get("fail_on_validation", True)):
            return {"success": False, "outputs": [], "metadata": metadata, "errors": errors}

    # Copy/remux to public dir with faststart for web playback.
    err = _remux_faststart(hero_video, video_dest)
    if err:
        errors.append(err)
        try:
            shutil.copy2(hero_video, video_dest)
        except Exception as exc:
            errors.append(f"Copy failed: {exc}")
            return {"success": False, "outputs": [], "metadata": metadata, "errors": errors}

    # Poster extraction.
    poster_time = float(publish.get("poster_time_seconds") or 0.0)
    poster_quality = int(publish.get("poster_quality") or 3)
    err = _extract_poster(video_dest, poster_dest, time_seconds=poster_time, quality=poster_quality)
    if err:
        errors.append(err)
        if bool(publish.get("fail_on_poster_error", True)):
            return {"success": False, "outputs": [], "metadata": metadata, "errors": errors}

    metadata.update(
        {
            "cluster_id": cluster_id,
            "video_dest": str(video_dest),
            "poster_dest": str(poster_dest),
        }
    )

    published_txt.write_text(
        json.dumps({"success": True, **metadata, "errors": errors}, indent=2, ensure_ascii=True),
        encoding="utf-8",
    )

    return {"success": True, "outputs": [str(published_txt)], "metadata": metadata, "errors": errors}

