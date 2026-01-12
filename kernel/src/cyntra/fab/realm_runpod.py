"""
Realm RunPod Manager - Auto-scaling GPU pods for realm asset generation.

Manages the lifecycle of AI model inference servers on RunPod:
- SDXL for concept image generation
- Trellis for high-quality image-to-3D
- TripoSR for fast image-to-3D fallback

Usage:
    from cyntra.fab.realm_runpod import RealmRunPodManager

    async with RealmRunPodManager() as manager:
        endpoint = await manager.ensure_servers()
        # endpoint.sdxl_url = "http://localhost:8000"
        # endpoint.trellis_url = "http://localhost:8001"
        # endpoint.triposr_url = "http://localhost:8002"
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
class RealmPodConfig:
    """Configuration for realm asset generation pods."""

    # GPU selection (in order of preference)
    gpu_types: list[str] = field(
        default_factory=lambda: [
            "NVIDIA A100 80GB PCIe",  # Best: plenty of VRAM
            "NVIDIA A100-SXM4-80GB",  # Also great
            "NVIDIA A100-SXM4-40GB",  # Good: 40GB is enough
            "NVIDIA A10G",  # Budget: 24GB, cost-effective
            "NVIDIA L4",  # Budget: 24GB, newer
            "NVIDIA RTX A6000",  # Alternative: 48GB
        ]
    )

    # Resources
    volume_gb: int = 100  # For model weights (~50GB total)
    container_disk_gb: int = 30

    # Docker image
    docker_image: str = "runpod/pytorch:2.4.0-py3.11-cuda12.4.1-devel-ubuntu22.04"

    # Service ports (inside container)
    sdxl_port: int = 8000
    trellis_port: int = 8001
    triposr_port: int = 8002

    # Local tunnel ports
    local_sdxl_port: int = 18000
    local_trellis_port: int = 18001
    local_triposr_port: int = 18002

    # Lifecycle
    idle_timeout_minutes: int = 30  # Shutdown after 30 mins idle
    max_lifetime_hours: int = 12  # Force shutdown after 12 hours
    startup_timeout_seconds: int = 900  # 15 min to start (model downloads)

    # Naming
    pod_name_prefix: str = "realm-asset-gen"


# =============================================================================
# SETUP SCRIPTS
# =============================================================================


REALM_SETUP_SCRIPT = """#!/bin/bash
set -e

echo "=== Setting up Realm Asset Generation Environment ==="

# Install system dependencies
apt-get update && apt-get install -y git-lfs

# Create workspace
mkdir -p /workspace/models /workspace/cache

# Install Python dependencies
pip install --upgrade pip
pip install \
    torch torchvision --index-url https://download.pytorch.org/whl/cu121

pip install \
    diffusers>=0.27.0 \
    transformers>=4.40.0 \
    accelerate>=0.28.0 \
    safetensors \
    xformers \
    triton \
    httpx \
    fastapi \
    uvicorn \
    pillow \
    numpy \
    trimesh \
    pygltflib

# Clone and install Trellis
echo "=== Installing Trellis ==="
cd /workspace
if [ ! -d "TRELLIS" ]; then
    git clone https://github.com/microsoft/TRELLIS.git
    cd TRELLIS
    pip install -e .
else
    cd TRELLIS
    git pull || true
fi

# Clone and install TripoSR
echo "=== Installing TripoSR ==="
cd /workspace
if [ ! -d "TripoSR" ]; then
    git clone https://github.com/VAST-AI-Research/TripoSR.git
    cd TripoSR
    pip install -e .
else
    cd TripoSR
    git pull || true
fi

# Pre-download SDXL model
echo "=== Downloading SDXL model ==="
python -c "
from diffusers import StableDiffusionXLPipeline
import torch

pipe = StableDiffusionXLPipeline.from_pretrained(
    'stabilityai/stable-diffusion-xl-base-1.0',
    torch_dtype=torch.float16,
    variant='fp16',
    use_safetensors=True,
    cache_dir='/workspace/models'
)
print('SDXL model downloaded successfully')
"

echo "=== Setup complete! ==="
"""


SDXL_SERVER_SCRIPT = """#!/usr/bin/env python3
\"\"\"SDXL Inference Server for Realm Asset Generation.\"\"\"

import io
import base64
import torch
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from diffusers import StableDiffusionXLPipeline
import uvicorn

app = FastAPI(title="SDXL Server")

# Global pipeline (loaded on startup)
pipe = None

class GenerateRequest(BaseModel):
    prompt: str
    negative_prompt: str = "blurry, low quality, distorted, ugly, bad anatomy"
    width: int = 1024
    height: int = 1024
    steps: int = 30
    cfg_scale: float = 7.5
    seed: int | None = None

class GenerateResponse(BaseModel):
    image_base64: str
    seed: int

@app.on_event("startup")
async def load_model():
    global pipe
    print("Loading SDXL model...")
    pipe = StableDiffusionXLPipeline.from_pretrained(
        "stabilityai/stable-diffusion-xl-base-1.0",
        torch_dtype=torch.float16,
        variant="fp16",
        use_safetensors=True,
        cache_dir="/workspace/models"
    )
    pipe = pipe.to("cuda")
    pipe.enable_xformers_memory_efficient_attention()
    print("SDXL model loaded!")

@app.get("/health")
async def health():
    return {"status": "healthy", "model": "sdxl"}

@app.post("/generate", response_model=GenerateResponse)
async def generate(request: GenerateRequest):
    if pipe is None:
        raise HTTPException(status_code=503, detail="Model not loaded")

    generator = None
    seed = request.seed
    if seed is not None:
        generator = torch.Generator(device="cuda").manual_seed(seed)
    else:
        seed = torch.randint(0, 2**32, (1,)).item()
        generator = torch.Generator(device="cuda").manual_seed(seed)

    image = pipe(
        prompt=request.prompt,
        negative_prompt=request.negative_prompt,
        width=request.width,
        height=request.height,
        num_inference_steps=request.steps,
        guidance_scale=request.cfg_scale,
        generator=generator,
    ).images[0]

    # Convert to base64
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    image_base64 = base64.b64encode(buffer.getvalue()).decode()

    return GenerateResponse(image_base64=image_base64, seed=seed)

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
"""


TRELLIS_SERVER_SCRIPT = """#!/usr/bin/env python3
\"\"\"Trellis Inference Server for Image-to-3D Mesh Generation.\"\"\"

import io
import base64
import tempfile
from pathlib import Path
import torch
from fastapi import FastAPI, HTTPException, File, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel
import uvicorn
from PIL import Image

app = FastAPI(title="Trellis Server")

# Global model (loaded on startup)
model = None

class GenerateRequest(BaseModel):
    image_base64: str
    output_format: str = "glb"
    texture_resolution: int = 1024

@app.on_event("startup")
async def load_model():
    global model
    print("Loading Trellis model...")
    try:
        import sys
        sys.path.insert(0, "/workspace/TRELLIS")
        from trellis.pipelines import TrsFieldsV1Pipeline

        model = TrsFieldsV1Pipeline.from_pretrained("microsoft/TRELLIS-500K")
        model = model.to("cuda")
        print("Trellis model loaded!")
    except Exception as e:
        print(f"Failed to load Trellis: {e}")
        model = None

@app.get("/health")
async def health():
    status = "healthy" if model is not None else "degraded"
    return {"status": status, "model": "trellis"}

@app.post("/generate")
async def generate(request: GenerateRequest):
    if model is None:
        raise HTTPException(status_code=503, detail="Trellis model not loaded")

    # Decode image
    image_data = base64.b64decode(request.image_base64)
    image = Image.open(io.BytesIO(image_data)).convert("RGB")

    # Generate 3D
    with tempfile.TemporaryDirectory() as tmpdir:
        output_path = Path(tmpdir) / f"mesh.{request.output_format}"

        # Run Trellis pipeline
        outputs = model(
            image,
            seed=42,
        )

        # Export mesh
        mesh = outputs["mesh"]
        mesh.export(str(output_path))

        # Read and return
        mesh_data = output_path.read_bytes()
        mesh_base64 = base64.b64encode(mesh_data).decode()

        return {
            "mesh_base64": mesh_base64,
            "format": request.output_format,
            "vertices": len(mesh.vertices) if hasattr(mesh, "vertices") else 0,
        }

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8001)
"""


TRIPOSR_SERVER_SCRIPT = """#!/usr/bin/env python3
\"\"\"TripoSR Inference Server for Fast Image-to-3D Mesh Generation.\"\"\"

import io
import base64
import tempfile
from pathlib import Path
import torch
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import uvicorn
from PIL import Image

app = FastAPI(title="TripoSR Server")

# Global model
model = None

class GenerateRequest(BaseModel):
    image_base64: str
    output_format: str = "glb"
    foreground_ratio: float = 0.85
    resolution: int = 256

@app.on_event("startup")
async def load_model():
    global model
    print("Loading TripoSR model...")
    try:
        import sys
        sys.path.insert(0, "/workspace/TripoSR")
        from tsr.system import TSR

        model = TSR.from_pretrained(
            "stabilityai/TripoSR",
            config_name="config.yaml",
            weight_name="model.ckpt",
        )
        model.to("cuda")
        print("TripoSR model loaded!")
    except Exception as e:
        print(f"Failed to load TripoSR: {e}")
        model = None

@app.get("/health")
async def health():
    status = "healthy" if model is not None else "degraded"
    return {"status": status, "model": "triposr"}

@app.post("/generate")
async def generate(request: GenerateRequest):
    if model is None:
        raise HTTPException(status_code=503, detail="TripoSR model not loaded")

    # Decode image
    image_data = base64.b64decode(request.image_base64)
    image = Image.open(io.BytesIO(image_data)).convert("RGB")

    # Process with TripoSR
    with torch.no_grad():
        scene_codes = model([image], device="cuda")
        mesh = model.extract_mesh(scene_codes[0], resolution=request.resolution)

    # Export
    with tempfile.TemporaryDirectory() as tmpdir:
        output_path = Path(tmpdir) / f"mesh.{request.output_format}"
        mesh.export(str(output_path))

        mesh_data = output_path.read_bytes()
        mesh_base64 = base64.b64encode(mesh_data).decode()

        return {
            "mesh_base64": mesh_base64,
            "format": request.output_format,
            "vertices": len(mesh.vertices),
            "faces": len(mesh.faces),
        }

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8002)
"""


START_SERVERS_SCRIPT = """#!/bin/bash
set -e

echo "Starting Realm Asset Generation Servers..."

# Start SDXL server
echo "Starting SDXL server on port 8000..."
python /workspace/serve_sdxl.py &
SDXL_PID=$!

# Start Trellis server
echo "Starting Trellis server on port 8001..."
python /workspace/serve_trellis.py &
TRELLIS_PID=$!

# Start TripoSR server
echo "Starting TripoSR server on port 8002..."
python /workspace/serve_triposr.py &
TRIPOSR_PID=$!

echo "All servers started!"
echo "SDXL PID: $SDXL_PID"
echo "Trellis PID: $TRELLIS_PID"
echo "TripoSR PID: $TRIPOSR_PID"

# Wait for any to exit
wait -n
exit $?
"""


# =============================================================================
# ENDPOINT
# =============================================================================


@dataclass
class RealmEndpoint:
    """Active realm asset generation endpoint."""

    pod_id: str
    sdxl_url: str
    trellis_url: str
    triposr_url: str
    tunnels: dict[str, TunnelInfo] = field(default_factory=dict)
    created_at: datetime = field(default_factory=datetime.now)
    last_used_at: datetime = field(default_factory=datetime.now)

    # Health status
    sdxl_healthy: bool = False
    trellis_healthy: bool = False
    triposr_healthy: bool = False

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

    @property
    def is_healthy(self) -> bool:
        """At least one mesh generator is healthy."""
        return self.sdxl_healthy and (self.trellis_healthy or self.triposr_healthy)


# =============================================================================
# MANAGER
# =============================================================================


class RealmRunPodManager:
    """
    Manages realm asset generation servers on RunPod.

    Provides automatic pod lifecycle management:
    - Creates GPU pods on demand with SDXL + Trellis + TripoSR
    - Establishes SSH tunnels for secure local access
    - Monitors idle time and shuts down unused pods
    - Handles pod recovery on failure
    """

    def __init__(
        self,
        runpod_config: RunPodConfig | None = None,
        realm_config: RealmPodConfig | None = None,
    ):
        self.runpod_config = runpod_config or RunPodConfig.from_env()
        self.realm_config = realm_config or RealmPodConfig()

        self._manager: RunPodManager | None = None
        self._active_endpoint: RealmEndpoint | None = None
        self._shutdown_task: asyncio.Task | None = None
        self._lock = asyncio.Lock()

    async def __aenter__(self) -> RealmRunPodManager:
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

    async def ensure_servers(self) -> RealmEndpoint:
        """
        Ensure realm asset generation servers are running and accessible.

        Returns endpoint with URLs for SDXL, Trellis, and TripoSR servers.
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

            # Look for existing realm pods
            manager = await self._ensure_manager()
            pods = await manager.list_pods()

            realm_pod = None
            for pod in pods:
                if pod.name.startswith(self.realm_config.pod_name_prefix):
                    if pod.is_running:
                        realm_pod = pod
                        break
                    elif pod.is_stopped:
                        try:
                            logger.info("Resuming stopped realm pod", pod_id=pod.id)
                            realm_pod = await manager.start_pod(pod.id)
                            break
                        except RunPodAPIError as e:
                            logger.warning(
                                "Failed to resume pod",
                                pod_id=pod.id,
                                error=str(e),
                            )

            # Create new pod if none found
            if realm_pod is None:
                realm_pod = await self._create_realm_pod()

            # Setup endpoint with tunnels
            endpoint = await self._setup_endpoint(realm_pod)
            self._active_endpoint = endpoint
            self._schedule_idle_shutdown()

            return endpoint

    async def _create_realm_pod(self) -> PodStatus:
        """Create a new realm asset generation pod."""
        manager = await self._ensure_manager()
        config = self.realm_config

        timestamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        pod_name = f"{config.pod_name_prefix}-{timestamp}"

        logger.info("Creating realm asset generation pod", name=pod_name)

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
                        "SDXL_PORT": str(config.sdxl_port),
                        "TRELLIS_PORT": str(config.trellis_port),
                        "TRIPOSR_PORT": str(config.triposr_port),
                    },
                    # Ports are exposed via Docker image EXPOSE directive
                )

                logger.info(
                    "Pod created",
                    pod_id=pod.id,
                    gpu_type=gpu_type,
                    cost_per_hour=pod.cost_per_hour,
                )

                # Setup and wait for servers
                await self._setup_realm_servers(pod)

                return pod

            except RunPodAPIError as e:
                last_error = e
                logger.warning(
                    "Failed to create pod with GPU type",
                    gpu_type=gpu_type,
                    error=str(e),
                )

        raise RunPodError(f"Failed to create pod with any GPU type: {last_error}")

    async def _setup_realm_servers(self, pod: PodStatus) -> None:
        """Setup and start realm servers on the pod."""
        manager = await self._ensure_manager()
        config = self.realm_config

        logger.info("Setting up realm servers", pod_id=pod.id)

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
        await self._run_ssh_script(pod, REALM_SETUP_SCRIPT, timeout=600)

        # Upload and start server scripts
        await self._upload_and_run_servers(pod)

        # Wait for servers to be ready
        await self._wait_for_servers_ready(pod)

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

    async def _upload_and_run_servers(self, pod: PodStatus) -> None:
        """Upload server scripts and start them."""
        import subprocess

        if not pod.ssh_command:
            return

        # Upload server scripts
        scripts = [
            ("serve_sdxl.py", SDXL_SERVER_SCRIPT),
            ("serve_trellis.py", TRELLIS_SERVER_SCRIPT),
            ("serve_triposr.py", TRIPOSR_SERVER_SCRIPT),
            ("start_servers.sh", START_SERVERS_SCRIPT),
        ]

        for filename, content in scripts:
            # Use heredoc to upload
            cmd = f"{pod.ssh_command} 'cat > /workspace/{filename}' << 'EOF'\n{content}\nEOF"
            try:
                subprocess.run(cmd, shell=True, timeout=30, capture_output=True)
            except Exception as e:
                logger.warning(f"Failed to upload {filename}", error=str(e))

        # Start servers
        start_cmd = f"{pod.ssh_command} 'nohup bash /workspace/start_servers.sh > /workspace/servers.log 2>&1 &'"
        try:
            subprocess.run(start_cmd, shell=True, timeout=10, capture_output=True)
        except Exception as e:
            logger.warning("Failed to start servers", error=str(e))

    async def _wait_for_servers_ready(self, pod: PodStatus) -> None:
        """Wait for all servers to become ready."""
        config = self.realm_config
        manager = await self._ensure_manager()

        # Create tunnels
        tunnels = {}
        tunnel_configs = [
            ("sdxl", config.sdxl_port, config.local_sdxl_port),
            ("trellis", config.trellis_port, config.local_trellis_port),
            ("triposr", config.triposr_port, config.local_triposr_port),
        ]

        for name, remote_port, local_port in tunnel_configs:
            try:
                tunnel = await manager.ensure_tunnel(
                    pod.id,
                    local_port=local_port,
                    remote_port=remote_port,
                    verify_http_path=None,
                )
                tunnels[name] = tunnel
            except Exception as e:
                logger.warning(f"Failed to create {name} tunnel", error=str(e))

        # Wait for health checks
        start_time = time.time()
        timeout = config.startup_timeout_seconds

        async with httpx.AsyncClient(timeout=10) as client:
            while time.time() - start_time < timeout:
                healthy_count = 0

                for name, _, local_port in tunnel_configs:
                    try:
                        resp = await client.get(f"http://localhost:{local_port}/health")
                        if resp.status_code == 200:
                            healthy_count += 1
                            logger.info(f"{name} server is ready")
                    except Exception:
                        pass

                # Need at least SDXL + one mesh generator
                if healthy_count >= 2:
                    logger.info("Servers are ready", healthy_count=healthy_count)
                    return

                await asyncio.sleep(10)

        logger.warning("Not all servers became healthy, continuing anyway")

    async def _setup_endpoint(self, pod: PodStatus) -> RealmEndpoint:
        """Setup endpoint with tunnels."""
        config = self.realm_config
        manager = await self._ensure_manager()

        tunnels = {}
        for name, remote_port, local_port in [
            ("sdxl", config.sdxl_port, config.local_sdxl_port),
            ("trellis", config.trellis_port, config.local_trellis_port),
            ("triposr", config.triposr_port, config.local_triposr_port),
        ]:
            try:
                tunnel = await manager.ensure_tunnel(
                    pod.id,
                    local_port=local_port,
                    remote_port=remote_port,
                    verify_http_path=None,
                )
                tunnels[name] = tunnel
            except Exception as e:
                logger.warning(f"Failed to create {name} tunnel", error=str(e))

        endpoint = RealmEndpoint(
            pod_id=pod.id,
            sdxl_url=f"http://localhost:{config.local_sdxl_port}",
            trellis_url=f"http://localhost:{config.local_trellis_port}",
            triposr_url=f"http://localhost:{config.local_triposr_port}",
            tunnels=tunnels,
        )

        # Check health
        await self._update_health(endpoint)

        return endpoint

    async def _update_health(self, endpoint: RealmEndpoint) -> None:
        """Update health status for all services."""
        async with httpx.AsyncClient(timeout=5) as client:
            for name, url, attr in [
                ("sdxl", endpoint.sdxl_url, "sdxl_healthy"),
                ("trellis", endpoint.trellis_url, "trellis_healthy"),
                ("triposr", endpoint.triposr_url, "triposr_healthy"),
            ]:
                try:
                    resp = await client.get(f"{url}/health")
                    setattr(endpoint, attr, resp.status_code == 200)
                except Exception:
                    setattr(endpoint, attr, False)

    async def _verify_endpoint(self, endpoint: RealmEndpoint) -> bool:
        """Verify endpoint is still healthy."""
        # Check tunnels
        for name, tunnel in endpoint.tunnels.items():
            if tunnel.process and tunnel.process.poll() is not None:
                logger.warning(f"{name} tunnel process died")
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
        config = self.realm_config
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
                "Releasing realm endpoint",
                pod_id=self._active_endpoint.pod_id,
                will_shutdown_after_minutes=self.realm_config.idle_timeout_minutes,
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
            "services": {},
        }

        if self._active_endpoint is not None:
            ep = self._active_endpoint
            status["active_endpoint"] = {
                "pod_id": ep.pod_id,
                "sdxl_url": ep.sdxl_url,
                "trellis_url": ep.trellis_url,
                "triposr_url": ep.triposr_url,
                "idle_seconds": ep.idle_seconds,
                "age_seconds": ep.age_seconds,
            }
            status["services"] = {
                "sdxl": ep.sdxl_healthy,
                "trellis": ep.trellis_healthy,
                "triposr": ep.triposr_healthy,
            }

        return status


# =============================================================================
# CONVENIENCE FUNCTION
# =============================================================================


async def get_realm_endpoint() -> RealmEndpoint:
    """
    Get a realm asset generation endpoint.

    Usage:
        endpoint = await get_realm_endpoint()
        # Use endpoint.sdxl_url, endpoint.trellis_url, etc.
    """
    async with RealmRunPodManager() as manager:
        return await manager.ensure_servers()
