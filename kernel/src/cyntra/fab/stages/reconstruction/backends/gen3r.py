"""Gen3R reconstruction backend."""

from __future__ import annotations

import base64
from pathlib import Path
from typing import Any

from cyntra.fab.core.backend import HardwareRequirements
from cyntra.fab.gen3r_runpod import Gen3RRunPodManager
from cyntra.fab.stages.reconstruction.output import ReconstructionOutput


class Gen3RBackend:
    name = "gen3r"
    requirements = HardwareRequirements(vram_gb=24.0)

    async def execute(self, inputs: dict[str, Any], output_dir: Path, params: dict[str, Any]) -> ReconstructionOutput:
        video_path = inputs.get("video")
        frames = inputs.get("frames") or inputs.get("images") or []
        prompt = params.get("prompt", "")
        camera_trajectory = params.get("camera_trajectory", "free")
        remove_far_points = bool(params.get("remove_far_points", True))

        if not video_path and not frames:
            return ReconstructionOutput(success=False, errors=["No input video or frames provided"])

        async with Gen3RRunPodManager() as manager:
            endpoint = await manager.ensure_server()
            response = await _run_gen3r(
                endpoint.url,
                video_path=Path(video_path) if video_path else None,
                frames=frames,
                prompt=prompt,
                camera_trajectory=camera_trajectory,
                remove_far_points=remove_far_points,
            )

        output_dir.mkdir(parents=True, exist_ok=True)
        ply_path = output_dir / "reconstruction.ply"
        ply_path.write_bytes(base64.b64decode(response["point_cloud_ply_base64"]))

        return ReconstructionOutput(
            success=True,
            point_cloud=ply_path,
            metadata={"task": response.get("task"), "num_points": response.get("num_points")},
        )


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
        frame_paths = [Path(str(frame)) for frame in frames]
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
        return response.json()

