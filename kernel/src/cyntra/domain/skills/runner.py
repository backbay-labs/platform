from __future__ import annotations

import hashlib
import importlib.util
import json
import traceback
from dataclasses import dataclass
from pathlib import Path
from types import ModuleType
from typing import Any, Callable

from cyntra.domain.skills.registry import SkillRegistry
from cyntra.domain.skills.spec import SkillSpec
from cyntra.domain.skills.trace import GateResultSummary, TraceRecorder, record_invocation


class SkillRunnerError(RuntimeError):
    pass


@dataclass(frozen=True)
class SkillRunResult:
    skill_id: str
    yaml_path: Path
    impl_path: Path
    output: Any | None
    success: bool
    trace_id: str
    error_type: str | None = None
    error: str | None = None


def _sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8", errors="ignore")).hexdigest()


def _json_dumps_safe(value: Any) -> str:
    return json.dumps(value, sort_keys=True, default=str)


def _resolve_impl_path(*, yaml_path: Path, implementation_path: str) -> Path:
    """Resolve a skill implementation path.

    Historically, some skills referenced hyphenated module filenames in YAML
    (e.g. `history-ingester.py`) while the actual implementation file uses
    underscores (e.g. `history_ingester.py`). We support that legacy mapping.
    """

    rel = Path(implementation_path)
    if rel.is_absolute():
        raise SkillRunnerError("implementation.path must be relative")
    if ".." in rel.parts:
        raise SkillRunnerError("implementation.path must not contain '..'")

    candidate = (yaml_path.parent / rel).resolve()
    if candidate.exists():
        return candidate

    # Legacy shim: hyphens -> underscores for the basename only.
    if rel.suffix == ".py" and "-" in rel.name:
        alt = rel.with_name(rel.name.replace("-", "_"))
        alt_path = (yaml_path.parent / alt).resolve()
        if alt_path.exists():
            return alt_path

    return candidate


def _load_module_from_path(*, path: Path, module_name: str) -> ModuleType:
    import sys

    spec = importlib.util.spec_from_file_location(module_name, path)
    if spec is None or spec.loader is None:
        raise SkillRunnerError(f"Failed to import module from {path}")
    module = importlib.util.module_from_spec(spec)
    prev = sys.modules.get(module_name)
    sys.modules[module_name] = module
    try:
        spec.loader.exec_module(module)
    finally:
        if prev is None:
            sys.modules.pop(module_name, None)
        else:
            sys.modules[module_name] = prev
    return module


def _get_execute_callable(module: ModuleType) -> Callable[..., Any]:
    execute = getattr(module, "execute", None)
    if execute is None or not callable(execute):
        raise SkillRunnerError("Skill module must define a callable `execute`")
    return execute


def _normalize_inputs(spec: SkillSpec, inputs: dict[str, Any] | None) -> dict[str, Any]:
    raw = dict(inputs or {})

    allowed = {i.name for i in spec.inputs}
    extras = sorted(k for k in raw.keys() if k not in allowed)
    if extras:
        raise SkillRunnerError(f"Unknown inputs for {spec.skill_id}: {', '.join(extras)}")

    # Apply defaults.
    for input_spec in spec.inputs:
        if input_spec.name in raw:
            continue
        if input_spec.default is not None:
            raw[input_spec.name] = input_spec.default

    missing = sorted(i.name for i in spec.inputs if i.required and i.name not in raw)
    if missing:
        raise SkillRunnerError(f"Missing required inputs for {spec.skill_id}: {', '.join(missing)}")

    return raw


def _infer_success(output: Any) -> bool:
    if isinstance(output, dict) and "success" in output:
        return bool(output.get("success"))
    return True


def _summarize_output(output: Any) -> dict[str, Any]:
    summary: dict[str, Any] = {"result_type": type(output).__name__}
    if isinstance(output, dict):
        summary["result_keys"] = sorted(output.keys())
        if "summary" in output and isinstance(output.get("summary"), str):
            summary["summary_preview"] = str(output.get("summary"))[:240]
        if "root_cause" in output and isinstance(output.get("root_cause"), str):
            summary["root_cause_preview"] = str(output.get("root_cause"))[:240]
    return summary


class SkillRunner:
    def __init__(self, *, registry: SkillRegistry | None = None) -> None:
        self.registry = registry or SkillRegistry()
        self.registry.load(strict=True)

    def run(
        self,
        skill_id: str,
        *,
        inputs: dict[str, Any] | None = None,
        recorder: TraceRecorder | None = None,
        workcell_id: str | None = None,
        issue_id: str | None = None,
        raise_on_error: bool = True,
    ) -> SkillRunResult:
        spec = self.registry.require(skill_id)
        yaml_path = self.registry.yaml_path_for(skill_id)
        if yaml_path is None:
            raise SkillRunnerError(f"Missing YAML path for skill_id: {skill_id}")

        impl_path = _resolve_impl_path(yaml_path=yaml_path, implementation_path=spec.implementation.path)

        call_inputs = _normalize_inputs(spec, inputs)
        inputs_json = _json_dumps_safe(call_inputs)

        pre_snapshot = {
            "inputs_keys": sorted(call_inputs.keys()),
            "inputs_sha256": _sha256_text(inputs_json),
            "inputs_bytes": len(inputs_json),
            "yaml_path": str(yaml_path),
            "impl_path": str(impl_path),
        }

        module_name = f"cyntra_skill_{skill_id.replace(':', '_').replace('-', '_')}"
        output: Any | None = None

        with record_invocation(
            recorder=recorder,
            skill_id=spec.skill_id,
            skill_version=spec.version,
            workcell_id=workcell_id,
            issue_id=issue_id,
            pre_snapshot=pre_snapshot,
        ) as trace:
            try:
                if not impl_path.exists():
                    raise SkillRunnerError(f"Missing implementation file: {impl_path}")
                module = _load_module_from_path(path=impl_path, module_name=module_name)
                execute = _get_execute_callable(module)
                output = execute(**call_inputs)
                success = _infer_success(output)
                trace.post_state.snapshot = {"success": success, **_summarize_output(output)}
                trace.gate_result = GateResultSummary(
                    passed=success,
                    blocking_failures=([] if success else ["skill-returned-success-false"]),
                )
                return SkillRunResult(
                    skill_id=spec.skill_id,
                    yaml_path=yaml_path,
                    impl_path=impl_path,
                    output=output,
                    success=success,
                    trace_id=trace.trace_id,
                )
            except Exception as exc:
                error_type = type(exc).__name__
                msg = str(exc).strip()
                signature = f"{error_type}:{msg.splitlines()[0] if msg else ''}"
                trace.post_state.snapshot = {
                    "success": False,
                    "error_type": error_type,
                    "error": msg[:500],
                    "error_signature": signature[:300],
                    "traceback": traceback.format_exc(limit=25)[-4000:],
                }
                trace.gate_result = GateResultSummary(passed=False, blocking_failures=[error_type])
                if raise_on_error:
                    raise
                return SkillRunResult(
                    skill_id=spec.skill_id,
                    yaml_path=yaml_path,
                    impl_path=impl_path,
                    output=None,
                    success=False,
                    trace_id=trace.trace_id,
                    error_type=error_type,
                    error=msg[:500] if msg else "",
                )
