#!/usr/bin/env python3
"""
Glyph snapshot gate (deterministic render + perceptual hash compare).

This gate renders a handful of frames per state from `glyph.blend` and compares
their hashes to a committed baseline. It catches pose/motion drift that can
slip past purely-structural GLB validation.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any


REPO_ROOT = Path(__file__).resolve().parents[1]

DEFAULT_BLEND = REPO_ROOT / "fab/library/assets/blender/glyph.blend"
DEFAULT_RENDER_SCRIPT = REPO_ROOT / "fab/library/assets/blender/glyph_snapshot_render.py"
DEFAULT_SPEC = REPO_ROOT / "fab/library/assets/blender/glyph_snapshots/spec.json"
DEFAULT_BASELINE = (
    REPO_ROOT / "fab/library/assets/blender/glyph_snapshots/baseline_hashes.json"
)


def _hamming_hex(a: str, b: str) -> int:
    return (int(a, 16) ^ int(b, 16)).bit_count()


def _run(cmd: list[str], env: dict[str, str], cwd: Path) -> tuple[int, str, str]:
    proc = subprocess.run(
        cmd,
        cwd=cwd,
        env=env,
        capture_output=True,
        text=True,
    )
    return proc.returncode, proc.stdout, proc.stderr


def _find_blender() -> str | None:
    if shutil.which("blender"):
        return "blender"
    mac_app = Path("/Applications/Blender.app/Contents/MacOS/Blender")
    if mac_app.exists():
        return str(mac_app)
    return None


def _render_hashes(
    *,
    blend_file: Path,
    spec_path: Path,
    out_dir: Path,
    use_docker: bool,
    docker_image: str | None,
) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)

    env = dict(os.environ)
    env["PYTHONHASHSEED"] = "0"

    if use_docker:
        docker_image = docker_image or env.get("FAB_BLENDER_DOCKER_IMAGE") or "fab-blender:5.0"
        env["FAB_BLENDER_DOCKER_IMAGE"] = docker_image

        blender_cmd = [
            "bash",
            str(REPO_ROOT / "scripts/blender_docker.sh"),
            "--factory-startup",
            "--background",
            str(blend_file),
            "--python",
            str(DEFAULT_RENDER_SCRIPT),
            "--",
            "--spec",
            str(spec_path),
            "--out-dir",
            str(out_dir),
        ]
    else:
        blender = _find_blender()
        if blender is None:
            raise RuntimeError(
                "Blender executable not found. Install Blender or run with --use-docker."
            )

        blender_cmd = [
            blender,
            "--factory-startup",
            "--background",
            str(blend_file),
            "--python",
            str(DEFAULT_RENDER_SCRIPT),
            "--",
            "--spec",
            str(spec_path),
            "--out-dir",
            str(out_dir),
        ]

    code, stdout, stderr = _run(blender_cmd, env=env, cwd=REPO_ROOT)
    if code != 0:
        tail = (stderr or "")[-4000:]
        hint = ""
        if code == 139:
            hint = (
                "\nHint: Blender segfaulted. Try `--use-docker`, or run the render in an existing "
                "Blender session and re-run this script with `--hashes <out_dir>/hashes.json`."
            )
        raise RuntimeError(
            f"Blender snapshot render failed (code {code}).\n{tail}{hint}"
        )

    hashes_path = out_dir / "hashes.json"
    if not hashes_path.exists():
        raise RuntimeError(f"Expected hashes file not found: {hashes_path}")
    return hashes_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Validate Glyph snapshot hashes")
    parser.add_argument("--blend", type=Path, default=DEFAULT_BLEND)
    parser.add_argument("--spec", type=Path, default=DEFAULT_SPEC)
    parser.add_argument("--baseline", type=Path, default=DEFAULT_BASELINE)
    parser.add_argument(
        "--hashes",
        type=Path,
        default=None,
        help="Use a precomputed hashes.json (skip Blender render)",
    )
    parser.add_argument("--out", type=Path, default=None)
    parser.add_argument("--use-docker", action="store_true")
    parser.add_argument("--docker-image", default=None)
    parser.add_argument("--update-baseline", action="store_true")
    parser.add_argument("--max-dhash-distance", type=int, default=4)
    parser.add_argument("--max-ahash-distance", type=int, default=4)

    args = parser.parse_args()

    blend_file: Path = args.blend
    spec_path: Path = args.spec
    baseline_path: Path = args.baseline

    if not blend_file.exists():
        raise SystemExit(f"Missing blend file: {blend_file}")
    if not spec_path.exists():
        raise SystemExit(f"Missing spec file: {spec_path}")

    if args.hashes is not None:
        hashes_path = Path(args.hashes)
        if not hashes_path.exists():
            raise SystemExit(f"Missing hashes file: {hashes_path}")
        out_dir = hashes_path.parent
        computed = json.loads(hashes_path.read_text(encoding="utf-8"))
    else:
        tmp_root = REPO_ROOT / ".cyntra"
        tmp_root.mkdir(parents=True, exist_ok=True)
        out_dir = args.out or Path(
            tempfile.mkdtemp(prefix="glyph-snapshots-", dir=str(tmp_root))
        )
        out_dir.mkdir(parents=True, exist_ok=True)

        hashes_path = _render_hashes(
            blend_file=blend_file,
            spec_path=spec_path,
            out_dir=out_dir,
            use_docker=bool(args.use_docker),
            docker_image=args.docker_image,
        )

        computed = json.loads(hashes_path.read_text(encoding="utf-8"))
    computed_snaps: dict[str, Any] = dict(computed.get("snapshots") or {})

    if args.update_baseline:
        baseline_payload = {
            "schema_version": "glyph.snapshot.baseline.v1",
            "blender_version": str(computed.get("blender_version") or ""),
            "spec": str(spec_path.relative_to(REPO_ROOT)),
            "hash_algo": {
                "dhash": {"bits": 64},
                "ahash": {"bits": 64},
            },
            "thresholds": {
                "max_dhash_distance": int(args.max_dhash_distance),
                "max_ahash_distance": int(args.max_ahash_distance),
            },
            "snapshots": {
                sid: {"dhash": s.get("dhash"), "ahash": s.get("ahash")}
                for sid, s in sorted(computed_snaps.items())
            },
        }
        baseline_path.parent.mkdir(parents=True, exist_ok=True)
        baseline_path.write_text(
            json.dumps(baseline_payload, indent=2, sort_keys=True) + "\n",
            encoding="utf-8",
        )
        print(f"✓ Updated baseline: {baseline_path}")
        print(f"  Renders: {out_dir / 'renders'}")
        return

    if not baseline_path.exists():
        raise SystemExit(
            f"Missing baseline: {baseline_path}\n"
            "Run: python scripts/validate-glyph-snapshots.py --update-baseline"
        )

    baseline = json.loads(baseline_path.read_text(encoding="utf-8"))
    baseline_snaps: dict[str, Any] = dict(baseline.get("snapshots") or {})

    failures: list[str] = []

    for sid, expected in sorted(baseline_snaps.items()):
        got = computed_snaps.get(sid)
        if not got:
            failures.append(f"Missing snapshot: {sid}")
            continue

        exp_d = str(expected.get("dhash") or "")
        exp_a = str(expected.get("ahash") or "")
        got_d = str(got.get("dhash") or "")
        got_a = str(got.get("ahash") or "")

        if not exp_d or not exp_a or not got_d or not got_a:
            failures.append(f"Incomplete hashes for: {sid}")
            continue

        d_dist = _hamming_hex(exp_d, got_d)
        a_dist = _hamming_hex(exp_a, got_a)

        if d_dist > int(args.max_dhash_distance) or a_dist > int(args.max_ahash_distance):
            failures.append(
                f"{sid}: dhash {d_dist} (max {args.max_dhash_distance}), "
                f"ahash {a_dist} (max {args.max_ahash_distance}) "
                f"-> {got.get('path')}"
            )

    # Extra snapshots that weren't in baseline indicates spec/baseline mismatch.
    extra = sorted(set(computed_snaps.keys()) - set(baseline_snaps.keys()))
    if extra:
        failures.append(
            "Computed snapshots not present in baseline: "
            + ", ".join(extra[:20])
            + ("…" if len(extra) > 20 else "")
        )

    if failures:
        print("✗ Glyph snapshot gate failed")
        for f in failures:
            print(f"- {f}")
        print(f"Renders: {out_dir / 'renders'}")
        raise SystemExit(1)

    print("✓ Glyph snapshot gate passed")


if __name__ == "__main__":
    main()
