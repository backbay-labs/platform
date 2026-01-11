#!/usr/bin/env python3
"""
Quick LTX-2 pod setup on RunPod.

Usage:
    python scripts/ltx2_pod_setup.py create    # Create and start pod
    python scripts/ltx2_pod_setup.py status    # Check pod status
    python scripts/ltx2_pod_setup.py ssh       # Print SSH command
    python scripts/ltx2_pod_setup.py stop      # Stop pod (save costs!)

Requires: RUNPOD_API_KEY environment variable
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path

# Add kernel to path
sys.path.insert(0, str(Path(__file__).parent.parent / "kernel" / "src"))

from cyntra.fab.runpod_manager import RunPodConfig, RunPodManager

POD_NAME = "ltx2-experiment"
GPU_TYPE = "NVIDIA A100-SXM4-80GB"  # 80GB for full model at $1.39/hr
VOLUME_GB = 150  # Models are ~20-30GB total


async def list_gpus():
    """List available GPUs with pricing."""
    config = RunPodConfig.from_env()
    async with RunPodManager(config) as manager:
        gpus = await manager.get_available_gpus()

        print("\n Available GPUs for LTX-2:")
        print("-" * 80)
        print(f"{'GPU':<35} {'VRAM':<10} {'Price/hr':<12} {'Stock':<10}")
        print("-" * 80)

        # Filter to GPUs with enough VRAM (24GB+)
        suitable = [g for g in gpus if g.get("memory_gb", 0) >= 24]
        for gpu in suitable[:15]:
            name = gpu.get("name", "")[:34]
            mem = f"{gpu.get('memory_gb', 0)}GB"
            price = f"${gpu.get('on_demand_price', 0):.2f}"
            stock = gpu.get("stock", "")
            print(f"{name:<35} {mem:<10} {price:<12} {stock:<10}")

        print("\nRecommended: A100 40GB ($1.49/hr) for distilled, A100 80GB ($2.21/hr) for full")


async def create_pod():
    """Create a new LTX-2 experiment pod."""
    config = RunPodConfig.from_env()
    async with RunPodManager(config) as manager:
        # Check if pod already exists
        pods = await manager.list_pods()
        existing = next((p for p in pods if p.name == POD_NAME), None)

        if existing:
            if existing.is_running:
                print(f"✓ Pod '{POD_NAME}' already running!")
                print(f"  ID: {existing.id}")
                print(f"  GPU: {existing.gpu_type}")
                print(f"  SSH: {existing.ssh_command}")
                return existing
            else:
                print(f"→ Starting existing pod '{POD_NAME}'...")
                pod = await manager.start_pod(existing.id)
                print(f"✓ Pod started!")
                print(f"  SSH: {pod.ssh_command}")
                return pod

        print(f"→ Creating pod '{POD_NAME}' with {GPU_TYPE}...")
        print(f"  Volume: {VOLUME_GB}GB")
        print("  This may take 1-2 minutes...")

        pod = await manager.create_pod(
            name=POD_NAME,
            gpu_type=GPU_TYPE,
            volume_gb=VOLUME_GB,
            # Use pytorch base image - we'll install LTX-2 manually
            image="runpod/pytorch:2.4.0-py3.11-cuda12.4.1-devel-ubuntu22.04",
            env={
                "JUPYTER_PASSWORD": "ltx2",  # For optional Jupyter access
            },
        )

        print(f"\n✓ Pod created and running!")
        print(f"  ID: {pod.id}")
        print(f"  GPU: {pod.gpu_type}")
        print(f"  Cost: ${pod.cost_per_hour:.2f}/hr")
        print(f"\n  SSH: {pod.ssh_command}")

        print("\n" + "=" * 60)
        print("SETUP INSTRUCTIONS (run after SSH):")
        print("=" * 60)
        print_setup_instructions()

        return pod


async def get_status():
    """Get status of LTX-2 pod."""
    config = RunPodConfig.from_env()
    async with RunPodManager(config) as manager:
        pods = await manager.list_pods()
        pod = next((p for p in pods if p.name == POD_NAME), None)

        if not pod:
            print(f"✗ Pod '{POD_NAME}' not found")
            print("  Run: python scripts/ltx2_pod_setup.py create")
            return None

        print(f"\n Pod: {pod.name}")
        print(f"  Status: {pod.status}")
        print(f"  GPU: {pod.gpu_type}")
        if pod.is_running:
            print(f"  Uptime: {pod.uptime_seconds // 60} minutes")
            print(f"  Cost: ${pod.cost_per_hour:.2f}/hr")
            if pod.gpu_utilization is not None:
                print(f"  GPU Util: {pod.gpu_utilization}%")
            print(f"\n  SSH: {pod.ssh_command}")

        return pod


async def get_ssh():
    """Print SSH command for pod."""
    config = RunPodConfig.from_env()
    async with RunPodManager(config) as manager:
        pods = await manager.list_pods()
        pod = next((p for p in pods if p.name == POD_NAME), None)

        if not pod:
            print(f"Pod '{POD_NAME}' not found")
            return

        if not pod.is_running:
            print(f"Pod is {pod.status}, start it first:")
            print(f"  python scripts/ltx2_pod_setup.py create")
            return

        print(pod.ssh_command)


async def stop_pod():
    """Stop the LTX-2 pod to save costs."""
    config = RunPodConfig.from_env()
    async with RunPodManager(config) as manager:
        pods = await manager.list_pods()
        pod = next((p for p in pods if p.name == POD_NAME), None)

        if not pod:
            print(f"Pod '{POD_NAME}' not found")
            return

        if pod.is_stopped:
            print(f"Pod already stopped")
            return

        print(f"→ Stopping pod '{POD_NAME}'...")
        await manager.stop_pod(pod.id)
        print(f"✓ Pod stopped. Volume data preserved.")
        print(f"  Restart with: python scripts/ltx2_pod_setup.py create")


def print_setup_instructions():
    """Print manual setup instructions for LTX-2."""
    instructions = """
# 1. Clone LTX-2
cd /workspace
git clone https://github.com/Lightricks/LTX-2.git
cd LTX-2

# 2. Install dependencies (uses uv)
pip install uv
uv sync --frozen
source .venv/bin/activate

# 3. Download models (choose based on VRAM)
# For 40GB+ VRAM (distilled, faster):
huggingface-cli download Lightricks/LTX-2 ltx-2-19b-distilled-fp8.safetensors --local-dir models
huggingface-cli download Lightricks/LTX-2 ltx-2-spatial-upscaler-x2-1.0.safetensors --local-dir models
huggingface-cli download Lightricks/LTX-2 ltx-2-19b-distilled-lora-384.safetensors --local-dir models

# For 80GB VRAM (full quality):
# huggingface-cli download Lightricks/LTX-2 ltx-2-19b-dev-fp8.safetensors --local-dir models

# 4. Download Gemma text encoder
huggingface-cli download google/gemma-3-12b-it-qat-q4_0-unquantized --local-dir models/gemma3

# 5. Test generation (example)
python -m ltx_pipelines.cli generate \\
    --model models/ltx-2-19b-distilled-fp8.safetensors \\
    --prompt "A golden retriever running through a meadow, slow motion, cinematic" \\
    --output /workspace/output.mp4

# 6. IMPORTANT: Stop pod when done!
# From local machine: python scripts/ltx2_pod_setup.py stop
"""
    print(instructions)


def main():
    parser = argparse.ArgumentParser(description="LTX-2 RunPod management")
    parser.add_argument(
        "command",
        choices=["create", "status", "ssh", "stop", "gpus", "setup"],
        help="Command to run",
    )
    args = parser.parse_args()

    if args.command == "create":
        asyncio.run(create_pod())
    elif args.command == "status":
        asyncio.run(get_status())
    elif args.command == "ssh":
        asyncio.run(get_ssh())
    elif args.command == "stop":
        asyncio.run(stop_pod())
    elif args.command == "gpus":
        asyncio.run(list_gpus())
    elif args.command == "setup":
        print_setup_instructions()


if __name__ == "__main__":
    main()
