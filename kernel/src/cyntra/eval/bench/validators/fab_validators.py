"""
Fab (3D Asset) Validators.

Validators for 3D asset generation, quality, and compliance scenarios.
"""

from __future__ import annotations

import json
import re
import struct
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import structlog

from cyntra.eval.bench.schema import ValidatorConfig, ValidatorResult
from cyntra.eval.bench.validators.base import Validator, ValidatorContext

logger = structlog.get_logger()


class GLBExistsValidator(Validator):
    """Validates that a GLB file exists and is valid."""

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        path = ctx.workdir / (self.config.path or "output.glb")

        if not path.exists():
            return self._failure(
                message=f"GLB file not found: {path}",
                details={"path": str(path)},
            )

        # Check file size
        size = path.stat().st_size
        if size < 12:  # Minimum GLB header size
            return self._failure(
                message="GLB file too small to be valid",
                details={"size_bytes": size},
            )

        # Validate GLB magic number
        with open(path, "rb") as f:
            magic = f.read(4)
            if magic != b"glTF":
                return self._failure(
                    message="Invalid GLB magic number",
                    details={"magic": magic.hex()},
                )

            # Read version
            version = struct.unpack("<I", f.read(4))[0]
            if version != 2:
                return self._failure(
                    score=0.5,
                    message=f"Unexpected GLB version: {version}",
                    details={"version": version},
                )

        return self._success(
            message=f"Valid GLB file: {path.name}",
            details={"size_bytes": size, "version": 2},
        )


class GLBBudgetValidator(Validator):
    """Validates GLB file meets size/complexity budgets."""

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        path = ctx.workdir / (self.config.path or "output.glb")

        if not path.exists():
            return self._failure(message=f"GLB file not found: {path}")

        # Get budget limits from config
        max_size_mb = self.config.schema.get("max_size_mb", 10.0) if self.config.schema else 10.0
        max_triangles = self.config.schema.get("max_triangles", 100000) if self.config.schema else 100000

        size_mb = path.stat().st_size / (1024 * 1024)
        details: dict[str, Any] = {"size_mb": round(size_mb, 2)}

        score = 1.0

        # Check file size
        if size_mb > max_size_mb:
            score *= max(0.5, max_size_mb / size_mb)
            details["size_over_budget"] = True

        # Try to extract triangle count from GLB
        try:
            triangle_count = self._estimate_triangles(path)
            details["triangles"] = triangle_count

            if triangle_count > max_triangles:
                score *= max(0.5, max_triangles / triangle_count)
                details["triangles_over_budget"] = True
        except Exception as e:
            details["triangle_count_error"] = str(e)

        passed = score >= 0.8
        return ValidatorResult(
            validator_name=self.name,
            passed=passed,
            score=score,
            message="Asset within budget" if passed else "Asset exceeds budget",
            details=details,
        )

    def _estimate_triangles(self, path: Path) -> int:
        """Estimate triangle count from GLB file."""
        # This is a simplified estimate based on file structure
        # A real implementation would parse the full glTF JSON
        with open(path, "rb") as f:
            f.seek(12)  # Skip header
            # Read JSON chunk length
            json_length = struct.unpack("<I", f.read(4))[0]
            chunk_type = f.read(4)

            if chunk_type == b"JSON":
                json_data = json.loads(f.read(json_length).decode("utf-8"))
                # Count indices in accessors
                total = 0
                for accessor in json_data.get("accessors", []):
                    if accessor.get("type") == "SCALAR":
                        total += accessor.get("count", 0)
                return total // 3  # Convert indices to triangles

        return 0


class MaterialCountValidator(Validator):
    """Validates number of materials in the asset."""

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        path = ctx.workdir / (self.config.path or "output.glb")

        if not path.exists():
            return self._failure(message=f"GLB file not found: {path}")

        try:
            with open(path, "rb") as f:
                f.seek(12)
                json_length = struct.unpack("<I", f.read(4))[0]
                chunk_type = f.read(4)

                if chunk_type != b"JSON":
                    return self._failure(message="Invalid GLB structure")

                json_data = json.loads(f.read(json_length).decode("utf-8"))
                materials = json_data.get("materials", [])
                material_count = len(materials)

                # Get limits from config
                min_materials = self.config.schema.get("min_materials", 1) if self.config.schema else 1
                max_materials = self.config.schema.get("max_materials", 10) if self.config.schema else 10

                details = {
                    "material_count": material_count,
                    "material_names": [m.get("name", "unnamed") for m in materials],
                }

                if material_count < min_materials:
                    return self._failure(
                        score=0.5,
                        message=f"Too few materials: {material_count} < {min_materials}",
                        details=details,
                    )

                if material_count > max_materials:
                    return self._failure(
                        score=0.7,
                        message=f"Too many materials: {material_count} > {max_materials}",
                        details=details,
                    )

                return self._success(
                    message=f"Material count OK: {material_count}",
                    details=details,
                )

        except Exception as e:
            return self._failure(
                message=f"Failed to parse GLB: {e}",
                error=str(e),
            )


class GodotMarkerValidator(Validator):
    """Validates that Godot markers follow the contract."""

    # Marker patterns from fab-godot-marker-contract.md
    VALID_PREFIXES = [
        "SPAWN_PLAYER",
        "SPAWN_",
        "NPC_SPAWN_",
        "COLLIDER_",
        "TRIGGER_",
        "NAV_",
        "WAYPOINT_",
        "CAMERA_",
        "LIGHT_",
        "AUDIO_",
    ]

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        path = ctx.workdir / (self.config.path or "output.glb")

        if not path.exists():
            return self._failure(message=f"GLB file not found: {path}")

        try:
            with open(path, "rb") as f:
                f.seek(12)
                json_length = struct.unpack("<I", f.read(4))[0]
                chunk_type = f.read(4)

                if chunk_type != b"JSON":
                    return self._failure(message="Invalid GLB structure")

                json_data = json.loads(f.read(json_length).decode("utf-8"))

                # Find all node names
                nodes = json_data.get("nodes", [])
                node_names = [n.get("name", "") for n in nodes]

                # Check for markers
                markers = [n for n in node_names if any(n.startswith(p) for p in self.VALID_PREFIXES)]
                invalid_markers = []

                for marker in markers:
                    if not self._is_valid_marker(marker):
                        invalid_markers.append(marker)

                details = {
                    "total_nodes": len(nodes),
                    "markers_found": markers,
                    "invalid_markers": invalid_markers,
                }

                # Check for required markers
                has_spawn = any(m.startswith("SPAWN_") for m in markers)
                has_collider = any(m.startswith("COLLIDER_") for m in markers)

                score = 1.0
                messages = []

                if not has_spawn:
                    score -= 0.3
                    messages.append("Missing spawn point")

                if not has_collider:
                    score -= 0.2
                    messages.append("Missing colliders")

                if invalid_markers:
                    score -= 0.1 * len(invalid_markers)
                    messages.append(f"Invalid markers: {invalid_markers}")

                score = max(0.0, score)
                passed = score >= 0.7

                return ValidatorResult(
                    validator_name=self.name,
                    passed=passed,
                    score=score,
                    message="; ".join(messages) if messages else "Markers valid",
                    details=details,
                )

        except Exception as e:
            return self._failure(message=f"Failed to parse GLB: {e}", error=str(e))

    def _is_valid_marker(self, name: str) -> bool:
        """Check if marker name follows conventions."""
        # Must be UPPER_SNAKE_CASE
        if not re.match(r"^[A-Z][A-Z0-9_]*$", name):
            return False
        return True


class BlenderRenderValidator(Validator):
    """Validates that Blender can render the asset without errors."""

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        blend_file = ctx.workdir / (self.config.path or "scene.blend")

        if not blend_file.exists():
            return self._failure(message=f"Blend file not found: {blend_file}")

        # Try to render a single frame
        output = ctx.workdir / "render_test.png"

        try:
            result = subprocess.run(
                [
                    "blender",
                    "-b", str(blend_file),
                    "-o", str(output.with_suffix("")),
                    "-F", "PNG",
                    "-f", "1",
                    "--factory-startup",
                ],
                capture_output=True,
                text=True,
                timeout=self.config.timeout_seconds or 60,
                cwd=ctx.workdir,
            )

            details = {
                "return_code": result.returncode,
                "output_exists": output.exists(),
            }

            if result.returncode != 0:
                details["stderr"] = result.stderr[:500] if result.stderr else ""
                return self._failure(
                    message="Blender render failed",
                    details=details,
                )

            if not output.exists():
                return self._failure(
                    score=0.5,
                    message="Render completed but output not found",
                    details=details,
                )

            # Check output size
            output_size = output.stat().st_size
            details["output_size"] = output_size

            if output_size < 1000:  # Suspiciously small
                return self._failure(
                    score=0.7,
                    message="Render output suspiciously small",
                    details=details,
                )

            return self._success(
                message="Blender render successful",
                details=details,
            )

        except subprocess.TimeoutExpired:
            return self._failure(
                message="Blender render timed out",
                details={"timeout": self.config.timeout_seconds},
            )
        except FileNotFoundError:
            return self._failure(
                message="Blender not found in PATH",
                error="blender executable not found",
            )
        except Exception as e:
            return self._failure(message=f"Render error: {e}", error=str(e))


class TextureResolutionValidator(Validator):
    """Validates texture resolutions meet requirements."""

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        textures_dir = ctx.workdir / (self.config.path or "textures")

        if not textures_dir.exists():
            # Check for textures in GLB
            return self._validate_glb_textures(ctx)

        # Check external texture files
        texture_files = list(textures_dir.glob("*.png")) + list(textures_dir.glob("*.jpg"))

        if not texture_files:
            return self._failure(message="No texture files found")

        min_res = self.config.schema.get("min_resolution", 512) if self.config.schema else 512
        max_res = self.config.schema.get("max_resolution", 4096) if self.config.schema else 4096
        require_power_of_two = self.config.schema.get("power_of_two", True) if self.config.schema else True

        details: dict[str, Any] = {"textures": []}
        issues = []

        for tex_file in texture_files:
            tex_info = self._check_texture(tex_file, min_res, max_res, require_power_of_two)
            details["textures"].append(tex_info)
            if tex_info.get("issues"):
                issues.extend(tex_info["issues"])

        score = max(0.0, 1.0 - 0.1 * len(issues))
        passed = score >= 0.8

        return ValidatorResult(
            validator_name=self.name,
            passed=passed,
            score=score,
            message=f"{len(issues)} texture issues" if issues else "Textures valid",
            details=details,
        )

    def _validate_glb_textures(self, ctx: ValidatorContext) -> ValidatorResult:
        """Validate textures embedded in GLB."""
        glb_path = ctx.workdir / "output.glb"
        if not glb_path.exists():
            return self._failure(message="No textures found")

        # For now, just check that textures exist in GLB
        try:
            with open(glb_path, "rb") as f:
                f.seek(12)
                json_length = struct.unpack("<I", f.read(4))[0]
                chunk_type = f.read(4)

                if chunk_type != b"JSON":
                    return self._failure(message="Invalid GLB structure")

                json_data = json.loads(f.read(json_length).decode("utf-8"))
                images = json_data.get("images", [])

                if not images:
                    return self._failure(
                        score=0.5,
                        message="No textures in GLB",
                    )

                return self._success(
                    message=f"Found {len(images)} textures in GLB",
                    details={"texture_count": len(images)},
                )

        except Exception as e:
            return self._failure(message=f"Failed to check GLB textures: {e}")

    def _check_texture(
        self,
        path: Path,
        min_res: int,
        max_res: int,
        require_pot: bool,
    ) -> dict[str, Any]:
        """Check a single texture file."""
        info: dict[str, Any] = {"path": str(path.name), "issues": []}

        try:
            # Try to get image dimensions without full image library
            # This is a simplified check - real implementation would use PIL
            size = path.stat().st_size
            info["size_bytes"] = size

            # Estimate resolution from file size (rough heuristic)
            # Actual implementation would read image headers
            estimated_res = int((size / 4) ** 0.5)  # Assuming RGBA
            info["estimated_resolution"] = estimated_res

            if estimated_res < min_res:
                info["issues"].append(f"Resolution too low: ~{estimated_res}")

            if estimated_res > max_res:
                info["issues"].append(f"Resolution too high: ~{estimated_res}")

        except Exception as e:
            info["error"] = str(e)
            info["issues"].append(f"Failed to check: {e}")

        return info


class UVMappingValidator(Validator):
    """Validates UV mapping quality."""

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        path = ctx.workdir / (self.config.path or "output.glb")

        if not path.exists():
            return self._failure(message=f"GLB file not found: {path}")

        try:
            with open(path, "rb") as f:
                f.seek(12)
                json_length = struct.unpack("<I", f.read(4))[0]
                chunk_type = f.read(4)

                if chunk_type != b"JSON":
                    return self._failure(message="Invalid GLB structure")

                json_data = json.loads(f.read(json_length).decode("utf-8"))

                # Check for TEXCOORD attributes in meshes
                meshes = json_data.get("meshes", [])
                uv_info = []

                for mesh in meshes:
                    mesh_name = mesh.get("name", "unnamed")
                    for primitive in mesh.get("primitives", []):
                        attributes = primitive.get("attributes", {})
                        has_uv0 = "TEXCOORD_0" in attributes
                        has_uv1 = "TEXCOORD_1" in attributes

                        uv_info.append({
                            "mesh": mesh_name,
                            "has_uv0": has_uv0,
                            "has_uv1": has_uv1,
                        })

                # Score based on UV coverage
                meshes_with_uv = sum(1 for u in uv_info if u["has_uv0"])
                total_meshes = len(uv_info)

                if total_meshes == 0:
                    return self._failure(
                        message="No meshes found",
                        details={"meshes": 0},
                    )

                coverage = meshes_with_uv / total_meshes
                score = coverage

                details = {
                    "meshes_total": total_meshes,
                    "meshes_with_uv": meshes_with_uv,
                    "uv_coverage": round(coverage, 2),
                    "mesh_details": uv_info,
                }

                passed = coverage >= 0.9
                return ValidatorResult(
                    validator_name=self.name,
                    passed=passed,
                    score=score,
                    message=f"UV coverage: {coverage:.0%}",
                    details=details,
                )

        except Exception as e:
            return self._failure(message=f"Failed to check UVs: {e}", error=str(e))


@dataclass
class AssetComparisonResult:
    """Result of comparing two assets."""

    similarity_score: float
    vertex_count_diff: int
    material_count_diff: int
    structure_match: bool
    details: dict[str, Any]


def compare_assets(
    asset_a: Path,
    asset_b: Path,
) -> AssetComparisonResult:
    """
    Compare two GLB assets for similarity.

    Args:
        asset_a: First asset path.
        asset_b: Second asset path.

    Returns:
        Comparison result with similarity metrics.
    """
    details: dict[str, Any] = {}

    try:
        info_a = _extract_asset_info(asset_a)
        info_b = _extract_asset_info(asset_b)

        details["asset_a"] = info_a
        details["asset_b"] = info_b

        # Compare vertex counts
        vertex_diff = abs(info_a["vertex_count"] - info_b["vertex_count"])

        # Compare material counts
        material_diff = abs(info_a["material_count"] - info_b["material_count"])

        # Compare node structure
        nodes_a = set(info_a["node_names"])
        nodes_b = set(info_b["node_names"])
        structure_match = nodes_a == nodes_b

        # Compute similarity score
        score = 1.0

        # Penalize vertex count difference
        if info_a["vertex_count"] > 0:
            vertex_ratio = vertex_diff / max(info_a["vertex_count"], info_b["vertex_count"])
            score -= min(0.3, vertex_ratio)

        # Penalize material count difference
        if material_diff > 0:
            score -= 0.1 * material_diff

        # Penalize structure mismatch
        if not structure_match:
            score -= 0.2

        score = max(0.0, score)

        return AssetComparisonResult(
            similarity_score=score,
            vertex_count_diff=vertex_diff,
            material_count_diff=material_diff,
            structure_match=structure_match,
            details=details,
        )

    except Exception as e:
        return AssetComparisonResult(
            similarity_score=0.0,
            vertex_count_diff=0,
            material_count_diff=0,
            structure_match=False,
            details={"error": str(e)},
        )


def _extract_asset_info(path: Path) -> dict[str, Any]:
    """Extract basic info from a GLB file."""
    with open(path, "rb") as f:
        f.seek(12)
        json_length = struct.unpack("<I", f.read(4))[0]
        chunk_type = f.read(4)

        if chunk_type != b"JSON":
            raise ValueError("Invalid GLB structure")

        json_data = json.loads(f.read(json_length).decode("utf-8"))

        # Count vertices
        vertex_count = 0
        for accessor in json_data.get("accessors", []):
            if accessor.get("type") == "VEC3":
                vertex_count += accessor.get("count", 0)

        return {
            "vertex_count": vertex_count,
            "material_count": len(json_data.get("materials", [])),
            "mesh_count": len(json_data.get("meshes", [])),
            "node_names": [n.get("name", "") for n in json_data.get("nodes", [])],
        }


class FabGateValidator(Validator):
    """
    Validator that runs actual fab gate configs from fab/gates/*.yaml.

    This provides full integration with the fab quality gate system including:
    - Multi-signal critics (geometry, material, category, realism)
    - Blender rendering for visual evaluation
    - Aggregated scoring with subscore floors
    """

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        # Get gate config ID from validator config
        gate_config_id = self.config.schema.get("gate_config_id") if self.config.schema else None
        if not gate_config_id:
            gate_config_id = "godot_integration_v001"  # Default gate

        asset_path = ctx.workdir / (self.config.path or "output.glb")

        if not asset_path.exists():
            return self._failure(
                message=f"Asset not found: {asset_path}",
                details={"path": str(asset_path)},
            )

        try:
            from cyntra.fab.config import find_gate_config, load_gate_config
            from cyntra.fab.gate import generate_run_id, generate_asset_id, run_gate

            # Find and load gate config
            config_path = find_gate_config(gate_config_id)
            gate_config = load_gate_config(config_path)

            # Run the gate
            run_id = generate_run_id()
            asset_id = generate_asset_id(asset_path)
            output_dir = ctx.workdir / "gate_output"
            output_dir.mkdir(exist_ok=True)

            result = run_gate(
                asset_path=asset_path,
                gate_config=gate_config,
                output_dir=output_dir,
                run_id=run_id,
                asset_id=asset_id,
            )

            # Convert gate result to validator result
            details = {
                "gate_config_id": gate_config_id,
                "run_id": run_id,
                "scores": result.scores,
                "failures": result.failures,
                "artifacts": result.artifacts,
            }

            passed = result.verdict == "pass"
            score = sum(result.scores.values()) / len(result.scores) if result.scores else 0.0

            return ValidatorResult(
                validator_name=self.name,
                passed=passed,
                score=score,
                message=f"Gate verdict: {result.verdict}",
                details=details,
            )

        except ImportError as e:
            logger.warning("fab_gate_import_failed", error=str(e))
            return self._failure(
                score=0.5,
                message="Fab gate dependencies not available",
                error=str(e),
            )
        except Exception as e:
            logger.error("fab_gate_failed", error=str(e))
            return self._failure(
                message=f"Gate evaluation failed: {e}",
                error=str(e),
            )


class MultiSignalCriticValidator(Validator):
    """
    Validator that runs multiple critics and aggregates scores.

    Critics include:
    - geometry: Mesh quality, topology, UV coverage
    - material: PBR validity, texture resolution
    - category: Asset type classification
    - realism: Visual quality assessment (requires CLIP)
    - alignment: Reference matching
    """

    DEFAULT_CRITICS = ["geometry", "material"]

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        asset_path = ctx.workdir / (self.config.path or "output.glb")

        if not asset_path.exists():
            return self._failure(message=f"Asset not found: {asset_path}")

        # Get critics to run from config
        critics_to_run = (
            self.config.schema.get("critics", self.DEFAULT_CRITICS)
            if self.config.schema else self.DEFAULT_CRITICS
        )
        weights = (
            self.config.schema.get("weights", {})
            if self.config.schema else {}
        )

        results: dict[str, dict[str, Any]] = {}
        total_score = 0.0
        total_weight = 0.0

        for critic_name in critics_to_run:
            try:
                critic_result = self._run_critic(critic_name, asset_path, ctx)
                results[critic_name] = critic_result

                weight = weights.get(critic_name, 1.0)
                total_weight += weight
                total_score += critic_result.get("score", 0.0) * weight

            except Exception as e:
                results[critic_name] = {"error": str(e), "score": 0.0}
                logger.warning("critic_failed", critic=critic_name, error=str(e))

        # Compute aggregate score
        final_score = total_score / total_weight if total_weight > 0 else 0.0
        passed = final_score >= 0.7

        return ValidatorResult(
            validator_name=self.name,
            passed=passed,
            score=final_score,
            message=f"Multi-signal score: {final_score:.2f}",
            details={
                "critics": critics_to_run,
                "results": results,
                "weights": weights,
            },
        )

    def _run_critic(
        self,
        critic_name: str,
        asset_path: Path,
        ctx: ValidatorContext,
    ) -> dict[str, Any]:
        """Run a single critic and return its result."""

        if critic_name == "geometry":
            from cyntra.fab.critics.geometry import GeometryCritic
            critic = GeometryCritic()
            return critic.evaluate(asset_path)

        elif critic_name == "material":
            from cyntra.fab.critics.material import MaterialCritic
            critic = MaterialCritic()
            return critic.evaluate(asset_path)

        elif critic_name == "category":
            from cyntra.fab.critics.category import CategoryCritic
            critic = CategoryCritic()
            return critic.evaluate(asset_path)

        elif critic_name == "realism":
            from cyntra.fab.critics.realism import RealismCritic
            critic = RealismCritic()
            # Realism critic needs renders
            renders_dir = ctx.workdir / "renders"
            if renders_dir.exists():
                return critic.evaluate_renders(renders_dir)
            return {"score": 0.5, "message": "No renders available for realism check"}

        elif critic_name == "alignment":
            from cyntra.fab.critics.alignment import AlignmentCritic
            critic = AlignmentCritic()
            return critic.evaluate(asset_path)

        else:
            return {"score": 0.5, "message": f"Unknown critic: {critic_name}"}


class PlaytestValidator(Validator):
    """
    Validator that runs NitroGen-based playtest validation.

    Uses the gameplay_playability gate to run automated playtesting
    with vision-language policy for exploration and interaction testing.
    """

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        # Get playtest config from validator config
        gate_config_id = (
            self.config.schema.get("gate_config_id", "gameplay_playability_v001")
            if self.config.schema else "gameplay_playability_v001"
        )

        # Find Godot project in workdir
        godot_project = self._find_godot_project(ctx.workdir)
        if not godot_project:
            return self._failure(
                message="No Godot project found for playtest",
                details={"workdir": str(ctx.workdir)},
            )

        try:
            from cyntra.fab.playability_gate import PlayabilityGate
            from cyntra.fab.config import find_gate_config, load_gate_config

            # Load playability config
            config_path = find_gate_config(gate_config_id)
            config = load_gate_config(config_path)

            # Run playtest
            gate = PlayabilityGate(config)
            output_dir = ctx.workdir / "playtest_output"
            output_dir.mkdir(exist_ok=True)

            result = gate.run(
                godot_project=godot_project,
                output_dir=output_dir,
            )

            details = {
                "metrics": result.metrics,
                "coverage": result.coverage_estimate,
                "stuck_ratio": result.stuck_ratio,
                "crash_count": result.crash_count,
            }

            passed = result.passed
            score = result.score if hasattr(result, "score") else (1.0 if passed else 0.0)

            return ValidatorResult(
                validator_name=self.name,
                passed=passed,
                score=score,
                message=f"Playtest {'passed' if passed else 'failed'}: coverage={result.coverage_estimate:.1%}",
                details=details,
            )

        except ImportError as e:
            logger.warning("playtest_import_failed", error=str(e))
            return self._failure(
                score=0.5,
                message="Playtest dependencies not available (NitroGen/Godot)",
                error=str(e),
            )
        except Exception as e:
            logger.error("playtest_failed", error=str(e))
            return self._failure(
                message=f"Playtest failed: {e}",
                error=str(e),
            )

    def _find_godot_project(self, workdir: Path) -> Path | None:
        """Find Godot project.godot file in workdir."""
        # Direct project.godot
        if (workdir / "project.godot").exists():
            return workdir

        # Check subdirectories
        for subdir in workdir.iterdir():
            if subdir.is_dir() and (subdir / "project.godot").exists():
                return subdir

        return None
