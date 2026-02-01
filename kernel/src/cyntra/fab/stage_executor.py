"""Legacy stage execution helpers.

The core pipeline uses `cyntra.fab.core.pipeline` + stage executors under
`cyntra.fab.stages.*`. Those executors still delegate to this module for
backwards-compatible stage contracts:

- Blender stages: run a stage script inside Blender and call `execute(...)`
- Python stages: import a stage script and call `execute(...)`
- ComfyUI stages: run a workflow via ComfyUI HTTP API
- Gate stages: run Fab gate configs against an asset path
"""

from __future__ import annotations

import asyncio
import importlib.util
import json
import os
import subprocess
import time
from pathlib import Path
from typing import Any, Mapping


def _find_repo_root(start: Path) -> Path:
    for candidate in [start.resolve(), *start.resolve().parents]:
        if (candidate / ".git").exists():
            return candidate
    return start.resolve()


def _load_module_from_path(path: Path, *, module_name: str) -> Any:
    spec = importlib.util.spec_from_file_location(module_name, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Failed to create module spec for: {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _resolve_stage_script(stage: Mapping[str, Any], world_config: Any) -> Path:
    script = stage.get("script")
    if not isinstance(script, str) or not script.strip():
        raise ValueError(f"Stage {stage.get('id') or '<unknown>'} is missing 'script'")

    script_path = Path(script)
    if script_path.is_absolute():
        return script_path

    world_dir = getattr(world_config, "world_dir", None)
    if isinstance(world_dir, Path):
        return (world_dir / script_path).resolve()

    return script_path.resolve()


def _resolve_stage_path(value: str, *, run_dir: Path, stage_dirs: Mapping[str, Path]) -> Path:
    # Allow `<stage_id>/relative/path` shorthand.
    parts = value.split("/", 1)
    if len(parts) == 2 and parts[0] in stage_dirs:
        return (stage_dirs[parts[0]] / parts[1]).resolve()

    path = Path(value)
    if not path.is_absolute():
        path = (run_dir / path).resolve()
    return path


def _resolve_comfyui_workflow_path(
    workflow_ref: str, world_config: Any, run_dir: Path
) -> Path | None:
    if not isinstance(workflow_ref, str) or not workflow_ref.strip():
        return None

    candidate = Path(workflow_ref)
    if candidate.is_absolute():
        return candidate if candidate.exists() else None

    world_dir = getattr(world_config, "world_dir", None)
    if isinstance(world_dir, Path):
        world_candidate = (world_dir / candidate).resolve()
        if world_candidate.exists():
            return world_candidate

    repo_root = _find_repo_root(run_dir)
    repo_candidate = (repo_root / candidate).resolve()
    if repo_candidate.exists():
        return repo_candidate

    comfy_root = repo_root / "fab" / "workflows" / "comfyui"
    comfy_candidate = (comfy_root / candidate).resolve()
    if comfy_candidate.exists():
        return comfy_candidate

    if comfy_root.exists():
        matches = list(comfy_root.rglob(candidate.name))
        if matches:
            return matches[0].resolve()

    return None


class StageExecutor:
    """Executes legacy blender/python stages."""

    def __init__(self, world_config: Any, manifest: Any) -> None:
        self.world_config = world_config
        self.manifest = manifest

    def execute_python_stage(
        self,
        *,
        stage: Mapping[str, Any],
        run_dir: Path,
        stage_dir: Path,
        inputs: Mapping[str, Path],
        params: dict[str, Any],
    ) -> dict[str, Any]:
        stage_dir.mkdir(parents=True, exist_ok=True)
        script_path = _resolve_stage_script(stage, self.world_config)
        module = _load_module_from_path(script_path, module_name=f"fab_py_stage_{stage.get('id')}")
        if not hasattr(module, "execute"):
            return {
                "success": False,
                "outputs": [],
                "metadata": {},
                "errors": [f"Python stage script has no execute(...): {script_path}"],
            }

        manifest_payload = getattr(self.manifest, "data", None)
        if not isinstance(manifest_payload, dict):
            manifest_payload = {}

        resolved_inputs: dict[str, Any] = dict(inputs)
        world_dir = getattr(self.world_config, "world_dir", None)
        if isinstance(world_dir, Path):
            resolved_inputs["_world_dir"] = world_dir.resolve()
        resolved_inputs["_repo_root"] = _find_repo_root(Path(__file__).resolve())
        stage_inputs = stage.get("inputs")
        if isinstance(stage_inputs, dict):
            for key, value in stage_inputs.items():
                if isinstance(value, str) and value.strip():
                    resolved_inputs[str(key)] = _resolve_stage_path(
                        value, run_dir=run_dir, stage_dirs=inputs
                    )
                elif isinstance(value, list):
                    resolved_inputs[str(key)] = [
                        _resolve_stage_path(str(v), run_dir=run_dir, stage_dirs=inputs)
                        for v in value
                        if isinstance(v, str) and v.strip()
                    ]

        try:
            result = module.execute(
                run_dir=run_dir,
                stage_dir=stage_dir,
                inputs=resolved_inputs,
                params=params,
                manifest=manifest_payload,
            )
        except Exception as exc:
            return {
                "success": False,
                "outputs": [],
                "metadata": {},
                "errors": [f"{type(exc).__name__}: {exc}"],
            }

        if not isinstance(result, dict):
            return {
                "success": False,
                "outputs": [],
                "metadata": {},
                "errors": [f"Stage returned non-dict result: {type(result).__name__}"],
            }
        return result

    def execute_blender_stage(
        self,
        *,
        stage: Mapping[str, Any],
        run_dir: Path,
        stage_dir: Path,
        inputs: Mapping[str, Path],
        params: dict[str, Any],
    ) -> dict[str, Any]:
        stage_dir.mkdir(parents=True, exist_ok=True)
        script_path = _resolve_stage_script(stage, self.world_config)

        blender_exe = (
            self.world_config.get_blender_executable()
            if hasattr(self.world_config, "get_blender_executable")
            else "blender"
        )
        blender_args = (
            list(self.world_config.get_blender_args())
            if hasattr(self.world_config, "get_blender_args")
            else ["--background", "--factory-startup"]
        )
        blender_env = (
            dict(self.world_config.get_blender_env())
            if hasattr(self.world_config, "get_blender_env")
            else {}
        )

        repo_root = _find_repo_root(Path(__file__).resolve())
        runner_path = repo_root / "kernel" / "src" / "cyntra" / "fab" / "blender_scripts" / "stage_runner.py"
        if not runner_path.exists():
            return {
                "success": False,
                "outputs": [],
                "metadata": {},
                "errors": [f"Stage runner not found: {runner_path}"],
            }

        input_json = stage_dir / "_stage_input.json"
        output_json = stage_dir / "_stage_output.json"
        resolved_inputs: dict[str, Any] = dict(inputs)
        world_dir = getattr(self.world_config, "world_dir", None)
        if isinstance(world_dir, Path):
            resolved_inputs["_world_dir"] = world_dir.resolve()
        resolved_inputs["_repo_root"] = repo_root
        stage_inputs = stage.get("inputs")
        if isinstance(stage_inputs, dict):
            for key, value in stage_inputs.items():
                if isinstance(value, str) and value.strip():
                    resolved_inputs[str(key)] = _resolve_stage_path(
                        value, run_dir=run_dir, stage_dirs=inputs
                    )
                elif isinstance(value, list):
                    resolved_inputs[str(key)] = [
                        _resolve_stage_path(str(v), run_dir=run_dir, stage_dirs=inputs)
                        for v in value
                        if isinstance(v, str) and v.strip()
                    ]

        input_json.write_text(
            json.dumps(
                {
                    "stage_id": stage.get("id"),
                    "stage_type": stage.get("type"),
                    "stage_script": str(script_path),
                    "run_dir": str(run_dir),
                    "stage_dir": str(stage_dir),
                    "inputs": {
                        k: ([str(p) for p in v] if isinstance(v, list) else str(v))
                        for k, v in resolved_inputs.items()
                    },
                    "params": params,
                    "manifest": getattr(self.manifest, "data", {}) or {},
                },
                indent=2,
                ensure_ascii=True,
            ),
            encoding="utf-8",
        )

        cmd = [
            blender_exe,
            *blender_args,
            "--python",
            str(runner_path),
            "--",
            "--input",
            str(input_json),
            "--output",
            str(output_json),
        ]

        env = os.environ.copy()
        env.update({k: str(v) for k, v in blender_env.items()})

        log_path = stage_dir / "blender.log"
        start = time.time()
        try:
            proc = subprocess.run(
                cmd,
                cwd=str(run_dir),
                env=env,
                capture_output=True,
                text=True,
            )
            duration_ms = int((time.time() - start) * 1000)
            log_path.write_text(
                "\n".join(
                    [
                        f"cmd: {' '.join(cmd)}",
                        f"returncode: {proc.returncode}",
                        f"duration_ms: {duration_ms}",
                        "",
                        "=== stdout ===",
                        proc.stdout or "",
                        "",
                        "=== stderr ===",
                        proc.stderr or "",
                    ]
                ),
                encoding="utf-8",
            )
        except Exception as exc:
            return {
                "success": False,
                "outputs": [],
                "metadata": {},
                "errors": [f"Failed to run Blender stage: {exc}"],
            }

        if output_json.exists():
            try:
                return json.loads(output_json.read_text(encoding="utf-8"))
            except Exception:
                pass

        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": [f"Blender stage failed (no output JSON). See {log_path}"],
        }


def execute_gate_stage(
    *,
    stage: Mapping[str, Any],
    world_config: Any,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path] | None = None,
    asset_path: Path | None = None,
) -> dict[str, Any]:
    from cyntra.fab.config import load_gate_config
    from cyntra.fab.gate import run_gate

    stage_dir.mkdir(parents=True, exist_ok=True)

    gates = stage.get("gates") or stage.get("config") or []
    if isinstance(gates, str):
        gates = [gates]
    if not isinstance(gates, list) or not gates:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": ["Gate stage requires 'gates' (list) or 'config'"],
        }

    stage_dirs = inputs or {}

    resolved_asset = asset_path
    if resolved_asset is None:
        asset_spec = stage.get("asset_path")
        if isinstance(asset_spec, str) and asset_spec.strip():
            resolved_asset = _resolve_stage_path(asset_spec, run_dir=run_dir, stage_dirs=stage_dirs)
        else:
            glob_spec = stage.get("asset_glob")
            if isinstance(glob_spec, str) and glob_spec.strip():
                matches = sorted(run_dir.glob(glob_spec))
                resolved_asset = matches[0] if matches else None

    if resolved_asset is None or not resolved_asset.exists():
        return {
            "success": False,
            "outputs": [],
            "metadata": {"asset_path": str(resolved_asset) if resolved_asset else None},
            "errors": ["Asset not found for gate stage"],
        }

    gate_results: list[dict[str, Any]] = []
    outputs: list[str] = []
    all_passed = True

    for gate_id in gates:
        try:
            cfg = load_gate_config(gate_id)
        except Exception as exc:
            return {
                "success": False,
                "outputs": [],
                "metadata": {},
                "errors": [f"Failed to load gate config '{gate_id}': {exc}"],
            }

        out_dir = stage_dir / str(gate_id)
        result = run_gate(asset_path=resolved_asset, config=cfg, output_dir=out_dir)
        passed = result.verdict == "pass"
        all_passed = all_passed and passed
        gate_results.append({"gate": gate_id, "passed": passed, "verdict": result.verdict})
        outputs.append(str(out_dir))

    return {
        "success": all_passed,
        "outputs": outputs,
        "metadata": {"asset_path": str(resolved_asset), "gates": gate_results},
        "errors": [] if all_passed else ["One or more gates failed"],
    }


def execute_comfyui_stage(
    *,
    stage: Mapping[str, Any],
    world_config: Any,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: dict[str, Any],
    manifest: Any,
) -> dict[str, Any]:
    """Execute a ComfyUI workflow using the async ComfyUI client."""

    from cyntra.fab.comfyui_client import (
        ComfyUIClient,
        ComfyUIConfig,
        ComfyUIError,
        ComfyUIExecutionError,
        ComfyUITimeoutError,
    )

    stage_dir.mkdir(parents=True, exist_ok=True)

    workflow_ref = stage.get("workflow")
    if not isinstance(workflow_ref, str) or not workflow_ref.strip():
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": ["No workflow specified"],
        }

    workflow_path = _resolve_comfyui_workflow_path(workflow_ref, world_config, run_dir)
    if workflow_path is None or not workflow_path.exists():
        return {
            "success": False,
            "outputs": [],
            "metadata": {"workflow": workflow_ref},
            "errors": ["Workflow not found"],
        }

    settings = stage.get("settings") or {}
    if not isinstance(settings, dict):
        settings = {}

    host = str(settings.get("host") or os.environ.get("COMFYUI_HOST") or "localhost")
    port = int(settings.get("port") or os.environ.get("COMFYUI_PORT") or 8188)
    timeout_seconds = float(settings.get("timeout_seconds") or 300)

    comfyui_params = stage.get("comfyui_params") or {}
    if not isinstance(comfyui_params, dict):
        comfyui_params = {}

    merged_params: dict[str, Any] = dict(params or {})
    merged_params.update(comfyui_params)

    seed = None
    manifest_payload = getattr(manifest, "data", None)
    if isinstance(manifest_payload, dict):
        determinism = manifest_payload.get("determinism")
        if isinstance(determinism, dict):
            seed_value = determinism.get("seed")
            if isinstance(seed_value, int):
                seed = seed_value

    async def _run() -> dict[str, Any]:
        client = ComfyUIClient(ComfyUIConfig(host=host, port=port, timeout_seconds=timeout_seconds))
        try:
            if not await client.health_check():
                return {
                    "success": False,
                    "outputs": [],
                    "metadata": {"workflow": str(workflow_path)},
                    "errors": ["ComfyUI server not available"],
                }

            workflow = ComfyUIClient.load_workflow(workflow_path)
            if seed is not None:
                workflow = ComfyUIClient.inject_seed(workflow, seed)
            if merged_params:
                workflow = ComfyUIClient.inject_params(workflow, merged_params)

            prompt_id = await client.queue_prompt(workflow)
            started = time.monotonic()
            try:
                result = await client.wait_for_completion(prompt_id, timeout=timeout_seconds)
            except ComfyUITimeoutError:
                duration_ms = int((time.monotonic() - started) * 1000)
                return {
                    "success": False,
                    "outputs": [],
                    "metadata": {"prompt_id": prompt_id, "duration_ms": duration_ms},
                    "errors": ["ComfyUI execution timed out"],
                }

            if result.status != "completed":
                error_msg = result.error or "ComfyUI execution failed"
                if result.node_errors:
                    error_msg = f"{error_msg} | Node errors: {result.node_errors}"
                return {
                    "success": False,
                    "outputs": [],
                    "metadata": {"prompt_id": prompt_id, "execution_time_ms": result.execution_time_ms},
                    "errors": [error_msg],
                }

            downloads = await client.download_outputs(result, stage_dir)
            outputs = [str(path) for paths in downloads.values() for path in paths]
            if not outputs:
                return {
                    "success": False,
                    "outputs": [],
                    "metadata": {"prompt_id": prompt_id},
                    "errors": ["No outputs downloaded"],
                }

            return {
                "success": True,
                "outputs": outputs,
                "metadata": {
                    "prompt_id": prompt_id,
                    "execution_time_ms": result.execution_time_ms,
                    "host": host,
                    "port": port,
                },
                "errors": [],
            }
        finally:
            close_fn = getattr(client, "close", None)
            if callable(close_fn):
                maybe_coro = close_fn()
                if asyncio.iscoroutine(maybe_coro):
                    await maybe_coro

    try:
        return asyncio.run(_run())
    except (ComfyUIError, ComfyUIExecutionError, json.JSONDecodeError) as exc:
        return {
            "success": False,
            "outputs": [],
            "metadata": {"workflow": str(workflow_path)},
            "errors": [str(exc)],
        }


def execute_audio_stage(
    *,
    stage: Mapping[str, Any],
    world_config: Any,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: dict[str, Any],
    manifest: Any,
) -> dict[str, Any]:
    return {
        "success": True,
        "outputs": [],
        "metadata": {"skipped": True, "reason": "audio stage not implemented"},
        "errors": [],
    }


def execute_godot_stage(
    *,
    stage: Mapping[str, Any],
    world_config: Any,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: dict[str, Any],
) -> dict[str, Any]:
    return {
        "success": True,
        "outputs": [],
        "metadata": {"skipped": True, "reason": "godot stage not implemented"},
        "errors": [],
    }


def execute_stage(
    *,
    stage: Mapping[str, Any],
    world_config: Any,
    manifest: Any,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: dict[str, Any],
) -> dict[str, Any]:
    stage_type = str(stage.get("type") or "").strip().lower()
    executor = StageExecutor(world_config=world_config, manifest=manifest)

    if stage_type == "comfyui":
        return execute_comfyui_stage(
            stage=stage,
            world_config=world_config,
            run_dir=run_dir,
            stage_dir=stage_dir,
            inputs=inputs,
            params=params,
            manifest=manifest,
        )
    if stage_type == "python":
        return executor.execute_python_stage(
            stage=stage,
            run_dir=run_dir,
            stage_dir=stage_dir,
            inputs=inputs,
            params=params,
        )
    if stage_type == "blender":
        return executor.execute_blender_stage(
            stage=stage,
            run_dir=run_dir,
            stage_dir=stage_dir,
            inputs=inputs,
            params=params,
        )
    if stage_type == "gate":
        return execute_gate_stage(
            stage=stage,
            world_config=world_config,
            run_dir=run_dir,
            stage_dir=stage_dir,
            inputs=inputs,
            params=params,
        )
    if stage_type == "audio":
        return execute_audio_stage(
            stage=stage,
            world_config=world_config,
            run_dir=run_dir,
            stage_dir=stage_dir,
            inputs=inputs,
            params=params,
            manifest=manifest,
        )
    if stage_type == "godot":
        return execute_godot_stage(
            stage=stage,
            world_config=world_config,
            run_dir=run_dir,
            stage_dir=stage_dir,
            inputs=inputs,
            params=params,
        )

    return {
        "success": False,
        "outputs": [],
        "metadata": {"stage_type": stage_type or None},
        "errors": [f"Unsupported stage type: {stage_type}"],
    }


__all__ = [
    "StageExecutor",
    "_resolve_comfyui_workflow_path",
    "execute_audio_stage",
    "execute_comfyui_stage",
    "execute_gate_stage",
    "execute_godot_stage",
    "execute_stage",
]
