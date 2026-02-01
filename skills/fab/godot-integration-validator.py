#!/usr/bin/env python3
"""
Godot Integration Validator Skill

Performs lightweight GLB validity checks and returns structured violations.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[2]
kernel_src = repo_root / "kernel" / "src"
if kernel_src.exists():
    sys.path.insert(0, str(kernel_src))


def _validate_glb_header(path: Path) -> tuple[bool, str | None, dict[str, Any]]:
    meta: dict[str, Any] = {}
    try:
        data = path.read_bytes()
    except Exception as e:
        return False, f"Failed to read GLB: {e}", meta

    if len(data) < 12:
        return False, "GLB too small", meta
    magic = data[0:4]
    if magic != b"glTF":
        return False, "Invalid GLB magic header", meta
    version = int.from_bytes(data[4:8], "little")
    length = int.from_bytes(data[8:12], "little")
    meta.update({"glb_version": version, "declared_length": length, "file_size": len(data)})
    if version != 2:
        return False, f"Unsupported GLB version: {version}", meta
    if length != len(data):
        return False, "GLB length header does not match file size", meta
    return True, None, meta


def execute(
    glb_path: str,
    contract_path: str = "fab/godot/CONTRACT.md",
) -> dict[str, Any]:
    glb = Path(glb_path)
    contract = repo_root / contract_path

    if not glb.exists():
        return {"success": True, "passed": False, "violations": ["missing_glb"], "warnings": [], "metadata": {}}

    passed, err, meta = _validate_glb_header(glb)

    violations: list[str] = []
    warnings: list[str] = []

    if not passed and err:
        violations.append(err)

    if not contract.exists():
        warnings.append(f"Contract not found: {contract}")

    meta["glb_path"] = str(glb)
    meta["contract_path"] = str(contract)
    meta["size_bytes"] = glb.stat().st_size if glb.exists() else 0

    return {
        "success": True,
        "passed": passed and not violations,
        "violations": violations,
        "warnings": warnings,
        "metadata": meta,
    }


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Validate GLB against Godot contract")
    parser.add_argument("--glb", required=True)
    parser.add_argument("--contract", default="fab/godot/CONTRACT.md")
    args = parser.parse_args()

    result = execute(glb_path=args.glb, contract_path=args.contract)
    print(json.dumps(result, indent=2))
    sys.exit(0 if result.get("passed") else 1)


if __name__ == "__main__":
    main()

