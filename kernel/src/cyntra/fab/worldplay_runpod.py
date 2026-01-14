"""
WorldPlay RunPod Manager - Auto-scaling GPU pods for HY-WorldPlay video generation.

Manages the lifecycle of WorldPlay inference servers on RunPod for interactive
world exploration and video capture. Part of the WorldPlay → Gen3R → Game pipeline.

Usage:
    from cyntra.fab.worldplay_runpod import WorldPlayRunPodManager

    async with WorldPlayRunPodManager() as manager:
        endpoint = await manager.ensure_server()
        # endpoint.url = "http://localhost:8080"
        # Use for video generation from seed images

Requirements:
    - NVIDIA GPU with 28GB+ VRAM (A100-40GB recommended)
    - Models: tencent/HY-WorldPlay from HuggingFace
    - FLUX.1-Redux-dev access for vision encoder

References:
    - GitHub: https://github.com/Tencent-Hunyuan/HY-WorldPlay
    - HuggingFace: https://huggingface.co/tencent/HY-WorldPlay
    - Tech Report: https://3d-models.hunyuan.tencent.com/world/world1_5/HYWorld_1.5_Tech_Report.pdf
"""

from __future__ import annotations

import asyncio
import contextlib
import time
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

import httpx
import structlog

from cyntra.fab.runpod_manager import (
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
class WorldPlayPodConfig:
    """Configuration for WorldPlay video generation pods."""

    # GPU selection (in order of preference)
    # WorldPlay needs 28-72GB VRAM depending on sequence parallelism
    gpu_types: list[str] = field(
        default_factory=lambda: [
            "NVIDIA A100 80GB PCIe",  # Best: plenty of VRAM for sp=1
            "NVIDIA A100-SXM4-80GB",  # Also excellent
            "NVIDIA A100-SXM4-40GB",  # Good for sp=4/8
            "NVIDIA H100 80GB HBM3",  # Premium option
            "NVIDIA RTX A6000",  # 48GB, might work for sp=8
        ]
    )

    # Resources
    volume_gb: int = 150  # Models are ~32GB each + HunyuanVideo base
    container_disk_gb: int = 50

    # Docker image (CUDA 12.9 + PyTorch 2.6.0 + Ubuntu 22.04)
    docker_image: str = "runpod/pytorch:1.0.3-cu1290-torch260-ubuntu2204"

    # Service port
    server_port: int = 8080
    local_port: int = 18080

    # Sequence parallelism (affects VRAM usage)
    # sp=8: 28GB, sp=4: 34GB, sp=1: 72GB
    sequence_parallelism: int = 4

    # Lifecycle
    idle_timeout_minutes: int = 30
    max_lifetime_hours: int = 8
    startup_timeout_seconds: int = 1200  # 20 min for model downloads

    # Naming
    pod_name_prefix: str = "worldplay-capture"

    # Model variants
    model_variant: str = "ar_distilled"  # ar_distilled | ar | bi


# =============================================================================
# SETUP SCRIPTS
# =============================================================================


WORLDPLAY_SETUP_SCRIPT = """#!/bin/bash
set -e

echo "=== Setting up WorldPlay Environment ==="

# Install system dependencies
apt-get update && apt-get install -y git-lfs ffmpeg

# Create workspace
mkdir -p /workspace/models /workspace/cache /workspace/outputs

# Clone WorldPlay repository
echo "=== Cloning HY-WorldPlay ==="
cd /workspace
if [ ! -d "HY-WorldPlay" ]; then
    git clone https://github.com/Tencent-Hunyuan/HY-WorldPlay.git
    cd HY-WorldPlay
else
    cd HY-WorldPlay
    git pull || true
fi

# Install Python dependencies
echo "=== Installing dependencies ==="
pip install --upgrade pip
pip install -r requirements.txt

# Install Flash Attention
pip install flash-attn --no-build-isolation

# Install AngelSlim for quantization
pip install angelslim==0.2.2

# Install SageAttention for faster inference
cd /workspace
if [ ! -d "SageAttention" ]; then
    git clone https://github.com/cooper1637/SageAttention.git
    cd SageAttention
    export EXT_PARALLEL=4 NVCC_APPEND_FLAGS="--threads 8" MAX_JOBS=32
    python3 setup.py install
fi

# Install DeepGEMM for fp8 gemm
cd /workspace
if [ ! -d "DeepGEMM" ]; then
    git clone --recursive https://github.com/deepseek-ai/DeepGEMM.git
    cd DeepGEMM
    ./develop.sh || true
    ./install.sh || true
fi

# Install FastAPI server dependencies
pip install fastapi uvicorn python-multipart aiofiles

echo "=== Setup complete! ==="
"""


WORLDPLAY_DOWNLOAD_SCRIPT = """#!/bin/bash
set -e

echo "=== Downloading WorldPlay Models ==="

cd /workspace/HY-WorldPlay

# Run the official download script
# Requires HF_TOKEN environment variable for FLUX access
if [ -n "$HF_TOKEN" ]; then
    python download_models.py --hf_token $HF_TOKEN
else
    echo "Warning: HF_TOKEN not set, skipping vision encoder"
    python download_models.py --skip_vision_encoder
fi

echo "=== Models downloaded! ==="
"""


WORLDPLAY_SERVER_SCRIPT = '''#!/usr/bin/env python3
"""WorldPlay Inference Server for Fab Capture Pipeline."""

import asyncio
import base64
import io
import json
import os
import subprocess
import tempfile
from pathlib import Path
from typing import Optional

import torch
from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel
import uvicorn

app = FastAPI(title="WorldPlay Server")

# Global state
model_loaded = False
inference_lock = asyncio.Lock()


class CaptureRequest(BaseModel):
    """Request for video capture from seed image."""
    seed_image_base64: str
    prompt: str = ""
    trajectory: str = "w-31"  # Default: forward 31 latents
    num_frames: int = 125
    seed: int = 42
    model_type: str = "ar"  # ar | bi | ar_distilled
    few_step: bool = True
    num_inference_steps: int = 4


class CaptureResponse(BaseModel):
    """Response with generated video."""
    video_base64: str
    trajectory_json: str
    num_frames: int
    seed: int


class TrajectoryRequest(BaseModel):
    """Request for trajectory generation."""
    actions: str  # e.g., "w-10, right-2, w-5"


@app.on_event("startup")
async def startup():
    """Initialize server state."""
    global model_loaded

    # Check if models are downloaded
    model_path = Path("/workspace/HY-WorldPlay/models")
    if model_path.exists():
        model_loaded = True
        print("WorldPlay models found, server ready!")
    else:
        print("Warning: Models not found. Run download first.")
        model_loaded = False


@app.get("/health")
async def health():
    """Health check endpoint."""
    return {
        "status": "healthy" if model_loaded else "degraded",
        "model": "worldplay",
        "model_loaded": model_loaded,
        "gpu": torch.cuda.get_device_name(0) if torch.cuda.is_available() else "none",
        "vram_gb": torch.cuda.get_device_properties(0).total_memory / 1e9 if torch.cuda.is_available() else 0,
    }


@app.post("/capture", response_model=CaptureResponse)
async def capture(request: CaptureRequest, background_tasks: BackgroundTasks):
    """Generate video from seed image with trajectory control."""
    if not model_loaded:
        raise HTTPException(status_code=503, detail="Models not loaded")

    async with inference_lock:
        with tempfile.TemporaryDirectory() as tmpdir:
            tmpdir = Path(tmpdir)

            # Save seed image
            image_data = base64.b64decode(request.seed_image_base64)
            image_path = tmpdir / "seed.png"
            image_path.write_bytes(image_data)

            # Build command
            worldplay_dir = Path("/workspace/HY-WorldPlay")
            output_path = tmpdir / "output"
            output_path.mkdir()

            # Determine model paths and settings
            model_type = request.model_type
            few_step = request.few_step
            num_steps = request.num_inference_steps

            if model_type == "ar_distilled":
                action_ckpt = "ar_distilled_action_model"
                few_step = True
                num_steps = 4
            elif model_type == "ar":
                action_ckpt = "ar_model"
            else:
                action_ckpt = "bidirectional_model"

            # Build inference command
            cmd = [
                "torchrun",
                f"--nproc_per_node={os.environ.get('SP', '4')}",
                "generate.py",
                "--prompt", request.prompt or "A detailed 3D environment",
                "--image_path", str(image_path),
                "--resolution", "480p",
                "--aspect_ratio", "16:9",
                "--video_length", str(request.num_frames),
                "--seed", str(request.seed),
                "--pose", request.trajectory,
                "--output_path", str(output_path),
                "--model_path", str(worldplay_dir / "models"),
                "--action_ckpt", str(worldplay_dir / "models" / action_ckpt),
                "--model_type", model_type.replace("_distilled", ""),
            ]

            if few_step:
                cmd.extend(["--few_step", "true", "--num_inference_steps", str(num_steps)])

            # Run inference
            try:
                result = subprocess.run(
                    cmd,
                    cwd=worldplay_dir,
                    capture_output=True,
                    text=True,
                    timeout=600,  # 10 minute timeout
                )

                if result.returncode != 0:
                    raise HTTPException(
                        status_code=500,
                        detail=f"Inference failed: {result.stderr[-1000:]}"
                    )

            except subprocess.TimeoutExpired:
                raise HTTPException(status_code=504, detail="Inference timed out")

            # Find output video
            video_files = list(output_path.glob("*.mp4"))
            if not video_files:
                raise HTTPException(status_code=500, detail="No video generated")

            video_path = video_files[0]
            video_base64 = base64.b64encode(video_path.read_bytes()).decode()

            # Generate trajectory JSON
            trajectory_json = generate_trajectory_json(
                request.trajectory,
                request.num_frames,
                request.seed,
            )

            return CaptureResponse(
                video_base64=video_base64,
                trajectory_json=trajectory_json,
                num_frames=request.num_frames,
                seed=request.seed,
            )


@app.post("/trajectory")
async def generate_trajectory(request: TrajectoryRequest):
    """Generate trajectory JSON from action string."""
    trajectory = generate_trajectory_json(request.actions, 125, 42)
    return {"trajectory": json.loads(trajectory)}


def generate_trajectory_json(actions: str, num_frames: int, seed: int) -> str:
    """Convert action string to trajectory JSON."""
    # Parse action string like "w-10, right-2, w-5"
    frames = []
    current_frame = 0
    latent_idx = 0

    # Camera state
    position = [0.0, 0.0, 0.0]
    rotation = [1, 0, 0, 0, 1, 0, 0, 0, 1]  # Identity rotation

    action_map = {
        "w": [0, 0, 0.1],      # Forward
        "s": [0, 0, -0.1],     # Backward
        "a": [-0.1, 0, 0],     # Left
        "d": [0.1, 0, 0],      # Right
        "up": None,           # Pitch up (rotation)
        "down": None,         # Pitch down
        "left": None,         # Yaw left
        "right": None,        # Yaw right
    }

    for action_spec in actions.split(","):
        action_spec = action_spec.strip()
        if not action_spec:
            continue

        parts = action_spec.split("-")
        action = parts[0]
        duration = int(parts[1]) if len(parts) > 1 else 1

        # Each latent = 4 frames
        frames_for_action = duration * 4

        move = action_map.get(action)
        for _ in range(frames_for_action):
            if move:
                position = [p + m for p, m in zip(position, move)]

            frames.append({
                "frame_id": current_frame,
                "timestamp_ms": int(current_frame * (1000 / 24)),  # 24 FPS
                "pose": {
                    "rotation": rotation.copy(),
                    "translation": position.copy(),
                },
                "intrinsics": {"fx": 525, "fy": 525, "cx": 424, "cy": 240},
                "is_keyframe": current_frame % 12 == 0,
            })
            current_frame += 1

    return json.dumps({
        "seed_image": "capture/seed.png",
        "model": "worldplay_ar_distilled",
        "seed": seed,
        "frames": frames,
    }, indent=2)


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8080)
'''


START_WORLDPLAY_SCRIPT = """#!/bin/bash
set -e

echo "Starting WorldPlay Server..."

# Set environment variables
export SP=${SP:-4}
export HF_HOME=/workspace/models
export TRANSFORMERS_CACHE=/workspace/models

cd /workspace/HY-WorldPlay

# Start the server
python /workspace/serve_worldplay.py &
SERVER_PID=$!

echo "WorldPlay server started with PID: $SERVER_PID"

# Wait for server
wait $SERVER_PID
"""


# =============================================================================
# ENDPOINT
# =============================================================================


@dataclass
class WorldPlayEndpoint:
    """Active WorldPlay generation endpoint."""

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


class WorldPlayRunPodManager:
    """
    Manages WorldPlay video generation servers on RunPod.

    Provides automatic pod lifecycle management:
    - Creates GPU pods on demand with WorldPlay inference server
    - Establishes SSH tunnels for secure local access
    - Monitors idle time and shuts down unused pods
    - Handles pod recovery on failure

    Part of the Fab pipeline: concept art → WorldPlay capture → Gen3R → Godot
    """

    def __init__(
        self,
        runpod_config: RunPodConfig | None = None,
        worldplay_config: WorldPlayPodConfig | None = None,
    ):
        self.runpod_config = runpod_config or RunPodConfig.from_env()
        self.worldplay_config = worldplay_config or WorldPlayPodConfig()

        self._manager: RunPodManager | None = None
        self._active_endpoint: WorldPlayEndpoint | None = None
        self._shutdown_task: asyncio.Task | None = None
        self._lock = asyncio.Lock()

    async def __aenter__(self) -> WorldPlayRunPodManager:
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

    async def ensure_server(self) -> WorldPlayEndpoint:
        """
        Ensure WorldPlay server is running and accessible.

        Returns endpoint with URL for video generation API.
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

            # Look for existing WorldPlay pods
            manager = await self._ensure_manager()
            pods = await manager.list_pods()

            worldplay_pod = None
            for pod in pods:
                if pod.name.startswith(self.worldplay_config.pod_name_prefix):
                    if pod.is_running:
                        worldplay_pod = pod
                        break
                    elif pod.is_stopped:
                        try:
                            logger.info("Resuming stopped WorldPlay pod", pod_id=pod.id)
                            worldplay_pod = await manager.start_pod(pod.id)
                            break
                        except RunPodAPIError as e:
                            logger.warning(
                                "Failed to resume pod",
                                pod_id=pod.id,
                                error=str(e),
                            )

            # Create new pod if none found
            if worldplay_pod is None:
                worldplay_pod = await self._create_worldplay_pod()

            # Setup endpoint with tunnel
            endpoint = await self._setup_endpoint(worldplay_pod)
            self._active_endpoint = endpoint
            self._schedule_idle_shutdown()

            return endpoint

    async def _create_worldplay_pod(self) -> PodStatus:
        """Create a new WorldPlay inference pod."""
        manager = await self._ensure_manager()
        config = self.worldplay_config

        timestamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        pod_name = f"{config.pod_name_prefix}-{timestamp}"

        logger.info("Creating WorldPlay pod", name=pod_name)

        # Try GPUs in order of preference
        last_error: Exception | None = None

        for gpu_type in config.gpu_types:
            try:
                pod = await manager.create_pod(
                    name=pod_name,
                    gpu_type=gpu_type,
                    volume_gb=config.volume_gb,
                    image=config.docker_image,
                    env={
                        "SP": str(config.sequence_parallelism),
                        "MODEL_VARIANT": config.model_variant,
                        "HF_TOKEN": os.environ.get("HF_TOKEN", ""),
                    },
                )

                logger.info(
                    "Pod created",
                    pod_id=pod.id,
                    gpu_type=gpu_type,
                    cost_per_hour=pod.cost_per_hour,
                )

                # Setup and wait for server
                await self._setup_worldplay_server(pod)

                return pod

            except RunPodAPIError as e:
                last_error = e
                logger.warning(
                    "Failed to create pod with GPU type",
                    gpu_type=gpu_type,
                    error=str(e),
                )

        raise RunPodError(f"Failed to create pod with any GPU type: {last_error}")

    async def _setup_worldplay_server(self, pod: PodStatus) -> None:
        """Setup and start WorldPlay server on the pod."""
        manager = await self._ensure_manager()
        config = self.worldplay_config

        logger.info("Setting up WorldPlay server", pod_id=pod.id)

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
        await self._run_ssh_script(pod, WORLDPLAY_SETUP_SCRIPT, timeout=600)

        # Download models
        logger.info("Downloading WorldPlay models...", pod_id=pod.id)
        await self._run_ssh_script(pod, WORLDPLAY_DOWNLOAD_SCRIPT, timeout=900)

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
            ("serve_worldplay.py", WORLDPLAY_SERVER_SCRIPT),
            ("start_worldplay.sh", START_WORLDPLAY_SCRIPT),
        ]

        for filename, content in scripts:
            cmd = f"{pod.ssh_command} 'cat > /workspace/{filename}' << 'EOF'\n{content}\nEOF"
            try:
                subprocess.run(cmd, shell=True, timeout=30, capture_output=True)
            except Exception as e:
                logger.warning(f"Failed to upload {filename}", error=str(e))

        # Start server
        start_cmd = f"{pod.ssh_command} 'nohup bash /workspace/start_worldplay.sh > /workspace/server.log 2>&1 &'"
        try:
            subprocess.run(start_cmd, shell=True, timeout=10, capture_output=True)
        except Exception as e:
            logger.warning("Failed to start server", error=str(e))

    async def _wait_for_server_ready(self, pod: PodStatus) -> None:
        """Wait for WorldPlay server to become ready."""
        config = self.worldplay_config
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
                            logger.info("WorldPlay server is ready", health=data)
                            return
                except Exception:
                    pass

                await asyncio.sleep(15)

        logger.warning("Server health check timeout, continuing anyway")

    async def _setup_endpoint(self, pod: PodStatus) -> WorldPlayEndpoint:
        """Setup endpoint with tunnel."""
        config = self.worldplay_config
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

        endpoint = WorldPlayEndpoint(
            pod_id=pod.id,
            url=f"http://localhost:{config.local_port}",
            tunnel=tunnel,
            gpu_type=pod.gpu_type,
        )

        # Check health
        await self._update_health(endpoint)

        return endpoint

    async def _update_health(self, endpoint: WorldPlayEndpoint) -> None:
        """Update health status."""
        async with httpx.AsyncClient(timeout=5) as client:
            try:
                resp = await client.get(f"{endpoint.url}/health")
                if resp.status_code == 200:
                    data = resp.json()
                    endpoint.is_healthy = data.get("model_loaded", False)
                    endpoint.vram_gb = data.get("vram_gb", 0)
            except Exception:
                endpoint.is_healthy = False

    async def _verify_endpoint(self, endpoint: WorldPlayEndpoint) -> bool:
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
        config = self.worldplay_config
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
                "Releasing WorldPlay endpoint",
                pod_id=self._active_endpoint.pod_id,
                will_shutdown_after_minutes=self.worldplay_config.idle_timeout_minutes,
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
            "model_variant": self.worldplay_config.model_variant,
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


# Import os at module level for environment variable access
import os


async def get_worldplay_endpoint() -> WorldPlayEndpoint:
    """
    Get a WorldPlay video generation endpoint.

    Usage:
        endpoint = await get_worldplay_endpoint()
        # Use endpoint.url for video generation API
    """
    async with WorldPlayRunPodManager() as manager:
        return await manager.ensure_server()
