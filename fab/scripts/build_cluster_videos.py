"""Batch builder for cluster hero videos.

Runs each per-cluster world under `fab/projects/cluster_videos/<cluster>/world.yaml`
and publishes outputs to `apps/backbay/client/web/public/...` via the `publish` stage.
"""

from __future__ import annotations

import argparse
import os
import sys
import time
from pathlib import Path
from typing import Any

DEFAULT_CLUSTERS = ("alexandria", "alpha", "baia", "opus", "kdot", "aegis", "providence")


def _find_repo_root(start: Path) -> Path:
    for candidate in [start.resolve(), *start.resolve().parents]:
        if (candidate / ".git").exists():
            return candidate
    return start.resolve()


def _ensure_kernel_on_path() -> None:
    try:
        import cyntra  # noqa: F401
        return
    except Exception:
        pass

    repo_root = _find_repo_root(Path(__file__).resolve())
    kernel_src = repo_root / "kernel" / "src"
    sys.path.insert(0, str(kernel_src))


def _parse_resolution(value: str | None) -> list[int] | None:
    if value is None:
        return None
    raw = value.strip()
    if not raw:
        return None
    for sep in ("x", ",", " "):
        if sep in raw:
            left, right = raw.split(sep, 1)
            try:
                return [int(left.strip()), int(right.strip())]
            except Exception:
                return None
    return None


def _round_up_to_8k_plus_1(value: int) -> int:
    if value <= 1:
        return 1
    k = int(((value - 1) + 7) // 8)
    return (k * 8) + 1


def _build_param_overrides(args: argparse.Namespace) -> dict[str, Any]:
    overrides: dict[str, Any] = {}

    if args.engine is not None:
        overrides["hero.engine"] = str(args.engine)

    if args.duration_seconds is not None:
        overrides["hero.duration_seconds"] = float(args.duration_seconds)
    if args.fps is not None:
        overrides["hero.fps"] = int(args.fps)
    if args.samples is not None:
        overrides["hero.samples"] = int(args.samples)

    if getattr(args, "render_frames", None) is not None:
        overrides["hero.render_frames"] = int(args.render_frames)

    res = _parse_resolution(args.resolution)
    if res is not None:
        overrides["hero.resolution"] = res

    depth_res = _parse_resolution(args.depth_resolution)
    if depth_res is not None:
        overrides["hero.depth_resolution"] = depth_res

    if args.enhance_mode is not None:
        overrides["enhance.mode"] = args.enhance_mode
    if args.prompt is not None:
        overrides["enhance.prompt"] = args.prompt
    if args.negative_prompt is not None:
        overrides["enhance.negative_prompt"] = args.negative_prompt
    if args.steps is not None:
        overrides["enhance.steps"] = int(args.steps)
    if args.cfg is not None:
        overrides["enhance.cfg"] = float(args.cfg)
    if args.control_strength is not None:
        overrides["enhance.control_strength"] = float(args.control_strength)
    if args.seed is not None:
        overrides["enhance.seed"] = int(args.seed)

    if args.no_publish:
        overrides["publish.enabled"] = False
    if args.public_subdir is not None:
        overrides["publish.public_subdir"] = args.public_subdir

    return overrides


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build and publish cluster hero videos.")
    parser.add_argument(
        "--clusters",
        nargs="*",
        default=list(DEFAULT_CLUSTERS),
        help=f"Clusters to build (default: {', '.join(DEFAULT_CLUSTERS)})",
    )
    parser.add_argument("--enhance-mode", dest="enhance_mode", choices=["none", "polish", "depth"], default="none")
    parser.add_argument("--engine", default=None, choices=["CYCLES", "BLENDER_EEVEE"], help="Override hero.engine")
    parser.add_argument("--duration-seconds", type=float, default=30.0)
    parser.add_argument("--fps", type=int, default=24)
    parser.add_argument("--resolution", default="1920x1080")
    parser.add_argument("--depth-resolution", default="1024x576")
    parser.add_argument("--samples", type=int, default=192)
    parser.add_argument(
        "--render-frames",
        type=int,
        default=None,
        help=(
            "Override number of frames rendered by the Blender render stage "
            "(useful for depth-guided modes; default: full duration)"
        ),
    )

    parser.add_argument("--prompt", default=None, help="Override enhance.prompt for all clusters")
    parser.add_argument("--negative-prompt", dest="negative_prompt", default=None, help="Override enhance.negative_prompt for all clusters")
    parser.add_argument("--steps", type=int, default=None)
    parser.add_argument("--cfg", type=float, default=None)
    parser.add_argument("--control-strength", type=float, default=None)
    parser.add_argument("--seed", type=int, default=None, help="Override enhance.seed (also used for depth)")

    parser.add_argument("--output-root", default=None, help="Run output root (default: .cyntra/runs/cluster_videos/<ts>)")
    parser.add_argument("--until", default=None, help="Stop after this stage id (e.g. render_hero|enhance|publish)")
    parser.add_argument("--from-stage", dest="from_stage", default=None, help="Start from this stage id")
    parser.add_argument("--resume", action="store_true", help="Resume from existing run dirs if possible")
    parser.add_argument("--prune-intermediates", action="store_true", help="Delete intermediate stage outputs")

    parser.add_argument("--no-publish", action="store_true", help="Disable publish stage side effects")
    parser.add_argument("--public-subdir", default=None, help="Override publish.public_subdir (must be under apps/backbay/client/web/public)")
    parser.add_argument("--skip-existing", action="store_true", help="Skip clusters whose published mp4 already exists")

    parser.add_argument("--comfyui-host", default=None)
    parser.add_argument("--comfyui-port", type=int, default=None)
    parser.add_argument("--comfyui-timeout-seconds", type=int, default=None)
    parser.add_argument("--comfyui-base-url", default=None, help="Override COMFYUI_BASE_URL (e.g. https://<pod>-8888.proxy.runpod.net)")

    args = parser.parse_args(argv)

    clusters = [str(c).strip().lower() for c in (args.clusters or []) if str(c).strip()]
    if not clusters:
        clusters = list(DEFAULT_CLUSTERS)

    _ensure_kernel_on_path()
    from cyntra.fab.world_runner import run_world

    repo_root = _find_repo_root(Path(__file__).resolve())
    worlds_root = repo_root / "fab" / "projects" / "cluster_videos"

    ts = int(time.time())
    if args.output_root:
        output_root = Path(args.output_root).expanduser()
        if not output_root.is_absolute():
            output_root = (repo_root / output_root).resolve()
    else:
        output_root = (repo_root / ".cyntra" / "runs" / "cluster_videos" / str(ts)).resolve()
    output_root.mkdir(parents=True, exist_ok=True)

    if args.comfyui_host is not None:
        os.environ["COMFYUI_HOST"] = str(args.comfyui_host)
    if args.comfyui_port is not None:
        os.environ["COMFYUI_PORT"] = str(int(args.comfyui_port))
    if args.comfyui_timeout_seconds is not None:
        os.environ["COMFYUI_TIMEOUT_SECONDS"] = str(int(args.comfyui_timeout_seconds))
    if args.comfyui_base_url is not None:
        os.environ["COMFYUI_BASE_URL"] = str(args.comfyui_base_url)

    overrides = _build_param_overrides(args)
    overrides["enhance.mode"] = args.enhance_mode
    overrides["hero.duration_seconds"] = float(args.duration_seconds)
    overrides["hero.fps"] = int(args.fps)
    overrides["hero.samples"] = int(args.samples)
    overrides["hero.resolution"] = _parse_resolution(args.resolution) or [1920, 1080]
    overrides["hero.depth_resolution"] = _parse_resolution(args.depth_resolution) or [1024, 576]

    # For depth-guided enhancement we only need `ltx_length` guide frames, not full `duration*fps`.
    # Default to the smallest valid LTX length (8k+1) unless explicitly overridden.
    if args.enhance_mode == "depth" and overrides.get("hero.render_frames") is None:
        target_frames = max(2, int(float(args.duration_seconds) * int(args.fps)))
        frames_per_length = 9
        min_length = int((target_frames + frames_per_length - 1) // frames_per_length)
        ltx_length = _round_up_to_8k_plus_1(max(9, min_length))
        overrides["hero.render_frames"] = int(ltx_length)

    failures: list[str] = []
    for cluster_id in clusters:
        world_dir = worlds_root / cluster_id
        if not (world_dir / "world.yaml").exists():
            failures.append(f"{cluster_id}: missing world.yaml at {world_dir}")
            continue

        if args.skip_existing and not args.no_publish:
            public_subdir = overrides.get("publish.public_subdir") or "apps/backbay/client/web/public/videos/clusters"
            dest_video = (repo_root / str(public_subdir) / f"{cluster_id}.mp4").resolve()
            if dest_video.exists():
                print(f"• {cluster_id}: skip (already published: {dest_video})")
                continue

        run_dir = output_root / cluster_id
        run_dir.mkdir(parents=True, exist_ok=True)

        print(f"• {cluster_id}: build -> {run_dir}")
        ok = run_world(
            world_path=world_dir,
            output_dir=run_dir,
            seed=None,
            param_overrides={**overrides, "cluster_id": cluster_id},
            until_stage=args.until,
            from_stage=args.from_stage,
            resume=bool(args.resume),
            prune_intermediates=bool(args.prune_intermediates),
        )
        if not ok:
            failures.append(cluster_id)
            print(f"  ✗ failed (see {run_dir}/manifest.json)")
        else:
            print(f"  ✓ ok")

    if failures:
        print("\nFailures:")
        for f in failures:
            print(f"  - {f}")
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
