"""
LTX-2 RunPod Manager - Auto-scaling GPU pods for LTX-2 video generation.

Manages the lifecycle of LTX-2 (19B parameter audio-video model) on RunPod:
- ComfyUI with LTXVideo nodes for workflow execution
- FP8 quantized model for 40-48GB GPU compatibility
- Text-to-video, image-to-video, and video-to-video generation
- Spatial and temporal upscalers for high-resolution output

Usage:
    from cyntra.fab.ltx2_runpod import LTX2RunPodManager

    async with LTX2RunPodManager() as manager:
        endpoint = await manager.ensure_server()
        # endpoint.comfyui_url = "http://localhost:18188"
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
class LTX2PodConfig:
    """Configuration for LTX-2 video generation pods."""

    # GPU selection (in order of preference)
    # FP8 model needs ~30GB VRAM, so 40GB+ GPUs work well
    gpu_types: list[str] = field(
        default_factory=lambda: [
            "NVIDIA A100 80GB PCIe",  # Best: plenty of headroom
            "NVIDIA A100-SXM4-80GB",  # Also great
            "NVIDIA A100-SXM4-40GB",  # Good: FP8 fits comfortably
            "NVIDIA A40",  # Budget: 48GB, works well
            "NVIDIA RTX A6000",  # Alternative: 48GB
            "NVIDIA L40S",  # Newer: 48GB, good performance
        ]
    )

    # Resources - Increased for full model suite
    # Main model (27GB) + LoRAs (~15GB) + Upscalers (~1.3GB) + Text encoders (~10GB) + outputs
    volume_gb: int = 200
    container_disk_gb: int = 50

    # Docker image - use RunPod's ComfyUI template base
    docker_image: str = "runpod/pytorch:2.4.0-py3.11-cuda12.4.1-devel-ubuntu22.04"

    # Service ports (inside container)
    comfyui_port: int = 8188

    # Local tunnel port
    local_comfyui_port: int = 18188

    # Lifecycle
    idle_timeout_minutes: int = 30  # Shutdown after 30 mins idle
    max_lifetime_hours: int = 8  # Force shutdown after 8 hours
    startup_timeout_seconds: int = 1200  # 20 min to start (model downloads are large)

    # Naming
    pod_name_prefix: str = "ltx2-video-gen"

    # Model configuration
    model_variant: str = "fp8"  # fp8, fp4, or full


# =============================================================================
# SETUP SCRIPTS
# =============================================================================


LTX2_SETUP_SCRIPT = """#!/bin/bash
set -e

echo "=== Setting up LTX-2 Video Generation Environment ==="

# Install system dependencies
apt-get update && apt-get install -y git-lfs ffmpeg

# Create workspace
mkdir -p /workspace/ComfyUI /workspace/models

# Install ComfyUI
echo "=== Installing ComfyUI ==="
cd /workspace
if [ ! -d "ComfyUI" ] || [ ! -f "ComfyUI/main.py" ]; then
    rm -rf ComfyUI
    git clone https://github.com/comfyanonymous/ComfyUI.git
fi
cd ComfyUI

# Install ComfyUI dependencies
pip install --upgrade pip
pip install -r requirements.txt
pip install xformers

# Install ComfyUI Manager
echo "=== Installing ComfyUI Manager ==="
cd /workspace/ComfyUI/custom_nodes
if [ ! -d "ComfyUI-Manager" ]; then
    git clone https://github.com/ltdrdata/ComfyUI-Manager.git
fi

# Install LTXVideo nodes (official Lightricks nodes)
echo "=== Installing LTXVideo Nodes ==="
if [ ! -d "ComfyUI-LTXVideo" ]; then
    git clone https://github.com/Lightricks/ComfyUI-LTXVideo.git
fi
cd ComfyUI-LTXVideo
pip install -r requirements.txt || true

# Install VideoHelperSuite for video handling
echo "=== Installing VideoHelperSuite ==="
cd /workspace/ComfyUI/custom_nodes
if [ ! -d "ComfyUI-VideoHelperSuite" ]; then
    git clone https://github.com/Kosinkadink/ComfyUI-VideoHelperSuite.git
fi
cd ComfyUI-VideoHelperSuite
pip install -r requirements.txt || true

# Install KJNodes for image resizing and utilities
echo "=== Installing KJNodes ==="
cd /workspace/ComfyUI/custom_nodes
if [ ! -d "ComfyUI-KJNodes" ]; then
    git clone https://github.com/kijai/ComfyUI-KJNodes.git
fi
cd ComfyUI-KJNodes
pip install -r requirements.txt || true

# Create model directories
echo "=== Setting up model directories ==="
mkdir -p /workspace/ComfyUI/models/checkpoints
mkdir -p /workspace/ComfyUI/models/text_encoders
mkdir -p /workspace/ComfyUI/models/vae
mkdir -p /workspace/ComfyUI/models/loras
mkdir -p /workspace/ComfyUI/models/upscale_models
mkdir -p /workspace/ComfyUI/models/latent_upscale_models

echo "=== Setup complete! ==="
"""


LTX2_MODEL_DOWNLOAD_SCRIPT = """#!/bin/bash
set -e

echo "=== Downloading LTX-2 FP8 Model ==="

cd /workspace/ComfyUI/models/checkpoints

# Download main model (FP8 quantized - 27GB)
if [ ! -f "ltx-2-19b-dev-fp8.safetensors" ]; then
    echo "Downloading LTX-2 19B FP8 model (27GB)..."
    wget -c "https://huggingface.co/Lightricks/LTX-2/resolve/main/ltx-2-19b-dev-fp8.safetensors" \
        -O ltx-2-19b-dev-fp8.safetensors
fi

# Download spatial upscaler
if [ ! -f "ltx-2-spatial-upscaler-x2-1.0.safetensors" ]; then
    echo "Downloading LTX-2 spatial upscaler..."
    wget -c "https://huggingface.co/Lightricks/LTX-2/resolve/main/ltx-2-spatial-upscaler-x2-1.0.safetensors" \
        -O ltx-2-spatial-upscaler-x2-1.0.safetensors
fi

# Download temporal upscaler
if [ ! -f "ltx-2-temporal-upscaler-x2-1.0.safetensors" ]; then
    echo "Downloading LTX-2 temporal upscaler..."
    wget -c "https://huggingface.co/Lightricks/LTX-2/resolve/main/ltx-2-temporal-upscaler-x2-1.0.safetensors" \
        -O ltx-2-temporal-upscaler-x2-1.0.safetensors
fi

# Move upscalers to latent_upscale_models directory
echo "=== Moving upscalers to correct directory ==="
cd /workspace/ComfyUI/models/latent_upscale_models
cp /workspace/ComfyUI/models/checkpoints/ltx-2-spatial-upscaler-*.safetensors . 2>/dev/null || true
cp /workspace/ComfyUI/models/checkpoints/ltx-2-temporal-upscaler-*.safetensors . 2>/dev/null || true

# Download LoRAs
echo "=== Downloading LoRAs ==="
cd /workspace/ComfyUI/models/loras

# Distilled LoRA for multi-stage pipeline
if [ ! -f "ltx-2-19b-distilled-lora-384.safetensors" ]; then
    echo "Downloading distilled LoRA (7.67GB)..."
    wget -c "https://huggingface.co/Lightricks/LTX-2/resolve/main/ltx-2-19b-distilled-lora-384.safetensors" \
        -O ltx-2-19b-distilled-lora-384.safetensors
fi

# Depth IC-LoRA for 3D integration
if [ ! -f "ltx-2-19b-ic-lora-depth-control.safetensors" ]; then
    echo "Downloading depth IC-LoRA..."
    wget -c "https://huggingface.co/Lightricks/LTX-2-19b-IC-LoRA-Depth-Control/resolve/main/ltx-2-19b-ic-lora-depth-control.safetensors" \
        -O ltx-2-19b-ic-lora-depth-control.safetensors
fi

# Camera control LoRAs
echo "=== Downloading Camera Control LoRAs ==="
CAMERA_LORAS=(
    "dolly-in"
    "dolly-out"
    "dolly-left"
    "dolly-right"
    "jib-up"
    "jib-down"
    "static"
)

for motion in "${CAMERA_LORAS[@]}"; do
    filename="ltx-2-19b-lora-camera-control-${motion}.safetensors"
    if [ ! -f "$filename" ]; then
        # Convert motion name for URL (dolly-in -> Dolly-In) using awk
        url_motion=$(echo "$motion" | awk -F'-' '{for(i=1;i<=NF;i++) $i=toupper(substr($i,1,1)) substr($i,2)}1' OFS='-')
        echo "Downloading camera LoRA: $motion..."
        wget -c "https://huggingface.co/Lightricks/LTX-2-19b-LoRA-Camera-Control-${url_motion}/resolve/main/${filename}" \
            -O "$filename" || echo "Warning: Could not download $filename"
    fi
done

# Download text encoder (Gemma 3 for LTX-2)
echo "=== Downloading Gemma Text Encoder ==="
cd /workspace/ComfyUI/models/text_encoders
if [ ! -d "gemma-3-12b-it-qat-q4_0-unquantized" ]; then
    echo "Downloading Gemma 3 text encoder..."
    git lfs install
    git clone https://huggingface.co/google/gemma-3-12b-it-qat-q4_0-unquantized \
        --depth 1 gemma-3-12b-it-qat-q4_0-unquantized || echo "Warning: Could not download Gemma encoder"
fi

echo "=== Model download complete! ==="
echo "Checkpoints:"
ls -la /workspace/ComfyUI/models/checkpoints/
echo "LoRAs:"
ls -la /workspace/ComfyUI/models/loras/
echo "Latent Upscalers:"
ls -la /workspace/ComfyUI/models/latent_upscale_models/
"""


START_COMFYUI_SCRIPT = """#!/bin/bash
set -e

echo "Starting ComfyUI server for LTX-2..."

cd /workspace/ComfyUI

# Start ComfyUI with:
# - Listen on all interfaces (0.0.0.0) for tunnel access
# - Enable API mode
# - Use FP16 for efficiency
# - Disable auto-launch browser
python main.py \
    --listen 0.0.0.0 \
    --port 8188 \
    --enable-cors-header \
    --preview-method auto \
    --fp16-vae \
    2>&1 | tee /workspace/comfyui.log
"""


# =============================================================================
# ENDPOINT
# =============================================================================


@dataclass
class LTX2Endpoint:
    """Active LTX-2 video generation endpoint."""

    pod_id: str
    comfyui_url: str
    tunnel: TunnelInfo | None = None
    created_at: datetime = field(default_factory=datetime.now)
    last_used_at: datetime = field(default_factory=datetime.now)

    # Health status
    comfyui_healthy: bool = False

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
        """Check if ComfyUI is healthy."""
        return self.comfyui_healthy


# =============================================================================
# MANAGER
# =============================================================================


class LTX2RunPodManager:
    """
    Manages LTX-2 video generation servers on RunPod.

    Provides automatic pod lifecycle management:
    - Creates GPU pods on demand with ComfyUI + LTX-2
    - Downloads FP8 model weights (27GB)
    - Establishes SSH tunnels for secure local access
    - Monitors idle time and shuts down unused pods
    - Handles pod recovery on failure

    Example:
        async with LTX2RunPodManager() as manager:
            endpoint = await manager.ensure_server()

            # Use ComfyUI API directly
            async with httpx.AsyncClient() as client:
                # Queue a workflow
                resp = await client.post(
                    f"{endpoint.comfyui_url}/prompt",
                    json={"prompt": workflow_dict}
                )
    """

    def __init__(
        self,
        runpod_config: RunPodConfig | None = None,
        ltx2_config: LTX2PodConfig | None = None,
    ):
        self.runpod_config = runpod_config or RunPodConfig.from_env()
        self.ltx2_config = ltx2_config or LTX2PodConfig()

        self._manager: RunPodManager | None = None
        self._active_endpoint: LTX2Endpoint | None = None
        self._shutdown_task: asyncio.Task | None = None
        self._lock = asyncio.Lock()

    async def __aenter__(self) -> LTX2RunPodManager:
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

    async def ensure_server(self) -> LTX2Endpoint:
        """
        Ensure LTX-2 video generation server is running and accessible.

        Returns endpoint with URL for ComfyUI server.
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

            # Look for existing LTX-2 pods
            manager = await self._ensure_manager()
            pods = await manager.list_pods()

            ltx2_pod = None
            for pod in pods:
                if pod.name.startswith(self.ltx2_config.pod_name_prefix):
                    if pod.is_running:
                        ltx2_pod = pod
                        break
                    elif pod.is_stopped:
                        try:
                            logger.info("Resuming stopped LTX-2 pod", pod_id=pod.id)
                            ltx2_pod = await manager.start_pod(pod.id)
                            break
                        except RunPodAPIError as e:
                            logger.warning(
                                "Failed to resume pod",
                                pod_id=pod.id,
                                error=str(e),
                            )

            # Create new pod if none found
            if ltx2_pod is None:
                ltx2_pod = await self._create_ltx2_pod()

            # Setup endpoint with tunnel
            endpoint = await self._setup_endpoint(ltx2_pod)
            self._active_endpoint = endpoint
            self._schedule_idle_shutdown()

            return endpoint

    async def _create_ltx2_pod(self) -> PodStatus:
        """Create a new LTX-2 video generation pod."""
        manager = await self._ensure_manager()
        config = self.ltx2_config

        timestamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        pod_name = f"{config.pod_name_prefix}-{timestamp}"

        logger.info("Creating LTX-2 video generation pod", name=pod_name)

        # Try GPUs in order of preference
        last_error: Exception | None = None

        for gpu_type in config.gpu_types:
            try:
                # Start SSH daemon on container startup
                # RunPod base images have SSH installed but not running
                ssh_startup = "bash -c 'service ssh start && sleep infinity'"

                pod = await manager.create_pod(
                    name=pod_name,
                    gpu_type=gpu_type,
                    volume_gb=config.volume_gb,
                    image=config.docker_image,
                    env={
                        "COMFYUI_PORT": str(config.comfyui_port),
                        "HF_HOME": "/workspace/hf_cache",
                        "TRANSFORMERS_CACHE": "/workspace/hf_cache",
                    },
                    docker_args=ssh_startup,
                )

                logger.info(
                    "Pod created",
                    pod_id=pod.id,
                    gpu_type=gpu_type,
                    cost_per_hour=pod.cost_per_hour,
                )

                # Setup and wait for ComfyUI
                await self._setup_ltx2_server(pod)

                return pod

            except RunPodAPIError as e:
                last_error = e
                logger.warning(
                    "Failed to create pod with GPU type",
                    gpu_type=gpu_type,
                    error=str(e),
                )

        raise RunPodError(f"Failed to create pod with any GPU type: {last_error}")

    async def _setup_ltx2_server(self, pod: PodStatus) -> None:
        """Setup and start LTX-2 server on the pod."""
        manager = await self._ensure_manager()
        config = self.ltx2_config

        logger.info("Setting up LTX-2 server", pod_id=pod.id)

        start_time = time.time()

        # Wait for SSH command to be available (API info)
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

        # Now wait for SSH to actually accept connections
        logger.info("Waiting for SSH to accept connections...", pod_id=pod.id)
        await self._wait_for_ssh_ready(pod, timeout=300)

        logger.info("SSH ready, running setup scripts", pod_id=pod.id)

        # Run setup script via SSH
        await self._run_ssh_script(pod, LTX2_SETUP_SCRIPT, timeout=600)

        # Download models (this takes a while)
        logger.info("Downloading LTX-2 models (this may take 10-15 minutes)...", pod_id=pod.id)
        await self._run_ssh_script(pod, LTX2_MODEL_DOWNLOAD_SCRIPT, timeout=1800)

        # Upload and start ComfyUI server
        await self._upload_and_run_comfyui(pod)

        # Wait for ComfyUI to be ready
        await self._wait_for_comfyui_ready(pod)

    async def _wait_for_ssh_ready(self, pod: PodStatus, timeout: int = 300) -> None:
        """Wait for SSH to actually accept connections via RunPod proxy."""
        import subprocess

        if not pod.ssh_command:
            raise RunPodError("No SSH command available")

        start_time = time.time()
        retry_delay = 5  # Start with 5 second delay

        while time.time() - start_time < timeout:
            # RunPod's SSH proxy requires special handling
            # Use -tt for forced TTY allocation, and pipe through bash
            # The proxy may give "Error: Your SSH client doesn't support PTY" without -tt
            test_cmd = f"{pod.ssh_command} -tt -o ConnectTimeout=15 'echo SSHOK && exit'"

            try:
                result = subprocess.run(
                    test_cmd,
                    shell=True,
                    capture_output=True,
                    text=True,
                    timeout=30,
                    input="",  # Provide empty stdin
                )
                output = result.stdout + result.stderr
                if "SSHOK" in output:
                    logger.info("SSH connection verified via RunPod proxy", pod_id=pod.id)
                    return
                # Also check if we got the RunPod banner (means connection worked)
                if "RUNPOD.IO" in output or "Enjoy your Pod" in output:
                    logger.info("SSH connection verified (RunPod banner detected)", pod_id=pod.id)
                    return
            except subprocess.TimeoutExpired:
                pass
            except Exception as e:
                logger.debug("SSH test failed", error=str(e))

            logger.debug(
                "SSH not ready yet, retrying...",
                pod_id=pod.id,
                elapsed=int(time.time() - start_time),
            )
            await asyncio.sleep(retry_delay)
            retry_delay = min(retry_delay * 1.5, 30)  # Exponential backoff, max 30s

        raise RunPodError(f"SSH connection not ready after {timeout}s")

    async def _run_ssh_script(
        self, pod: PodStatus, script: str, timeout: int = 300
    ) -> None:
        """Run a script on the pod via SSH (using RunPod proxy)."""
        import subprocess

        if not pod.ssh_command:
            raise RunPodError("No SSH command available")

        # RunPod proxy requires -tt for TTY allocation
        # Use bash -s to read script from stdin
        cmd = f"{pod.ssh_command} -tt 'bash -s'"

        try:
            result = subprocess.run(
                cmd,
                shell=True,
                input=script,
                capture_output=True,
                text=True,
                timeout=timeout,
            )
            output = result.stdout + result.stderr
            # RunPod proxy may include banner text, filter that out for logging
            if result.returncode != 0:
                # Filter out RunPod banner from error output
                error_lines = [l for l in (result.stderr or "").split("\n")
                              if "RUNPOD" not in l and "Enjoy your Pod" not in l]
                logger.warning(
                    "Script returned non-zero exit code",
                    returncode=result.returncode,
                    stderr="\n".join(error_lines)[:500] if error_lines else None,
                )
            else:
                logger.debug("Script completed successfully")
        except subprocess.TimeoutExpired:
            logger.warning("Script timed out", timeout=timeout)
            raise RunPodError(f"Script timed out after {timeout}s")
        except Exception as e:
            logger.error("Script execution failed", error=str(e))
            raise RunPodError(f"Script execution failed: {e}")

    async def _upload_and_run_comfyui(self, pod: PodStatus) -> None:
        """Upload startup script and start ComfyUI via RunPod proxy."""
        import subprocess

        if not pod.ssh_command:
            raise RunPodError("No SSH command available")

        # Upload startup script via stdin (RunPod proxy needs -tt)
        upload_cmd = f"{pod.ssh_command} -tt 'cat > /workspace/start_comfyui.sh'"
        try:
            result = subprocess.run(
                upload_cmd,
                shell=True,
                input=START_COMFYUI_SCRIPT,
                capture_output=True,
                text=True,
                timeout=60,
            )
            # Check for errors (ignore RunPod banner in output)
            if result.returncode != 0 and "RUNPOD" not in result.stderr:
                raise RunPodError(f"Failed to upload script: {result.stderr}")
            logger.info("Uploaded ComfyUI startup script")
        except subprocess.TimeoutExpired:
            raise RunPodError("Timed out uploading startup script")
        except RunPodError:
            raise
        except Exception as e:
            raise RunPodError(f"Failed to upload startup script: {e}")

        # Make executable and start in background
        start_cmd = f"{pod.ssh_command} -tt 'chmod +x /workspace/start_comfyui.sh && nohup /workspace/start_comfyui.sh > /workspace/comfyui_startup.log 2>&1 &'"
        try:
            result = subprocess.run(
                start_cmd, shell=True, timeout=30, capture_output=True, text=True
            )
            logger.info("Started ComfyUI server in background")
        except Exception as e:
            logger.warning("Failed to start ComfyUI (may already be running)", error=str(e))

    async def _wait_for_comfyui_ready(self, pod: PodStatus) -> None:
        """Wait for ComfyUI server to become ready via RunPod HTTP proxy."""
        config = self.ltx2_config

        # Use RunPod's HTTP proxy URL (no tunnel needed)
        comfyui_url = f"https://{pod.id}-{config.comfyui_port}.proxy.runpod.net"
        logger.info("Waiting for ComfyUI via HTTP proxy", url=comfyui_url)

        # Wait for health check
        start_time = time.time()
        timeout = 300  # 5 minutes for ComfyUI to start

        async with httpx.AsyncClient(timeout=15) as client:
            while time.time() - start_time < timeout:
                try:
                    resp = await client.get(f"{comfyui_url}/system_stats")
                    if resp.status_code == 200:
                        logger.info("ComfyUI is ready!", url=comfyui_url)
                        return
                except Exception as e:
                    logger.debug("ComfyUI not ready yet", error=str(e))

                await asyncio.sleep(5)

        logger.warning("ComfyUI did not become healthy within timeout, continuing anyway")

    async def _setup_endpoint(self, pod: PodStatus) -> LTX2Endpoint:
        """Setup endpoint using RunPod's HTTP proxy (no tunnel needed)."""
        config = self.ltx2_config

        # Use RunPod's HTTP proxy URL
        comfyui_url = f"https://{pod.id}-{config.comfyui_port}.proxy.runpod.net"

        endpoint = LTX2Endpoint(
            pod_id=pod.id,
            comfyui_url=comfyui_url,
            tunnel=None,  # No tunnel needed with HTTP proxy
        )

        # Check health
        await self._update_health(endpoint)

        return endpoint

    async def _update_health(self, endpoint: LTX2Endpoint) -> None:
        """Update health status for ComfyUI."""
        async with httpx.AsyncClient(timeout=5) as client:
            try:
                resp = await client.get(f"{endpoint.comfyui_url}/system_stats")
                endpoint.comfyui_healthy = resp.status_code == 200
            except Exception:
                endpoint.comfyui_healthy = False

    async def _verify_endpoint(self, endpoint: LTX2Endpoint) -> bool:
        """Verify endpoint is still healthy."""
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
        config = self.ltx2_config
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
                "Releasing LTX-2 endpoint",
                pod_id=self._active_endpoint.pod_id,
                will_shutdown_after_minutes=self.ltx2_config.idle_timeout_minutes,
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
            "model": "ltx-2-19b-fp8",
        }

        if self._active_endpoint is not None:
            ep = self._active_endpoint
            status["active_endpoint"] = {
                "pod_id": ep.pod_id,
                "comfyui_url": ep.comfyui_url,
                "idle_seconds": ep.idle_seconds,
                "age_seconds": ep.age_seconds,
                "healthy": ep.comfyui_healthy,
            }

        return status


# =============================================================================
# CONVENIENCE FUNCTIONS
# =============================================================================


async def get_ltx2_endpoint() -> LTX2Endpoint:
    """
    Get an LTX-2 video generation endpoint.

    Usage:
        endpoint = await get_ltx2_endpoint()
        # Use endpoint.comfyui_url to access ComfyUI API
    """
    async with LTX2RunPodManager() as manager:
        return await manager.ensure_server()
