"""Reconstruction stage executor (Gen3R)."""

from __future__ import annotations

import base64
from pathlib import Path
from typing import Any

from cyntra.fab.core.stage import StageContext, StageExecutor, StageResult, StageSpec


class ReconstructionStageExecutor(StageExecutor):
    """Executor for reconstruction stages."""

    stage_type = "reconstruction"

    async def execute(self, spec: StageSpec, context: StageContext) -> StageResult:
        stage_dir = context.stage_dir
        stage_dir.mkdir(parents=True, exist_ok=True)

        inputs = _resolve_inputs(spec.inputs, context)
        video_path = _as_path(inputs.get("video"))
        frames = inputs.get("frames") or inputs.get("images") or []
        prompt = spec.params.get("prompt") or inputs.get("prompt") or ""
        remove_far_points = bool(spec.params.get("remove_far_points", True))
        camera_trajectory = spec.params.get("camera_trajectory") or inputs.get("camera_trajectory") or "free"

        if not video_path and not frames:
            return StageResult.failure_result("reconstruction requires video or frames input")

        try:
            from cyntra.fab.gen3r_runpod import Gen3RRunPodManager

            async with Gen3RRunPodManager() as manager:
                endpoint = await manager.ensure_server()
                response = await _run_gen3r(
                    endpoint.url,
                    video_path=video_path,
                    frames=frames,
                    prompt=prompt,
                    camera_trajectory=camera_trajectory,
                    remove_far_points=remove_far_points,
                )
        except Exception as exc:
            return StageResult.failure_result(f"Gen3R reconstruction failed: {exc}")

        ply_path = stage_dir / "reconstruction.ply"
        ply_path.write_bytes(base64.b64decode(response["point_cloud_ply_base64"]))

        outputs = [str(ply_path)]
        video_base64 = response.get("video_base64")
        if video_base64:
            video_path = stage_dir / "reconstruction_preview.mp4"
            video_path.write_bytes(base64.b64decode(video_base64))
            outputs.append(str(video_path))

        metadata = {
            "task": response.get("task"),
            "num_points": response.get("num_points"),
            "endpoint": response.get("endpoint"),
        }

        return StageResult.success_result(outputs=outputs, metadata=metadata)

    def validate_spec(self, spec: StageSpec) -> list[str]:
        return []


def _as_path(value: Any | None) -> Path | None:
    if value is None:
        return None
    path = Path(str(value))
    return path


def _resolve_inputs(inputs: dict[str, Any], context: StageContext) -> dict[str, Any]:
    resolved: dict[str, Any] = {}
    for key, value in inputs.items():
        if isinstance(value, str):
            resolved[key] = _resolve_path(value, context)
        elif isinstance(value, list):
            resolved[key] = [_resolve_path(v, context) for v in value]
        else:
            resolved[key] = value
    return resolved


def _resolve_path(value: Any, context: StageContext) -> Path | Any:
    if not isinstance(value, str):
        return value
    parts = value.split("/", 1)
    if len(parts) == 2 and parts[0] in context.legacy_stage_dirs:
        return context.legacy_stage_dirs[parts[0]] / parts[1]
    return (context.run_dir / value).resolve()


async def _run_gen3r(
    endpoint_url: str,
    *,
    video_path: Path | None,
    frames: list[Any],
    prompt: str,
    camera_trajectory: str,
    remove_far_points: bool,
) -> dict[str, Any]:
    import httpx

    payload: dict[str, Any]
    if video_path:
        payload = {
            "video_base64": base64.b64encode(video_path.read_bytes()).decode("utf-8"),
            "prompt": prompt,
            "remove_far_points": remove_far_points,
        }
        url = f"{endpoint_url.rstrip('/')}/reconstruct_video"
    else:
        frame_paths = [_as_path(frame) for frame in frames if _as_path(frame) is not None]
        if not frame_paths:
            raise ValueError("No frames resolved for reconstruction")
        payload = {
            "first_image_base64": base64.b64encode(frame_paths[0].read_bytes()).decode("utf-8"),
            "last_image_base64": base64.b64encode(frame_paths[-1].read_bytes()).decode("utf-8")
            if len(frame_paths) > 1
            else None,
            "prompt": prompt,
            "camera_trajectory": camera_trajectory,
            "remove_far_points": remove_far_points,
        }
        url = f"{endpoint_url.rstrip('/')}/reconstruct_images"

    async with httpx.AsyncClient(timeout=1800.0) as client:
        response = await client.post(url, json=payload)
        response.raise_for_status()
        data = response.json()
        data["endpoint"] = endpoint_url
        return data
