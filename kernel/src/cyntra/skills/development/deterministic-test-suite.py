#!/usr/bin/env python3
"""
Deterministic Test Suite Skill

Run tests with fixed seeds, verify replay stability, detect non-determinism.
Ensures reproducibility across test runs.
"""

from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[5]


def _run_tests_with_seed(
    test_path: Path,
    seed: int,
    timeout: int = 300,
) -> dict[str, Any]:
    """Run pytest with fixed seed and capture results."""
    env = os.environ.copy()
    env["PYTHONHASHSEED"] = str(seed)
    env["RANDOM_SEED"] = str(seed)

    command = [
        sys.executable,
        "-m",
        "pytest",
        str(test_path),
        "-v",
        "--tb=short",
        "-p",
        "no:randomly",
        "--color=no",
    ]

    start_time = time.time()

    try:
        result = subprocess.run(
            command,
            cwd=repo_root,
            capture_output=True,
            text=True,
            timeout=timeout,
            env=env,
        )

        duration_ms = int((time.time() - start_time) * 1000)
        output_hash = hashlib.sha256((result.stdout + result.stderr).encode()).hexdigest()[:16]

        return {
            "passed": result.returncode == 0,
            "exit_code": result.returncode,
            "duration_ms": duration_ms,
            "stdout": result.stdout,
            "stderr": result.stderr,
            "output_hash": output_hash,
        }

    except subprocess.TimeoutExpired:
        return {
            "passed": False,
            "exit_code": -1,
            "duration_ms": int((time.time() - start_time) * 1000),
            "error": "timeout",
            "output_hash": "timeout",
        }
    except Exception as e:
        return {
            "passed": False,
            "exit_code": -1,
            "duration_ms": int((time.time() - start_time) * 1000),
            "error": str(e),
            "output_hash": "error",
        }


def execute(
    test_path: str,
    seed: int = 42,
    runs: int = 3,
) -> dict[str, Any]:
    """
    Run tests with fixed seeds to verify determinism.

    Args:
        test_path: Path to test directory or specific test file
        seed: Fixed seed for deterministic execution
        runs: Number of runs to verify stability

    Returns:
        dict with all_passed, deterministic, divergences
    """
    path = Path(test_path)
    if not path.is_absolute():
        path = repo_root / path

    if not path.exists():
        return {"success": False, "error": f"Test path not found: {test_path}"}

    run_results = []
    output_hashes = []

    for run_num in range(runs):
        print(f"Run {run_num + 1}/{runs} with seed={seed}...")
        result = _run_tests_with_seed(path, seed)
        run_results.append(result)
        output_hashes.append(result.get("output_hash", "unknown"))

    all_passed = all(r.get("passed", False) for r in run_results)
    unique_hashes = set(output_hashes)
    deterministic = len(unique_hashes) == 1

    divergences = []
    if not deterministic:
        for i, h1 in enumerate(output_hashes):
            for j, h2 in enumerate(output_hashes[i + 1 :], i + 1):
                if h1 != h2:
                    divergences.append(
                        {
                            "run_a": i + 1,
                            "run_b": j + 1,
                            "message": f"Output differs between run {i + 1} and run {j + 1}",
                        }
                    )

    return {
        "success": True,
        "all_passed": all_passed,
        "deterministic": deterministic,
        "divergences": divergences,
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("test_path")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--runs", type=int, default=3)
    args = parser.parse_args()
    result = execute(args.test_path, args.seed, args.runs)
    print(json.dumps(result, indent=2))
