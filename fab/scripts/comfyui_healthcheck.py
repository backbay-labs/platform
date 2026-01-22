"""ComfyUI healthcheck for Fab video workflows.

This is a lightweight preflight to confirm:
- the ComfyUI endpoint is reachable, and
- required node classes for the LTX2 depth workflow are installed.

Usage:
  COMFYUI_BASE_URL=https://<pod>-8888.proxy.runpod.net python fab/scripts/comfyui_healthcheck.py
"""

from __future__ import annotations

import os
import sys

import httpx


REQUIRED_NODES = [
    "VHS_LoadVideo",
    "VHS_VideoCombine",
    "EmptyLTXVLatentVideo",
    "LTXVAddGuidesFromBatch",
    "LTXVGemmaCLIPModelLoader",
    "ImageResizeKJ",
]


def _base_url() -> str:
    base = os.environ.get("COMFYUI_BASE_URL")
    if base and base.strip():
        return base.rstrip("/")
    host = os.environ.get("COMFYUI_HOST", "localhost")
    port = os.environ.get("COMFYUI_PORT", "8188")
    scheme = os.environ.get("COMFYUI_SCHEME", "http")
    return f"{scheme}://{host}:{port}"


def main() -> int:
    url = f"{_base_url()}/object_info"
    with httpx.Client(timeout=20) as client:
        resp = client.get(url, headers={"User-Agent": "fab-healthcheck"})
        resp.raise_for_status()
        data = resp.json()

    missing = [n for n in REQUIRED_NODES if n not in data]
    if missing:
        print("✗ ComfyUI reachable, but required nodes are missing:")
        for n in missing:
            print(f"  - {n}")
        return 2

    print("✓ ComfyUI reachable and required nodes present")
    print(f"  endpoint: {url}")
    print(f"  nodes: {', '.join(REQUIRED_NODES)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

