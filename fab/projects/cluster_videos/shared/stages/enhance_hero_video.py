"""
Enhance Cluster Hero Video (Python stage)

Modes:
- `enhance.mode = none`   -> copy `beauty_video` to `hero.mp4`
- `enhance.mode = polish` -> subtle deterministic ffmpeg polish
- `enhance.mode = depth`  -> depth-guided LTX2 (ComfyUI) re-render, then trim to exact duration

Outputs:
- `hero.mp4` written to `stage_dir`
"""

from __future__ import annotations

import json
import math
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


def _ffprobe() -> str:
    return os.environ.get("FFPROBE_BIN") or "ffprobe"


def _run(cmd: list[str], *, cwd: Path | None = None) -> tuple[int, str]:
    proc = subprocess.run(cmd, cwd=str(cwd) if cwd else None, capture_output=True, text=True)
    out = (proc.stdout or "") + (proc.stderr or "")
    return proc.returncode, out


def _probe_frame_count(video_path: Path) -> int | None:
    cmd = [
        _ffprobe(),
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-count_frames",
        "-show_entries",
        "stream=nb_read_frames",
        "-of",
        "default=nokey=1:noprint_wrappers=1",
        str(video_path),
    ]
    code, out = _run(cmd)
    if code != 0:
        return None
    try:
        value = int((out or "").strip())
        return value if value > 0 else None
    except Exception:
        return None


def _round_up_to_8k_plus_1(value: int) -> int:
    if value <= 1:
        return 1
    k = int(math.ceil((value - 1) / 8.0))
    return (k * 8) + 1


def _make_depth_guide_video(
    *,
    depth_video: Path,
    out_path: Path,
    guide_frames: int,
    fps: int,
    max_input_frames: int | None,
) -> str | None:
    out_path.parent.mkdir(parents=True, exist_ok=True)

    input_frames = _probe_frame_count(depth_video)
    if input_frames is None:
        input_frames = int(max_input_frames) if max_input_frames is not None else None
    if input_frames is None:
        return "DEPTH_GUIDE_FRAME_COUNT_UNKNOWN"

    if max_input_frames is not None:
        input_frames = min(int(input_frames), int(max_input_frames))

    input_frames = max(1, int(input_frames))
    guide_frames = max(1, int(guide_frames))

    if guide_frames == 1:
        indices = [0]
    elif input_frames >= guide_frames:
        indices = [int(i * (input_frames - 1) / (guide_frames - 1)) for i in range(guide_frames)]
    else:
        # Extremely short inputs (shouldn't happen); sample what we have and pad by cloning the last frame.
        indices = list(range(input_frames))

    if not indices:
        return "DEPTH_GUIDE_NO_INDICES"

    select_expr = "+".join(f"eq(n\\,{i})" for i in indices)
    vf = f"select='{select_expr}',setpts=N/FRAME_RATE/TB"

    cmd = [
        _ffmpeg(),
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(depth_video),
        "-vf",
        vf,
        "-frames:v",
        str(int(guide_frames)),
        "-r",
        str(int(fps)),
        "-an",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-preset",
        "veryfast",
        "-crf",
        "18",
        "-movflags",
        "+faststart",
        str(out_path),
    ]
    code, out = _run(cmd)
    if code == 0:
        return None

    # Fallback for the padded case: clone last frame until we hit the requested count.
    if input_frames < guide_frames:
        pad_seconds = float(max(0, guide_frames - input_frames)) / float(max(1, fps))
        cmd2 = [
            _ffmpeg(),
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(depth_video),
            "-vf",
            f"tpad=stop_mode=clone:stop_duration={pad_seconds:.6f}",
            "-frames:v",
            str(int(guide_frames)),
            "-r",
            str(int(fps)),
            "-an",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-preset",
            "veryfast",
            "-crf",
            "18",
            "-movflags",
            "+faststart",
            str(out_path),
        ]
        code2, out2 = _run(cmd2)
        return None if code2 == 0 else (out2.strip() or "FFMPEG_DEPTH_GUIDE_FAILED")

    return out.strip() or "FFMPEG_DEPTH_GUIDE_FAILED"


def _copy_video(src: Path, dst: Path) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dst)


def _loop_video_to_frames(*, input_path: Path, output_path: Path, frames: int, fps: int) -> str | None:
    frames = max(2, int(frames))
    fps = max(1, int(fps))
    output_path.parent.mkdir(parents=True, exist_ok=True)

    cmd = [
        _ffmpeg(),
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-stream_loop",
        "-1",
        "-i",
        str(input_path),
        "-frames:v",
        str(frames),
        "-r",
        str(fps),
        "-vf",
        "scale=trunc(iw/2)*2:trunc(ih/2)*2",
        "-an",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-preset",
        "medium",
        "-crf",
        "18",
        "-movflags",
        "+faststart",
        str(output_path),
    ]
    code, out = _run(cmd)
    return None if code == 0 else (out.strip() or "FFMPEG_LOOP_FAILED")


def _polish_video(
    *,
    input_path: Path,
    output_path: Path,
    strength: float = 0.35,
    brightness: float = 0.0,
    contrast: float = 1.03,
    saturation: float = 1.05,
    tmix_frames: int | None = None,
    tmix_weights: str | None = None,
    deflicker_size: int | None = None,
    deflicker_mode: str | None = None,
) -> str | None:
    # Keep it conservative and deterministic.
    # - `hqdn3d` reduces temporal shimmer (esp. low-sample Cycles noise).
    # - subtle contrast/sat bump for "filmic pop".
    filters: list[str] = [f"hqdn3d={strength}:{strength}:{strength*4}:{strength*4}"]
    if tmix_frames is not None and int(tmix_frames) >= 2:
        frames = int(tmix_frames)
        weights = str(tmix_weights).strip() if tmix_weights is not None else ""
        if not weights:
            weights = " ".join(["1"] * frames)
        filters.append(f"tmix=frames={frames}:weights={weights}")
    if deflicker_size is not None and int(deflicker_size) >= 2:
        mode = str(deflicker_mode or "am").strip().lower()
        if mode not in {"am", "gm", "hm", "qm", "cm", "pm", "median"}:
            mode = "am"
        filters.append(f"deflicker=s={int(deflicker_size)}:m={mode}")

    filters.append(f"eq=brightness={brightness}:contrast={contrast}:saturation={saturation}")
    vf = ",".join(filters)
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
        deflicker_size = enhance.get("polish_deflicker_size")
        deflicker_mode = enhance.get("polish_deflicker_mode")
        err = _polish_video(
            input_path=beauty_video,
            output_path=hero_out,
            strength=float(enhance.get("polish_strength", 0.35)),
            brightness=float(enhance.get("polish_brightness", 0.0)),
            contrast=float(enhance.get("polish_contrast", 1.03)),
            saturation=float(enhance.get("polish_saturation", 1.05)),
            tmix_frames=int(enhance.get("polish_tmix_frames")) if enhance.get("polish_tmix_frames") is not None else None,
            tmix_weights=str(enhance.get("polish_tmix_weights")) if enhance.get("polish_tmix_weights") is not None else None,
            deflicker_size=int(deflicker_size) if deflicker_size is not None else None,
            deflicker_mode=str(deflicker_mode) if deflicker_mode is not None else None,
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

    # Depth-guided LTX2 via ComfyUI
    duration_seconds = float(hero.get("duration_seconds") or 30)
    target_frames = max(2, int(duration_seconds * fps))

    try:
        _ensure_kernel_on_path()
        from cyntra.fab.comfyui_client import ComfyUIClient, ComfyUIConfig  # type: ignore
    except Exception as exc:
        errors.append(f"ComfyUI client import failed: {type(exc).__name__}: {exc}")
        _loop_video_to_frames(input_path=beauty_video, output_path=hero_out, frames=target_frames, fps=fps)
        metadata["fallback"] = "loop_beauty"
        return {"success": True, "outputs": [str(hero_out)], "metadata": metadata, "errors": errors}

    host = str(os.environ.get("COMFYUI_HOST") or "localhost")
    port = int(os.environ.get("COMFYUI_PORT") or 8188)
    timeout_seconds = int(os.environ.get("COMFYUI_TIMEOUT_SECONDS") or 1800)
    base_url = os.environ.get("COMFYUI_BASE_URL")

    repo_root = _find_repo_root(Path(__file__).resolve())
    workflow_path = repo_root / "fab" / "pipeline" / "workflows" / "comfyui" / "video" / "ltx2_depth_control.json"
    if not workflow_path.exists():
        _loop_video_to_frames(input_path=beauty_video, output_path=hero_out, frames=target_frames, fps=fps)
        return {
            "success": True,
            "outputs": [str(hero_out)],
            "metadata": {"mode": "none"},
            "errors": [f"LTX2 depth workflow not found: {workflow_path}; looped beauty"],
        }

    width, height = _parse_resolution(hero.get("depth_resolution"), default=(1024, 576))

    prompt = str(enhance.get("prompt") or "")
    negative_prompt = str(enhance.get("negative_prompt") or "")
    steps = int(enhance.get("steps") or 30)
    cfg = float(enhance.get("cfg") or 3.5)
    base_seed = int(enhance.get("seed") or 42)
    control_strength = float(enhance.get("control_strength") or 1.0)

    # LTX2 uses a temporally-downsampled latent sequence. Empirically with LTX2, output frames = length * 9.
    # LTX expects lengths of (8k + 1). For a 30s @ 24fps target (720 frames), the smallest valid length is 81.
    frames_per_length = int(enhance.get("ltx_frames_per_length") or 9)
    if frames_per_length < 1:
        frames_per_length = 9
    min_length = int((target_frames + frames_per_length - 1) // frames_per_length)
    ltx_length = _round_up_to_8k_plus_1(max(9, min_length))

    if base_url:
        client = ComfyUIClient(ComfyUIConfig(endpoint=str(base_url), timeout_seconds=timeout_seconds))
    else:
        client = ComfyUIClient(ComfyUIConfig(host=host, port=port, timeout_seconds=timeout_seconds))

    intermediates_dir = stage_dir / "intermediates"
    intermediates_dir.mkdir(parents=True, exist_ok=True)

    depth_guide = intermediates_dir / "depth_guide.mp4"
    err = _make_depth_guide_video(
        depth_video=depth_video,
        out_path=depth_guide,
        guide_frames=int(ltx_length),
        fps=fps,
        max_input_frames=int(target_frames),
    )
    if err:
        errors.append(err)
        _loop_video_to_frames(input_path=beauty_video, output_path=hero_out, frames=target_frames, fps=fps)
        metadata["fallback"] = "loop_beauty"
        return {"success": True, "outputs": [str(hero_out)], "metadata": metadata, "errors": errors}

    raw_out = intermediates_dir / "ltx2_raw.mp4"
    try:
        _run_ltx2_depth_segment(
            client=client,
            workflow_path=workflow_path,
            depth_video=depth_guide,
            out_path=raw_out,
            prompt=prompt,
            negative_prompt=negative_prompt,
            width=int(width),
            height=int(height),
            fps=fps,
            length=int(ltx_length),
            skip_first_frames=0,
            steps=steps,
            cfg=cfg,
            seed=int(base_seed),
            control_strength=control_strength,
        )
    except Exception as exc:
        errors.append(f"ComfyUI depth enhancement failed: {type(exc).__name__}: {exc}")
        _loop_video_to_frames(input_path=beauty_video, output_path=hero_out, frames=target_frames, fps=fps)
        metadata["fallback"] = "loop_beauty"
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
        str(raw_out),
        "-frames:v",
        str(int(target_frames)),
        "-vf",
        f"scale={target_w}:{target_h}:flags=lanczos",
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
        "-movflags",
        "+faststart",
        str(hero_out),
    ]
    code, out = _run(cmd)
    if code != 0:
        errors.append(out.strip() or "FFMPEG_UPSCALE_FAILED")
        _loop_video_to_frames(input_path=beauty_video, output_path=hero_out, frames=target_frames, fps=fps)
        metadata["fallback"] = "loop_beauty"
    else:
        metadata.update(
            {
                "mode": "depth",
                "target_frames": target_frames,
                "ltx_length": int(ltx_length),
                "ltx_frames_per_length": int(frames_per_length),
                "host": host,
                "port": port,
            }
        )

    # Cleanup heavy intermediates unless explicitly requested.
    if not bool(enhance.get("keep_intermediates", False)):
        shutil.rmtree(intermediates_dir, ignore_errors=True)

    return {"success": True, "outputs": [str(hero_out)], "metadata": metadata, "errors": errors}
