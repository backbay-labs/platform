#!/usr/bin/env python3
"""
Visual QA Skill

Run visual QA regression tests using perceptual hashing.
Captures screenshots and compares against baselines.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[5]


def _compute_phash(image_path: Path) -> str | None:
    """Compute perceptual hash of an image."""
    try:
        import imagehash
        from PIL import Image

        img = Image.open(image_path)
        return str(imagehash.phash(img))
    except ImportError:
        return None
    except Exception:
        return None


def _hash_distance(hash1: str, hash2: str) -> int:
    """Compute hamming distance between two hashes."""
    if not hash1 or not hash2:
        return 64
    try:
        import imagehash

        h1 = imagehash.hex_to_hash(hash1)
        h2 = imagehash.hex_to_hash(hash2)
        return h1 - h2
    except Exception:
        return 64


def execute(
    mode: str = "compare",
    threshold: int = 10,
    strict: bool = False,
    capture_mode: str = "all",
    compute_metrics: bool = False,
) -> dict[str, Any]:
    """
    Run visual QA tests.

    Args:
        mode: capture, compare, or update
        threshold: Hash distance threshold (0=identical, 64=different)
        strict: Use strict threshold (5)
        capture_mode: basic, terrain, or all
        compute_metrics: Compute terrain quality metrics

    Returns:
        dict with passed, total, results, diff_images
    """
    if strict:
        threshold = 5

    # Define paths
    output_dir = repo_root / "client" / "tests" / "visual_qa_output"
    baseline_dir = output_dir / "baselines"
    capture_dir = output_dir / "captures"

    output_dir.mkdir(parents=True, exist_ok=True)
    baseline_dir.mkdir(exist_ok=True)
    capture_dir.mkdir(exist_ok=True)

    if mode == "capture":
        # Run Godot headless to capture screenshots
        # This is a placeholder - actual implementation depends on project setup
        return {
            "success": True,
            "passed": True,
            "total": 0,
            "failed_count": 0,
            "results": [],
            "diff_images": [],
            "message": "Capture mode - run Godot headless to generate screenshots",
        }

    elif mode == "update":
        # Copy captures to baselines
        captures = list(capture_dir.glob("*.png"))
        for cap in captures:
            baseline = baseline_dir / cap.name
            baseline.write_bytes(cap.read_bytes())

        return {
            "success": True,
            "passed": True,
            "total": len(captures),
            "failed_count": 0,
            "results": [],
            "diff_images": [],
            "report_path": "",
        }

    elif mode == "compare":
        results = []
        diff_images = []
        baselines = list(baseline_dir.glob("*.png"))

        for baseline in baselines:
            capture = capture_dir / baseline.name
            if not capture.exists():
                results.append(
                    {
                        "name": baseline.stem,
                        "passed": False,
                        "hash_distance": 64,
                        "error": "Capture missing",
                    }
                )
                continue

            baseline_hash = _compute_phash(baseline)
            capture_hash = _compute_phash(capture)

            if baseline_hash is None or capture_hash is None:
                results.append(
                    {
                        "name": baseline.stem,
                        "passed": False,
                        "hash_distance": 64,
                        "error": "Could not compute hash (install imagehash)",
                    }
                )
                continue

            distance = _hash_distance(baseline_hash, capture_hash)
            passed = distance <= threshold

            results.append(
                {
                    "name": baseline.stem,
                    "passed": passed,
                    "hash_distance": distance,
                }
            )

            if not passed:
                diff_images.append(str(output_dir / "diffs" / f"{baseline.stem}_diff.png"))

        total = len(results)
        failed = sum(1 for r in results if not r["passed"])

        report = {
            "passed": failed == 0,
            "total": total,
            "failed_count": failed,
            "threshold": threshold,
            "results": results,
        }

        report_path = output_dir / "visual_qa_report.json"
        report_path.write_text(json.dumps(report, indent=2))

        return {
            "success": True,
            "passed": failed == 0,
            "total": total,
            "failed_count": failed,
            "basic_captures": total,
            "terrain_captures": 0,
            "results": results,
            "diff_images": diff_images,
            "report_path": str(report_path),
        }

    return {"success": False, "error": f"Unknown mode: {mode}"}


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", default="compare", choices=["capture", "compare", "update"])
    parser.add_argument("--threshold", type=int, default=10)
    parser.add_argument("--strict", action="store_true")
    args = parser.parse_args()
    result = execute(args.mode, args.threshold, args.strict)
    print(json.dumps(result, indent=2))
