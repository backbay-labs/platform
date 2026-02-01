"""Auto-repair execution - run Blender scripts to fix mesh issues."""

from __future__ import annotations

import json
import os
import subprocess
import tempfile
import time
from pathlib import Path
from typing import Any

import structlog

logger = structlog.get_logger()


def execute_auto_repair(
    mesh_path: Path,
    repair_script: str,
    output_dir: Path,
    params: dict[str, Any] | None = None,
    blender_path: str | None = None,
    timeout: int = 300,
) -> dict[str, Any]:
    """
    Execute a Blender repair script on a mesh.

    The repair script must follow the contract:
    - Accept inputs: mesh_path, output_dir, params
    - Return: {"success": bool, "outputs": [...], "metadata": {...}, "errors": [...]}

    Args:
        mesh_path: Path to mesh file to repair
        repair_script: Path to Blender Python script
        output_dir: Directory for repaired output
        params: Optional parameters for repair script
        blender_path: Path to Blender executable (auto-detected if None)
        timeout: Timeout in seconds

    Returns:
        Result dict with success, outputs, metadata, errors
    """
    start_time = time.time()

    # Find Blender
    blender = blender_path or _find_blender()
    if not blender:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": ["Blender executable not found"],
        }

    # Validate inputs
    if not mesh_path.exists():
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": [f"Mesh file not found: {mesh_path}"],
        }

    # Find repair script
    script_path = Path(repair_script)
    if not script_path.is_absolute():
        # Try relative to repo root
        repo_root = _find_repo_root()
        if repo_root:
            script_path = repo_root / repair_script

    if not script_path.exists():
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": [f"Repair script not found: {repair_script}"],
        }

    # Create output directory
    output_dir.mkdir(parents=True, exist_ok=True)

    # Prepare wrapper script
    wrapper_script = _generate_wrapper_script(
        repair_script=str(script_path),
        mesh_path=str(mesh_path),
        output_dir=str(output_dir),
        params=params or {},
    )

    # Write wrapper to temp file
    with tempfile.NamedTemporaryFile(
        mode="w",
        suffix=".py",
        delete=False,
    ) as f:
        f.write(wrapper_script)
        wrapper_path = f.name

    # Run Blender with wrapper
    try:
        result_path = output_dir / "_repair_result.json"

        cmd = [
            blender,
            "--background",
            "--factory-startup",
            "--python",
            wrapper_path,
            "--",
            str(result_path),
        ]

        logger.info(
            "Executing auto-repair",
            mesh_path=str(mesh_path),
            repair_script=repair_script,
            output_dir=str(output_dir),
        )

        env = os.environ.copy()
        env["PYTHONHASHSEED"] = "0"  # Determinism

        process = subprocess.run(
            cmd,
            capture_output=True,
            timeout=timeout,
            env=env,
        )

        duration_ms = int((time.time() - start_time) * 1000)

        # Check for result file
        if result_path.exists():
            try:
                result = json.loads(result_path.read_text())
                result["metadata"]["duration_ms"] = duration_ms
                result["metadata"]["repair_script"] = repair_script
                logger.info(
                    "Auto-repair complete",
                    success=result.get("success"),
                    duration_ms=duration_ms,
                )
                return result
            except json.JSONDecodeError as e:
                logger.error("Failed to parse repair result", error=str(e))

        # No result file or parse error - check process output
        if process.returncode != 0:
            stderr = process.stderr.decode("utf-8", errors="replace")
            return {
                "success": False,
                "outputs": [],
                "metadata": {
                    "duration_ms": duration_ms,
                    "repair_script": repair_script,
                    "return_code": process.returncode,
                },
                "errors": [
                    f"Blender process failed with code {process.returncode}",
                    stderr[-2000:] if len(stderr) > 2000 else stderr,
                ],
            }

        # Process succeeded but no result file
        return {
            "success": False,
            "outputs": [],
            "metadata": {
                "duration_ms": duration_ms,
                "repair_script": repair_script,
            },
            "errors": ["Repair script did not produce result file"],
        }

    except subprocess.TimeoutExpired:
        return {
            "success": False,
            "outputs": [],
            "metadata": {
                "duration_ms": timeout * 1000,
                "repair_script": repair_script,
            },
            "errors": [f"Repair timed out after {timeout} seconds"],
        }
    except Exception as e:
        logger.exception("Auto-repair failed", error=str(e))
        return {
            "success": False,
            "outputs": [],
            "metadata": {"repair_script": repair_script},
            "errors": [str(e)],
        }
    finally:
        # Cleanup wrapper
        try:
            os.unlink(wrapper_path)
        except Exception:
            pass


def _generate_wrapper_script(
    repair_script: str,
    mesh_path: str,
    output_dir: str,
    params: dict[str, Any],
) -> str:
    """Generate Blender wrapper script."""
    return f'''
import sys
import json
from pathlib import Path

# Get result path from command line
result_path = Path(sys.argv[sys.argv.index("--") + 1])

# Parameters
mesh_path = Path({repr(mesh_path)})
output_dir = Path({repr(output_dir)})
params = {repr(params)}

# Import and run repair script
import importlib.util
spec = importlib.util.spec_from_file_location("repair_script", {repr(repair_script)})
repair_module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(repair_module)

# Execute repair
try:
    result = repair_module.execute(
        mesh_path=mesh_path,
        output_dir=output_dir,
        params=params,
    )
except Exception as e:
    result = {{
        "success": False,
        "outputs": [],
        "metadata": {{}},
        "errors": [str(e)],
    }}

# Write result
result_path.write_text(json.dumps(result, indent=2))
'''


def _find_blender() -> str | None:
    """Find Blender executable."""
    # Check environment variable
    blender_path = os.environ.get("BLENDER_PATH")
    if blender_path and Path(blender_path).exists():
        return blender_path

    # Check common locations
    candidates = [
        "/Applications/Blender.app/Contents/MacOS/Blender",  # macOS
        "/usr/bin/blender",  # Linux
        "/snap/bin/blender",  # Linux snap
        "C:\\Program Files\\Blender Foundation\\Blender 4.2\\blender.exe",  # Windows
    ]

    for candidate in candidates:
        if Path(candidate).exists():
            return candidate

    # Try PATH
    import shutil
    return shutil.which("blender")


def _find_repo_root() -> Path | None:
    """Find repository root directory."""
    # Check environment variable
    repo_root = os.environ.get("CYNTRA_REPO_ROOT")
    if repo_root:
        return Path(repo_root)

    # Walk up from current file
    current = Path(__file__).resolve()
    for parent in current.parents:
        if (parent / ".git").exists():
            return parent
        if (parent / "CLAUDE.md").exists():
            return parent

    return None
