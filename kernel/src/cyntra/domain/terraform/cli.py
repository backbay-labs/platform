"""
Fab Terraform CLI - Cross-tool terrain and city pipeline.

Usage:
    fab-terraform build --world <path> --output <dir> [options]
    fab-terraform validate --world <path> [options]
    fab-terraform preview-brush <brush> [options]
    fab-terraform list-brushes
    fab-terraform inspect <world>
"""

import argparse
import json
import sys
from pathlib import Path


def cmd_build(args):
    """Execute terrain build command."""
    from .compiler import TerraformCompiler
    from .config import TerraformWorldConfig

    # Load world config
    world_path = Path(args.world)
    try:
        config = TerraformWorldConfig.load(world_path)
    except Exception as e:
        print(f"Error: Failed to load world config: {e}")
        return 1

    print(f"Building terraform world: {config.world_id}")
    print(f"  Extent: {config.terrain.extent_m[0]}m x {config.terrain.extent_m[1]}m")
    print(f"  Resolution: {config.terrain.resolution[0]} x {config.terrain.resolution[1]} px")
    print(f"  Tiles: {config.terrain.tile_count[0]} x {config.terrain.tile_count[1]}")
    print()

    # Create compiler
    compiler = TerraformCompiler(config=config)

    # Override seed if provided
    if args.seed is not None:
        config.build.seed = args.seed
        compiler._init_determinism()

    # Run build
    output_dir = Path(args.output)
    result = compiler.compile(output_dir)

    # Print results
    if result.warnings:
        print("Warnings:")
        for warning in result.warnings:
            print(f"  - {warning}")
        print()

    if result.errors:
        print("Errors:")
        for error in result.errors:
            print(f"  - {error}")
        print()
        return 1

    print(f"Build complete: {len(result.outputs)} outputs")
    print(f"Manifest: {output_dir / 'manifest.json'}")

    if args.verbose:
        print("\nOutputs:")
        for path, hash in result.outputs.items():
            print(f"  {path}: {hash[:20]}...")

    return 0


def cmd_validate(args):
    """Validate terraform world for determinism."""
    from .compiler import TerraformCompiler
    from .config import TerraformWorldConfig
    import tempfile

    world_path = Path(args.world)
    try:
        config = TerraformWorldConfig.load(world_path)
    except Exception as e:
        print(f"Error: Failed to load world config: {e}")
        return 1

    print(f"Validating terraform world: {config.world_id}")
    print()

    # Build twice and compare
    with tempfile.TemporaryDirectory() as tmpdir1:
        with tempfile.TemporaryDirectory() as tmpdir2:
            print("Build 1...")
            compiler1 = TerraformCompiler(config=TerraformWorldConfig.load(world_path))
            result1 = compiler1.compile(Path(tmpdir1))

            print("Build 2...")
            compiler2 = TerraformCompiler(config=TerraformWorldConfig.load(world_path))
            result2 = compiler2.compile(Path(tmpdir2))

            if not result1.success or not result2.success:
                print("Error: One or both builds failed")
                return 1

            # Compare hashes
            mismatches = []
            all_keys = set(result1.outputs.keys()) | set(result2.outputs.keys())

            for key in sorted(all_keys):
                hash1 = result1.outputs.get(key)
                hash2 = result2.outputs.get(key)

                if hash1 != hash2:
                    mismatches.append((key, hash1, hash2))

            if mismatches:
                print("FAIL: Determinism check failed")
                print()
                print("Mismatched outputs:")
                for key, h1, h2 in mismatches:
                    print(f"  {key}:")
                    print(f"    Build 1: {h1}")
                    print(f"    Build 2: {h2}")
                return 2

            print("PASS: Determinism check passed")
            print(f"  {len(result1.outputs)} outputs verified")
            return 0


def cmd_preview_brush(args):
    """Generate preview for a brush pack."""
    from .brush import load_brushpack
    from PIL import Image
    import numpy as np

    brush_path = Path(args.brush)
    try:
        pack = load_brushpack(brush_path)
    except Exception as e:
        print(f"Error: Failed to load brush: {e}")
        return 1

    print(f"Brush: {pack.config.display_name}")
    print(f"  ID: {pack.config.brush_id}")
    print(f"  Type: {pack.config.brush_type}")
    print(f"  Size: {pack.config.stamp.size_m[0]}m x {pack.config.stamp.size_m[1]}m")
    print(f"  Height range: {pack.config.stamp.height_range_m[0]}m to {pack.config.stamp.height_range_m[1]}m")
    print()

    if pack.stamp_data is None:
        print("Warning: No stamp data found")
        return 1

    # Generate preview
    output_path = Path(args.output) if args.output else brush_path.parent / "preview.png"

    # Get stamp at preview size
    stamp = pack.get_stamp_at_scale((256, 256))

    # Normalize and convert to image
    stamp = (stamp - stamp.min()) / (stamp.max() - stamp.min() + 1e-8)
    stamp = (stamp * 255).astype(np.uint8)

    img = Image.fromarray(stamp, mode="L")
    img.save(output_path)

    print(f"Preview saved: {output_path}")
    return 0


def cmd_list_brushes(args):
    """List available brush packs."""
    # Find brushpacks directory
    cwd = Path.cwd()

    search_paths = [
        cwd / "fab" / "terraform" / "brushpacks",
        cwd / "brushpacks",
    ]

    brushpacks_found = False

    for search_path in search_paths:
        if not search_path.exists():
            continue

        print(f"Brushpacks in {search_path}:\n")

        for brush_dir in sorted(search_path.iterdir()):
            if not brush_dir.is_dir():
                continue

            brush_yaml = brush_dir / "brush.yaml"
            if not brush_yaml.exists():
                continue

            brushpacks_found = True

            try:
                from .config import BrushConfig
                config = BrushConfig.load(brush_dir)

                print(f"  {config.brush_id} (v{config.version})")
                print(f"    Type: {config.brush_type}")
                print(f"    Name: {config.display_name}")
                print(f"    Size: {config.stamp.size_m[0]}m x {config.stamp.size_m[1]}m")
                print(f"    Tags: {', '.join(config.tags)}")
                print()

            except Exception as e:
                print(f"  {brush_dir.name} - Error: {e}")
                print()

    if not brushpacks_found:
        print("No brush packs found")
        print()
        print("Search paths:")
        for p in search_paths:
            print(f"  {p}")

    return 0


def cmd_inspect(args):
    """Inspect terraform world configuration."""
    from .config import TerraformWorldConfig

    world_path = Path(args.world)
    try:
        config = TerraformWorldConfig.load(world_path)
    except Exception as e:
        print(f"Error: Failed to load world config: {e}")
        return 1

    if args.json:
        print(json.dumps(config.raw_config, indent=2))
        return 0

    print(f"\nWorld: {config.world_id}")
    print(f"Version: {config.version}")
    print(f"Display Name: {config.display_name}")

    print("\nOrigin:")
    print(f"  Mode: {config.origin.mode}")
    if config.origin.mode == "georeferenced":
        print(f"  Lat/Lon: {config.origin.lat}, {config.origin.lon}")
        print(f"  EPSG: {config.origin.epsg}")

    print("\nTerrain:")
    print(f"  Extent: {config.terrain.extent_m[0]}m x {config.terrain.extent_m[1]}m")
    print(f"  Resolution: {config.terrain.resolution[0]} x {config.terrain.resolution[1]} px")
    print(f"  Meters/Pixel: {config.terrain.meters_per_pixel}")
    print(f"  Tile Size: {config.terrain.tile_size_px}px")
    print(f"  Tiles: {config.terrain.tile_count[0]} x {config.terrain.tile_count[1]}")
    print(f"  Height Range: {config.terrain.height.min_m}m to {config.terrain.height.max_m}m")

    if config.terrain.layers:
        print(f"\nLayers ({len(config.terrain.layers)}):")
        for layer in config.terrain.layers:
            print(f"  - {layer['id']}: {layer.get('display_name', layer['id'])}")

    print("\nCity Pipeline:")
    print(f"  Enabled: {config.city.enabled}")
    if config.city.enabled:
        print(f"  Source: {config.city.source}")

    print("\nScatter:")
    print(f"  Enabled: {config.scatter.enabled}")
    print(f"  Method: {config.scatter.method}")

    print("\nBuild:")
    print(f"  Seed: {config.build.seed}")
    print(f"  Python Hash Seed: {config.build.pythonhashseed}")

    if config.gates:
        print(f"\nGates ({len(config.gates)}):")
        for gate in config.gates:
            print(f"  - {gate}")

    print()
    return 0


def cmd_gate(args):
    """Run quality gates against a build."""
    from .gate_runner import TerraformGateRunner

    build_dir = Path(args.build)
    if not build_dir.exists():
        print(f"Error: Build directory not found: {build_dir}")
        return 1

    manifest_path = build_dir / "manifest.json"
    if not manifest_path.exists():
        print(f"Error: manifest.json not found in {build_dir}")
        return 1

    # Get world dir if provided
    world_dir = Path(args.world) if args.world else None

    # Get gate configs
    gate_configs = args.gate if args.gate else [
        "terraform_playability_v001",
        "terraform_performance_v001",
    ]

    print(f"Running gates against: {build_dir}")
    print(f"Gates: {', '.join(gate_configs)}")
    print()

    runner = TerraformGateRunner(build_dir, world_dir)
    result = runner.run_gates(gate_configs)

    # Print results
    for gate in result.gates:
        status = "PASS" if gate.passed else "FAIL"
        print(f"  {gate.gate_id}: {status} (score: {gate.score:.2f})")

        if gate.errors:
            for error in gate.errors:
                print(f"    ERROR: {error}")

        if gate.warnings and args.verbose:
            for warning in gate.warnings:
                print(f"    WARN: {warning}")

    print()

    if result.passed:
        print("All gates PASSED")
        return 0
    else:
        print("Some gates FAILED")
        if result.errors:
            for error in result.errors:
                print(f"  {error}")
        return 1


def cmd_init(args):
    """Initialize a new terraform world."""
    import yaml

    world_dir = Path(args.path)
    world_id = args.name or world_dir.name

    if world_dir.exists() and not args.force:
        print(f"Error: Directory already exists: {world_dir}")
        print("Use --force to overwrite")
        return 1

    world_dir.mkdir(parents=True, exist_ok=True)

    # Create world.yaml
    world_config = {
        "schema_version": "1.0",
        "world_id": world_id,
        "display_name": world_id.replace("_", " ").title(),
        "description": "A terraform world",
        "version": "0.1.0",
        "origin": {
            "mode": "local",
        },
        "terrain": {
            "extent_m": [1024.0, 1024.0],
            "tile_size_px": 1024,
            "meters_per_pixel": 1.0,
            "height": {
                "min_m": -50.0,
                "max_m": 500.0,
                "base_m": 0.0,
                "format": "r16",
            },
            "layers": [
                {"id": "grass", "display_name": "Grass"},
                {"id": "rock", "display_name": "Rock"},
                {"id": "sand", "display_name": "Sand"},
                {"id": "road", "display_name": "Road"},
            ],
            "base_source": {
                "type": "noise",
                "noise_octaves": 4,
                "noise_scale": 0.01,
                "noise_amplitude_m": 30.0,
            },
        },
        "city": {
            "enabled": False,
        },
        "scatter": {
            "enabled": True,
            "seed": 42,
            "method": "poisson",
        },
        "build": {
            "seed": 42,
            "pythonhashseed": 0,
        },
        "gates": [
            "terraform_determinism_v001.yaml",
        ],
        "budgets": {
            "terrain": {
                "max_tile_count": 16,
            },
            "godot": {
                "max_draw_calls_est": 2000,
            },
        },
    }

    world_yaml_path = world_dir / "world.yaml"
    with open(world_yaml_path, "w") as f:
        yaml.dump(world_config, f, default_flow_style=False, sort_keys=False)

    # Create empty ops files
    (world_dir / "terrain_ops.jsonl").touch()
    (world_dir / "city_ops.jsonl").touch()

    # Create sources directory
    (world_dir / "sources").mkdir(exist_ok=True)

    print(f"Initialized terraform world: {world_id}")
    print(f"  Config: {world_yaml_path}")
    print(f"  Terrain Ops: {world_dir / 'terrain_ops.jsonl'}")
    print()
    print("Next steps:")
    print(f"  1. Edit {world_yaml_path} to configure terrain")
    print(f"  2. Add operations to terrain_ops.jsonl")
    print(f"  3. Run: fab-terraform build --world {world_dir} --output build/")

    return 0


def main():
    """Main CLI entry point."""
    parser = argparse.ArgumentParser(
        description="Fab Terraform - Cross-tool terrain and city pipeline",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )

    subparsers = parser.add_subparsers(dest="command", help="Command to execute")

    # Build command
    build_parser = subparsers.add_parser(
        "build",
        help="Build terraform world",
    )
    build_parser.add_argument(
        "--world",
        required=True,
        help="Path to world directory or world.yaml",
    )
    build_parser.add_argument(
        "--output",
        required=True,
        help="Output directory for build",
    )
    build_parser.add_argument(
        "--seed",
        type=int,
        help="Random seed override",
    )
    build_parser.add_argument(
        "-v", "--verbose",
        action="store_true",
        help="Verbose output",
    )

    # Validate command
    validate_parser = subparsers.add_parser(
        "validate",
        help="Validate world for determinism",
    )
    validate_parser.add_argument(
        "--world",
        required=True,
        help="Path to world directory",
    )

    # Preview brush command
    preview_parser = subparsers.add_parser(
        "preview-brush",
        help="Generate preview for a brush pack",
    )
    preview_parser.add_argument(
        "brush",
        help="Path to brush directory or brush.yaml",
    )
    preview_parser.add_argument(
        "--output",
        help="Output path for preview image",
    )

    # List brushes command
    subparsers.add_parser(
        "list-brushes",
        help="List available brush packs",
    )

    # Inspect command
    inspect_parser = subparsers.add_parser(
        "inspect",
        help="Inspect world configuration",
    )
    inspect_parser.add_argument(
        "world",
        help="Path to world directory or world.yaml",
    )
    inspect_parser.add_argument(
        "--json",
        action="store_true",
        help="Output as JSON",
    )

    # Init command
    init_parser = subparsers.add_parser(
        "init",
        help="Initialize a new terraform world",
    )
    init_parser.add_argument(
        "path",
        help="Path for new world directory",
    )
    init_parser.add_argument(
        "--name",
        help="World ID (defaults to directory name)",
    )
    init_parser.add_argument(
        "--force",
        action="store_true",
        help="Overwrite existing directory",
    )

    # Gate command
    gate_parser = subparsers.add_parser(
        "gate",
        help="Run quality gates against a build",
    )
    gate_parser.add_argument(
        "--build",
        required=True,
        help="Path to build directory",
    )
    gate_parser.add_argument(
        "--world",
        help="Path to world directory (for determinism gate)",
    )
    gate_parser.add_argument(
        "--gate",
        action="append",
        help="Gate config to run (can be repeated)",
    )
    gate_parser.add_argument(
        "-v", "--verbose",
        action="store_true",
        help="Verbose output",
    )

    # Parse args
    args = parser.parse_args()

    if not args.command:
        parser.print_help()
        return 1

    # Dispatch to command handler
    handlers = {
        "build": cmd_build,
        "validate": cmd_validate,
        "preview-brush": cmd_preview_brush,
        "list-brushes": cmd_list_brushes,
        "inspect": cmd_inspect,
        "init": cmd_init,
        "gate": cmd_gate,
    }

    handler = handlers.get(args.command)
    if handler:
        return handler(args)

    print(f"Unknown command: {args.command}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
