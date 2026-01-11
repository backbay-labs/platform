#!/usr/bin/env python3
"""
Run the full autonomous playtest loop with Godot.

Usage:
    python run_playtest_loop.py [--episodes N] [--duration SECONDS]
"""

import asyncio
import argparse
import sys
from pathlib import Path

# Add kernel to path
sys.path.insert(0, str(Path(__file__).parent / "src"))

from cyntra.playtest.runner import PlaytestConfig, PlaytestRunner, BatchPlaytestRunner
from cyntra.playtest.autonomous_loop import TemporalDatasetPackager, LoopConfig
from cyntra.playtest.exploration_metrics import EpisodeQualityAnalyzer, CumulativeCoverageTracker


def main():
    parser = argparse.ArgumentParser(description="Run autonomous playtest loop")
    parser.add_argument("--episodes", type=int, default=3, help="Number of episodes to collect")
    parser.add_argument("--duration", type=float, default=10.0, help="Episode duration in seconds")
    parser.add_argument("--fps", type=float, default=5.0, help="Capture FPS")
    parser.add_argument("--resolution", type=int, default=128, help="Capture resolution (square)")
    parser.add_argument("--parallel", action="store_true", help="Run episodes in parallel")
    parser.add_argument("--headless", action="store_true", default=True, help="Run headless (default)")
    parser.add_argument("--no-headless", dest="headless", action="store_false", help="Show Godot window")
    args = parser.parse_args()

    # Paths
    template_dir = Path(__file__).parent.parent / "fab" / "vault" / "godot" / "templates" / "fab_game_template"
    project_dir = template_dir / "project"
    world_dir = template_dir
    output_base = Path(__file__).parent / "playtest_output"
    episodes_dir = output_base / "episodes"
    datasets_dir = output_base / "datasets"

    # Ensure output directories exist
    episodes_dir.mkdir(parents=True, exist_ok=True)
    datasets_dir.mkdir(parents=True, exist_ok=True)

    print("=" * 60)
    print("AUTONOMOUS PLAYTEST LOOP")
    print("=" * 60)
    print(f"Project: {project_dir}")
    print(f"Episodes: {args.episodes}")
    print(f"Duration: {args.duration}s per episode")
    print(f"Capture: {args.resolution}x{args.resolution} @ {args.fps} FPS")
    print(f"Headless: {args.headless}")
    print("=" * 60)

    # Step 1: Collect episodes
    print("\n[1/3] COLLECTING EPISODES...")

    batch_runner = BatchPlaytestRunner(
        world_dir=world_dir,
        project_dir=project_dir,
        scene_path="res://scenes/playtest.tscn",
        num_episodes=args.episodes,
        agent_type="scripted",
        duration_s=args.duration,
        capture_fps=args.fps,
        capture_resolution=(args.resolution, args.resolution),
        headless=args.headless,
        seed=42,
        output_dir=episodes_dir,
        min_episode_frames=10,
        capture_depth=True,
    )

    results = batch_runner.run()

    # Summarize results
    successful = [r for r in results if r.success]
    failed = [r for r in results if not r.success]

    print(f"\nCollection complete:")
    print(f"  Successful: {len(successful)}/{len(results)}")
    if failed:
        print(f"  Failed: {len(failed)}")
        for r in failed:
            print(f"    - {r.episode_id}:")
            print(f"      Output dir: {r.output_dir}")
            print(f"      Trace path: {r.trace_path}")
            print(f"      Frame count: {r.frame_count}")
            print(f"      Errors: {r.errors}")
            print(f"      Warnings: {r.warnings}")
            print(f"      Gate results: {r.gate_results}")

    # For analysis, consider episodes with data as usable even if gates failed
    usable = [r for r in results if r.output_dir.exists() and (r.output_dir / "poses.jsonl").exists()]
    if not usable:
        print("\nNo usable episodes collected. Exiting.")
        return 1

    # Use usable episodes for analysis instead of only successful
    if not successful:
        print(f"\n  Note: {len(usable)} episodes have data despite gate failures, continuing...")
        successful = usable

    # Step 2: Analyze episode quality
    print("\n[2/3] ANALYZING EPISODE QUALITY...")

    analyzer = EpisodeQualityAnalyzer(voxel_size=2.0)
    coverage_tracker = CumulativeCoverageTracker(voxel_size=2.0)

    for result in successful:
        quality = analyzer.analyze_episode(result.output_dir)
        score = quality.compute_score()
        coverage_tracker.add_episode(quality.coverage, score)

        print(f"  Episode {result.episode_id}:")
        print(f"    Frames: {result.frame_count}")
        print(f"    Voxels visited: {quality.coverage.unique_voxels}")
        print(f"    Distance traveled: {quality.coverage.total_distance:.1f}")
        print(f"    Movement entropy: {quality.diversity.movement_entropy:.2f}")
        print(f"    Quality score: {score:.3f}")
        print(f"    Valid: {quality.is_valid()}")

    coverage_stats = coverage_tracker.to_dict()
    print(f"\nCumulative coverage:")
    print(f"  Total unique voxels: {coverage_stats['cumulative_voxels']}")
    print(f"  Mean episode score: {coverage_stats['mean_episode_score']:.3f}")
    print(f"  Coverage growth rate: {coverage_stats['coverage_growth_rate']:.1f} voxels/episode")

    # Step 3: Package into dataset
    print("\n[3/3] PACKAGING DATASET...")

    packager = TemporalDatasetPackager(
        episodes_dir=episodes_dir,
        output_dir=datasets_dir,
        train_split=0.8,
        filter_quality=False,  # Don't filter for short episodes
    )

    package_result = packager.package_all()

    print(f"\nDataset packaged:")
    print(f"  Datasets created: {package_result.get('datasets_created', 0)}")
    print(f"  Total transitions: {package_result.get('total_transitions', 0)}")

    # Check output
    metadata_path = datasets_dir / "metadata.json"
    if metadata_path.exists():
        import json
        with open(metadata_path) as f:
            metadata = json.load(f)
        print(f"  Total episodes: {metadata.get('total_episodes', 0)}")
        print(f"  Total frames: {metadata.get('total_frames', 0)}")

    print("\n" + "=" * 60)
    print("PLAYTEST LOOP COMPLETE")
    print("=" * 60)
    print(f"Output directory: {output_base}")
    print(f"Episodes: {episodes_dir}")
    print(f"Datasets: {datasets_dir}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
