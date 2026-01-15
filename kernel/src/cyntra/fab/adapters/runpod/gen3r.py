"""
Gen3R RunPod Manager - Auto-scaling GPU pods for video-to-3D reconstruction.

Manages the lifecycle of Gen3R inference servers on RunPod for converting
WorldPlay video captures into 3D geometry (point clouds, depth maps, poses).

Usage:
    from cyntra.fab.gen3r_runpod import Gen3RRunPodManager

    async with Gen3RRunPodManager() as manager:
        endpoint = await manager.ensure_server()
        # endpoint.url = "http://localhost:18082"
        # POST video/images → get point cloud PLY

Important Notes:
    - Fixed 560×560 resolution (auto resize/crop applied)
    - Must use local checkpoint path (from_pretrained broken for HF remote)
    - Output is point cloud PLY (needs Blender meshing stage for GLB)
    - Trained on H20 96GB but inference works on smaller GPUs

References:
    - GitHub: https://github.com/JaceyHuang/Gen3R
    - HuggingFace: https://huggingface.co/JaceyH919/Gen3R
    - Paper: https://arxiv.org/abs/2601.04090
    - Project: https://xdimlab.github.io/Gen3R/
"""

from __future__ import annotations

import asyncio
import contextlib
import os
import time
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

import httpx
import structlog

from .manager import (
    PodStatus,
    RunPodAPIError,
    RunPodConfig,
    RunPodError,
    RunPodManager,
    TunnelInfo,
)

logger = structlog.get_logger(__name__)


# =============================================================================
# CONFIGURATION
# =============================================================================


@dataclass
class Gen3RPodConfig:
    """Configuration for Gen3R video-to-3D reconstruction pods."""

    # GPU selection (in order of preference)
    # Trained on H20 96GB but inference works on smaller GPUs
    gpu_types: list[str] = field(
        default_factory=lambda: [
            "NVIDIA A100 80GB PCIe",  # Best: plenty of VRAM
            "NVIDIA A100-SXM4-80GB",  # Also great
            "NVIDIA A100-SXM4-40GB",  # Should work for inference
            "NVIDIA H100 80GB HBM3",  # Premium option
            "NVIDIA RTX A6000",  # 48GB, worth trying
            "NVIDIA A10G",  # 24GB budget option
        ]
    )

    # Resources
    volume_gb: int = 100  # Gen3R checkpoint + VGGT
    container_disk_gb: int = 50

    # Docker image (CUDA 12.9 + PyTorch 2.6.0 + Ubuntu 22.04)
    docker_image: str = "runpod/pytorch:1.0.3-cu1290-torch260-ubuntu2204"

    # Service port (8082 to avoid RunPod's nginx on 8081)
    server_port: int = 8082
    local_port: int = 18082

    # Lifecycle
    idle_timeout_minutes: int = 30
    max_lifetime_hours: int = 8
    startup_timeout_seconds: int = 1200  # 20 min for model downloads

    # Naming
    pod_name_prefix: str = "gen3r-recon"

    # Model resolution (fixed)
    resolution: int = 560


# =============================================================================
# SETUP SCRIPTS
# =============================================================================


GEN3R_SETUP_SCRIPT = """#!/bin/bash
set -e

echo "=== Setting up Gen3R Environment ==="

# Install system dependencies
apt-get update && apt-get install -y git-lfs ffmpeg

# Create workspace
mkdir -p /workspace/models /workspace/cache /workspace/outputs

# Clone Gen3R repository
echo "=== Cloning Gen3R ==="
cd /workspace
if [ ! -d "Gen3R" ]; then
    git clone https://github.com/JaceyHuang/Gen3R.git
    cd Gen3R
else
    cd Gen3R
    git pull || true
fi

# Install Python dependencies
echo "=== Installing dependencies ==="
pip install --upgrade pip
pip install -r requirements.txt

# Install FastAPI server dependencies
pip install fastapi uvicorn python-multipart aiofiles

echo "=== Setup complete! ==="
"""


GEN3R_DOWNLOAD_SCRIPT = """#!/bin/bash
set -e

echo "=== Downloading Gen3R Checkpoint ==="

cd /workspace/Gen3R

# Download checkpoint from HuggingFace using git lfs
# Note: from_pretrained() is broken, must use local path
if [ ! -d "checkpoints" ] || [ ! -f "checkpoints/model.safetensors" ]; then
    echo "Downloading Gen3R checkpoint from HuggingFace..."
    git lfs install
    git clone https://huggingface.co/JaceyH919/Gen3R ./checkpoints
else
    echo "Checkpoint already exists"
fi

echo "=== Checkpoint downloaded! ==="
"""


GEN3R_SERVER_SCRIPT = '''#!/usr/bin/env python3
"""Gen3R Inference Server for Fab Reconstruction Pipeline.

Provides endpoints for video/image to 3D point cloud reconstruction.
Supports three modes:
- 1view: Single image to 3D
- 2view: First-last frames to 3D
- allview: Full video reconstruction
"""

import asyncio
import base64
import io
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Optional, Literal

import torch
from fastapi import FastAPI, HTTPException, BackgroundTasks
from pydantic import BaseModel
import uvicorn

# Add Gen3R to path
sys.path.insert(0, "/workspace/Gen3R")

app = FastAPI(
    title="Gen3R Server",
    description="Video/image to 3D point cloud reconstruction",
)

# Global state
model_loaded = False
inference_lock = asyncio.Lock()


class ReconstructionRequest(BaseModel):
    """Request for video/image to 3D reconstruction."""
    # Task type
    task: Literal["1view", "2view", "allview"] = "allview"

    # Input data (base64 encoded)
    frames_base64: list[str]  # For 1view/2view: images; for allview: video frames or single video
    is_video: bool = False  # True if frames_base64[0] is a video file

    # Optional prompt
    prompt: str = ""

    # Camera trajectory
    # Options: "free", "zoom_in", "zoom_out", "arc_left", "arc_right",
    #          "translate_up", "translate_down", or JSON camera params
    cameras: str = "free"

    # Processing options
    remove_far_points: bool = True


class ReconstructionResponse(BaseModel):
    """Response with reconstructed 3D data."""
    point_cloud_ply_base64: str  # PLY format point cloud
    video_base64: Optional[str] = None  # Generated video if applicable
    num_points: int
    task: str


@app.on_event("startup")
async def startup():
    """Initialize server and check for checkpoint."""
    global model_loaded

    checkpoint_path = Path("/workspace/Gen3R/checkpoints")
    if checkpoint_path.exists() and (checkpoint_path / "config.json").exists():
        model_loaded = True
        print("Gen3R checkpoint found, server ready!")
    else:
        print("Warning: Gen3R checkpoint not found. Run download script first.")
        model_loaded = False


@app.get("/health")
async def health():
    """Health check endpoint."""
    gpu_info = {}
    if torch.cuda.is_available():
        gpu_info = {
            "gpu": torch.cuda.get_device_name(0),
            "vram_total_gb": torch.cuda.get_device_properties(0).total_memory / 1e9,
            "vram_free_gb": (torch.cuda.get_device_properties(0).total_memory -
                           torch.cuda.memory_allocated(0)) / 1e9,
        }

    return {
        "status": "healthy" if model_loaded else "degraded",
        "model": "gen3r",
        "model_loaded": model_loaded,
        "resolution": 560,
        "tasks": ["1view", "2view", "allview"],
        **gpu_info,
    }


@app.post("/reconstruct", response_model=ReconstructionResponse)
async def reconstruct(request: ReconstructionRequest):
    """Reconstruct 3D point cloud from images/video."""
    if not model_loaded:
        raise HTTPException(status_code=503, detail="Model checkpoint not loaded")

    async with inference_lock:
        with tempfile.TemporaryDirectory() as tmpdir:
            tmpdir = Path(tmpdir)

            # Save input frames/video
            frame_paths = []
            if request.is_video:
                # Single video file
                video_path = tmpdir / "input.mp4"
                video_data = base64.b64decode(request.frames_base64[0])
                video_path.write_bytes(video_data)
                frame_paths = [str(video_path)]
            else:
                # Individual frames
                for i, frame_b64 in enumerate(request.frames_base64):
                    frame_data = base64.b64decode(frame_b64)
                    frame_path = tmpdir / f"frame_{i:04d}.png"
                    frame_path.write_bytes(frame_data)
                    frame_paths.append(str(frame_path))

            # Save prompt if provided
            prompt_file = tmpdir / "prompts.txt"
            prompt_file.write_text(request.prompt or "A 3D scene")

            # Build inference command
            output_dir = tmpdir / "output"
            output_dir.mkdir()

            cmd = [
                "python", "infer.py",
                "--pretrained_model_name_or_path", "./checkpoints",
                "--task", request.task,
                "--prompts", str(prompt_file),
                "--frame_path", *frame_paths,
                "--cameras", request.cameras,
                "--output_dir", str(output_dir),
            ]

            if request.remove_far_points:
                cmd.append("--remove_far_points")

            # Run inference
            try:
                result = subprocess.run(
                    cmd,
                    cwd="/workspace/Gen3R",
                    capture_output=True,
                    text=True,
                    timeout=900,  # 15 minute timeout
                    env={**os.environ, "CUDA_VISIBLE_DEVICES": "0"},
                )

                if result.returncode != 0:
                    error_msg = result.stderr[-2000:] if result.stderr else "Unknown error"
                    raise HTTPException(
                        status_code=500,
                        detail=f"Inference failed: {error_msg}"
                    )

            except subprocess.TimeoutExpired:
                raise HTTPException(status_code=504, detail="Inference timed out")

            # Find output files
            ply_files = list(output_dir.glob("**/*.ply"))
            if not ply_files:
                raise HTTPException(status_code=500, detail="No point cloud generated")

            ply_path = ply_files[0]
            ply_base64 = base64.b64encode(ply_path.read_bytes()).decode()

            # Check for generated video
            video_base64 = None
            video_files = list(output_dir.glob("**/*.mp4"))
            if video_files:
                video_base64 = base64.b64encode(video_files[0].read_bytes()).decode()

            # Count points (rough estimate from file size)
            num_points = ply_path.stat().st_size // 50  # Approximate

            return ReconstructionResponse(
                point_cloud_ply_base64=ply_base64,
                video_base64=video_base64,
                num_points=num_points,
                task=request.task,
            )


@app.post("/reconstruct_video")
async def reconstruct_video(
    video_base64: str,
    prompt: str = "",
    remove_far_points: bool = True,
):
    """Convenience endpoint for video reconstruction (allview task)."""
    request = ReconstructionRequest(
        task="allview",
        frames_base64=[video_base64],
        is_video=True,
        prompt=prompt,
        cameras="free",  # Camera estimated from video
        remove_far_points=remove_far_points,
    )
    return await reconstruct(request)


@app.post("/reconstruct_images")
async def reconstruct_images(
    first_image_base64: str,
    last_image_base64: Optional[str] = None,
    prompt: str = "",
    camera_trajectory: str = "zoom_out",
    remove_far_points: bool = True,
):
    """Convenience endpoint for image-based reconstruction."""
    if last_image_base64:
        task = "2view"
        frames = [first_image_base64, last_image_base64]
    else:
        task = "1view"
        frames = [first_image_base64]

    request = ReconstructionRequest(
        task=task,
        frames_base64=frames,
        is_video=False,
        prompt=prompt,
        cameras=camera_trajectory,
        remove_far_points=remove_far_points,
    )
    return await reconstruct(request)


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8082)
'''


START_GEN3R_SCRIPT = """#!/bin/bash
set -e

echo "Starting Gen3R Server..."

# Set environment variables
export HF_HOME=/workspace/models
export TRANSFORMERS_CACHE=/workspace/models

cd /workspace/Gen3R

# Start the server
python /workspace/serve_gen3r.py &
SERVER_PID=$!

echo "Gen3R server started with PID: $SERVER_PID"

# Wait for server
wait $SERVER_PID
"""


# =============================================================================
# ENDPOINT
# =============================================================================


@dataclass
class Gen3REndpoint:
    """Active Gen3R reconstruction endpoint."""

    pod_id: str
    url: str
    tunnel: TunnelInfo | None = None
    created_at: datetime = field(default_factory=datetime.now)
    last_used_at: datetime = field(default_factory=datetime.now)
    is_healthy: bool = False
    gpu_type: str = ""
    vram_gb: float = 0.0

    def mark_used(self) -> None:
        """Mark endpoint as recently used."""
        self.last_used_at = datetime.now()

    @property
    def idle_seconds(self) -> float:
        """Seconds since last use."""
        return (datetime.now() - self.last_used_at).total_seconds()

    @property
    def age_seconds(self) -> float:
        """Seconds since creation."""
        return (datetime.now() - self.created_at).total_seconds()


# =============================================================================
# MANAGER
# =============================================================================


class Gen3RRunPodManager:
    """
    Manages Gen3R video-to-3D reconstruction servers on RunPod.

    Provides automatic pod lifecycle management:
    - Creates GPU pods on demand with Gen3R inference server
    - Establishes SSH tunnels for secure local access
    - Monitors idle time and shuts down unused pods
    - Handles pod recovery on failure

    Part of the Fab pipeline: concept art → WorldPlay capture → Gen3R → Godot
    """

    def __init__(
        self,
        runpod_config: RunPodConfig | None = None,
        gen3r_config: Gen3RPodConfig | None = None,
    ):
        self.runpod_config = runpod_config or RunPodConfig.from_env()
        self.gen3r_config = gen3r_config or Gen3RPodConfig()

        self._manager: RunPodManager | None = None
        self._active_endpoint: Gen3REndpoint | None = None
        self._shutdown_task: asyncio.Task | None = None
        self._lock = asyncio.Lock()

    async def __aenter__(self) -> Gen3RRunPodManager:
        await self._ensure_manager()
        return self

    async def __aexit__(self, *args: Any) -> None:
        await self.close()

    async def _ensure_manager(self) -> RunPodManager:
        """Ensure RunPod manager is initialized."""
        if self._manager is None:
            self._manager = RunPodManager(self.runpod_config)
            await self._manager.__aenter__()
        return self._manager

    async def close(self) -> None:
        """Clean up resources."""
        if self._shutdown_task and not self._shutdown_task.done():
            self._shutdown_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._shutdown_task

        if self._manager is not None:
            await self._manager.close()
            self._manager = None

        self._active_endpoint = None

    async def ensure_server(self) -> Gen3REndpoint:
        """
        Ensure Gen3R server is running and accessible.

        Returns endpoint with URL for reconstruction API.
        Creates a new pod if none exists.
        """
        async with self._lock:
            # Check existing endpoint
            if self._active_endpoint is not None:
                if await self._verify_endpoint(self._active_endpoint):
                    self._active_endpoint.mark_used()
                    self._schedule_idle_shutdown()
                    return self._active_endpoint
                else:
                    logger.warning("Active endpoint unhealthy, will recreate")
                    self._active_endpoint = None

            # Look for existing Gen3R pods
            manager = await self._ensure_manager()
            pods = await manager.list_pods()

            gen3r_pod = None
            for pod in pods:
                if pod.name.startswith(self.gen3r_config.pod_name_prefix):
                    if pod.is_running:
                        gen3r_pod = pod
                        break
                    elif pod.is_stopped:
                        try:
                            logger.info("Resuming stopped Gen3R pod", pod_id=pod.id)
                            gen3r_pod = await manager.start_pod(pod.id)
                            break
                        except RunPodAPIError as e:
                            logger.warning(
                                "Failed to resume pod",
                                pod_id=pod.id,
                                error=str(e),
                            )

            # Create new pod if none found
            if gen3r_pod is None:
                gen3r_pod = await self._create_gen3r_pod()

            # Setup endpoint with tunnel
            endpoint = await self._setup_endpoint(gen3r_pod)
            self._active_endpoint = endpoint
            self._schedule_idle_shutdown()

            return endpoint

    async def _create_gen3r_pod(self) -> PodStatus:
        """Create a new Gen3R reconstruction pod."""
        manager = await self._ensure_manager()
        config = self.gen3r_config

        timestamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        pod_name = f"{config.pod_name_prefix}-{timestamp}"

        logger.info("Creating Gen3R pod", name=pod_name)

        # Try GPUs in order of preference
        last_error: Exception | None = None

        for gpu_type in config.gpu_types:
            try:
                pod = await manager.create_pod(
                    name=pod_name,
                    gpu_type=gpu_type,
                    volume_gb=config.volume_gb,
                    image=config.docker_image,
                )

                logger.info(
                    "Pod created",
                    pod_id=pod.id,
                    gpu_type=gpu_type,
                    cost_per_hour=pod.cost_per_hour,
                )

                # Setup and wait for server
                await self._setup_gen3r_server(pod)

                return pod

            except RunPodAPIError as e:
                last_error = e
                logger.warning(
                    "Failed to create pod with GPU type",
                    gpu_type=gpu_type,
                    error=str(e),
                )

        raise RunPodError(f"Failed to create pod with any GPU type: {last_error}")

    async def _setup_gen3r_server(self, pod: PodStatus) -> None:
        """Setup and start Gen3R server on the pod."""
        manager = await self._ensure_manager()
        config = self.gen3r_config

        logger.info("Setting up Gen3R server", pod_id=pod.id)

        start_time = time.time()

        # Wait for SSH
        while time.time() - start_time < config.startup_timeout_seconds:
            current_pod = await manager.get_pod(pod.id)
            if current_pod is None or not current_pod.is_running:
                raise RunPodError(f"Pod {pod.id} stopped unexpectedly")

            pod = current_pod

            if pod.ssh_command:
                break

            await asyncio.sleep(10)

        if not pod.ssh_command:
            raise RunPodError("SSH not available after timeout")

        logger.info("SSH available, running setup script", pod_id=pod.id)

        # Run setup script via SSH
        await self._run_ssh_script(pod, GEN3R_SETUP_SCRIPT, timeout=600)

        # Download checkpoint
        logger.info("Downloading Gen3R checkpoint...", pod_id=pod.id)
        await self._run_ssh_script(pod, GEN3R_DOWNLOAD_SCRIPT, timeout=900)

        # Upload and start server
        await self._upload_and_start_server(pod)

        # Wait for server to be ready
        await self._wait_for_server_ready(pod)

    async def _run_ssh_script(
        self, pod: PodStatus, script: str, timeout: int = 300
    ) -> None:
        """Run a script on the pod via SSH."""
        import subprocess

        if not pod.ssh_command:
            raise RunPodError("No SSH command available")

        cmd = f"{pod.ssh_command} 'bash -s' << 'SCRIPT'\n{script}\nSCRIPT"

        try:
            subprocess.run(
                cmd,
                shell=True,
                capture_output=True,
                text=True,
                timeout=timeout,
            )
        except subprocess.TimeoutExpired:
            logger.warning("Script timed out", timeout=timeout)
        except Exception as e:
            logger.warning("Script execution failed", error=str(e))

    async def _upload_and_start_server(self, pod: PodStatus) -> None:
        """Upload server script and start it."""
        import subprocess

        if not pod.ssh_command:
            return

        # Upload server script
        scripts = [
            ("serve_gen3r.py", GEN3R_SERVER_SCRIPT),
            ("start_gen3r.sh", START_GEN3R_SCRIPT),
        ]

        for filename, content in scripts:
            cmd = f"{pod.ssh_command} 'cat > /workspace/{filename}' << 'EOF'\n{content}\nEOF"
            try:
                subprocess.run(cmd, shell=True, timeout=30, capture_output=True)
            except Exception as e:
                logger.warning(f"Failed to upload {filename}", error=str(e))

        # Start server
        start_cmd = f"{pod.ssh_command} 'nohup bash /workspace/start_gen3r.sh > /workspace/server.log 2>&1 &'"
        try:
            subprocess.run(start_cmd, shell=True, timeout=10, capture_output=True)
        except Exception as e:
            logger.warning("Failed to start server", error=str(e))

    async def _wait_for_server_ready(self, pod: PodStatus) -> None:
        """Wait for Gen3R server to become ready."""
        config = self.gen3r_config
        manager = await self._ensure_manager()

        # Create tunnel
        try:
            tunnel = await manager.ensure_tunnel(
                pod.id,
                local_port=config.local_port,
                remote_port=config.server_port,
                verify_http_path=None,
            )
        except Exception as e:
            logger.warning("Failed to create tunnel", error=str(e))
            return

        # Wait for health check
        start_time = time.time()
        timeout = config.startup_timeout_seconds

        async with httpx.AsyncClient(timeout=10) as client:
            while time.time() - start_time < timeout:
                try:
                    resp = await client.get(f"http://localhost:{config.local_port}/health")
                    if resp.status_code == 200:
                        data = resp.json()
                        if data.get("model_loaded"):
                            logger.info("Gen3R server is ready", health=data)
                            return
                except Exception:
                    pass

                await asyncio.sleep(15)

        logger.warning("Server health check timeout, continuing anyway")

    async def _setup_endpoint(self, pod: PodStatus) -> Gen3REndpoint:
        """Setup endpoint with tunnel."""
        config = self.gen3r_config
        manager = await self._ensure_manager()

        tunnel = None
        try:
            tunnel = await manager.ensure_tunnel(
                pod.id,
                local_port=config.local_port,
                remote_port=config.server_port,
                verify_http_path=None,
            )
        except Exception as e:
            logger.warning("Failed to create tunnel", error=str(e))

        endpoint = Gen3REndpoint(
            pod_id=pod.id,
            url=f"http://localhost:{config.local_port}",
            tunnel=tunnel,
            gpu_type=pod.gpu_type,
        )

        # Check health
        await self._update_health(endpoint)

        return endpoint

    async def _update_health(self, endpoint: Gen3REndpoint) -> None:
        """Update health status."""
        async with httpx.AsyncClient(timeout=5) as client:
            try:
                resp = await client.get(f"{endpoint.url}/health")
                if resp.status_code == 200:
                    data = resp.json()
                    endpoint.is_healthy = data.get("model_loaded", False)
                    endpoint.vram_gb = data.get("vram_total_gb", 0)
            except Exception:
                endpoint.is_healthy = False

    async def _verify_endpoint(self, endpoint: Gen3REndpoint) -> bool:
        """Verify endpoint is still healthy."""
        # Check tunnel
        if endpoint.tunnel and endpoint.tunnel.process:
            if endpoint.tunnel.process.poll() is not None:
                logger.warning("Tunnel process died")
                return False

        # Check pod
        manager = await self._ensure_manager()
        pod = await manager.get_pod(endpoint.pod_id)

        if pod is None or not pod.is_running:
            logger.warning("Pod not running", pod_id=endpoint.pod_id)
            return False

        # Update health
        await self._update_health(endpoint)

        return endpoint.is_healthy

    def _schedule_idle_shutdown(self) -> None:
        """Schedule shutdown check for idle pods."""
        if self._shutdown_task and not self._shutdown_task.done():
            return

        self._shutdown_task = asyncio.create_task(self._idle_shutdown_loop())

    async def _idle_shutdown_loop(self) -> None:
        """Background task to check for idle shutdown."""
        config = self.gen3r_config
        idle_timeout = config.idle_timeout_minutes * 60
        max_lifetime = config.max_lifetime_hours * 3600

        while True:
            await asyncio.sleep(60)

            async with self._lock:
                if self._active_endpoint is None:
                    continue

                endpoint = self._active_endpoint

                if endpoint.age_seconds > max_lifetime:
                    logger.info(
                        "Pod exceeded max lifetime",
                        pod_id=endpoint.pod_id,
                        age_hours=endpoint.age_seconds / 3600,
                    )
                    await self._shutdown_pod(endpoint.pod_id)
                    self._active_endpoint = None
                    continue

                if endpoint.idle_seconds > idle_timeout:
                    logger.info(
                        "Pod idle timeout",
                        pod_id=endpoint.pod_id,
                        idle_minutes=endpoint.idle_seconds / 60,
                    )
                    await self._shutdown_pod(endpoint.pod_id)
                    self._active_endpoint = None

    async def _shutdown_pod(self, pod_id: str) -> None:
        """Stop a pod."""
        try:
            manager = await self._ensure_manager()
            await manager.stop_pod(pod_id)
            logger.info("Pod stopped", pod_id=pod_id)
        except Exception as e:
            logger.error("Failed to stop pod", pod_id=pod_id, error=str(e))

    async def release(self) -> None:
        """Release the endpoint. Pod will shutdown after idle timeout."""
        if self._active_endpoint is not None:
            logger.info(
                "Releasing Gen3R endpoint",
                pod_id=self._active_endpoint.pod_id,
                will_shutdown_after_minutes=self.gen3r_config.idle_timeout_minutes,
            )

    async def force_shutdown(self) -> None:
        """Immediately shut down the active pod."""
        async with self._lock:
            if self._active_endpoint is not None:
                await self._shutdown_pod(self._active_endpoint.pod_id)
                self._active_endpoint = None

    async def get_status(self) -> dict[str, Any]:
        """Get current status."""
        status: dict[str, Any] = {
            "has_active_endpoint": self._active_endpoint is not None,
            "resolution": self.gen3r_config.resolution,
            "tasks": ["1view", "2view", "allview"],
            "github": "https://github.com/JaceyHuang/Gen3R",
            "huggingface": "https://huggingface.co/JaceyH919/Gen3R",
        }

        if self._active_endpoint is not None:
            ep = self._active_endpoint
            status["active_endpoint"] = {
                "pod_id": ep.pod_id,
                "url": ep.url,
                "gpu_type": ep.gpu_type,
                "vram_gb": ep.vram_gb,
                "is_healthy": ep.is_healthy,
                "idle_seconds": ep.idle_seconds,
                "age_seconds": ep.age_seconds,
            }

        return status


# =============================================================================
# CONVENIENCE FUNCTION
# =============================================================================


async def get_gen3r_endpoint() -> Gen3REndpoint:
    """
    Get a Gen3R reconstruction endpoint.

    Usage:
        endpoint = await get_gen3r_endpoint()
        # Use endpoint.url for reconstruction API
        # POST to /reconstruct with video/images
    """
    async with Gen3RRunPodManager() as manager:
        return await manager.ensure_server()
