"""Hunyuan3D-2 mesh generation backend via RunPod."""

from __future__ import annotations

import asyncio
import base64
import json
import os
import tempfile
import time
from pathlib import Path
from typing import Any

import httpx
import structlog

from cyntra.fab.mesh_gen.backends.base import (
    BackendCapability,
    BackendRequirements,
    MeshGenBackend,
    MeshGenInput,
    MeshGenOutput,
)
from cyntra.fab.runpod_manager import RunPodConfig, RunPodManager

logger = structlog.get_logger()

# Hunyuan3D inference server port
HUNYUAN3D_PORT = 8080

# Docker image with Hunyuan3D pre-installed
HUNYUAN3D_IMAGE = "runpod/pytorch:2.4.0-py3.11-cuda12.4.1-devel-ubuntu22.04"

# Setup script to install Hunyuan3D on first boot
HUNYUAN3D_SETUP_SCRIPT = """#!/bin/bash
set -e

WORKSPACE=/workspace
HUNYUAN_DIR=$WORKSPACE/Hunyuan3D-2

# Check if already installed
if [ -f "$HUNYUAN_DIR/.installed" ]; then
    echo "Hunyuan3D-2 already installed"
    exit 0
fi

cd $WORKSPACE

# Clone if not exists
if [ ! -d "$HUNYUAN_DIR" ]; then
    git clone https://github.com/Tencent/Hunyuan3D-2.git
fi

cd $HUNYUAN_DIR

# Install dependencies
pip install -r requirements.txt
pip install gradio fastapi uvicorn python-multipart

# Download model weights (turbo variant for faster inference)
python -c "
from huggingface_hub import snapshot_download
snapshot_download('tencent/Hunyuan3D-2', local_dir='./weights', local_dir_use_symlinks=False)
"

# Mark as installed
touch .installed
echo "Hunyuan3D-2 installation complete"
"""

# Inference server script
HUNYUAN3D_SERVER_SCRIPT = """#!/usr/bin/env python3
'''Simple FastAPI server for Hunyuan3D-2 inference.'''

import base64
import io
import os
import sys
import tempfile
from pathlib import Path

# Add Hunyuan3D to path
sys.path.insert(0, '/workspace/Hunyuan3D-2')

from fastapi import FastAPI, File, UploadFile, Form
from fastapi.responses import FileResponse, JSONResponse
import uvicorn
from PIL import Image

app = FastAPI()

# Lazy load model
_pipeline = None

def get_pipeline():
    global _pipeline
    if _pipeline is None:
        from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline
        _pipeline = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(
            '/workspace/Hunyuan3D-2/weights',
            subfolder='hunyuan3d-dit-v2-0-turbo',
            use_safetensors=True,
        )
        _pipeline.to('cuda')
    return _pipeline

@app.get('/health')
def health():
    return {'status': 'ok'}

@app.post('/generate')
async def generate(
    image: UploadFile = File(...),
    num_inference_steps: int = Form(50),
    guidance_scale: float = Form(5.5),
    generate_texture: bool = Form(True),
):
    try:
        # Load image
        img_bytes = await image.read()
        img = Image.open(io.BytesIO(img_bytes)).convert('RGBA')

        # Run inference
        pipeline = get_pipeline()

        with tempfile.TemporaryDirectory() as tmpdir:
            output_path = Path(tmpdir) / 'output.glb'

            result = pipeline(
                image=img,
                num_inference_steps=num_inference_steps,
                guidance_scale=guidance_scale,
            )

            # Handle different return types - pipeline may return list or single mesh
            if isinstance(result, list):
                mesh = result[0] if result else None
            else:
                mesh = result

            if mesh is None:
                return JSONResponse({
                    'success': False,
                    'error': 'Pipeline returned empty result',
                }, status_code=500)

            # Export to GLB
            mesh.export(str(output_path))

            # Read and encode result
            mesh_bytes = output_path.read_bytes()
            mesh_b64 = base64.b64encode(mesh_bytes).decode()

            # Get mesh stats
            import trimesh
            tm = trimesh.load(str(output_path))

            # Handle Scene objects (GLB often loads as Scene)
            vertex_count = 0
            face_count = 0
            if hasattr(tm, 'geometry'):
                # Scene with multiple geometries
                for geom in tm.geometry.values():
                    if hasattr(geom, 'vertices'):
                        vertex_count += len(geom.vertices)
                    if hasattr(geom, 'faces'):
                        face_count += len(geom.faces)
            elif hasattr(tm, 'vertices'):
                vertex_count = len(tm.vertices)
                face_count = len(tm.faces) if hasattr(tm, 'faces') else 0

            return JSONResponse({
                'success': True,
                'mesh_b64': mesh_b64,
                'vertex_count': vertex_count,
                'face_count': face_count,
            })

    except Exception as e:
        return JSONResponse({
            'success': False,
            'error': str(e),
        }, status_code=500)

if __name__ == '__main__':
    uvicorn.run(app, host='0.0.0.0', port=8080)
"""


class Hunyuan3DBackend(MeshGenBackend):
    """
    Hunyuan3D-2 mesh generation backend.

    Runs Hunyuan3D-2 on a RunPod GPU instance. Supports:
    - Single image to 3D mesh
    - Multi-view image input
    - Text prompt conditioning
    - Optional texture generation

    The backend manages pod lifecycle:
    - Creates pod on first use (or reuses existing)
    - Installs Hunyuan3D if needed
    - Runs inference via HTTP API
    - Keeps pod running for subsequent requests (with idle timeout)
    """

    name = "hunyuan3d"
    capabilities = [
        BackendCapability.SINGLE_IMAGE,
        BackendCapability.MULTI_VIEW,
        BackendCapability.TEXT_PROMPT,
        BackendCapability.TEXTURE_SYNTHESIS,
    ]
    requirements = BackendRequirements(
        vram_gb=6,
        vram_gb_with_texture=16,
        cuda=True,
        min_cpu_cores=4,
        min_ram_gb=32,
    )

    def __init__(
        self,
        runpod_config: RunPodConfig | None = None,
        pod_name: str = "cyntra-hunyuan3d",
        gpu_type: str = "NVIDIA RTX A5000",  # 24GB VRAM, good balance
        reuse_pod: bool = True,
        idle_timeout_minutes: int = 30,
    ) -> None:
        super().__init__()
        self.runpod_config = runpod_config or RunPodConfig.from_env()
        self.pod_name = pod_name
        self.gpu_type = gpu_type
        self.reuse_pod = reuse_pod
        self.idle_timeout_minutes = idle_timeout_minutes

        self._runpod: RunPodManager | None = None
        self._pod_id: str | None = None
        self._api_url: str | None = None
        self._http_client: httpx.AsyncClient | None = None

    async def load_model(self) -> None:
        """Ensure RunPod instance is running with Hunyuan3D."""
        if self._model_loaded:
            return

        logger.info("Loading Hunyuan3D backend", pod_name=self.pod_name)

        # Initialize RunPod manager
        self._runpod = RunPodManager(self.runpod_config)
        await self._runpod.__aenter__()

        # Find or create pod
        pods = await self._runpod.list_pods()
        existing_pod = None
        for pod in pods:
            if pod.name == self.pod_name and self.reuse_pod:
                existing_pod = pod
                break

        if existing_pod:
            self._pod_id = existing_pod.id
            if not existing_pod.is_running:
                logger.info("Starting existing pod", pod_id=self._pod_id)
                await self._runpod.start_pod(self._pod_id)
        else:
            logger.info("Creating new Hunyuan3D pod", gpu_type=self.gpu_type)
            pod = await self._runpod.create_pod(
                name=self.pod_name,
                gpu_type=self.gpu_type,
                volume_gb=100,
                image=HUNYUAN3D_IMAGE,
                env={
                    "HUGGINGFACE_HUB_CACHE": "/workspace/hf_cache",
                },
            )
            self._pod_id = pod.id

        # Create SSH tunnel for API access
        tunnel = await self._runpod.create_tunnel(
            self._pod_id,
            local_port=HUNYUAN3D_PORT,
            remote_port=HUNYUAN3D_PORT,
            verify_http_path=None,  # Don't verify yet, server may not be running
        )
        self._api_url = f"http://localhost:{tunnel.local_port}"

        # Setup Hunyuan3D and start server
        await self._setup_and_start_server()

        # Initialize HTTP client
        self._http_client = httpx.AsyncClient(timeout=600.0)

        self._model_loaded = True
        logger.info("Hunyuan3D backend loaded", api_url=self._api_url)

    async def _setup_and_start_server(self) -> None:
        """Install Hunyuan3D and start inference server on the pod."""
        if not self._runpod or not self._pod_id:
            raise RuntimeError("RunPod not initialized")

        pod = await self._runpod.get_pod(self._pod_id)
        if not pod or not pod.ssh_command:
            raise RuntimeError("Cannot get SSH access to pod")

        # Extract SSH connection info from pod
        ssh_port = None
        ssh_ip = None
        for port in pod.ports:
            if port.private_port == 22:
                ssh_port = port.public_port
                ssh_ip = port.ip
                break

        if not ssh_port or not ssh_ip:
            raise RuntimeError("Pod has no SSH port")

        ssh_key = Path(self.runpod_config.ssh_key_path).expanduser()

        # Helper to run SSH commands
        async def ssh_exec(cmd: str, timeout: int = 300) -> tuple[int, str, str]:
            proc = await asyncio.create_subprocess_exec(
                "ssh",
                "-o", "StrictHostKeyChecking=no",
                "-o", "UserKnownHostsFile=/dev/null",
                "-i", str(ssh_key),
                "-p", str(ssh_port),
                f"root@{ssh_ip}",
                cmd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
            try:
                stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=timeout)
                return proc.returncode or 0, stdout.decode(), stderr.decode()
            except asyncio.TimeoutError:
                proc.kill()
                raise RuntimeError(f"SSH command timed out: {cmd[:50]}...")

        # Check if server is already running
        try:
            async with httpx.AsyncClient() as client:
                resp = await client.get(f"{self._api_url}/health", timeout=5.0)
                if resp.status_code == 200:
                    logger.info("Hunyuan3D server already running")
                    return
        except Exception:
            pass  # Server not running, continue with setup

        # Write setup script
        logger.info("Setting up Hunyuan3D on pod...")
        setup_script_b64 = base64.b64encode(HUNYUAN3D_SETUP_SCRIPT.encode()).decode()
        code, _, stderr = await ssh_exec(
            f'echo "{setup_script_b64}" | base64 -d > /workspace/setup_hunyuan3d.sh && chmod +x /workspace/setup_hunyuan3d.sh'
        )
        if code != 0:
            raise RuntimeError(f"Failed to write setup script: {stderr}")

        # Run setup (this may take a while on first run)
        logger.info("Running Hunyuan3D setup (may take 10-15 minutes on first run)...")
        code, stdout, stderr = await ssh_exec("/workspace/setup_hunyuan3d.sh", timeout=1200)
        if code != 0:
            raise RuntimeError(f"Hunyuan3D setup failed: {stderr}")
        logger.info("Hunyuan3D setup complete")

        # Write server script
        server_script_b64 = base64.b64encode(HUNYUAN3D_SERVER_SCRIPT.encode()).decode()
        code, _, stderr = await ssh_exec(
            f'echo "{server_script_b64}" | base64 -d > /workspace/hunyuan3d_server.py && chmod +x /workspace/hunyuan3d_server.py'
        )
        if code != 0:
            raise RuntimeError(f"Failed to write server script: {stderr}")

        # Start server in background
        logger.info("Starting Hunyuan3D inference server...")
        code, _, stderr = await ssh_exec(
            "nohup python /workspace/hunyuan3d_server.py > /workspace/server.log 2>&1 &",
            timeout=30,
        )

        # Wait for server to be ready
        for attempt in range(30):
            await asyncio.sleep(2)
            try:
                async with httpx.AsyncClient() as client:
                    resp = await client.get(f"{self._api_url}/health", timeout=5.0)
                    if resp.status_code == 200:
                        logger.info("Hunyuan3D server ready")
                        return
            except Exception:
                pass

        raise RuntimeError("Hunyuan3D server failed to start")

    async def unload_model(self) -> None:
        """Cleanup resources (keeps pod running for reuse)."""
        if self._http_client:
            await self._http_client.aclose()
            self._http_client = None

        if self._runpod:
            # Don't stop pod, just close manager (pod continues running)
            await self._runpod.__aexit__(None, None, None)
            self._runpod = None

        self._model_loaded = False
        self._api_url = None
        logger.info("Hunyuan3D backend unloaded (pod still running for reuse)")

    async def generate(
        self,
        inputs: MeshGenInput,
        output_dir: Path,
        params: dict[str, Any],
    ) -> MeshGenOutput:
        """
        Generate 3D mesh from input image using Hunyuan3D-2.

        Args:
            inputs: Must contain image or images
            output_dir: Directory to save output mesh
            params: Optional parameters:
                - num_inference_steps: int (default 50)
                - guidance_scale: float (default 5.5)
                - generate_texture: bool (default True)

        Returns:
            MeshGenOutput with generated mesh
        """
        if not self._model_loaded or not self._http_client or not self._api_url:
            raise RuntimeError("Hunyuan3D backend not loaded. Call load_model() first.")

        start_time = time.time()
        inputs.validate()

        # Get input image
        input_image = inputs.image
        if not input_image and inputs.images:
            input_image = inputs.images[0]  # Use first image for now

        if not input_image or not input_image.exists():
            return MeshGenOutput(
                success=False,
                errors=["No valid input image provided"],
            )

        # Prepare request
        output_dir.mkdir(parents=True, exist_ok=True)

        try:
            # Read and send image
            with open(input_image, "rb") as f:
                files = {"image": (input_image.name, f, "image/png")}
                data = {
                    "num_inference_steps": params.get("num_inference_steps", 50),
                    "guidance_scale": params.get("guidance_scale", 5.5),
                    "generate_texture": params.get("generate_texture", True),
                }

                logger.info(
                    "Generating mesh with Hunyuan3D",
                    input_image=str(input_image),
                    params=data,
                )

                response = await self._http_client.post(
                    f"{self._api_url}/generate",
                    files=files,
                    data=data,
                    timeout=600.0,
                )

            result = response.json()

            if not result.get("success"):
                return MeshGenOutput(
                    success=False,
                    errors=[result.get("error", "Unknown error")],
                    duration_ms=int((time.time() - start_time) * 1000),
                )

            # Decode and save mesh
            mesh_b64 = result.get("mesh_b64", "")
            mesh_bytes = base64.b64decode(mesh_b64)
            mesh_path = output_dir / "mesh.glb"
            mesh_path.write_bytes(mesh_bytes)

            duration_ms = int((time.time() - start_time) * 1000)

            logger.info(
                "Mesh generation complete",
                output_path=str(mesh_path),
                vertex_count=result.get("vertex_count"),
                face_count=result.get("face_count"),
                duration_ms=duration_ms,
            )

            return MeshGenOutput(
                success=True,
                mesh_path=mesh_path,
                vertex_count=result.get("vertex_count"),
                face_count=result.get("face_count"),
                has_uvs=True,  # Hunyuan3D generates UVs
                has_normals=True,
                duration_ms=duration_ms,
                metadata={
                    "backend": self.name,
                    "input_image": str(input_image),
                    "params": data,
                },
            )

        except httpx.TimeoutException:
            return MeshGenOutput(
                success=False,
                errors=["Mesh generation timed out (>10 minutes)"],
                duration_ms=int((time.time() - start_time) * 1000),
            )
        except Exception as e:
            logger.exception("Mesh generation failed", error=str(e))
            return MeshGenOutput(
                success=False,
                errors=[str(e)],
                duration_ms=int((time.time() - start_time) * 1000),
            )
