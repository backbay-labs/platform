"""
Python validator - runs Python scripts/functions for validation.
"""

from __future__ import annotations

import importlib.util
import sys
import time
from pathlib import Path
from typing import Any, Callable

from cyntra.eval.bench.schema import ValidatorConfig, ValidatorResult
from cyntra.eval.bench.validators.base import Validator, ValidatorContext


class PythonValidator(Validator):
    """
    Validator that runs a Python function for validation.

    Configuration:
        script: Path to Python script (relative to workdir or absolute)
        function: Function name to call (default: "validate")

    The function signature should be:
        def validate(ctx: dict) -> dict

    Where ctx contains:
        - workdir: str (path to working directory)
        - scenario_id: str
        - events_executed: list[str]
        - runtime_state: dict
        - trajectory: list[dict]

    And the return dict should contain:
        - passed: bool
        - score: float (0.0 to 1.0)
        - message: str (optional)
        - details: dict (optional)
    """

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        """Run the Python validation function."""
        if not self.config.script:
            return self._failure(
                message="No script specified",
                error="Missing 'script' in validator config",
            )

        start_time = time.perf_counter()
        function_name = self.config.function or "validate"

        # Resolve script path
        script_path = Path(self.config.script)
        if not script_path.is_absolute():
            script_path = ctx.workdir / script_path

        details = {
            "script": self.config.script,
            "function": function_name,
            "script_path": str(script_path),
        }

        if not script_path.exists():
            duration_ms = int((time.perf_counter() - start_time) * 1000)
            return self._failure(
                message=f"Script not found: {self.config.script}",
                details=details,
                duration_ms=duration_ms,
            )

        try:
            # Load the module dynamically
            spec = importlib.util.spec_from_file_location(
                f"bench_validator_{self.name}",
                script_path,
            )
            if spec is None or spec.loader is None:
                raise ImportError(f"Cannot load module from {script_path}")

            module = importlib.util.module_from_spec(spec)

            # Add workdir to path so script can import local modules
            old_path = sys.path.copy()
            sys.path.insert(0, str(ctx.workdir))

            try:
                spec.loader.exec_module(module)
            finally:
                sys.path = old_path

            # Get the validation function
            if not hasattr(module, function_name):
                duration_ms = int((time.perf_counter() - start_time) * 1000)
                return self._failure(
                    message=f"Function '{function_name}' not found in script",
                    details=details,
                    duration_ms=duration_ms,
                )

            validate_fn: Callable[[dict[str, Any]], dict[str, Any]] = getattr(
                module, function_name
            )

            # Prepare context dict for the function
            ctx_dict = {
                "workdir": str(ctx.workdir),
                "scenario_id": ctx.scenario_id,
                "events_executed": ctx.events_executed,
                "runtime_state": ctx.runtime_state,
                "trajectory": ctx.trajectory,
                "env": ctx.env,
            }

            # Call the validation function
            result = validate_fn(ctx_dict)
            duration_ms = int((time.perf_counter() - start_time) * 1000)

            # Parse the result
            if not isinstance(result, dict):
                return self._failure(
                    message=f"Validation function returned {type(result)}, expected dict",
                    details=details,
                    duration_ms=duration_ms,
                )

            passed = bool(result.get("passed", False))
            score = float(result.get("score", 1.0 if passed else 0.0))
            message = str(result.get("message", ""))
            result_details = result.get("details", {})

            # Merge details
            details.update(result_details)

            if passed:
                return self._success(
                    score=score,
                    message=message or f"Python validator '{self.name}' passed",
                    details=details,
                    duration_ms=duration_ms,
                )
            else:
                return self._failure(
                    score=score,
                    message=message or f"Python validator '{self.name}' failed",
                    details=details,
                    duration_ms=duration_ms,
                )

        except Exception as e:
            duration_ms = int((time.perf_counter() - start_time) * 1000)
            return self._failure(
                message=f"Error running validation script: {e}",
                details=details,
                duration_ms=duration_ms,
                error=str(e),
            )
