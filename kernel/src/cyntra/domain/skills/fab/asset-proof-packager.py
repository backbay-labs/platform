#!/usr/bin/env python3
"""
Asset Proof Packager Skill

Bundle render outputs + critic reports + verdict into asset-proof.json schema.
"""

from __future__ import annotations

import json

from cyntra.fab.asset_proof import package_asset_proof


def execute(
    asset_path: str,
    verdict_path: str,
    renders_dir: str,
    output_path: str,
) -> dict[str, object]:
    """Package asset evaluation into asset-proof.json."""
    return package_asset_proof(
        asset_path=asset_path,
        verdict_path=verdict_path,
        renders_dir=renders_dir,
        output_path=output_path,
    )


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--asset-path", required=True)
    parser.add_argument("--verdict-path", required=True)
    parser.add_argument("--renders-dir", required=True)
    parser.add_argument("--output-path", required=True)
    args = parser.parse_args()
    result = execute(args.asset_path, args.verdict_path, args.renders_dir, args.output_path)
    print(json.dumps(result, indent=2))
