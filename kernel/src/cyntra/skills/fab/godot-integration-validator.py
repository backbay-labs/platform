#!/usr/bin/env python3
"""
Godot Integration Validator Skill

Check GLB against CONTRACT.md requirements.
"""

from __future__ import annotations

import json
import struct
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[5]

# Marker prefixes from CONTRACT.md
REQUIRED_MARKERS = {
    "SPAWN_PLAYER": "At least one player spawn point",
}

OPTIONAL_MARKERS = {
    "COLLIDER_": "Collision shapes",
    "TRIGGER_": "Trigger zones",
    "NAV_": "Navigation mesh markers",
    "NPC_SPAWN_": "NPC spawn points",
    "LIGHT_": "Light positions",
    "AUDIO_": "Audio emitter positions",
}

# Budget constraints
DEFAULT_BUDGETS = {
    "max_triangles": 100000,
    "max_textures_mb": 50,
    "max_nodes": 500,
}


def _parse_glb_basic(glb_path: Path) -> dict[str, Any]:
    """Basic GLB parsing to extract node names."""
    try:
        with open(glb_path, "rb") as f:
            # GLB header
            magic = f.read(4)
            if magic != b"glTF":
                return {"error": "Not a valid GLB file"}

            version = struct.unpack("<I", f.read(4))[0]
            _length = struct.unpack("<I", f.read(4))[0]  # noqa: F841

            # JSON chunk
            chunk_length = struct.unpack("<I", f.read(4))[0]
            chunk_type = struct.unpack("<I", f.read(4))[0]

            if chunk_type != 0x4E4F534A:  # JSON
                return {"error": "Expected JSON chunk"}

            json_data = f.read(chunk_length).decode("utf-8")
            gltf = json.loads(json_data)

            # Extract node names
            nodes = gltf.get("nodes", [])
            node_names = [n.get("name", "") for n in nodes]

            # Basic stats
            meshes = gltf.get("meshes", [])
            triangle_count = 0
            for mesh in meshes:
                for _prim in mesh.get("primitives", []):
                    # Rough estimate
                    triangle_count += 1000

            return {
                "node_names": node_names,
                "node_count": len(nodes),
                "mesh_count": len(meshes),
                "triangle_estimate": triangle_count,
                "version": version,
            }

    except Exception as e:
        return {"error": str(e)}


def execute(
    glb_path: str,
    contract_path: str = "fab/godot/CONTRACT.md",
) -> dict[str, Any]:
    """
    Validate GLB against Godot integration contract.

    Args:
        glb_path: Path to GLB file
        contract_path: Path to CONTRACT.md

    Returns:
        dict with passed, violations, warnings, metadata
    """
    glb = Path(glb_path)
    if not glb.is_absolute():
        glb = repo_root / glb

    if not glb.exists():
        return {"success": False, "error": f"GLB not found: {glb_path}"}

    # Parse GLB
    parsed = _parse_glb_basic(glb)
    if "error" in parsed:
        return {"success": False, "error": parsed["error"]}

    node_names = parsed.get("node_names", [])
    violations = []
    warnings = []

    # Check required markers
    for marker, desc in REQUIRED_MARKERS.items():
        found = any(marker in name for name in node_names)
        if not found:
            violations.append(
                {
                    "type": "missing_required",
                    "marker": marker,
                    "message": f"Missing required marker: {marker} ({desc})",
                }
            )

    # Check optional markers (warnings only)
    for marker, desc in OPTIONAL_MARKERS.items():
        found = any(marker in name for name in node_names)
        if not found:
            warnings.append(
                {
                    "type": "missing_optional",
                    "marker": marker,
                    "message": f"Missing optional marker: {marker} ({desc})",
                }
            )

    # Check budgets
    if parsed.get("node_count", 0) > DEFAULT_BUDGETS["max_nodes"]:
        violations.append(
            {
                "type": "budget_exceeded",
                "metric": "node_count",
                "value": parsed["node_count"],
                "limit": DEFAULT_BUDGETS["max_nodes"],
                "message": f"Node count {parsed['node_count']} exceeds limit {DEFAULT_BUDGETS['max_nodes']}",
            }
        )

    # Build metadata
    metadata = {
        "node_count": parsed.get("node_count", 0),
        "mesh_count": parsed.get("mesh_count", 0),
        "triangle_estimate": parsed.get("triangle_estimate", 0),
        "spawn_points": sum(1 for n in node_names if "SPAWN" in n),
        "colliders": sum(1 for n in node_names if "COLLIDER" in n),
        "triggers": sum(1 for n in node_names if "TRIGGER" in n),
    }

    passed = len(violations) == 0

    return {
        "success": True,
        "passed": passed,
        "violations": violations,
        "warnings": warnings,
        "metadata": metadata,
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--glb-path", required=True)
    parser.add_argument("--contract-path", default="fab/godot/CONTRACT.md")
    args = parser.parse_args()
    result = execute(args.glb_path, args.contract_path)
    print(json.dumps(result, indent=2))
