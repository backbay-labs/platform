"""
Enhance Cluster Hero Video (Python stage)

Modes:
- `enhance.mode = none`   -> copy `beauty_video` to `hero.mp4`
- `enhance.mode = polish` -> subtle deterministic ffmpeg polish
- `enhance.mode = depth`  -> depth-guided LTX2 (ComfyUI) re-render in segments, then stitch

Outputs:
- `hero.mp4` written to `stage_dir`
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any, Dict, Mapping


def _find_repo_root(start: Path) -> Path:
    for candidate in [start.resolve(), *start.resolve().parents]:
        if (candidate / ".git").exists():
            return candidate
    return start.resolve()


def _ensure_kernel_on_path() -> None:
    # When this script is imported via StageExecutor, PYTHONPATH may not include kernel/src.
    try:
        import cyntra  # noqa: F401
        return
    except Exception:
        pass

    repo_root = _find_repo_root(Path(__file__).resolve())
    kernel_src = repo_root / "kernel" / "src"
    sys.path.insert(0, str(kernel_src))


def _ffmpeg() -> str:
    return os.environ.get("FFMPEG_BIN") or "ffmpeg"


def _run(cmd: list[str], *, cwd: Path | None = None) -> tuple[int, str]:
    proc = subprocess.run(cmd, cwd=str(cwd) if cwd else None, capture_output=True, text=True)
    out = (proc.stdout or "") + (proc.stderr or "")
    return proc.returncode, out


def _copy_video(src: Path, dst: Path) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dst)


def _polish_video(
    *,
    input_path: Path,
    output_path: Path,
    strength: float = 0.35,
    contrast: float = 1.03,
    saturation: float = 1.05,
) -> str | None:
    # Keep it conservative and deterministic.
    # - `hqdn3d` reduces temporal shimmer (esp. low-sample Cycles noise).
    # - subtle contrast/sat bump for "filmic pop".
    vf = (
        f"hqdn3d={strength}:{strength}:{strength*4}:{strength*4},"
        f"eq=contrast={contrast}:saturation={saturation}"
    )
    cmd = [
        _ffmpeg(),
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(input_path),
        "-vf",
        vf,
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-preset",
        "medium",
        "-crf",
        "18",
        str(output_path),
    ]
    code, out = _run(cmd)
    return None if code == 0 else out.strip() or "FFMPEG_FAILED"


def _load_workflow(path: Path) -> dict[str, Any]:
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise RuntimeError(f"Invalid workflow JSON (expected object): {path}")

    # Exported ComfyUI workflows sometimes include top-level metadata keys
    # (e.g. `_comment`) that are not real nodes and will be rejected.
    return {
        str(node_id): node
        for node_id, node in data.items()
        if isinstance(node, dict) and "class_type" in node
    }


def _download_first_output_mp4(history_entry: dict[str, Any], node_id: str) -> tuple[str, str, str]:
    outputs = history_entry.get("outputs")
    if not isinstance(outputs, dict):
        raise RuntimeError("ComfyUI history missing outputs")
    node_out = outputs.get(str(node_id))
    if not isinstance(node_out, dict):
        raise RuntimeError(f"ComfyUI history missing node output: {node_id}")

    for key in ("videos", "gifs", "images"):
        items = node_out.get(key)
        if isinstance(items, list) and items and isinstance(items[0], dict) and "filename" in items[0]:
            filename = str(items[0].get("filename") or "")
            subfolder = str(items[0].get("subfolder") or "")
            file_type = str(items[0].get("type") or "output")
            if not filename:
                continue
            return filename, subfolder, file_type

    raise RuntimeError(f"ComfyUI node {node_id} produced no downloadable outputs")


def _run_ltx2_depth_segment(
    *,
    client: Any,
    workflow_path: Path,
    depth_video: Path,
    out_path: Path,
    prompt: str,
    negative_prompt: str,
    width: int,
    height: int,
    fps: int,
    length: int,
    skip_first_frames: int,
    steps: int,
    cfg: float,
    seed: int,
    control_strength: float,
) -> None:
    workflow = _load_workflow(workflow_path)

    # Upload depth video and patch workflow
    uploaded_name = client.upload_file(depth_video)

    # Node IDs from `ltx2_depth_control.json`
    workflow["5"]["inputs"]["video"] = uploaded_name
    workflow["5"]["inputs"]["force_rate"] = int(fps)
    workflow["5"]["inputs"]["custom_width"] = int(width)
    workflow["5"]["inputs"]["custom_height"] = int(height)
    workflow["5"]["inputs"]["frame_load_cap"] = int(length)
    workflow["5"]["inputs"]["skip_first_frames"] = int(skip_first_frames)
    workflow["5"]["inputs"]["select_every_nth"] = 1

    workflow["6"]["inputs"]["width"] = int(width)
    workflow["6"]["inputs"]["height"] = int(height)

    workflow["10"]["inputs"]["text"] = str(prompt)
    workflow["11"]["inputs"]["text"] = str(negative_prompt)
    workflow["15"]["inputs"]["strength"] = float(control_strength)

    workflow["20"]["inputs"]["width"] = int(width)
    workflow["20"]["inputs"]["height"] = int(height)
    workflow["20"]["inputs"]["length"] = int(length)

    workflow["25"]["inputs"]["steps"] = int(steps)
    workflow["25"]["inputs"]["cfg"] = float(cfg)
    workflow["25"]["inputs"]["seed"] = int(seed)

    workflow["35"]["inputs"]["frame_rate"] = int(fps)
    workflow["35"]["inputs"]["filename_prefix"] = out_path.stem

    prompt_id = client.queue_prompt(workflow)
    history = client.wait_for_history(prompt_id)
    history_entry = history.get(prompt_id) if isinstance(history, dict) else None
    if not isinstance(history_entry, dict):
        history_entry = history if isinstance(history, dict) else None
    if not isinstance(history_entry, dict):
        raise RuntimeError("Unexpected ComfyUI history response")

    filename, subfolder, file_type = _download_first_output_mp4(history_entry, node_id="35")
    data = client.download_view(filename=filename, subfolder=subfolder, file_type=file_type)
    out_path.write_bytes(data)


def _extract_frames(video_path: Path, frames_dir: Path) -> str | None:
    frames_dir.mkdir(parents=True, exist_ok=True)
    cmd = [
        _ffmpeg(),
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(video_path),
        str(frames_dir / "frame_%06d.png"),
    ]
    code, out = _run(cmd)
    return None if code == 0 else out.strip() or "FFMPEG_EXTRACT_FAILED"


def _stitch_frames_to_video(frames: list[Path], output_path: Path, fps: int) -> str | None:
    if not frames:
        return "NO_FRAMES_TO_STITCH"
    list_path = output_path.parent / "frames.txt"
    with list_path.open("w", encoding="utf-8") as f:
        for frame in frames:
            f.write(f"file '{frame.resolve()}'\n")
    cmd = [
        _ffmpeg(),
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        str(list_path),
        "-r",
        str(int(fps)),
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-preset",
        "medium",
        "-crf",
        "18",
        "-vf",
        "scale=trunc(iw/2)*2:trunc(ih/2)*2",
        str(output_path),
    ]
    code, out = _run(cmd)
    return None if code == 0 else out.strip() or "FFMPEG_STITCH_FAILED"


def _parse_resolution(value: Any, *, default: tuple[int, int]) -> tuple[int, int]:
    if isinstance(value, (list, tuple)) and len(value) == 2:
        try:
            return int(value[0]), int(value[1])
        except Exception:
            return default
    if isinstance(value, str) and value.strip():
        m = re.match(r"^\\s*(\\d+)\\s*[x, ]\\s*(\\d+)\\s*$", value)
        if m:
            try:
                return int(m.group(1)), int(m.group(2))
            except Exception:
                return default
    return default


def execute(
    *,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Any],
    params: Dict[str, Any],
    manifest: Dict[str, Any],
) -> Dict[str, Any]:
    errors: list[str] = []
    metadata: dict[str, Any] = {}

    stage_dir.mkdir(parents=True, exist_ok=True)
    hero_out = stage_dir / "hero.mp4"

    beauty_video = inputs.get("beauty_video")
    depth_video = inputs.get("depth_video")
    if not isinstance(beauty_video, Path) or not beauty_video.exists():
        return {"success": False, "outputs": [], "metadata": {}, "errors": ["Missing beauty_video input"]}
    if not isinstance(depth_video, Path) or not depth_video.exists():
        depth_video = None

    hero = params.get("hero") or {}
    enhance = params.get("enhance") or {}
    if not isinstance(hero, dict):
        hero = {}
    if not isinstance(enhance, dict):
        enhance = {}

    mode = str(enhance.get("mode", "none")).strip().lower()
    fps = int((hero.get("fps") or 24))

    # Always succeed with a reasonable fallback.
    if mode in ("", "none"):
        _copy_video(beauty_video, hero_out)
        return {"success": True, "outputs": [str(hero_out)], "metadata": {"mode": "none"}, "errors": []}

    if mode == "polish":
        err = _polish_video(
            input_path=beauty_video,
            output_path=hero_out,
            strength=float(enhance.get("polish_strength", 0.35)),
            contrast=float(enhance.get("polish_contrast", 1.03)),
            saturation=float(enhance.get("polish_saturation", 1.05)),
        )
        if err:
            errors.append(err)
            _copy_video(beauty_video, hero_out)
            metadata["fallback"] = "copy_beauty"
        else:
            metadata["mode"] = "polish"
        return {"success": True, "outputs": [str(hero_out)], "metadata": metadata, "errors": errors}

    if mode != "depth" or depth_video is None:
        _copy_video(beauty_video, hero_out)
        return {"success": True, "outputs": [str(hero_out)], "metadata": {"mode": "none"}, "errors": ["Depth mode requested but depth_video missing; copied beauty"]}

    # Depth-guided LTX2 via ComfyUI (segmented for 30s)
    try:
        _ensure_kernel_on_path()
        from cyntra.fab.comfyui_client import ComfyUIClient, ComfyUIConfig  # type: ignore
    except Exception as exc:
        errors.append(f"ComfyUI client import failed: {type(exc).__name__}: {exc}")
        _copy_video(beauty_video, hero_out)
        metadata["fallback"] = "copy_beauty"
        return {"success": True, "outputs": [str(hero_out)], "metadata": metadata, "errors": errors}

    host = str(os.environ.get("COMFYUI_HOST") or "localhost")
    port = int(os.environ.get("COMFYUI_PORT") or 8188)
    timeout_seconds = int(os.environ.get("COMFYUI_TIMEOUT_SECONDS") or 1800)
    base_url = os.environ.get("COMFYUI_BASE_URL")

    repo_root = _find_repo_root(Path(__file__).resolve())
    workflow_path = repo_root / "fab" / "pipeline" / "workflows" / "comfyui" / "video" / "ltx2_depth_control.json"
    if not workflow_path.exists():
        _copy_video(beauty_video, hero_out)
        return {
            "success": True,
            "outputs": [str(hero_out)],
            "metadata": {"mode": "none"},
            "errors": [f"LTX2 depth workflow not found: {workflow_path}; copied beauty"],
        }

    width, height = _parse_resolution(hero.get("depth_resolution"), default=(1024, 576))

    prompt = str(enhance.get("prompt") or "")
    negative_prompt = str(enhance.get("negative_prompt") or "")
    steps = int(enhance.get("steps") or 30)
    cfg = float(enhance.get("cfg") or 3.5)
    base_seed = int(enhance.get("seed") or 42)
    control_strength = float(enhance.get("control_strength") or 1.0)

    # 30s @ 24fps = 720 frames. LTX2 expects lengths of (8k + 1).
    total_frames = int((hero.get("duration_seconds") or 30) * fps)
    seg_len = int(enhance.get("segment_length") or 241)  # 241 = 8*30 + 1
    if seg_len < 9:
        seg_len = 241

    starts = [0, seg_len - 1, max(0, total_frames - seg_len)]
    overlap12 = 1
    end2 = starts[1] + seg_len - 1
    overlap23 = max(0, end2 - starts[2] + 1)
    drops = [0, overlap12, overlap23]

    if base_url:
        client = ComfyUIClient(ComfyUIConfig(endpoint=str(base_url), timeout_seconds=timeout_seconds))
    else:
        client = ComfyUIClient(ComfyUIConfig(host=host, port=port, timeout_seconds=timeout_seconds))

    seg_dir = stage_dir / "segments"
    frames_root = stage_dir / "segments_frames"
    if seg_dir.exists():
        shutil.rmtree(seg_dir)
    if frames_root.exists():
        shutil.rmtree(frames_root)
    seg_dir.mkdir(parents=True, exist_ok=True)
    frames_root.mkdir(parents=True, exist_ok=True)

    seg_paths: list[Path] = []
    try:
        for idx, start in enumerate(starts):
            seg_path = seg_dir / f"seg_{idx:02d}.mp4"
            seg_seed = base_seed + int(start)
            _run_ltx2_depth_segment(
                client=client,
                workflow_path=workflow_path,
                depth_video=depth_video,
                out_path=seg_path,
                prompt=prompt,
                negative_prompt=negative_prompt,
                width=int(width),
                height=int(height),
                fps=fps,
                length=seg_len,
                skip_first_frames=int(start),
                steps=steps,
                cfg=cfg,
                seed=seg_seed,
                control_strength=control_strength,
            )
            seg_paths.append(seg_path)
    except Exception as exc:
        errors.append(f"ComfyUI depth enhancement failed: {type(exc).__name__}: {exc}")
        _copy_video(beauty_video, hero_out)
        metadata["fallback"] = "copy_beauty"
        return {"success": True, "outputs": [str(hero_out)], "metadata": metadata, "errors": errors}

    # Extract frames and stitch with overlap drops.
    stitched_frames: list[Path] = []
    for idx, seg_path in enumerate(seg_paths):
        seg_frames = frames_root / f"seg_{idx:02d}"
        err = _extract_frames(seg_path, seg_frames)
        if err:
            errors.append(err)
            break
        frames = sorted(seg_frames.glob("frame_*.png"))
        drop = int(drops[idx])
        stitched_frames.extend(frames[drop:])

    stitched_mp4 = stage_dir / "stitched.mp4"
    err = _stitch_frames_to_video(stitched_frames, stitched_mp4, fps=fps)
    if err:
        errors.append(err)
        _copy_video(beauty_video, hero_out)
        metadata["fallback"] = "copy_beauty"
        return {"success": True, "outputs": [str(hero_out)], "metadata": metadata, "errors": errors}

    # Upscale to hero resolution for the web UI.
    target_res = hero.get("resolution") or [1920, 1080]
    try:
        target_w = int(target_res[0])
        target_h = int(target_res[1])
    except Exception:
        target_w, target_h = 1920, 1080

    cmd = [
        _ffmpeg(),
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(stitched_mp4),
        "-vf",
        f"scale={target_w}:{target_h}:flags=lanczos",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-preset",
        "medium",
        "-crf",
        "18",
        str(hero_out),
    ]
    code, out = _run(cmd)
    if code != 0:
        errors.append(out.strip() or "FFMPEG_UPSCALE_FAILED")
        _copy_video(beauty_video, hero_out)
        metadata["fallback"] = "copy_beauty"
    else:
        metadata.update(
            {
                "mode": "depth",
                "segments": [{"start": s, "length": seg_len, "drop": d} for s, d in zip(starts, drops)],
                "host": host,
                "port": port,
            }
        )

    # Cleanup heavy intermediates unless explicitly requested.
    if not bool(enhance.get("keep_intermediates", False)):
        shutil.rmtree(seg_dir, ignore_errors=True)
        shutil.rmtree(frames_root, ignore_errors=True)
        stitched_mp4.unlink(missing_ok=True)  # type: ignore[arg-type]

    return {"success": True, "outputs": [str(hero_out)], "metadata": metadata, "errors": errors}
