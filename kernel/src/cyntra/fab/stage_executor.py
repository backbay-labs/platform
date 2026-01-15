"""
Stage Execution - Invoke Blender stages and track outputs.

Handles running Blender stage scripts in isolated, deterministic environments.
Also supports ComfyUI stages for image/texture generation.
"""

import asyncio
import builtins
import contextlib
import os
import shutil
import subprocess
import sys
import tempfile
import time
from collections.abc import Mapping
from datetime import UTC
from pathlib import Path
from typing import Any

# Lazy imports for new stage types to avoid circular dependencies
_mesh_gen_executor = None
_capture_executor = None


def _get_mesh_gen_executor():
    """Lazy import mesh_gen executor."""
    global _mesh_gen_executor
    if _mesh_gen_executor is None:
        from cyntra.fab.mesh_gen.executor import execute_mesh_gen_stage
        _mesh_gen_executor = execute_mesh_gen_stage
    return _mesh_gen_executor


def _get_capture_executor():
    """Lazy import capture executor."""
    global _capture_executor
    if _capture_executor is None:
        from cyntra.fab.capture.executor import execute_capture_stage
        _capture_executor = execute_capture_stage
    return _capture_executor


class StageExecutor:
    """Executes Blender stages with proper environment and contract."""

    def __init__(self, world_config, manifest):
        """Initialize executor."""
        self.world_config = world_config
        self.manifest = manifest

    def _disk_usage_hint(self, path: Path) -> str:
        try:
            usage = shutil.disk_usage(path)
        except Exception:
            return ""
        return f"free={usage.free} bytes, total={usage.total} bytes"

    def _ensure_writable_dir(self, path: Path, label: str) -> list[str] | None:
        try:
            path.mkdir(parents=True, exist_ok=True)
        except Exception as exc:
            return [
                f"{label} directory create failed: {path}",
                f"Error: {exc}",
            ]

        probe = path / ".cyntra_write_probe"
        try:
            probe.write_text("ok", encoding="utf-8")
            probe.unlink()
        except Exception as exc:
            errors = [
                f"{label} directory not writable: {path}",
                f"Error: {exc}",
            ]
            usage = self._disk_usage_hint(path)
            if usage:
                errors.append(f"Disk usage for {path}: {usage}")
            return errors

        return None

    def _tail_log(self, path: Path, lines: int = 40) -> str | None:
        try:
            with path.open("rb") as handle:
                handle.seek(0, os.SEEK_END)
                remaining = handle.tell()
                data = b""
                chunk_size = 8192
                while remaining > 0 and data.count(b"\n") <= lines:
                    read_size = min(chunk_size, remaining)
                    remaining -= read_size
                    handle.seek(remaining)
                    data = handle.read(read_size) + data
        except Exception:
            return None

        text = data.decode("utf-8", errors="replace")
        tail_lines = text.splitlines()[-lines:]
        if not tail_lines:
            return None
        return "\n".join(tail_lines)

    def execute_blender_stage(
        self,
        stage: dict[str, Any],
        run_dir: Path,
        stage_dir: Path,
        inputs: Mapping[str, Path],
        params: dict[str, Any],
    ) -> dict[str, Any]:
        """
        Execute a Blender stage script.

        Args:
            stage: Stage configuration dict
            run_dir: Root run directory
            stage_dir: This stage's output directory
            inputs: Map of {stage_id: stage_dir} for dependencies
            params: Resolved parameters

        Returns:
            Stage execution result with success, outputs, metadata, errors
        """
        stage_id = stage["id"]
        script_path = self.world_config.get_stage_script_path(stage)

        if not script_path.exists():
            return {
                "success": False,
                "outputs": [],
                "metadata": {},
                "errors": [f"Stage script not found: {script_path}"],
            }

        print(f"\n{'=' * 60}")
        print(f"Executing stage: {stage_id}")
        print(f"Script: {script_path}")
        print(f"{'=' * 60}\n")

        dir_errors = self._ensure_writable_dir(run_dir, "Run")
        if dir_errors:
            return {
                "success": False,
                "outputs": [],
                "metadata": {},
                "errors": dir_errors,
            }

        dir_errors = self._ensure_writable_dir(stage_dir, "Stage")
        if dir_errors:
            return {
                "success": False,
                "outputs": [],
                "metadata": {},
                "errors": dir_errors,
            }

        # Get template blend file
        template_blend = self.world_config.get_template_blend_path()

        # Create a temporary Python script that:
        # 1. Opens the template blend
        # 2. Imports the stage script
        # 3. Calls execute() with proper contract
        # 4. Writes result to a JSON file

        result_file = stage_dir / f"{stage_id}_result.json"

        # Build the execution wrapper
        wrapper_script = self._build_wrapper_script(
            script_path=script_path,
            run_dir=run_dir,
            stage_dir=stage_dir,
            inputs=inputs,
            params=params,
            manifest_data=self.manifest.to_dict(),
            result_file=result_file,
            template_blend=template_blend if stage_id == "prepare" else None,
        )

        wrapper_dir = None
        wrapper_dir_hint = os.environ.get("FAB_BLENDER_WRAPPER_DIR")
        if os.environ.get("FAB_BLENDER_DOCKER") == "1":
            wrapper_dir = stage_dir
        elif wrapper_dir_hint:
            wrapper_dir = Path(wrapper_dir_hint)
        if wrapper_dir is not None:
            wrapper_dir.mkdir(parents=True, exist_ok=True)

        # Write wrapper to temp file
        with tempfile.NamedTemporaryFile(
            mode="w",
            suffix=".py",
            delete=False,
            dir=str(wrapper_dir) if wrapper_dir is not None else None,
        ) as f:
            f.write(wrapper_script)
            wrapper_path = f.name

        try:
            # Build Blender command
            blender_exe = self.world_config.get_blender_executable()
            blender_args = self.world_config.get_blender_args()
            blender_env = self.world_config.get_blender_env()

            # Merge with current environment
            env = os.environ.copy()
            env.update(blender_env)

            # Add stage-specific env vars
            env["FAB_RUN_DIR"] = str(run_dir)
            env["FAB_STAGE_DIR"] = str(stage_dir)
            env["FAB_STAGE_ID"] = stage_id
            env["FAB_SEED"] = str(self.manifest.data["determinism"]["seed"])
            env["FAB_RUN_ID"] = self.manifest.get_run_id()

            # Build command
            cmd = [blender_exe] + blender_args

            # For prepare stage, open template directly
            if stage_id == "prepare" and template_blend is not None:
                cmd.extend([str(template_blend)])

            # Add Python script execution
            cmd.extend(["--python", wrapper_path])

            # Setup logging
            log_dir = run_dir / "logs"
            log_errors = self._ensure_writable_dir(log_dir, "Log")
            if log_errors:
                return {
                    "success": False,
                    "outputs": [],
                    "metadata": {},
                    "errors": log_errors,
                }
            log_file = log_dir / f"{stage_id}.log"

            print("Running Blender with stage script...")
            print(f"Command: {' '.join(cmd[:3])} ...")
            print(f"Log file: {log_file}")

            # Execute
            start_time = time.time()

            with open(log_file, "w") as log:
                result = subprocess.run(
                    cmd,
                    env=env,
                    stdout=log,
                    stderr=subprocess.STDOUT,
                    timeout=3600,  # 1 hour timeout
                )

            duration_ms = int((time.time() - start_time) * 1000)

            # Check result
            if result.returncode != 0:
                log_tail = self._tail_log(log_file)
                errors = [
                    f"Blender exited with code {result.returncode}",
                    f"See log: {log_file}",
                ]
                if log_tail:
                    errors.append("Log tail:\n" + log_tail)
                return {
                    "success": False,
                    "outputs": [],
                    "metadata": {"duration_ms": duration_ms},
                    "errors": errors,
                }

            # Read result from JSON file
            if not result_file.exists():
                log_tail = self._tail_log(log_file)
                errors = [
                    "Stage script did not produce result file",
                    f"Expected: {result_file}",
                    f"See log: {log_file}",
                ]
                if log_tail:
                    errors.append("Log tail:\n" + log_tail)
                return {
                    "success": False,
                    "outputs": [],
                    "metadata": {"duration_ms": duration_ms},
                    "errors": errors,
                }

            import json

            with open(result_file) as f:
                stage_result = json.load(f)

            # Add duration
            stage_result["metadata"]["duration_ms"] = duration_ms

            return stage_result

        finally:
            # Cleanup temp file
            with contextlib.suppress(builtins.BaseException):
                os.unlink(wrapper_path)

    def _build_wrapper_script(
        self,
        script_path: Path,
        run_dir: Path,
        stage_dir: Path,
        inputs: Mapping[str, Path],
        params: dict[str, Any],
        manifest_data: dict[str, Any],
        result_file: Path,
        template_blend: Path = None,
    ) -> str:
        """Build Python wrapper script for Blender execution."""

        # Convert paths to strings and make serializable
        inputs_dict = {k: str(v) for k, v in inputs.items()}

        wrapper = f"""
# Fab World Stage Execution Wrapper
# Auto-generated - do not edit

import sys
from pathlib import Path
import json
import os

import bpy


def _enforce_cpu_only():
    if os.environ.get("FAB_CPU_ONLY") != "1" and os.environ.get("CYNTRA_CPU_ONLY") != "1":
        return
    try:
        bpy.context.preferences.addons["cycles"].preferences.compute_device_type = "NONE"
        bpy.context.scene.cycles.device = "CPU"
    except Exception:
        # Best-effort: keep going even if Cycles isn't available in the current Blender context.
        return


_enforce_cpu_only()

# Add stage script directory to path
stage_script = Path(r"{script_path}")
sys.path.insert(0, str(stage_script.parent))

# Import the stage module
import importlib.util
spec = importlib.util.spec_from_file_location("stage_module", stage_script)
stage_module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(stage_module)

# Prepare arguments
run_dir = Path(r"{run_dir}")
stage_dir = Path(r"{stage_dir}")

inputs = {{k: Path(v) for k, v in {inputs_dict}.items()}}

params = {repr(params)}

manifest = {repr(manifest_data)}

def _ensure_writable_dir(path: Path, label: str) -> str | None:
    try:
        path.mkdir(parents=True, exist_ok=True)
    except Exception as exc:
        return f"{{label}} directory create failed: {{path}} ({{exc}})"

    probe = path / ".cyntra_write_probe"
    try:
        probe.write_text("ok", encoding="utf-8")
        probe.unlink()
    except Exception as exc:
        try:
            import shutil
            usage = shutil.disk_usage(path)
            hint = f" free={{usage.free}} bytes, total={{usage.total}} bytes"
        except Exception:
            hint = ""
        return f"{{label}} directory not writable: {{path}} ({{exc}}){{hint}}"

    return None


dir_error = _ensure_writable_dir(run_dir, "Run")
if not dir_error:
    dir_error = _ensure_writable_dir(stage_dir, "Stage")

if dir_error:
    result = {{
        "success": False,
        "outputs": [],
        "metadata": {{}},
        "errors": [dir_error],
    }}
else:
    # Execute the stage
    try:
        result = stage_module.execute(
            run_dir=run_dir,
            stage_dir=stage_dir,
            inputs=inputs,
            params=params,
            manifest=manifest,
        )
    except Exception as e:
        import traceback
        result = {{
            "success": False,
            "outputs": [],
            "metadata": {{}},
            "errors": [
                f"Stage execution raised exception: {{e}}",
                traceback.format_exc(),
            ],
        }}

# Write result to file
result_file = Path(r"{result_file}")
with open(result_file, "w") as f:
    json.dump(result, f, indent=2)

print(f"Stage result written to: {{result_file}}")

# Exit cleanly
bpy.ops.wm.quit_blender()
"""

        return wrapper

    def _build_python_wrapper_script(
        self,
        script_path: Path,
        run_dir: Path,
        stage_dir: Path,
        inputs: Mapping[str, Path],
        params: dict[str, Any],
        manifest_data: dict[str, Any],
        result_file: Path,
    ) -> str:
        """Build Python wrapper script for non-Blender stages."""

        inputs_dict = {k: str(v) for k, v in inputs.items()}

        wrapper = f"""
# Fab World Python Stage Execution Wrapper
# Auto-generated - do not edit

import inspect
import json
import os
import sys
from pathlib import Path


# Add stage script directory to path
stage_script = Path(r"{script_path}")
sys.path.insert(0, str(stage_script.parent))

# Import the stage module
import importlib.util
spec = importlib.util.spec_from_file_location("stage_module", stage_script)
stage_module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(stage_module)

# Prepare arguments
run_dir = Path(r"{run_dir}")
stage_dir = Path(r"{stage_dir}")

inputs = {{k: Path(v) for k, v in {inputs_dict}.items()}}

params = {repr(params)}

manifest = {repr(manifest_data)}

context = {{
    "run_dir": run_dir,
    "stage_dir": stage_dir,
    "output_dir": stage_dir,
    "inputs": inputs,
    "params": params,
    "manifest": manifest,
}}

def _ensure_writable_dir(path: Path, label: str) -> str | None:
    try:
        path.mkdir(parents=True, exist_ok=True)
    except Exception as exc:
        return f"{{label}} directory create failed: {{path}} ({{exc}})"

    probe = path / ".cyntra_write_probe"
    try:
        probe.write_text("ok", encoding="utf-8")
        probe.unlink()
    except Exception as exc:
        try:
            import shutil
            usage = shutil.disk_usage(path)
            hint = f" free={{usage.free}} bytes, total={{usage.total}} bytes"
        except Exception:
            hint = ""
        return f"{{label}} directory not writable: {{path}} ({{exc}}){{hint}}"

    return None


dir_error = _ensure_writable_dir(run_dir, "Run")
if not dir_error:
    dir_error = _ensure_writable_dir(stage_dir, "Stage")

if dir_error:
    result = {{
        "success": False,
        "outputs": [],
        "metadata": {{}},
        "errors": [dir_error],
    }}
else:
    try:
        execute_fn = stage_module.execute
        signature = inspect.signature(execute_fn)
        parameters = signature.parameters

        full_kwargs = {{
            "run_dir": run_dir,
            "stage_dir": stage_dir,
            "inputs": inputs,
            "params": params,
            "manifest": manifest,
        }}

        if "context" in parameters and len(parameters) == 1:
            result = execute_fn(context)
        else:
            if any(p.kind == inspect.Parameter.VAR_KEYWORD for p in parameters.values()):
                call_kwargs = full_kwargs
            else:
                call_kwargs = {{
                    name: value for name, value in full_kwargs.items() if name in parameters
                }}

            if call_kwargs:
                result = execute_fn(**call_kwargs)
            elif len(parameters) == 1:
                result = execute_fn(context)
            else:
                result = execute_fn(**full_kwargs)
    except Exception as e:
        import traceback
        result = {{
            "success": False,
            "outputs": [],
            "metadata": {{}},
            "errors": [
                f"Stage execution raised exception: {{e}}",
                traceback.format_exc(),
            ],
        }}

# Write result to file
result_file = Path(r"{result_file}")
with open(result_file, "w") as f:
    json.dump(result, f, indent=2)

print(f"Stage result written to: {{result_file}}")
"""

        return wrapper

    def execute_python_stage(
        self,
        stage: dict[str, Any],
        run_dir: Path,
        stage_dir: Path,
        inputs: Mapping[str, Path],
        params: dict[str, Any],
    ) -> dict[str, Any]:
        """
        Execute a Python stage script.

        Uses the system Python (or configured override) to run a wrapper that
        invokes the stage's execute() function with the standard contract.
        """
        stage_id = stage["id"]
        script_path = self.world_config.get_stage_script_path(stage)

        if not script_path.exists():
            return {
                "success": False,
                "outputs": [],
                "metadata": {},
                "errors": [f"Stage script not found: {script_path}"],
            }

        print(f"\n{'=' * 60}")
        print(f"Executing stage: {stage_id}")
        print(f"Script: {script_path}")
        print(f"{'=' * 60}\n")

        dir_errors = self._ensure_writable_dir(run_dir, "Run")
        if dir_errors:
            return {
                "success": False,
                "outputs": [],
                "metadata": {},
                "errors": dir_errors,
            }

        dir_errors = self._ensure_writable_dir(stage_dir, "Stage")
        if dir_errors:
            return {
                "success": False,
                "outputs": [],
                "metadata": {},
                "errors": dir_errors,
            }

        result_file = stage_dir / f"{stage_id}_result.json"

        wrapper_script = self._build_python_wrapper_script(
            script_path=script_path,
            run_dir=run_dir,
            stage_dir=stage_dir,
            inputs=inputs,
            params=params,
            manifest_data=self.manifest.to_dict(),
            result_file=result_file,
        )

        wrapper_dir = None
        wrapper_dir_hint = os.environ.get("FAB_PYTHON_WRAPPER_DIR")
        if wrapper_dir_hint:
            wrapper_dir = Path(wrapper_dir_hint)
        if wrapper_dir is not None:
            wrapper_dir.mkdir(parents=True, exist_ok=True)

        with tempfile.NamedTemporaryFile(
            mode="w",
            suffix=".py",
            delete=False,
            dir=str(wrapper_dir) if wrapper_dir is not None else None,
        ) as f:
            f.write(wrapper_script)
            wrapper_path = f.name

        try:
            repo_root = None
            world_dir_cfg = getattr(self.world_config, "world_dir", None)
            if isinstance(world_dir_cfg, Path):
                for candidate in [world_dir_cfg.resolve(), *world_dir_cfg.resolve().parents]:
                    if (candidate / ".git").exists():
                        repo_root = candidate
                        break
            if repo_root is None:
                for candidate in [run_dir.resolve(), *run_dir.resolve().parents]:
                    if (candidate / ".git").exists():
                        repo_root = candidate
                        break

            python_exe = _resolve_fab_python()
            env = _fab_subprocess_env(repo_root=repo_root)

            env["FAB_RUN_DIR"] = str(run_dir)
            env["FAB_STAGE_DIR"] = str(stage_dir)
            env["FAB_STAGE_ID"] = stage_id
            env["FAB_SEED"] = str(self.manifest.data["determinism"]["seed"])
            env["FAB_RUN_ID"] = self.manifest.get_run_id()

            cmd = [python_exe, wrapper_path]

            log_dir = run_dir / "logs"
            log_errors = self._ensure_writable_dir(log_dir, "Log")
            if log_errors:
                return {
                    "success": False,
                    "outputs": [],
                    "metadata": {},
                    "errors": log_errors,
                }
            log_file = log_dir / f"{stage_id}.log"

            print("Running Python with stage script...")
            print(f"Command: {python_exe} {Path(wrapper_path).name}")
            print(f"Log file: {log_file}")

            start_time = time.time()

            with open(log_file, "w") as log:
                result = subprocess.run(
                    cmd,
                    env=env,
                    stdout=log,
                    stderr=subprocess.STDOUT,
                    timeout=3600,
                    cwd=repo_root or Path.cwd(),
                )

            duration_ms = int((time.time() - start_time) * 1000)

            if result.returncode != 0:
                log_tail = self._tail_log(log_file)
                errors = [
                    f"Python stage exited with code {result.returncode}",
                    f"See log: {log_file}",
                ]
                if log_tail:
                    errors.append("Log tail:\n" + log_tail)
                return {
                    "success": False,
                    "outputs": [],
                    "metadata": {"duration_ms": duration_ms},
                    "errors": errors,
                }

            if not result_file.exists():
                log_tail = self._tail_log(log_file)
                errors = [
                    "Stage script did not produce result file",
                    f"Expected: {result_file}",
                    f"See log: {log_file}",
                ]
                if log_tail:
                    errors.append("Log tail:\n" + log_tail)
                return {
                    "success": False,
                    "outputs": [],
                    "metadata": {"duration_ms": duration_ms},
                    "errors": errors,
                }

            import json

            with open(result_file) as f:
                stage_result = json.load(f)

            stage_result.setdefault("metadata", {})
            stage_result["metadata"]["duration_ms"] = duration_ms

            return stage_result

        finally:
            with contextlib.suppress(builtins.BaseException):
                os.unlink(wrapper_path)


def _resolve_fab_python() -> str:
    """
    Pick a Python executable for Fab subprocess tools (fab-gate, fab-godot, etc).

    Preference order:
      1) Explicit override via env (`CYNTRA_FAB_PYTHON` or `FAB_PYTHON`)
      2) Current interpreter if it can import `numpy`
      3) Fallback to `python` on PATH
    """
    override = os.environ.get("CYNTRA_FAB_PYTHON") or os.environ.get("FAB_PYTHON")
    if override and override.strip():
        return override.strip()

    try:
        probe = subprocess.run(
            [sys.executable, "-c", "import numpy"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=5,
        )
        if probe.returncode == 0:
            return sys.executable
    except Exception:
        pass

    return "python"


def _fab_subprocess_env(*, repo_root: Path | None) -> dict[str, str]:
    """
    Build an environment for Fab subprocess invocations.

    Ensures `cyntra` is importable from source via `PYTHONPATH` even when the
    selected Python executable does not have Cyntra installed.
    """
    env = os.environ.copy()
    if repo_root is None:
        return env

    kernel_src = (repo_root / "kernel" / "src").resolve()
    if kernel_src.exists():
        existing = env.get("PYTHONPATH")
        env["PYTHONPATH"] = (
            str(kernel_src) if not existing else str(kernel_src) + os.pathsep + existing
        )
    return env


def _select_world_glb(*, run_dir: Path, world_id: str | None = None) -> Path | None:
    world_dir = run_dir / "world"
    if not world_dir.exists():
        return None

    manifest_world_id: str | None = None
    manifest_path = run_dir / "manifest.json"
    if manifest_path.exists():
        try:
            import json

            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        except Exception:
            manifest = None
        if isinstance(manifest, dict):
            value = manifest.get("world_id")
            if isinstance(value, str) and value:
                manifest_world_id = value

    preferred_ids: list[str] = []
    if world_id:
        preferred_ids.append(world_id)
    if manifest_world_id and manifest_world_id not in preferred_ids:
        preferred_ids.append(manifest_world_id)

    for preferred_id in preferred_ids:
        candidate = world_dir / f"{preferred_id}.glb"
        if candidate.exists():
            return candidate

    glbs = list(world_dir.glob("*.glb"))
    if not glbs:
        return None

    auxiliary = {"water_surfaces.glb"}
    candidates = [path for path in glbs if path.name not in auxiliary]
    if not candidates:
        candidates = glbs

    def stable_size(path: Path) -> int:
        try:
            return path.stat().st_size
        except Exception:
            return 0

    candidates.sort(key=lambda path: (stable_size(path), path.name))
    return candidates[-1]


def execute_godot_stage(
    stage: dict[str, Any],
    world_config,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: dict[str, Any],
) -> dict[str, Any]:
    """
    Execute Godot build stage.

    Uses fab-godot CLI to create a playable web export from the exported GLB.
    """
    errors = []
    metadata = {}

    # Find the main GLB export from previous stages
    export_glb = _select_world_glb(run_dir=run_dir)

    if export_glb is None:
        errors.append("No GLB file found in world/ directory")
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": errors,
        }

    print(f"Using GLB: {export_glb.name}")

    # Create Godot output directory
    godot_dir = run_dir / "godot"
    godot_dir.mkdir(parents=True, exist_ok=True)

    # Get gate config for Godot (use godot_integration_v001.yaml)
    gate_config = stage.get("gate_config", "godot_integration_v001")

    print(f"Building Godot export from {export_glb.name}...")
    print(f"Gate config: {gate_config}")

    # Prefer module invocation to avoid PATH issues when running from source.
    repo_root: Path | None = None
    for candidate in [run_dir.resolve(), *run_dir.resolve().parents]:
        if (candidate / ".git").exists():
            repo_root = candidate
            break

    python_exe = _resolve_fab_python()
    env = _fab_subprocess_env(repo_root=repo_root)

    cmd = [
        python_exe,
        "-m",
        "cyntra.fab.godot",
        "--asset",
        str(export_glb),
        "--config",
        gate_config,
        "--out",
        str(godot_dir),
    ]

    overlay_dir = None
    if world_config is not None:
        world_dir = getattr(world_config, "world_dir", None)
        if isinstance(world_dir, Path):
            overlay_dir = world_dir / "godot" / "overlay"
            if not overlay_dir.exists():
                overlay_dir = None

    if overlay_dir is not None:
        cmd.extend(["--overlay", str(overlay_dir)])

    try:
        # Execute fab-godot
        start_time = time.time()

        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=600,  # 10 minute timeout
            env=env,
            cwd=repo_root or Path.cwd(),
        )

        duration_ms = int((time.time() - start_time) * 1000)

        # Check result
        if result.returncode != 0:
            errors.append(f"fab-godot exited with code {result.returncode}")
            errors.append(f"stderr: {result.stderr}")

            return {
                "success": False,
                "outputs": [],
                "metadata": {"duration_ms": duration_ms},
                "errors": errors,
            }

        # Collect outputs
        outputs = []

        # Look for index.html (web export)
        index_html = godot_dir / "index.html"
        if index_html.exists():
            outputs.append(str(index_html))

        desktop_dir = godot_dir / "desktop"
        if desktop_dir.exists():
            app_bundle = desktop_dir / f"{export_glb.stem}.app"
            app_binary = app_bundle / "Contents" / "MacOS" / export_glb.stem
            if app_binary.exists():
                outputs.append(str(app_binary))

        report_file = godot_dir / "godot_report.json"
        if report_file.exists():
            outputs.append(str(report_file))

        # Look for project descriptor (file, not directory)
        project_file = godot_dir / "project" / "project.godot"
        if project_file.exists():
            outputs.append(str(project_file))

        metadata["godot_export_complete"] = True
        metadata["duration_ms"] = duration_ms

        print(f"✓ Godot export complete: {len(outputs)} outputs")

        return {
            "success": True,
            "outputs": outputs,
            "metadata": metadata,
            "errors": [],
        }

    except subprocess.TimeoutExpired:
        errors.append("fab-godot timed out after 10 minutes")
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": errors,
        }
    except Exception as e:
        errors.append(f"Failed to execute fab-godot: {e}")
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": errors,
        }


def execute_gate_stage(
    stage: dict[str, Any],
    world_config,
    run_dir: Path,
    stage_dir: Path,
    asset_path: Path | None = None,
    inputs: Mapping[str, Path] | None = None,
) -> dict[str, Any]:
    """
    Execute a gate validation stage.

    Runs the gates declared in stage["gates"] against the exported world GLB.
    """
    errors: list[str] = []
    metadata: dict[str, Any] = {"gates": []}
    outputs: list[str] = []

    def resolve_input_path(value: str | Path) -> Path:
        if isinstance(value, Path):
            return value
        raw = str(value)
        parts = raw.split("/", 1)
        if inputs and len(parts) == 2 and parts[0] in inputs:
            return inputs[parts[0]] / parts[1]
        if len(parts) == 2:
            candidate = run_dir / "stages" / parts[0] / parts[1]
            if candidate.exists():
                return candidate
        return run_dir / raw

    main_glb: Path | None = None
    if asset_path is not None:
        main_glb = asset_path
    else:
        stage_inputs = stage.get("inputs") or {}
        input_asset: Any = None
        if isinstance(stage_inputs, dict):
            for key in ("asset", "mesh", "glb", "model", "asset_path"):
                if key in stage_inputs:
                    input_asset = stage_inputs[key]
                    break
            if input_asset is None and len(stage_inputs) == 1:
                input_asset = next(iter(stage_inputs.values()))

        if input_asset is not None:
            candidates = input_asset if isinstance(input_asset, list) else [input_asset]
            for candidate in candidates:
                if isinstance(candidate, (str, Path)):
                    resolved = resolve_input_path(candidate)
                    if resolved.exists():
                        main_glb = resolved
                        break

        if main_glb is None:
            stage_asset = stage.get("asset_path") or stage.get("asset_glob")
            if stage_asset:
                candidate = (run_dir / stage_asset).resolve()
                if candidate.exists():
                    main_glb = candidate
                else:
                    matches = sorted((run_dir).glob(stage_asset))
                    main_glb = matches[0] if matches else candidate
            else:
                world_dir = run_dir / "world"
                world_id = getattr(world_config, "world_id", "world")
                main_glb = world_dir / f"{world_id}.glb"
                if not main_glb.exists():
                    selected = _select_world_glb(run_dir=run_dir, world_id=world_id)
                    if selected is not None:
                        main_glb = selected

    if main_glb is None or not main_glb.exists():
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": [f"GLB not found: {main_glb}"],
        }

    metadata["asset_path"] = str(main_glb)

    gate_refs = stage.get("gates", []) or []
    if not gate_refs:
        return {
            "success": True,
            "outputs": [],
            "metadata": {"skipped": True, "reason": "no gates configured"},
            "errors": [],
        }

    stage_dir.mkdir(parents=True, exist_ok=True)

    repo_root = None
    world_dir_cfg = getattr(world_config, "world_dir", None)
    if isinstance(world_dir_cfg, Path):
        for candidate in [world_dir_cfg.resolve(), *world_dir_cfg.resolve().parents]:
            if (candidate / ".git").exists():
                repo_root = candidate
                break

    episodes_root: Path | None = None
    if repo_root is not None:
        episodes_root = repo_root / ".cyntra" / "playtest" / "episodes"
    else:
        for parent in [run_dir, *run_dir.parents]:
            if parent.name == ".cyntra":
                episodes_root = parent / "playtest" / "episodes"
                break
    if episodes_root is not None and not episodes_root.exists():
        episodes_root = None

    python_exe = _resolve_fab_python()
    env = _fab_subprocess_env(repo_root=repo_root)

    def resolve_gate_path(gate_ref: str) -> Path | None:
        ref = Path(gate_ref)
        if ref.is_absolute() and ref.exists():
            return ref
        if ref.exists():
            return ref.resolve()
        if isinstance(world_dir_cfg, Path):
            candidate = (world_dir_cfg / ref).resolve()
            if candidate.exists():
                return candidate
        if repo_root is not None:
            candidate = (repo_root / ref).resolve()
            if candidate.exists():
                return candidate
        return None

    for gate_ref in gate_refs:
        gate_path = resolve_gate_path(str(gate_ref))
        gate_name = Path(str(gate_ref)).stem
        gate_out = stage_dir / gate_name
        gate_out.mkdir(parents=True, exist_ok=True)

        if gate_path is None:
            errors.append(f"Gate config not found: {gate_ref}")
            metadata["gates"].append(
                {"gate": gate_name, "passed": False, "error": "config not found"}
            )
            continue

        # Decide which harness to run based on config shape.
        is_godot_gate = False
        is_playability_gate = False
        is_visual_sanity_gate = False
        try:
            import yaml

            raw = yaml.safe_load(gate_path.read_text())
            if isinstance(raw, dict):
                category = raw.get("category")
                if category == "engine_integration":
                    is_godot_gate = True
                if category == "gameplay_quality":
                    is_playability_gate = True
                if category == "visual_sanity":
                    is_visual_sanity_gate = True

                gate_config_id = raw.get("gate_config_id")
                if isinstance(gate_config_id, str) and gate_config_id.startswith(
                    "gameplay_playability"
                ):
                    is_playability_gate = True
                if isinstance(gate_config_id, str) and gate_config_id.startswith(
                    "visual_sanity"
                ):
                    is_visual_sanity_gate = True

                if "requirements" in raw:
                    is_godot_gate = True
        except Exception:
            # Fall back to filename heuristic.
            if "godot" in gate_name.lower():
                is_godot_gate = True
            if "playability" in gate_name.lower() or "playtest" in gate_name.lower():
                is_playability_gate = True
            if "visual_sanity" in gate_name.lower():
                is_visual_sanity_gate = True

        if is_playability_gate:
            project_dir = run_dir / "godot" / "project"
            if not project_dir.exists():
                errors.append(f"Playability gate requires Godot project at: {project_dir}")
                metadata["gates"].append(
                    {"gate": gate_name, "passed": False, "error": "missing godot project"}
                )
                continue
            cmd = [
                python_exe,
                "-m",
                "cyntra.fab.playability_gate",
                str(project_dir),
                str(gate_path),
                str(gate_out),
            ]
        elif is_visual_sanity_gate:
            cmd = [
                python_exe,
                "-m",
                "cyntra.fab.render",
                "--asset",
                str(main_glb),
                "--config",
                str(gate_path),
                "--out",
                str(gate_out),
                "--json",
            ]
        elif is_godot_gate:
            cmd = [
                python_exe,
                "-m",
                "cyntra.fab.godot",
                "--asset",
                str(main_glb),
                "--config",
                str(gate_path),
                "--out",
                str(gate_out),
                "--json",
                "--skip-godot",
            ]
        else:
            render_dir: Path | None = None
            try:
                for candidate_dir in [run_dir / "render", gate_out / "render"]:
                    if not candidate_dir.exists():
                        continue
                    beauty = list((candidate_dir / "beauty").glob("*.png"))
                    clay = list((candidate_dir / "clay").glob("*.png"))
                    if beauty or clay:
                        render_dir = candidate_dir
                        break
            except Exception:
                render_dir = None

            cmd = [
                python_exe,
                "-m",
                "cyntra.fab.gate",
                "--asset",
                str(main_glb),
                "--config",
                str(gate_path),
                "--out",
                str(gate_out),
                *(["--render-dir", str(render_dir)] if render_dir is not None else []),
                "--json",
            ]

        try:
            result = subprocess.run(
                cmd,
                cwd=repo_root or Path.cwd(),
                capture_output=True,
                text=True,
                timeout=1800,
                env=env,
            )
        except subprocess.TimeoutExpired:
            errors.append(f"Gate '{gate_name}' timed out")
            metadata["gates"].append({"gate": gate_name, "passed": False, "error": "timeout"})
            continue
        except Exception as e:
            errors.append(f"Gate '{gate_name}' failed to execute: {e}")
            metadata["gates"].append({"gate": gate_name, "passed": False, "error": str(e)})
            continue

        gate_stdout = (result.stdout or "").strip()
        gate_stderr = (result.stderr or "").strip()
        gate_json: dict[str, Any] | None = None
        if gate_stdout:
            try:
                import json

                gate_json = json.loads(gate_stdout)
            except Exception:
                gate_json = None

        passed = result.returncode == 0
        verdict_reason: str | None = None
        verdict_data: dict[str, Any] | None = None
        if gate_json and isinstance(gate_json, dict):
            verdict = gate_json.get("verdict")
            if isinstance(verdict, str) and verdict.lower() in {"pass", "fail", "escalate"}:
                passed = verdict.lower() == "pass"

        # Prefer structured on-disk artifacts for richer failure reasons.
        verdict_path = gate_out / "verdict" / "gate_verdict.json"
        if verdict_path.exists():
            try:
                import json

                raw_verdict = json.loads(verdict_path.read_text())
                if isinstance(raw_verdict, dict):
                    verdict_data = raw_verdict
                    verdict = verdict_data.get("verdict")
                    if isinstance(verdict, str) and verdict.lower() in {"pass", "fail", "escalate"}:
                        passed = verdict.lower() == "pass"
                    if isinstance(verdict_data.get("verdict_reason"), str):
                        verdict_reason = verdict_data["verdict_reason"]
            except Exception:
                pass

        gate_entry: dict[str, Any] = {
            "gate": gate_name,
            "passed": passed,
            "exit_code": result.returncode,
            "verdict": (gate_json or {}).get("verdict") if gate_json else None,
            "verdict_reason": verdict_reason,
            "config": str(gate_path),
        }
        if verdict_data:
            if isinstance(verdict_data.get("next_actions"), list):
                gate_entry["next_actions"] = verdict_data["next_actions"]
            if isinstance(verdict_data.get("failures"), dict):
                gate_entry["failures"] = verdict_data["failures"]
            if isinstance(verdict_data.get("scores"), dict):
                gate_entry["scores"] = verdict_data["scores"]

        metadata["gates"].append(gate_entry)

        # Capture logs for debugging.
        if gate_stderr:
            (gate_out / "stderr.log").write_text(gate_stderr + "\n")
            outputs.append(str(gate_out / "stderr.log"))
        if gate_stdout and gate_json is None:
            (gate_out / "stdout.log").write_text(gate_stdout + "\n")
            outputs.append(str(gate_out / "stdout.log"))

        # Add canonical artifacts if present.
        candidate_outputs = [
            gate_out / "verdict" / "gate_verdict.json",
            gate_out / "critics" / "report.json",
            gate_out / "manifest.json",
            gate_out / "godot_report.json",
        ]
        for candidate in candidate_outputs:
            if candidate.exists():
                outputs.append(str(candidate))

        if is_playability_gate:
            playtest_results_path = gate_out / "playtest_results.json"
            if playtest_results_path.exists():
                outputs.append(str(playtest_results_path))
                episode_id = None
                try:
                    import json

                    playtest_payload = json.loads(playtest_results_path.read_text())
                    if isinstance(playtest_payload, dict):
                        episode_id = playtest_payload.get("episode_id")
                except Exception:
                    episode_id = None

                if isinstance(episode_id, str) and episode_id.strip() and episodes_root is not None:
                    episode_dir = episodes_root / episode_id
                    if episode_dir.exists():
                        for name in ("episode.json", "episode_v1.json", "playtest_results.json"):
                            episode_file = episode_dir / name
                            if episode_file.exists():
                                outputs.append(str(episode_file))
                        metadata.setdefault("episodes", []).append({
                            "gate": gate_name,
                            "episode_id": episode_id,
                            "episode_dir": str(episode_dir),
                        })

        if not passed:
            reason = verdict_reason
            if reason is None and gate_json and isinstance(gate_json, dict):
                reason = (
                    str(gate_json.get("failures") or gate_json.get("errors") or "").strip() or None
                )
            errors.append(f"Gate '{gate_name}' failed{': ' + str(reason) if reason else ''}")

    success = not errors

    # Write a canonical, run-level verdict for universe tooling.
    try:
        import json
        from datetime import datetime

        world_id = getattr(world_config, "world_id", None)
        if not isinstance(world_id, str) or not world_id:
            world_id = main_glb.stem

        gate_entries = metadata.get("gates") if isinstance(metadata.get("gates"), list) else []
        overall_values: list[float] = []
        by_critic: dict[str, float] = {}
        hard_failures: list[str] = []
        soft_failures: list[str] = []
        next_actions: list[dict[str, Any]] = []

        for entry in gate_entries:
            if not isinstance(entry, dict):
                continue
            gate_name = str(entry.get("gate") or "").strip() or "gate"

            scores = entry.get("scores")
            if isinstance(scores, dict):
                overall = scores.get("overall")
                if isinstance(overall, (int, float)):
                    overall_values.append(float(overall))
                per = scores.get("by_critic")
                if isinstance(per, dict):
                    for critic_name, value in per.items():
                        if not isinstance(critic_name, str) or not critic_name:
                            continue
                        if isinstance(value, (int, float)):
                            by_critic[f"{gate_name}:{critic_name}"] = float(value)

            failures = entry.get("failures")
            if isinstance(failures, dict):
                hard = failures.get("hard")
                soft = failures.get("soft")
                if isinstance(hard, list):
                    for code in hard:
                        if isinstance(code, str) and code:
                            hard_failures.append(f"{gate_name}:{code}")
                if isinstance(soft, list):
                    for code in soft:
                        if isinstance(code, str) and code:
                            soft_failures.append(f"{gate_name}:{code}")

            actions = entry.get("next_actions")
            if isinstance(actions, list):
                for action in actions:
                    if not isinstance(action, dict):
                        continue
                    action_type = action.get("action")
                    priority = action.get("priority")
                    instructions = action.get("instructions")
                    if not isinstance(action_type, str) or not isinstance(instructions, str):
                        continue
                    if not isinstance(priority, int):
                        continue
                    payload: dict[str, Any] = {
                        "action": action_type,
                        "priority": priority,
                        "instructions": f"[{gate_name}] {instructions}",
                    }
                    fail_code = action.get("fail_code")
                    if isinstance(fail_code, str) and fail_code:
                        payload["fail_code"] = fail_code
                    template_ref = action.get("suggested_template_ref")
                    if isinstance(template_ref, str) and template_ref:
                        payload["suggested_template_ref"] = template_ref
                    next_actions.append(payload)

        next_actions.sort(
            key=lambda item: (int(item.get("priority") or 99), str(item.get("action") or ""))
        )

        overall_score = min(overall_values) if overall_values else (1.0 if success else 0.0)

        duration_ms: int | None = None
        started_at: str | None = None
        manifest_path = run_dir / "manifest.json"
        if manifest_path.exists():
            try:
                manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            except Exception:
                manifest = None
            if isinstance(manifest, dict):
                started_at_value = manifest.get("created_at")
                if isinstance(started_at_value, str):
                    started_at = started_at_value
                stages = manifest.get("stages")
                if isinstance(stages, list):
                    total = 0
                    for stage in stages:
                        if not isinstance(stage, dict):
                            continue
                        dur = stage.get("duration_ms")
                        if isinstance(dur, int) and dur >= 0:
                            total += dur
                    duration_ms = total

        verdict_dir = run_dir / "verdict"
        verdict_dir.mkdir(parents=True, exist_ok=True)
        completed_at = datetime.now(UTC).isoformat().replace("+00:00", "Z")
        timing: dict[str, Any] = {"completed_at": completed_at}
        if started_at is not None:
            timing["started_at"] = started_at
        if duration_ms is not None:
            timing["duration_ms"] = duration_ms

        artifacts: dict[str, str] = {}
        if manifest_path.exists():
            artifacts["manifest_path"] = str(manifest_path)
        render_root = run_dir / "render"
        if render_root.exists():
            artifacts["render_dir"] = str(render_root)
        else:
            artifacts["render_dir"] = str(stage_dir)

        verdict_payload: dict[str, Any] = {
            "schema_version": "1.0",
            "run_id": run_dir.name,
            "asset_id": world_id,
            "gate_config_id": f"world_validate_{world_id}",
            "verdict": "pass" if success else "fail",
            "verdict_reason": "All gates passed"
            if success
            else "Gate failures: "
            + ", ".join(
                [e.get("gate") for e in gate_entries if isinstance(e, dict) and not e.get("passed")]
            )
            if gate_entries
            else "One or more gates failed",
            "scores": {"overall": overall_score, "by_critic": by_critic},
            "failures": {"hard": hard_failures, "soft": soft_failures},
            "next_actions": next_actions,
            "timing": timing,
            "artifacts": artifacts,
        }

        (verdict_dir / "gate_verdict.json").write_text(
            json.dumps(verdict_payload, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
            encoding="utf-8",
        )
    except Exception:
        # Verdict is best-effort: world builds should not fail because the summary couldn't be written.
        pass

    return {
        "success": success,
        "outputs": outputs,
        "metadata": metadata,
        "errors": errors,
    }


def execute_comfyui_stage(
    stage: dict[str, Any],
    world_config,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: dict[str, Any],
    manifest,
) -> dict[str, Any]:
    """
    Execute a ComfyUI image generation stage.

    Runs a ComfyUI workflow for texture/image generation with deterministic seed
    injection and parameter customization.

    Args:
        stage: Stage configuration dict. Expected keys:
            - id: Stage identifier
            - workflow: Path to ComfyUI workflow JSON (relative to world or repo)
            - comfyui_params: Optional dict of parameters to inject into workflow
            - settings: Optional dict with host/port overrides
        world_config: World configuration object
        run_dir: Root run directory
        stage_dir: This stage's output directory
        inputs: Map of {stage_id: stage_dir} for dependencies
        params: Resolved parameters from world config
        manifest: World manifest with determinism settings

    Returns:
        Stage execution result with success, outputs, metadata, errors
    """
    from cyntra.fab.comfyui_client import (
        ComfyUIClient,
        ComfyUIConfig,
        ComfyUIConnectionError,
        ComfyUIExecutionError,
        ComfyUITimeoutError,
    )

    errors: list[str] = []
    metadata: dict[str, Any] = {}
    outputs: list[str] = []

    stage_id = stage.get("id", "comfyui")
    workflow_ref = stage.get("workflow") or stage.get("script")
    comfyui_params = stage.get("comfyui_params") or {}
    settings = stage.get("settings") or {}

    # Get deterministic seed from manifest
    determinism = manifest.data.get("determinism") if hasattr(manifest, "data") else {}
    seed = int(determinism.get("seed", 42)) if isinstance(determinism, dict) else 42

    # Get ComfyUI server settings
    host = str(settings.get("host", "localhost"))
    port = int(settings.get("port", 8188))
    timeout_seconds = float(settings.get("timeout_seconds", 600))

    if not workflow_ref:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": ["No workflow specified for ComfyUI stage"],
        }

    # Resolve workflow path
    workflow_path = _resolve_comfyui_workflow_path(workflow_ref, world_config, run_dir)
    if workflow_path is None or not workflow_path.exists():
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": [f"Workflow not found: {workflow_ref}"],
        }

    print(f"\n{'=' * 60}")
    print(f"Executing ComfyUI stage: {stage_id}")
    print(f"Workflow: {workflow_path}")
    print(f"Seed: {seed}")
    print(f"Server: {host}:{port}")
    print(f"{'=' * 60}\n")

    # Ensure stage directory exists
    stage_dir.mkdir(parents=True, exist_ok=True)

    # Create ComfyUI client
    config = ComfyUIConfig(
        host=host,
        port=port,
        timeout_seconds=timeout_seconds,
    )
    client = ComfyUIClient(config)

    async def _run_workflow() -> dict[str, Any]:
        """Async workflow execution."""
        nonlocal metadata, outputs, errors

        # Health check
        try:
            healthy = await client.health_check()
            if not healthy:
                return {
                    "success": False,
                    "outputs": [],
                    "metadata": {},
                    "errors": [f"ComfyUI server not available at {host}:{port}"],
                }
        except ComfyUIConnectionError as e:
            return {
                "success": False,
                "outputs": [],
                "metadata": {},
                "errors": [f"Cannot connect to ComfyUI: {e}"],
            }

        # Load and prepare workflow
        try:
            workflow = ComfyUIClient.load_workflow(workflow_path)
        except Exception as e:
            return {
                "success": False,
                "outputs": [],
                "metadata": {},
                "errors": [f"Failed to load workflow: {e}"],
            }

        # Inject seed for determinism
        workflow = ComfyUIClient.inject_seed(workflow, seed)

        # Inject custom parameters
        merged_params = {**params, **comfyui_params}
        if merged_params:
            workflow = ComfyUIClient.inject_params(workflow, merged_params)

        # Queue the workflow
        start_time = time.time()
        try:
            prompt_id = await client.queue_prompt(workflow)
            metadata["prompt_id"] = prompt_id
        except ComfyUIExecutionError as e:
            return {
                "success": False,
                "outputs": [],
                "metadata": {},
                "errors": [f"Failed to queue workflow: {e}"],
            }

        # Wait for completion
        try:
            result = await client.wait_for_completion(prompt_id, timeout_seconds)
        except ComfyUITimeoutError:
            duration_ms = int((time.time() - start_time) * 1000)
            return {
                "success": False,
                "outputs": [],
                "metadata": {"duration_ms": duration_ms},
                "errors": [f"ComfyUI execution timed out after {timeout_seconds}s"],
            }
        except ComfyUIExecutionError as e:
            duration_ms = int((time.time() - start_time) * 1000)
            return {
                "success": False,
                "outputs": [],
                "metadata": {"duration_ms": duration_ms},
                "errors": [f"ComfyUI execution failed: {e}"],
            }

        duration_ms = int((time.time() - start_time) * 1000)
        metadata["duration_ms"] = duration_ms
        metadata["execution_time_ms"] = result.execution_time_ms

        # Check result status
        if result.status != "completed":
            error_msg = result.error or f"Workflow ended with status: {result.status}"
            if result.node_errors:
                error_msg += f" | Node errors: {result.node_errors}"
            return {
                "success": False,
                "outputs": [],
                "metadata": metadata,
                "errors": [error_msg],
            }

        # Download outputs
        try:
            downloaded = await client.download_outputs(result, stage_dir)
            for _node_id, paths in downloaded.items():
                for path in paths:
                    outputs.append(str(path))
            metadata["downloaded_files"] = {
                node_id: [str(p) for p in paths] for node_id, paths in downloaded.items()
            }
        except Exception as e:
            # Partial success - workflow completed but download failed
            metadata["download_error"] = str(e)
            errors.append(f"Failed to download outputs: {e}")

        print(f"✓ ComfyUI stage complete: {len(outputs)} outputs in {duration_ms}ms")

        return {
            "success": len(errors) == 0,
            "outputs": outputs,
            "metadata": metadata,
            "errors": errors,
        }

    # Run async workflow synchronously
    try:
        return asyncio.run(_run_workflow())
    except Exception as e:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": [f"ComfyUI stage error: {e}"],
        }


def _resolve_comfyui_workflow_path(
    workflow_ref: str,
    world_config,
    run_dir: Path,
) -> Path | None:
    """
    Resolve a ComfyUI workflow path.

    Tries in order:
    1. Absolute path
    2. Relative to world directory
    3. Relative to repo root
    4. Relative to fab/workflows/comfyui/

    Args:
        workflow_ref: Workflow path from stage config
        world_config: World configuration
        run_dir: Run directory

    Returns:
        Resolved Path or None if not found
    """
    if not workflow_ref:
        return None

    path = Path(workflow_ref)

    # Absolute path
    if path.is_absolute() and path.exists():
        return path

    # Relative to world directory
    world_dir = getattr(world_config, "world_dir", None)
    if isinstance(world_dir, Path):
        candidate = world_dir / path
        if candidate.exists():
            return candidate

    # Find repo root
    repo_root: Path | None = None
    for candidate_dir in [run_dir.resolve(), *run_dir.resolve().parents]:
        if (candidate_dir / ".git").exists():
            repo_root = candidate_dir
            break

    if repo_root is not None:
        # Relative to repo root
        candidate = repo_root / path
        if candidate.exists():
            return candidate

        # Relative to fab/workflows/comfyui/
        candidate = repo_root / "fab" / "workflows" / "comfyui" / path.name
        if candidate.exists():
            return candidate

    return None


# World type to audio preset mapping
WORLD_TYPE_AUDIO_PRESETS: dict[str, dict[str, Any]] = {
    "exterior_nature": {
        "scene_type": "exploration",
        "music_style": "ambient",
        "music_mood": "peaceful",
        "reverb_preset": "outdoor",
        "ambience_layers": ["wind_light", "birds", "leaves", "insects"],
        "tempo_bpm": 80,
    },
    "interior_underground": {
        "scene_type": "exploration",
        "music_style": "dark_ambient",
        "music_mood": "mysterious",
        "reverb_preset": "cave",
        "ambience_layers": ["drips", "echo", "distant_rumble", "stones"],
        "tempo_bpm": 60,
    },
    "interior_dungeon": {
        "scene_type": "combat",
        "music_style": "orchestral",
        "music_mood": "tense",
        "reverb_preset": "large_hall",
        "ambience_layers": ["torches", "chains", "distant_screams", "wind_draft"],
        "tempo_bpm": 100,
    },
    "exterior_urban": {
        "scene_type": "exploration",
        "music_style": "cinematic",
        "music_mood": "neutral",
        "reverb_preset": "outdoor",
        "ambience_layers": ["city_distant", "footsteps", "wind_moderate"],
        "tempo_bpm": 90,
    },
    "interior_scifi": {
        "scene_type": "exploration",
        "music_style": "electronic",
        "music_mood": "neutral",
        "reverb_preset": "small_room",
        "ambience_layers": ["hum", "machinery", "ventilation", "beeps"],
        "tempo_bpm": 110,
    },
    "exterior_desert": {
        "scene_type": "exploration",
        "music_style": "ambient",
        "music_mood": "contemplative",
        "reverb_preset": "outdoor",
        "ambience_layers": ["wind_strong", "sand", "distant_wildlife"],
        "tempo_bpm": 70,
    },
    "exterior_ocean": {
        "scene_type": "exploration",
        "music_style": "ambient",
        "music_mood": "peaceful",
        "reverb_preset": "outdoor",
        "ambience_layers": ["waves", "seagulls", "wind_light", "boat_creak"],
        "tempo_bpm": 75,
    },
}


def execute_audio_stage(
    stage: dict[str, Any],
    world_config,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: dict[str, Any],
    manifest,
) -> dict[str, Any]:
    """
    Execute an audio generation stage.

    Generates procedural audio for a world including:
    - Ambient soundscapes based on world type
    - Background music matching mood and atmosphere
    - Optional sound effects for events

    Args:
        stage: Stage configuration dict. Expected keys:
            - id: Stage identifier
            - audio_config: Optional audio configuration overrides
            - settings: Optional settings (duration, format, etc.)
        world_config: World configuration object
        run_dir: Root run directory
        stage_dir: This stage's output directory
        inputs: Map of {stage_id: stage_dir} for dependencies
        params: Resolved parameters from world config
        manifest: World manifest with determinism settings

    Returns:
        Stage execution result with success, outputs, metadata, errors
    """
    errors: list[str] = []
    metadata: dict[str, Any] = {}
    outputs: list[str] = []

    stage_id = stage.get("id", "audio")
    audio_config = stage.get("audio_config") or {}
    settings = stage.get("settings") or {}

    # Get deterministic seed from manifest
    determinism = manifest.data.get("determinism") if hasattr(manifest, "data") else {}
    seed = int(determinism.get("seed", 42)) if isinstance(determinism, dict) else 42

    # Get world type for preset selection
    world_type = getattr(world_config, "world_type", None)
    if world_type is None:
        # Try to get from raw config
        raw_config = getattr(world_config, "raw_config", {}) or {}
        world_type = raw_config.get("world_type", "exterior_nature")

    # Get duration from settings or default
    duration_seconds = int(settings.get("duration_seconds", 120))
    output_format = str(settings.get("format", "wav"))
    include_stems = bool(settings.get("include_stems", True))

    print(f"\n{'=' * 60}")
    print(f"Executing Audio stage: {stage_id}")
    print(f"World type: {world_type}")
    print(f"Duration: {duration_seconds}s")
    print(f"Seed: {seed}")
    print(f"{'=' * 60}\n")

    # Ensure stage directory exists
    stage_dir.mkdir(parents=True, exist_ok=True)
    audio_dir = stage_dir / "audio"
    audio_dir.mkdir(parents=True, exist_ok=True)

    # Get audio preset for world type
    preset = WORLD_TYPE_AUDIO_PRESETS.get(world_type, WORLD_TYPE_AUDIO_PRESETS["exterior_nature"])

    # Merge with explicit audio config overrides
    merged_config = {**preset, **audio_config}

    # Apply atmosphere parameters if available
    atmosphere_params = params.get("atmosphere", {})
    if atmosphere_params and "time_of_day" in atmosphere_params:
        time_of_day = atmosphere_params["time_of_day"]
        # Adjust mood based on time
        if time_of_day in ["night", "dusk"]:
            merged_config["music_mood"] = "mysterious"
        elif time_of_day in ["dawn", "golden_hour"]:
            merged_config["music_mood"] = "peaceful"

    start_time = time.time()

    try:
        # Try to import audio generation components
        try:
            from cyntra.eval.universe.loudness_master import (
                LoudnessStandard,
                MasterConfig,
                create_loudness_master,
            )

            audio_available = True
        except ImportError as e:
            audio_available = False
            errors.append(f"Audio modules not available: {e}")

        if not audio_available:
            # Fall back to generating metadata-only output
            return _generate_audio_metadata_only(
                stage_id=stage_id,
                stage_dir=stage_dir,
                audio_dir=audio_dir,
                merged_config=merged_config,
                duration_seconds=duration_seconds,
                seed=seed,
                world_type=world_type,
                errors=errors,
            )

        # Check for numpy/scipy (required for actual audio generation)
        try:
            import numpy as np
            from scipy.io import wavfile

            numpy_scipy_available = True
        except ImportError:
            numpy_scipy_available = False
            np = None  # type: ignore[assignment]
            wavfile = None  # type: ignore[assignment]

        if not numpy_scipy_available:
            return _generate_audio_metadata_only(
                stage_id=stage_id,
                stage_dir=stage_dir,
                audio_dir=audio_dir,
                merged_config=merged_config,
                duration_seconds=duration_seconds,
                seed=seed,
                world_type=world_type,
                errors=["numpy/scipy not available for audio synthesis"],
            )

        # Initialize audio systems
        sample_rate = 44100
        np.random.seed(seed)

        # Create loudness master
        master_config = MasterConfig(
            sample_rate=sample_rate,
            standard=LoudnessStandard.GAME,
        )
        master = create_loudness_master(master_config)

        # Generate ambient soundscape
        print("Generating ambient soundscape...")
        ambience_layers = merged_config.get("ambience_layers", [])
        ambience_audio = _generate_ambient_soundscape(
            layers=ambience_layers,
            duration_seconds=duration_seconds,
            sample_rate=sample_rate,
            seed=seed,
            reverb_preset=merged_config.get("reverb_preset", "outdoor"),
        )

        # Generate background music
        print("Generating background music...")
        music_audio = _generate_background_music(
            style=merged_config.get("music_style", "ambient"),
            mood=merged_config.get("music_mood", "peaceful"),
            tempo_bpm=merged_config.get("tempo_bpm", 80),
            duration_seconds=duration_seconds,
            sample_rate=sample_rate,
            seed=seed + 1,
        )

        # Mix stems
        print("Mixing audio stems...")
        # Simple mix: ambience at 60%, music at 40%
        ambience_level = 0.6
        music_level = 0.4

        # Ensure same length
        target_samples = duration_seconds * sample_rate
        if len(ambience_audio) < target_samples:
            ambience_audio = np.pad(ambience_audio, (0, target_samples - len(ambience_audio)))
        else:
            ambience_audio = ambience_audio[:target_samples]

        if len(music_audio) < target_samples:
            music_audio = np.pad(music_audio, (0, target_samples - len(music_audio)))
        else:
            music_audio = music_audio[:target_samples]

        # Mix
        mixed_audio = (ambience_audio * ambience_level) + (music_audio * music_level)

        # Apply loudness mastering
        print("Applying loudness mastering...")
        final_audio = master.process(mixed_audio)
        loudness_result = master.measure(final_audio)

        # Write output files
        mix_path = audio_dir / f"world_audio.{output_format}"
        if output_format == "wav":
            # Normalize to int16
            audio_int16 = (final_audio * 32767).astype(np.int16)
            wavfile.write(str(mix_path), sample_rate, audio_int16)
        outputs.append(str(mix_path))

        # Write stems if requested
        if include_stems:
            stems_dir = audio_dir / "stems"
            stems_dir.mkdir(parents=True, exist_ok=True)

            # Ambience stem
            ambience_path = stems_dir / f"ambience.{output_format}"
            ambience_int16 = (ambience_audio * 32767).astype(np.int16)
            wavfile.write(str(ambience_path), sample_rate, ambience_int16)
            outputs.append(str(ambience_path))

            # Music stem
            music_path = stems_dir / f"music.{output_format}"
            music_int16 = (music_audio * 32767).astype(np.int16)
            wavfile.write(str(music_path), sample_rate, music_int16)
            outputs.append(str(music_path))

            metadata["stems"] = {
                "ambience": str(ambience_path),
                "music": str(music_path),
            }

        # Write audio manifest
        import json as json_module

        audio_manifest = {
            "world_type": world_type,
            "scene_type": merged_config.get("scene_type"),
            "duration_seconds": duration_seconds,
            "sample_rate": sample_rate,
            "seed": seed,
            "config": merged_config,
            "loudness": {
                "integrated_lufs": float(loudness_result.integrated_lufs),
                "loudness_range_lu": float(loudness_result.loudness_range),
                "true_peak_dbtp": float(loudness_result.true_peak_dbtp),
            },
            "outputs": {
                "mix": str(mix_path),
                "stems_dir": str(stems_dir) if include_stems else None,
            },
        }

        manifest_path = audio_dir / "audio_manifest.json"
        manifest_path.write_text(
            json_module.dumps(audio_manifest, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        outputs.append(str(manifest_path))

        duration_ms = int((time.time() - start_time) * 1000)
        metadata["duration_ms"] = duration_ms
        metadata["loudness"] = audio_manifest["loudness"]
        metadata["audio_duration_seconds"] = duration_seconds
        metadata["sample_rate"] = sample_rate

        print(f"✓ Audio stage complete: {len(outputs)} outputs in {duration_ms}ms")

        return {
            "success": True,
            "outputs": outputs,
            "metadata": metadata,
            "errors": [],
        }

    except Exception as e:
        import traceback

        duration_ms = int((time.time() - start_time) * 1000)
        errors.append(f"Audio generation failed: {e}")
        errors.append(traceback.format_exc())

        return {
            "success": False,
            "outputs": outputs,
            "metadata": {"duration_ms": duration_ms},
            "errors": errors,
        }


def _generate_audio_metadata_only(
    stage_id: str,
    stage_dir: Path,
    audio_dir: Path,
    merged_config: dict[str, Any],
    duration_seconds: int,
    seed: int,
    world_type: str,
    errors: list[str],
) -> dict[str, Any]:
    """Generate metadata-only output when audio synthesis isn't available."""
    import json

    audio_manifest = {
        "world_type": world_type,
        "scene_type": merged_config.get("scene_type"),
        "duration_seconds": duration_seconds,
        "seed": seed,
        "config": merged_config,
        "status": "metadata_only",
        "reason": "Audio synthesis dependencies not available",
        "recommended_assets": _get_recommended_audio_assets(world_type, merged_config),
    }

    manifest_path = audio_dir / "audio_manifest.json"
    manifest_path.write_text(
        json.dumps(audio_manifest, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )

    return {
        "success": True,
        "outputs": [str(manifest_path)],
        "metadata": {
            "status": "metadata_only",
            "world_type": world_type,
            "duration_seconds": duration_seconds,
        },
        "errors": errors,
    }


def _get_recommended_audio_assets(world_type: str, config: dict[str, Any]) -> dict[str, list[str]]:
    """Get recommended audio asset references for a world type."""
    ambience_layers = config.get("ambience_layers", [])

    return {
        "ambience": [f"audio/ambience/{layer}.wav" for layer in ambience_layers],
        "music": [
            f"audio/music/{config.get('music_style', 'ambient')}/"
            f"{config.get('music_mood', 'neutral')}_loop.wav"
        ],
        "sfx": [
            "audio/sfx/footsteps/grass.wav",
            "audio/sfx/ui/menu_select.wav",
        ],
    }


def _generate_ambient_soundscape(
    layers: list[str],
    duration_seconds: int,
    sample_rate: int,
    seed: int,
    reverb_preset: str,
) -> Any:
    """Generate ambient soundscape using procedural synthesis."""
    import numpy as np

    np.random.seed(seed)
    total_samples = duration_seconds * sample_rate
    audio = np.zeros(total_samples, dtype=np.float32)

    for i, layer in enumerate(layers):
        layer_seed = seed + i + 100
        np.random.seed(layer_seed)

        if "wind" in layer:
            # Wind: filtered noise with slow modulation
            noise = np.random.randn(total_samples) * 0.1
            # Apply low-pass-like smoothing
            window_size = int(sample_rate * 0.01)
            kernel = np.ones(window_size) / window_size
            smoothed = np.convolve(noise, kernel, mode="same")
            # Modulate amplitude
            mod_freq = 0.1 + np.random.rand() * 0.2
            mod = 0.5 + 0.5 * np.sin(2 * np.pi * mod_freq * np.arange(total_samples) / sample_rate)
            audio += smoothed * mod * 0.3

        elif "birds" in layer:
            # Birds: sparse chirps
            num_chirps = int(duration_seconds * 2)
            for _ in range(num_chirps):
                start = int(np.random.rand() * (total_samples - sample_rate))
                chirp_duration = int(0.1 * sample_rate + np.random.rand() * 0.2 * sample_rate)
                freq = 2000 + np.random.rand() * 2000
                t = np.arange(chirp_duration) / sample_rate
                chirp = np.sin(2 * np.pi * freq * t) * np.exp(-t * 10) * 0.15
                audio[start : start + chirp_duration] += chirp[
                    : len(audio[start : start + chirp_duration])
                ]

        elif "drips" in layer:
            # Drips: random plops
            num_drips = int(duration_seconds * 3)
            for _ in range(num_drips):
                start = int(np.random.rand() * (total_samples - sample_rate // 4))
                drip_duration = int(0.05 * sample_rate)
                freq = 500 + np.random.rand() * 500
                t = np.arange(drip_duration) / sample_rate
                drip = np.sin(2 * np.pi * freq * t) * np.exp(-t * 40) * 0.2
                audio[start : start + drip_duration] += drip[
                    : len(audio[start : start + drip_duration])
                ]

        elif "waves" in layer:
            # Waves: slow filtered noise with rhythmic amplitude
            noise = np.random.randn(total_samples) * 0.15
            window_size = int(sample_rate * 0.02)
            kernel = np.ones(window_size) / window_size
            smoothed = np.convolve(noise, kernel, mode="same")
            # Wave rhythm
            wave_freq = 0.08 + np.random.rand() * 0.04
            mod = 0.3 + 0.7 * (
                0.5 + 0.5 * np.sin(2 * np.pi * wave_freq * np.arange(total_samples) / sample_rate)
            )
            audio += smoothed * mod * 0.4

        elif any(x in layer for x in ["hum", "machinery", "ventilation"]):
            # Mechanical hum: low frequency drone
            freq = 60 + np.random.rand() * 40
            t = np.arange(total_samples) / sample_rate
            hum = np.sin(2 * np.pi * freq * t) * 0.05
            hum += np.sin(2 * np.pi * freq * 2 * t) * 0.02  # Harmonic
            audio += hum

        else:
            # Generic ambient layer: filtered noise
            noise = np.random.randn(total_samples) * 0.05
            window_size = int(sample_rate * 0.005)
            kernel = np.ones(window_size) / window_size
            audio += np.convolve(noise, kernel, mode="same")

    # Apply reverb approximation based on preset
    reverb_amount = {
        "outdoor": 0.1,
        "cave": 0.4,
        "large_hall": 0.3,
        "small_room": 0.15,
    }.get(reverb_preset, 0.1)

    if reverb_amount > 0:
        # Simple delay-based reverb approximation
        delay_samples = int(0.05 * sample_rate)
        reverb = np.zeros_like(audio)
        reverb[delay_samples:] = audio[:-delay_samples] * reverb_amount
        audio = audio + reverb

    # Normalize
    max_val = np.max(np.abs(audio))
    if max_val > 0:
        audio = audio / max_val * 0.8

    return audio


def _generate_background_music(
    style: str,
    mood: str,
    tempo_bpm: int,
    duration_seconds: int,
    sample_rate: int,
    seed: int,
) -> Any:
    """Generate background music using procedural synthesis."""
    import numpy as np

    np.random.seed(seed)
    total_samples = duration_seconds * sample_rate
    audio = np.zeros(total_samples, dtype=np.float32)

    # Determine key/scale based on mood
    if mood in ["peaceful", "contemplative"]:
        root_freq = 261.63  # C4
        scale_intervals = [0, 2, 4, 5, 7, 9, 11]  # Major scale
    elif mood in ["mysterious", "tense"]:
        root_freq = 220.0  # A3
        scale_intervals = [0, 2, 3, 5, 7, 8, 10]  # Natural minor
    else:
        root_freq = 261.63
        scale_intervals = [0, 2, 4, 5, 7, 9, 11]

    # Calculate note frequencies
    scale_freqs = [root_freq * (2 ** (interval / 12)) for interval in scale_intervals]

    # Generate based on style
    beat_samples = int(60 / tempo_bpm * sample_rate)

    if style == "ambient":
        # Ambient: slow evolving pads
        num_notes = int(duration_seconds / 4)
        for i in range(num_notes):
            start = i * beat_samples * 4
            if start >= total_samples:
                break
            note_duration = min(beat_samples * 8, total_samples - start)
            freq = np.random.choice(scale_freqs[:5])  # Use lower notes
            t = np.arange(note_duration) / sample_rate
            # Pad sound: sine with slow attack/release
            envelope = np.minimum(t / 2, 1) * np.minimum((note_duration / sample_rate - t) / 2, 1)
            note = np.sin(2 * np.pi * freq * t) * envelope * 0.15
            note += np.sin(2 * np.pi * freq * 2 * t) * envelope * 0.05  # Overtone
            audio[start : start + note_duration] += note[
                : len(audio[start : start + note_duration])
            ]

    elif style == "dark_ambient":
        # Dark ambient: drone with dissonance
        drone_freq = root_freq / 2  # Bass drone
        t = np.arange(total_samples) / sample_rate
        drone = np.sin(2 * np.pi * drone_freq * t) * 0.1
        drone += np.sin(2 * np.pi * drone_freq * 1.5 * t) * 0.03  # Dissonant 5th
        # Slow modulation
        mod = 0.5 + 0.5 * np.sin(2 * np.pi * 0.02 * t)
        audio += drone * mod

    elif style in ["orchestral", "cinematic"]:
        # Orchestral: strings-like sustained notes
        num_notes = int(duration_seconds / 2)
        for i in range(num_notes):
            start = i * beat_samples * 2
            if start >= total_samples:
                break
            note_duration = min(beat_samples * 4, total_samples - start)
            freq = np.random.choice(scale_freqs)
            t = np.arange(note_duration) / sample_rate
            # String-like: attack + sustain + release
            attack = np.minimum(t / 0.3, 1)
            release = np.minimum((note_duration / sample_rate - t) / 0.5, 1)
            envelope = attack * release
            # Multiple harmonics for richness
            note = np.sin(2 * np.pi * freq * t) * 0.12
            note += np.sin(2 * np.pi * freq * 2 * t) * 0.06
            note += np.sin(2 * np.pi * freq * 3 * t) * 0.03
            audio[start : start + note_duration] += (note * envelope)[
                : len(audio[start : start + note_duration])
            ]

    elif style == "electronic":
        # Electronic: synth arpeggios
        arp_speed = beat_samples // 4
        for arp_index, start in enumerate(range(0, total_samples, arp_speed)):
            if start >= total_samples:
                break
            note_duration = min(arp_speed, total_samples - start)
            freq = scale_freqs[arp_index % len(scale_freqs)]
            t = np.arange(note_duration) / sample_rate
            # Synth: quick attack, exponential decay
            envelope = np.exp(-t * 8)
            note = np.sin(2 * np.pi * freq * t) * envelope * 0.1
            audio[start : start + note_duration] += note[
                : len(audio[start : start + note_duration])
            ]

    else:
        # Default: gentle pad
        t = np.arange(total_samples) / sample_rate
        pad = np.sin(2 * np.pi * root_freq * t) * 0.1
        mod = 0.5 + 0.5 * np.sin(2 * np.pi * 0.05 * t)
        audio += pad * mod

    # Normalize
    max_val = np.max(np.abs(audio))
    if max_val > 0:
        audio = audio / max_val * 0.7

    return audio


def execute_stage(
    stage: dict[str, Any],
    world_config,
    manifest,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: dict[str, Any],
) -> dict[str, Any]:
    """
    Execute a stage based on its type.

    Args:
        stage: Stage configuration
        world_config: World configuration
        manifest: World manifest
        run_dir: Run directory
        stage_dir: Stage output directory
        inputs: Input stage directories
        params: Resolved parameters

    Returns:
        Stage execution result
    """
    stage_type = stage["type"]
    stage["id"]

    if stage_type == "blender":
        executor = StageExecutor(world_config, manifest)
        return executor.execute_blender_stage(
            stage=stage,
            run_dir=run_dir,
            stage_dir=stage_dir,
            inputs=inputs,
            params=params,
        )

    elif stage_type == "python":
        executor = StageExecutor(world_config, manifest)
        return executor.execute_python_stage(
            stage=stage,
            run_dir=run_dir,
            stage_dir=stage_dir,
            inputs=inputs,
            params=params,
        )

    elif stage_type == "gate":
        return execute_gate_stage(
            stage=stage,
            world_config=world_config,
            run_dir=run_dir,
            stage_dir=stage_dir,
            inputs=inputs,
        )

    elif stage_type == "godot":
        # Godot build stage - invoke fab-godot CLI
        return execute_godot_stage(
            stage=stage,
            world_config=world_config,
            run_dir=run_dir,
            stage_dir=stage_dir,
            inputs=inputs,
            params=params,
        )

    elif stage_type == "comfyui":
        # ComfyUI image generation stage
        return execute_comfyui_stage(
            stage=stage,
            world_config=world_config,
            run_dir=run_dir,
            stage_dir=stage_dir,
            inputs=inputs,
            params=params,
            manifest=manifest,
        )

    elif stage_type == "audio":
        # Audio generation stage
        return execute_audio_stage(
            stage=stage,
            world_config=world_config,
            run_dir=run_dir,
            stage_dir=stage_dir,
            inputs=inputs,
            params=params,
            manifest=manifest,
        )

    elif stage_type == "mesh_gen":
        # AI mesh generation stage (Hunyuan3D, TripoSG, etc.)
        execute_mesh_gen = _get_mesh_gen_executor()
        return execute_mesh_gen(
            stage=stage,
            world_config=world_config,
            run_dir=run_dir,
            stage_dir=stage_dir,
            inputs=inputs,
            params=params,
        )

    elif stage_type == "capture":
        # Capture stage (static images, WorldPlay, etc.)
        execute_capture = _get_capture_executor()
        return execute_capture(
            stage=stage,
            world_config=world_config,
            run_dir=run_dir,
            stage_dir=stage_dir,
            inputs=inputs,
            params=params,
        )

    else:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": [f"Unknown stage type: {stage_type}"],
        }
