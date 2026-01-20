"""
Fab Stage Runner (Blender)

This script is executed inside Blender to run a single Fab blender stage.
It loads an arbitrary stage script (by filepath) and calls its `execute(...)`
function with the standard stage contract.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import sys
import traceback
from pathlib import Path
from typing import Any


def _json_default(obj: Any) -> Any:
    if isinstance(obj, Path):
        return str(obj)
    raise TypeError(f"Object of type {type(obj).__name__} is not JSON serializable")


def _load_module_from_path(path: Path) -> Any:
    spec = importlib.util.spec_from_file_location(f"fab_stage_{path.stem}", path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Failed to create module spec for: {path}")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args(argv)

    input_path = Path(args.input).resolve()
    output_path = Path(args.output).resolve()
    output_path.parent.mkdir(parents=True, exist_ok=True)

    try:
        payload = json.loads(input_path.read_text(encoding="utf-8"))
        stage_script = Path(str(payload["stage_script"])).resolve()
        run_dir = Path(str(payload["run_dir"])).resolve()
        stage_dir = Path(str(payload["stage_dir"])).resolve()
        inputs_raw = payload.get("inputs") or {}
        params = payload.get("params") or {}
        manifest = payload.get("manifest") or {}

        if not isinstance(inputs_raw, dict):
            inputs_raw = {}
        inputs: dict[str, Any] = {}
        for key, value in inputs_raw.items():
            if isinstance(value, list):
                inputs[str(key)] = [Path(str(v)).resolve() for v in value]
            else:
                inputs[str(key)] = Path(str(value)).resolve()

        stage_dir.mkdir(parents=True, exist_ok=True)

        module = _load_module_from_path(stage_script)
        if not hasattr(module, "execute"):
            raise RuntimeError(f"Stage script has no execute(...) function: {stage_script}")

        result = module.execute(
            run_dir=run_dir,
            stage_dir=stage_dir,
            inputs=inputs,
            params=params,
            manifest=manifest,
        )
        if not isinstance(result, dict):
            raise RuntimeError(f"Stage execute(...) must return dict, got {type(result).__name__}")

        output_path.write_text(
            json.dumps(result, indent=2, ensure_ascii=True, default=_json_default),
            encoding="utf-8",
        )
        return 0
    except Exception as exc:
        failure = {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": [f"{type(exc).__name__}: {exc}", traceback.format_exc()],
        }
        output_path.write_text(
            json.dumps(failure, indent=2, ensure_ascii=True, default=_json_default),
            encoding="utf-8",
        )
        return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else None))
