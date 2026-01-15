"""
Terraform gate runner - executes quality gates against build outputs.

Supports:
- Determinism validation
- Visual regression testing
- Playability checks (spawn, navigation)
- Performance budgets
"""

import json
import tempfile
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import yaml


@dataclass
class GateResult:
    """Result of a gate check."""
    gate_id: str
    passed: bool
    score: float
    details: dict[str, Any] = field(default_factory=dict)
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


@dataclass
class GateRunResult:
    """Result of running all gates."""
    passed: bool
    gates: list[GateResult]
    timestamp: str
    build_id: str = ""
    errors: list[str] = field(default_factory=list)


class TerraformGateRunner:
    """Runs terraform quality gates against build outputs."""

    def __init__(self, build_dir: Path, world_dir: Path | None = None):
        """
        Initialize gate runner.

        Args:
            build_dir: Directory containing build outputs and manifest.json
            world_dir: Directory containing world.yaml and gate configs
        """
        self.build_dir = build_dir
        self.world_dir = world_dir
        self.manifest: dict[str, Any] = {}

        # Load manifest
        manifest_path = build_dir / "manifest.json"
        if manifest_path.exists():
            with open(manifest_path) as f:
                self.manifest = json.load(f)

    def run_gates(self, gate_configs: list[str | Path]) -> GateRunResult:
        """
        Run all specified gates.

        Args:
            gate_configs: List of gate config paths or IDs

        Returns:
            GateRunResult with all gate results
        """
        results: list[GateResult] = []
        all_passed = True
        errors: list[str] = []

        for gate_config in gate_configs:
            try:
                config = self._load_gate_config(gate_config)
                result = self._run_gate(config)
                results.append(result)
                if not result.passed:
                    all_passed = False
            except Exception as e:
                errors.append(f"Failed to run gate {gate_config}: {e}")
                all_passed = False

        return GateRunResult(
            passed=all_passed,
            gates=results,
            timestamp=datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            build_id=self.manifest.get("build_id", ""),
            errors=errors,
        )

    def _load_gate_config(self, gate_config: str | Path) -> dict[str, Any]:
        """Load gate configuration from file or ID."""
        if isinstance(gate_config, str) and not gate_config.endswith(".yaml"):
            # Try to find gate by ID in standard locations
            search_paths = [
                self.world_dir / "gates" / f"{gate_config}.yaml" if self.world_dir else None,
                Path("fab/terraform/gates") / f"{gate_config}.yaml",
            ]
            for path in search_paths:
                if path and path.exists():
                    gate_config = path
                    break

        path = Path(gate_config)
        if not path.exists():
            raise FileNotFoundError(f"Gate config not found: {gate_config}")

        with open(path) as f:
            return yaml.safe_load(f)

    def _run_gate(self, config: dict[str, Any]) -> GateResult:
        """Run a single gate check."""
        gate_id = config.get("gate_config_id", "unknown")
        category = config.get("category", "")

        # Dispatch to appropriate gate handler
        if "determinism" in gate_id or "determinism" in config.get("critics", {}):
            return self._run_determinism_gate(config)
        elif "visual_regression" in gate_id:
            return self._run_visual_regression_gate(config)
        elif "playability" in gate_id:
            return self._run_playability_gate(config)
        elif "performance" in gate_id:
            return self._run_performance_gate(config)
        else:
            return GateResult(
                gate_id=gate_id,
                passed=True,
                score=1.0,
                warnings=[f"Unknown gate type, skipping: {gate_id}"],
            )

    def _run_determinism_gate(self, config: dict[str, Any]) -> GateResult:
        """Run determinism validation gate."""
        gate_id = config.get("gate_config_id", "determinism")
        critics = config.get("critics", {}).get("determinism", {})

        if not critics.get("enabled", True):
            return GateResult(gate_id=gate_id, passed=True, score=1.0)

        # Get world config to rebuild
        if not self.world_dir:
            return GateResult(
                gate_id=gate_id,
                passed=False,
                score=0.0,
                errors=["Cannot run determinism check without world_dir"],
            )

        # Build twice and compare hashes
        from .compiler import TerraformCompiler
        from .config import TerraformWorldConfig

        try:
            world_config = TerraformWorldConfig.load(self.world_dir)
        except Exception as e:
            return GateResult(
                gate_id=gate_id,
                passed=False,
                score=0.0,
                errors=[f"Failed to load world config: {e}"],
            )

        build_count = critics.get("build_count", 2)
        all_outputs: list[dict[str, str]] = []

        with tempfile.TemporaryDirectory() as tmpdir:
            for i in range(build_count):
                build_path = Path(tmpdir) / f"build_{i}"
                compiler = TerraformCompiler(config=TerraformWorldConfig.load(self.world_dir))
                result = compiler.compile(build_path)

                if not result.success:
                    return GateResult(
                        gate_id=gate_id,
                        passed=False,
                        score=0.0,
                        errors=[f"Build {i} failed: {result.errors}"],
                    )

                all_outputs.append(result.outputs)

        # Compare outputs
        mismatches: list[str] = []
        reference = all_outputs[0]

        for i in range(1, len(all_outputs)):
            for key, hash_val in reference.items():
                if key not in all_outputs[i]:
                    mismatches.append(f"Missing in build {i}: {key}")
                elif all_outputs[i][key] != hash_val:
                    mismatches.append(f"Hash mismatch for {key}")

        passed = len(mismatches) == 0
        score = 1.0 if passed else 0.0

        return GateResult(
            gate_id=gate_id,
            passed=passed,
            score=score,
            details={
                "build_count": build_count,
                "output_count": len(reference),
                "mismatches": mismatches,
            },
            errors=mismatches if not passed else [],
        )

    def _run_visual_regression_gate(self, config: dict[str, Any]) -> GateResult:
        """Run visual regression gate."""
        gate_id = config.get("gate_config_id", "visual_regression")
        critics = config.get("critics", {}).get("visual_regression", {})

        if not critics.get("enabled", True):
            return GateResult(gate_id=gate_id, passed=True, score=1.0)

        # Check for baseline images
        baseline_dir = self.build_dir.parent / critics.get("baseline_dir", "baselines")

        if not baseline_dir.exists():
            return GateResult(
                gate_id=gate_id,
                passed=False,
                score=0.0,
                details={"baseline_dir": str(baseline_dir)},
                errors=["BASELINE_MISSING: No baseline directory found"],
            )

        # Compare preview image with baseline
        preview_path = self.build_dir / "preview" / "orthographic.png"
        baseline_path = baseline_dir / "orthographic.png"

        if not preview_path.exists():
            return GateResult(
                gate_id=gate_id,
                passed=False,
                score=0.0,
                errors=["Preview image not found"],
            )

        if not baseline_path.exists():
            return GateResult(
                gate_id=gate_id,
                passed=False,
                score=0.0,
                errors=["BASELINE_MISSING: No baseline image for orthographic.png"],
                warnings=["Create baseline by copying preview to baselines/"],
            )

        # Calculate SSIM
        try:
            ssim_score = self._calculate_ssim(preview_path, baseline_path)
        except Exception as e:
            return GateResult(
                gate_id=gate_id,
                passed=False,
                score=0.0,
                errors=[f"Failed to calculate SSIM: {e}"],
            )

        threshold = critics.get("threshold", 0.98)
        passed = ssim_score >= threshold

        return GateResult(
            gate_id=gate_id,
            passed=passed,
            score=ssim_score,
            details={
                "ssim": ssim_score,
                "threshold": threshold,
                "preview_path": str(preview_path),
                "baseline_path": str(baseline_path),
            },
            errors=[] if passed else [f"SSIM {ssim_score:.4f} below threshold {threshold}"],
        )

    def _calculate_ssim(self, img1_path: Path, img2_path: Path) -> float:
        """Calculate Structural Similarity Index between two images."""
        try:
            from PIL import Image
            import numpy as np

            # Load images
            img1 = np.array(Image.open(img1_path).convert("L"))
            img2 = np.array(Image.open(img2_path).convert("L"))

            # Resize if different sizes
            if img1.shape != img2.shape:
                from PIL import Image as PILImage
                img2_pil = PILImage.open(img2_path).convert("L")
                img2_pil = img2_pil.resize((img1.shape[1], img1.shape[0]))
                img2 = np.array(img2_pil)

            # Calculate SSIM
            # Simplified SSIM implementation
            c1 = (0.01 * 255) ** 2
            c2 = (0.03 * 255) ** 2

            img1 = img1.astype(np.float64)
            img2 = img2.astype(np.float64)

            mu1 = img1.mean()
            mu2 = img2.mean()
            sigma1_sq = img1.var()
            sigma2_sq = img2.var()
            sigma12 = ((img1 - mu1) * (img2 - mu2)).mean()

            ssim = ((2 * mu1 * mu2 + c1) * (2 * sigma12 + c2)) / \
                   ((mu1 ** 2 + mu2 ** 2 + c1) * (sigma1_sq + sigma2_sq + c2))

            return float(ssim)

        except ImportError:
            # Fallback to simple hash comparison
            import hashlib

            with open(img1_path, "rb") as f:
                hash1 = hashlib.sha256(f.read()).hexdigest()
            with open(img2_path, "rb") as f:
                hash2 = hashlib.sha256(f.read()).hexdigest()

            return 1.0 if hash1 == hash2 else 0.0

    def _run_playability_gate(self, config: dict[str, Any]) -> GateResult:
        """Run playability validation gate."""
        gate_id = config.get("gate_config_id", "playability")
        critics = config.get("critics", {})
        errors: list[str] = []
        warnings: list[str] = []
        scores: dict[str, float] = {}

        # Spawn validation
        spawn_config = critics.get("spawn_validation", {})
        if spawn_config.get("enabled", True):
            spawn_result = self._check_spawns(spawn_config)
            scores["spawn_validation"] = spawn_result["score"]
            errors.extend(spawn_result.get("errors", []))

        # Terrain bounds check
        bounds_config = critics.get("terrain_bounds", {})
        if bounds_config.get("enabled", True):
            bounds_result = self._check_terrain_bounds(bounds_config)
            scores["terrain_bounds"] = bounds_result["score"]
            warnings.extend(bounds_result.get("warnings", []))

        # Calculate overall score
        weights = config.get("decision", {}).get("weights", {})
        total_weight = sum(weights.get(k, 1.0) for k in scores)
        if total_weight > 0:
            overall_score = sum(scores[k] * weights.get(k, 1.0) for k in scores) / total_weight
        else:
            overall_score = sum(scores.values()) / len(scores) if scores else 1.0

        # Check against threshold
        pass_threshold = config.get("decision", {}).get("overall_pass_min", 0.75)
        passed = overall_score >= pass_threshold and len(errors) == 0

        return GateResult(
            gate_id=gate_id,
            passed=passed,
            score=overall_score,
            details={
                "subscores": scores,
                "threshold": pass_threshold,
            },
            errors=errors,
            warnings=warnings,
        )

    def _check_spawns(self, config: dict[str, Any]) -> dict[str, Any]:
        """Check spawn point validity."""
        # Look for spawns in city/spawns.json
        spawns_path = self.build_dir / "city" / "spawns.json"

        if not spawns_path.exists():
            # Check manifest for spawn markers
            return {
                "score": 0.0,
                "errors": ["NO_SPAWN_POINT: No spawn data found"],
            }

        with open(spawns_path) as f:
            spawns_data = json.load(f)

        player_spawns = spawns_data.get("player_spawns", [])
        required = config.get("require_at_least", 1)

        if len(player_spawns) < required:
            return {
                "score": 0.0,
                "errors": [f"NO_SPAWN_POINT: Found {len(player_spawns)}, need {required}"],
            }

        # Check spawn positions are within bounds
        terrain = self.manifest.get("terrain", {})
        extent = terrain.get("extent_m", [1024, 1024])
        height_range = terrain.get("height_range_m", [-50, 500])

        for spawn in player_spawns:
            pos = spawn.get("position", [0, 0, 0])
            if not (0 <= pos[0] <= extent[0] and 0 <= pos[2] <= extent[1]):
                return {
                    "score": 0.5,
                    "errors": [f"SPAWN_OUT_OF_BOUNDS: Spawn {spawn['spawn_id']} at {pos}"],
                }

        return {"score": 1.0, "errors": []}

    def _check_terrain_bounds(self, config: dict[str, Any]) -> dict[str, Any]:
        """Check terrain is within expected bounds."""
        terrain = self.manifest.get("terrain", {})
        warnings: list[str] = []

        # Check resolution
        resolution = terrain.get("resolution", [0, 0])
        max_res = 8192
        if resolution[0] > max_res or resolution[1] > max_res:
            warnings.append(f"Terrain resolution {resolution} exceeds {max_res}")

        return {
            "score": 1.0 if not warnings else 0.8,
            "warnings": warnings,
        }

    def _run_performance_gate(self, config: dict[str, Any]) -> GateResult:
        """Run performance budget gate."""
        gate_id = config.get("gate_config_id", "performance")
        critics = config.get("critics", {})
        errors: list[str] = []
        warnings: list[str] = []
        details: dict[str, Any] = {}

        # Memory checks
        memory_config = critics.get("memory", {})
        if memory_config.get("enabled", True):
            memory_result = self._check_memory_budget(memory_config)
            details["memory"] = memory_result
            errors.extend(memory_result.get("errors", []))

        # File size checks
        file_config = critics.get("file_size", {})
        if file_config.get("enabled", True):
            file_result = self._check_file_sizes(file_config)
            details["file_sizes"] = file_result
            warnings.extend(file_result.get("warnings", []))

        # City geometry checks
        city_stats = self.manifest.get("city", {})
        if city_stats:
            details["city_geometry"] = {
                "buildings_triangles": city_stats.get("buildings_triangles", 0),
                "roads_triangles": city_stats.get("roads_triangles", 0),
                "total_triangles": city_stats.get("buildings_triangles", 0) + city_stats.get("roads_triangles", 0),
            }

        passed = len(errors) == 0
        score = 1.0 if passed else 0.5

        return GateResult(
            gate_id=gate_id,
            passed=passed,
            score=score,
            details=details,
            errors=errors,
            warnings=warnings,
        )

    def _check_memory_budget(self, config: dict[str, Any]) -> dict[str, Any]:
        """Check memory usage against budget."""
        errors: list[str] = []

        # Calculate heightmap memory
        terrain = self.manifest.get("terrain", {})
        resolution = terrain.get("resolution", [0, 0])
        heightmap_bytes = resolution[0] * resolution[1] * 2  # 16-bit
        heightmap_mb = heightmap_bytes / (1024 * 1024)

        max_heightmap_mb = config.get("max_heightmap_mb", 256)
        if heightmap_mb > max_heightmap_mb:
            errors.append(f"MEMORY_EXCEEDED: Heightmap {heightmap_mb:.1f}MB exceeds {max_heightmap_mb}MB")

        return {
            "heightmap_mb": heightmap_mb,
            "max_heightmap_mb": max_heightmap_mb,
            "errors": errors,
        }

    def _check_file_sizes(self, config: dict[str, Any]) -> dict[str, Any]:
        """Check output file sizes."""
        warnings: list[str] = []
        sizes: dict[str, float] = {}

        max_tile_mb = config.get("max_tile_size_mb", 16)

        # Check heightmap tiles
        height_dir = self.build_dir / "height"
        if height_dir.exists():
            for tile in height_dir.glob("*.r16"):
                size_mb = tile.stat().st_size / (1024 * 1024)
                sizes[tile.name] = size_mb
                if size_mb > max_tile_mb:
                    warnings.append(f"Tile {tile.name} is {size_mb:.1f}MB (max {max_tile_mb}MB)")

        # Check city GLBs
        city_dir = self.build_dir / "city"
        max_glb_mb = config.get("max_world_glb_mb", 100)
        if city_dir.exists():
            for glb in city_dir.glob("*.glb"):
                size_mb = glb.stat().st_size / (1024 * 1024)
                sizes[glb.name] = size_mb
                if size_mb > max_glb_mb:
                    warnings.append(f"GLB {glb.name} is {size_mb:.1f}MB (max {max_glb_mb}MB)")

        return {
            "file_sizes_mb": sizes,
            "warnings": warnings,
        }


def run_terraform_gates(
    build_dir: Path,
    world_dir: Path | None = None,
    gate_configs: list[str] | None = None,
) -> GateRunResult:
    """
    Convenience function to run terraform gates.

    Args:
        build_dir: Directory containing build outputs
        world_dir: Directory containing world.yaml
        gate_configs: List of gate config IDs or paths

    Returns:
        GateRunResult with all gate results
    """
    runner = TerraformGateRunner(build_dir, world_dir)

    if gate_configs is None:
        # Default gates
        gate_configs = [
            "terraform_determinism_v001",
            "terraform_playability_v001",
            "terraform_performance_v001",
        ]

    return runner.run_gates(gate_configs)
