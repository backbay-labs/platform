#!/usr/bin/env python3
"""
Live test for LTX-2 RunPod integration.

This script spins up an actual RunPod pod with LTX-2 and tests the ComfyUI endpoint.
Run with: python kernel/tests/fab/test_ltx2_runpod_live.py
"""

import asyncio
import importlib.util
import json
import os
import sys
import types
from pathlib import Path

if "pytest" in sys.modules:
    import pytest

    pytest.skip("Live RunPod test (run as script only).", allow_module_level=True)

# Load .env file if present
_repo_root = Path(__file__).resolve().parent.parent.parent.parent
_env_file = _repo_root / ".env"
if _env_file.exists():
    with open(_env_file) as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, _, value = line.partition("=")
                # Remove quotes if present
                value = value.strip().strip('"').strip("'")
                os.environ.setdefault(key.strip(), value)

# Direct module loading to bypass fab __init__.py chain (has broken imports)
_kernel_src = Path(__file__).resolve().parent.parent.parent / "src"
sys.path.insert(0, str(_kernel_src))

# Set up package namespace without loading __init__.py files
def _load_module(name: str, path: Path) -> types.ModuleType:
    """Load a module directly from path without going through __init__.py."""
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module

# Create package stubs so relative imports work
_runpod_pkg = types.ModuleType("cyntra.fab.adapters.runpod")
_runpod_pkg.__path__ = [str(_kernel_src / "cyntra" / "fab" / "adapters" / "runpod")]
sys.modules["cyntra"] = types.ModuleType("cyntra")
sys.modules["cyntra.fab"] = types.ModuleType("cyntra.fab")
sys.modules["cyntra.fab.adapters"] = types.ModuleType("cyntra.fab.adapters")
sys.modules["cyntra.fab.adapters.runpod"] = _runpod_pkg

# Load manager first (ltx2 depends on it via relative import)
_manager = _load_module(
    "cyntra.fab.adapters.runpod.manager",
    _kernel_src / "cyntra" / "fab" / "adapters" / "runpod" / "manager.py"
)

# Now load ltx2
_ltx2 = _load_module(
    "cyntra.fab.adapters.runpod.ltx2",
    _kernel_src / "cyntra" / "fab" / "adapters" / "runpod" / "ltx2.py"
)

LTX2RunPodManager = _ltx2.LTX2RunPodManager
LTX2PodConfig = _ltx2.LTX2PodConfig

import httpx


async def test_ltx2_pod():
    """Spin up an LTX-2 pod and test the ComfyUI endpoint."""

    print("=" * 60)
    print("LTX-2 RunPod Live Test")
    print("=" * 60)

    # Use a shorter startup timeout for testing
    config = LTX2PodConfig(
        idle_timeout_minutes=15,  # Shorter for testing
        startup_timeout_seconds=1800,  # 30 min for full model download
    )

    async with LTX2RunPodManager(ltx2_config=config) as manager:
        print("\n[1/4] Creating/connecting to LTX-2 pod...")
        print("      This may take 20-30 minutes on first run (model downloads)")

        try:
            endpoint = await manager.ensure_server()
            print(f"      ✓ Pod ready: {endpoint.pod_id}")
            print(f"      ✓ ComfyUI URL: {endpoint.comfyui_url}")
            print(f"      ✓ Healthy: {endpoint.comfyui_healthy}")
        except Exception as e:
            print(f"      ✗ Failed to create pod: {e}")
            raise

        print("\n[2/4] Testing ComfyUI health endpoint...")
        async with httpx.AsyncClient(timeout=30) as client:
            try:
                resp = await client.get(f"{endpoint.comfyui_url}/system_stats")
                if resp.status_code == 200:
                    stats = resp.json()
                    print(f"      ✓ ComfyUI is running")
                    print(f"      ✓ VRAM: {stats.get('devices', [{}])[0].get('vram_total', 'N/A')}")
                else:
                    print(f"      ✗ Unexpected status: {resp.status_code}")
            except Exception as e:
                print(f"      ✗ Health check failed: {e}")

        print("\n[3/4] Testing ComfyUI object_info (available nodes)...")
        async with httpx.AsyncClient(timeout=30) as client:
            try:
                resp = await client.get(f"{endpoint.comfyui_url}/object_info")
                if resp.status_code == 200:
                    nodes = resp.json()
                    print(f"      ✓ {len(nodes)} nodes available")

                    # Check for LTX-specific nodes
                    ltx_nodes = [n for n in nodes.keys() if 'ltx' in n.lower() or 'LTX' in n]
                    print(f"      ✓ LTX nodes found: {len(ltx_nodes)}")
                    for node in ltx_nodes[:5]:
                        print(f"        - {node}")
                    if len(ltx_nodes) > 5:
                        print(f"        ... and {len(ltx_nodes) - 5} more")
                else:
                    print(f"      ✗ Unexpected status: {resp.status_code}")
            except Exception as e:
                print(f"      ✗ Object info failed: {e}")

        print("\n[4/4] Testing simple workflow queue...")
        # Create a minimal test workflow (just loads the model)
        test_workflow = {
            "1": {
                "class_type": "CheckpointLoaderSimple",
                "inputs": {
                    "ckpt_name": "ltx-2-19b-dev-fp8.safetensors"
                }
            }
        }

        async with httpx.AsyncClient(timeout=60) as client:
            try:
                resp = await client.post(
                    f"{endpoint.comfyui_url}/prompt",
                    json={"prompt": test_workflow}
                )
                if resp.status_code == 200:
                    result = resp.json()
                    print(f"      ✓ Workflow queued: {result.get('prompt_id', 'unknown')}")
                else:
                    print(f"      ⚠ Queue returned status {resp.status_code}")
                    print(f"        Response: {resp.text[:200]}")
            except Exception as e:
                print(f"      ⚠ Queue test failed: {e}")

        print("\n" + "=" * 60)
        print("Test Summary")
        print("=" * 60)
        print(f"Pod ID: {endpoint.pod_id}")
        print(f"ComfyUI URL: {endpoint.comfyui_url}")
        print(f"Status: {'HEALTHY' if endpoint.comfyui_healthy else 'UNHEALTHY'}")
        print("\nThe pod will auto-shutdown after 15 minutes of idle time.")
        print("To manually shutdown, run:")
        print(f"  await manager.force_shutdown()")
        print("=" * 60)

        # Get status
        status = await manager.get_status()
        print(f"\nFull status: {json.dumps(status, indent=2, default=str)}")

        return endpoint


if __name__ == "__main__":
    endpoint = asyncio.run(test_ltx2_pod())
