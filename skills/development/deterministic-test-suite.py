#!/usr/bin/env python3
"""
Deterministic Test Suite Skill

Runs a test target multiple times under a fixed seed and reports whether the
results are stable across runs.
"""

from __future__ import annotations

import os
import re
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[2]
kernel_src = repo_root / "kernel" / "src"
if kernel_src.exists():
    sys.path.insert(0, str(kernel_src))


_ADDR_RE = re.compile(r"0x[0-9a-fA-F]+")
_LINE_RE = re.compile(r":\d+:")


def _normalize_output(text: str) -> str:
    if not text:
        return ""
    lines = []
    for line in text.splitlines():
        line = _ADDR_RE.sub("<addr>", line)
        line = _LINE_RE.sub(":<line>:", line)
        lines.append(line.rstrip())
    return "\n".join(lines).strip()


def execute(
    test_path: str,
    seed: int = 42,
    runs: int = 3,
) -> dict[str, Any]:
    """
    Run a pytest target N times with deterministic environment variables.

    Returns:
        {
          "all_passed": bool,
          "deterministic": bool,
          "divergences": [...],
        }
    """
    target = str(test_path).strip()
    if not target:
        return {"success": False, "error": "test_path is required"}

    runs = max(1, int(runs))
    seed = int(seed)

    results: list[dict[str, Any]] = []
    normalized_outputs: list[str] = []
    exit_codes: list[int] = []

    base_env = os.environ.copy()
    base_env["PYTHONHASHSEED"] = str(seed)
    base_env["CYNTRA_SEED"] = str(seed)

    for i in range(runs):
        start = time.time()
        proc = subprocess.run(
            ["pytest", "-q", target],
            capture_output=True,
            text=True,
            env=base_env,
        )
        duration_ms = int((time.time() - start) * 1000)

        combined = (proc.stdout or "") + "\n" + (proc.stderr or "")
        normalized = _normalize_output(combined)
        normalized_outputs.append(normalized)
        exit_codes.append(int(proc.returncode))

        results.append(
            {
                "run": i + 1,
                "exit_code": int(proc.returncode),
                "passed": proc.returncode == 0,
                "duration_ms": duration_ms,
                "stdout_tail": (proc.stdout or "")[-2000:],
                "stderr_tail": (proc.stderr or "")[-2000:],
            }
        )

    all_passed = all(r["passed"] for r in results)
    deterministic = (len(set(exit_codes)) == 1) and (len(set(normalized_outputs)) == 1)

    divergences: list[dict[str, Any]] = []
    if not deterministic:
        baseline_exit = exit_codes[0]
        baseline_out = normalized_outputs[0]
        for i in range(1, runs):
            if exit_codes[i] != baseline_exit or normalized_outputs[i] != baseline_out:
                divergences.append(
                    {
                        "run": i + 1,
                        "baseline_exit_code": baseline_exit,
                        "exit_code": exit_codes[i],
                        "output_changed": normalized_outputs[i] != baseline_out,
                    }
                )

    return {
        "success": True,
        "all_passed": all_passed,
        "deterministic": deterministic,
        "divergences": divergences,
        "runs": results,
        "seed": seed,
        "test_path": target,
    }


def main() -> None:
    import argparse
    import json

    parser = argparse.ArgumentParser(description="Run deterministic pytest suite")
    parser.add_argument("test_path", help="Path to tests (file/dir/nodeid)")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--runs", type=int, default=3)
    args = parser.parse_args()

    result = execute(test_path=args.test_path, seed=args.seed, runs=args.runs)
    print(json.dumps(result, indent=2))
    sys.exit(0 if result.get("success") and result.get("all_passed") else 1)


if __name__ == "__main__":
    main()

