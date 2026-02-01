#!/usr/bin/env python3

import asyncio
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
KERNEL_SRC = ROOT / "kernel" / "src"
sys.path.append(str(KERNEL_SRC))

from cyntra.fab.adapters.runpod.manager import RunPodConfig, RunPodManager


async def main() -> None:
    image = os.environ.get("AVATAR_NEURAL_IMAGE")
    if not image:
        raise SystemExit("Set AVATAR_NEURAL_IMAGE to a registry image (e.g. ghcr.io/org/avatar-neural:latest)")

    name = os.environ.get("AVATAR_NEURAL_POD_NAME", "avatar-neural")
    gpu_type = os.environ.get("AVATAR_NEURAL_GPU_TYPE", "NVIDIA GeForce RTX 4090")

    config = RunPodConfig.from_env()
    async with RunPodManager(config) as manager:
        pod = await manager.create_pod(name=name, gpu_type=gpu_type, image=image)
        endpoint = f"https://{pod.id}-8888.proxy.runpod.net"
        print(endpoint)


if __name__ == "__main__":
    asyncio.run(main())
