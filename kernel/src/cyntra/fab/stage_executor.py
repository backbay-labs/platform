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
    """Execute a ComfyUI workflow based on `fab/pipeline/workflows/comfyui/registry.yaml`."""

    from cyntra.fab.comfyui_client import ComfyUIClient, ComfyUIConfig, ComfyUIError

    stage_dir.mkdir(parents=True, exist_ok=True)

    settings = stage.get("settings") or {}
    if not isinstance(settings, dict):
        settings = {}

    host = str(settings.get("host") or os.environ.get("COMFYUI_HOST") or "localhost")
    port = int(settings.get("port") or os.environ.get("COMFYUI_PORT") or 8188)
    timeout_seconds = int(settings.get("timeout_seconds") or 600)

    workflow_value = stage.get("workflow")
    if not isinstance(workflow_value, str) or not workflow_value.strip():
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": ["ComfyUI stage requires 'workflow'"],
        }

    repo_root = _find_repo_root(Path(__file__).resolve())
    registry_path = repo_root / "fab" / "pipeline" / "workflows" / "comfyui" / "registry.yaml"
    workflows_root = repo_root / "fab" / "pipeline" / "workflows" / "comfyui"

    workflow_path = Path(workflow_value)
    if not workflow_path.is_absolute():
        world_dir = getattr(world_config, "world_dir", None)
        if isinstance(world_dir, Path) and (world_dir / workflow_path).exists():
            workflow_path = (world_dir / workflow_path).resolve()
        elif (workflows_root / workflow_path).exists():
            workflow_path = (workflows_root / workflow_path).resolve()
        else:
            # Allow bare filename lookup.
            candidates = list(workflows_root.rglob(Path(workflow_value).name))
            workflow_path = candidates[0].resolve() if candidates else workflow_path.resolve()

    if not workflow_path.exists():
        return {
            "success": False,
            "outputs": [],
            "metadata": {"workflow": workflow_value},
            "errors": [f"Workflow not found: {workflow_path}"],
        }

    try:
        workflow = json.loads(workflow_path.read_text(encoding="utf-8"))
    except Exception as exc:
        return {
            "success": False,
            "outputs": [],
            "metadata": {"workflow": str(workflow_path)},
            "errors": [f"Failed to read workflow JSON: {exc}"],
        }

    try:
        import yaml

        registry = yaml.safe_load(registry_path.read_text(encoding="utf-8"))
    except Exception as exc:
        return {
            "success": False,
            "outputs": [],
            "metadata": {"registry": str(registry_path)},
            "errors": [f"Failed to read registry.yaml: {exc}"],
        }

    workflows = registry.get("workflows") if isinstance(registry, dict) else None
    if not isinstance(workflows, list):
        return {
            "success": False,
            "outputs": [],
            "metadata": {"registry": str(registry_path)},
            "errors": ["Invalid registry.yaml: missing workflows list"],
        }

    workflow_rel = str(workflow_path.relative_to(workflows_root)) if workflow_path.is_relative_to(workflows_root) else workflow_path.name  # type: ignore[attr-defined]
    entry = None
    for item in workflows:
        if not isinstance(item, dict):
            continue
        entry_file = str(item.get("file") or "").strip().replace("\\", "/")
        if not entry_file:
            continue
        if entry_file == workflow_rel.replace("\\", "/") or Path(entry_file).name == workflow_path.name:
            entry = item
            break

    if entry is None:
        return {
            "success": False,
            "outputs": [],
            "metadata": {"workflow": str(workflow_path)},
            "errors": ["Workflow not registered in registry.yaml"],
        }

    input_specs = entry.get("inputs") or []
    if not isinstance(input_specs, list):
        input_specs = []

    comfyui_params = stage.get("comfyui_params") or {}
    if not isinstance(comfyui_params, dict):
        comfyui_params = {}

    stage_inputs = stage.get("inputs") or {}
    if not isinstance(stage_inputs, dict):
        stage_inputs = {}

    def _set_field(node: dict[str, Any], field: str, value: Any) -> None:
        inputs_obj = node.setdefault("inputs", {})
        if not isinstance(inputs_obj, dict):
            raise ValueError("Workflow node inputs must be a dict")
        # Support simple `foo[0]` indexing (exported workflows sometimes use widgets_values[0]).
        if "[" in field and field.endswith("]"):
            base, rest = field.split("[", 1)
            idx_str = rest[:-1]
            idx = int(idx_str)
            arr = inputs_obj.get(base)
            if not isinstance(arr, list):
                arr = []
            while len(arr) <= idx:
                arr.append(None)
            arr[idx] = value
            inputs_obj[base] = arr
            return
        inputs_obj[field] = value

    client = ComfyUIClient(ComfyUIConfig(host=host, port=port, timeout_seconds=timeout_seconds))

    upload_map: dict[str, str] = {}
    try:
        for spec in input_specs:
            if not isinstance(spec, dict):
                continue
            name = str(spec.get("name") or "").strip()
            node_id = str(spec.get("node") or "").strip()
            if not name or not node_id:
                continue
            node = workflow.get(node_id)
            if not isinstance(node, dict):
                continue

            is_upload = bool(spec.get("upload"))
            if is_upload:
                local_value = stage_inputs.get(name)
                if not isinstance(local_value, str) or not local_value.strip():
                    raise ValueError(f"Missing stage input for upload: {name}")
                local_path = _resolve_stage_path(local_value, run_dir=run_dir, stage_dirs=inputs)
                remote_name = client.upload_file(local_path)
                upload_map[name] = remote_name
                field = spec.get("field")
                if not isinstance(field, str) or not field.strip():
                    input_type = str(spec.get("type") or "").strip()
                    field = "image" if input_type == "image" else "video"
                _set_field(node, str(field), remote_name)
                continue

            if name not in comfyui_params:
                continue
            value = comfyui_params[name]
            mapping = spec.get("mapping")
            if isinstance(mapping, dict) and value in mapping:
                value = mapping[value]
            field = spec.get("field")
            if not isinstance(field, str) or not field.strip():
                continue
            _set_field(node, str(field), value)

        prompt_id = client.queue_prompt(workflow)
        history = client.wait_for_history(prompt_id, timeout_seconds=timeout_seconds)
    except (ComfyUIError, ValueError) as exc:
        return {
            "success": False,
            "outputs": [],
            "metadata": {"workflow": str(workflow_path), "uploads": upload_map},
            "errors": [str(exc)],
        }

    history_entry = history.get(prompt_id) if isinstance(history, dict) else None
    if not isinstance(history_entry, dict):
        # Some ComfyUI installs return `{prompt_id: {...}}`; others might return the entry directly.
        history_entry = history if isinstance(history, dict) else None

    outputs_meta = history_entry.get("outputs") if isinstance(history_entry, dict) else None
    if not isinstance(outputs_meta, dict):
        return {
            "success": False,
            "outputs": [],
            "metadata": {"prompt_id": prompt_id, "workflow": str(workflow_path)},
            "errors": ["ComfyUI history missing outputs"],
        }

    output_specs = entry.get("outputs") or []
    if not isinstance(output_specs, list):
        output_specs = []

    written: list[str] = []
    for out_spec in output_specs:
        if not isinstance(out_spec, dict):
            continue
        out_name = str(out_spec.get("name") or "output").strip()
        out_node_id = str(out_spec.get("node") or "").strip()
        out_format = str(out_spec.get("format") or "").strip()
        if not out_node_id or out_node_id not in outputs_meta:
            continue
        node_out = outputs_meta.get(out_node_id)
        if not isinstance(node_out, dict):
            continue

        file_entry = None
        for key in ("videos", "gifs", "images"):
            items = node_out.get(key)
            if isinstance(items, list) and items:
                if isinstance(items[0], dict) and "filename" in items[0]:
                    file_entry = items[0]
                    break

        if not isinstance(file_entry, dict):
            continue

        filename = str(file_entry.get("filename") or "").strip()
        subfolder = str(file_entry.get("subfolder") or "").strip()
        file_type = str(file_entry.get("type") or "output").strip()
        if not filename:
            continue

        data = client.download_view(filename=filename, subfolder=subfolder, file_type=file_type)
        suffix = f".{out_format}" if out_format and not out_name.endswith(f".{out_format}") else ""
        out_path = stage_dir / f"{out_name}{suffix}"
        out_path.write_bytes(data)
        written.append(str(out_path))

    if not written:
        return {
            "success": False,
            "outputs": [],
            "metadata": {"prompt_id": prompt_id, "workflow": str(workflow_path)},
            "errors": ["No outputs downloaded from ComfyUI history"],
        }

    return {
        "success": True,
        "outputs": written,
        "metadata": {
            "prompt_id": prompt_id,
            "workflow": str(workflow_path),
            "uploads": upload_map,
            "host": host,
            "port": port,
        },
        "errors": [],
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


__all__ = [
    "StageExecutor",
    "execute_audio_stage",
    "execute_comfyui_stage",
    "execute_gate_stage",
    "execute_godot_stage",
]
