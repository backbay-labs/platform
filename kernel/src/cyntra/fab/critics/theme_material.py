"""
Theme Material Consistency Critic

Validates materials against theme specifications:
- PBR value range checking (roughness/metalness against theme finish rules)
- Material library usage verification (canonical material matching)
- Roughness/metalness distribution analysis
- Category compliance checking

Usage:
    from cyntra.fab.critics.theme_material import ThemeMaterialCritic
    from cyntra.fab.theme import load_theme_by_id

    theme = load_theme_by_id("cyntra_sigil")
    critic = ThemeMaterialCritic(theme)

    result = critic.evaluate_glb(Path("asset.glb"))
    result = critic.evaluate_blend(Path("asset.blend"))
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import TYPE_CHECKING, Any

import numpy as np

if TYPE_CHECKING:
    from cyntra.fab.theme import ThemeConfig


logger = logging.getLogger(__name__)


@dataclass
class MaterialMatch:
    """A match between scene material and theme canonical material."""

    scene_material: str  # Name from scene
    matched_canonical: str | None  # Matched canonical ID or None
    match_confidence: float  # 0-1 confidence score
    category: str | None  # Category if matched
    is_allowed: bool  # Whether this material is allowed by theme


@dataclass
class PBRDistribution:
    """Distribution statistics for PBR property."""

    mean: float
    std: float
    min: float
    max: float
    median: float
    within_range: float  # Fraction within acceptable range


@dataclass
class ThemeMaterialResult:
    """Result from theme material critic evaluation."""

    score: float  # Aggregate 0-1
    passed: bool
    asset_path: str

    # Material library compliance
    material_matches: list[MaterialMatch]
    canonical_coverage: float  # Fraction of scene materials matching canonical
    unmatched_materials: list[str]
    disallowed_materials: list[str]

    # PBR distribution analysis
    roughness_dist: PBRDistribution | None
    metalness_dist: PBRDistribution | None
    roughness_compliance: float  # 0-1 compliance with theme ranges
    metalness_compliance: float  # 0-1 compliance with theme ranges

    # Category compliance
    category_distribution: dict[str, int]
    category_compliance: float  # How well categories match theme emphasis

    # Violations
    violations: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "score": self.score,
            "passed": self.passed,
            "asset_path": self.asset_path,
            "material_matches": [
                {
                    "scene_material": m.scene_material,
                    "matched_canonical": m.matched_canonical,
                    "match_confidence": m.match_confidence,
                    "category": m.category,
                    "is_allowed": m.is_allowed,
                }
                for m in self.material_matches
            ],
            "canonical_coverage": self.canonical_coverage,
            "unmatched_materials": self.unmatched_materials,
            "disallowed_materials": self.disallowed_materials,
            "roughness_dist": (
                {
                    "mean": self.roughness_dist.mean,
                    "std": self.roughness_dist.std,
                    "min": self.roughness_dist.min,
                    "max": self.roughness_dist.max,
                    "median": self.roughness_dist.median,
                    "within_range": self.roughness_dist.within_range,
                }
                if self.roughness_dist
                else None
            ),
            "metalness_dist": (
                {
                    "mean": self.metalness_dist.mean,
                    "std": self.metalness_dist.std,
                    "min": self.metalness_dist.min,
                    "max": self.metalness_dist.max,
                    "median": self.metalness_dist.median,
                    "within_range": self.metalness_dist.within_range,
                }
                if self.metalness_dist
                else None
            ),
            "roughness_compliance": self.roughness_compliance,
            "metalness_compliance": self.metalness_compliance,
            "category_distribution": self.category_distribution,
            "category_compliance": self.category_compliance,
            "violations": self.violations,
            "warnings": self.warnings,
        }


def _normalize_material_name(name: str) -> str:
    """Normalize material name for matching."""
    # Remove common suffixes and prefixes
    name = name.lower()
    for suffix in [".001", ".002", ".003", "_mat", "_material", "_mtl"]:
        if name.endswith(suffix):
            name = name[: -len(suffix)]
    for prefix in ["mat_", "material_", "m_"]:
        if name.startswith(prefix):
            name = name[len(prefix) :]
    return name.strip()


def _compute_name_similarity(name1: str, name2: str) -> float:
    """Compute similarity between two material names."""
    n1 = _normalize_material_name(name1)
    n2 = _normalize_material_name(name2)

    # Exact match
    if n1 == n2:
        return 1.0

    # Containment check
    if n1 in n2 or n2 in n1:
        return 0.85

    # Word overlap
    words1 = set(n1.replace("_", " ").split())
    words2 = set(n2.replace("_", " ").split())

    if not words1 or not words2:
        return 0.0

    overlap = len(words1 & words2)
    union = len(words1 | words2)

    return overlap / union * 0.7  # Max 0.7 for word overlap


class ThemeMaterialCritic:
    """
    Validates materials in 3D assets against theme specifications.

    Checks:
    - Material names match theme canonical set
    - PBR values (roughness, metalness) fall within theme ranges
    - Material categories align with theme emphasis
    """

    def __init__(
        self,
        theme: ThemeConfig,
        match_threshold: float = 0.6,
        roughness_tolerance: float = 0.15,
        enforce_canonical: bool = False,
    ):
        """
        Initialize the theme material critic.

        Args:
            theme: ThemeConfig instance
            match_threshold: Minimum similarity for canonical material matching
            roughness_tolerance: Tolerance around default roughness
            enforce_canonical: If True, fail on non-canonical materials
        """
        self.theme = theme
        self.match_threshold = match_threshold
        self.roughness_tolerance = roughness_tolerance
        self.enforce_canonical = enforce_canonical

        # Precompute canonical lookup
        self._canonical_lookup: dict[str, tuple[str, str]] = {}
        for mat in theme.materials:
            normalized = _normalize_material_name(mat.id)
            self._canonical_lookup[normalized] = (mat.id, mat.category)

        # Compute roughness acceptable range from theme
        default_rough = theme.finish_rules.default_roughness
        gloss_allowance = theme.finish_rules.gloss_allowance

        # Low end: default minus gloss allowance
        self.roughness_min = max(0.0, default_rough - gloss_allowance)
        # High end: default plus tolerance
        self.roughness_max = min(1.0, default_rough + roughness_tolerance)

        # Metalness expectations based on materials
        metal_categories = {"metal", "steel", "iron", "bronze", "copper", "aluminum"}
        self.has_metal_materials = any(
            mat.category.lower() in metal_categories or "metal" in mat.id.lower()
            for mat in theme.materials
        )

    def match_to_canonical(self, material_name: str) -> MaterialMatch:
        """
        Match a scene material name to the theme's canonical material set.

        Args:
            material_name: Material name from scene

        Returns:
            MaterialMatch with best match info
        """
        normalized = _normalize_material_name(material_name)

        # Direct lookup
        if normalized in self._canonical_lookup:
            canonical_id, category = self._canonical_lookup[normalized]
            return MaterialMatch(
                scene_material=material_name,
                matched_canonical=canonical_id,
                match_confidence=1.0,
                category=category,
                is_allowed=True,
            )

        # Fuzzy matching
        best_match = None
        best_score = 0.0
        best_category = None

        for canonical_norm, (canonical_id, category) in self._canonical_lookup.items():
            score = _compute_name_similarity(normalized, canonical_norm)
            if score > best_score:
                best_score = score
                best_match = canonical_id
                best_category = category

        if best_score >= self.match_threshold:
            return MaterialMatch(
                scene_material=material_name,
                matched_canonical=best_match,
                match_confidence=best_score,
                category=best_category,
                is_allowed=True,
            )

        # No good match found
        return MaterialMatch(
            scene_material=material_name,
            matched_canonical=None,
            match_confidence=0.0,
            category=None,
            is_allowed=not self.enforce_canonical,
        )

    def analyze_pbr_distribution(
        self,
        values: list[float],
        acceptable_min: float,
        acceptable_max: float,
    ) -> PBRDistribution:
        """
        Analyze distribution of PBR values.

        Args:
            values: List of values (e.g., roughness values from materials)
            acceptable_min: Minimum acceptable value
            acceptable_max: Maximum acceptable value

        Returns:
            PBRDistribution with stats
        """
        if not values:
            return PBRDistribution(
                mean=0.5,
                std=0.0,
                min=0.5,
                max=0.5,
                median=0.5,
                within_range=1.0,
            )

        arr = np.array(values)
        within = np.sum((arr >= acceptable_min) & (arr <= acceptable_max)) / len(arr)

        return PBRDistribution(
            mean=float(arr.mean()),
            std=float(arr.std()),
            min=float(arr.min()),
            max=float(arr.max()),
            median=float(np.median(arr)),
            within_range=float(within),
        )

    def evaluate_glb(self, glb_path: Path) -> ThemeMaterialResult:
        """
        Evaluate materials in a GLB file against theme.

        Args:
            glb_path: Path to GLB file

        Returns:
            ThemeMaterialResult
        """
        try:
            import pygltflib
        except ImportError:
            logger.warning("pygltflib not available - using basic GLB parsing")
            return self._evaluate_glb_basic(glb_path)

        gltf = pygltflib.GLTF2().load(str(glb_path))
        return self._evaluate_gltf(gltf, str(glb_path))

    def _evaluate_glb_basic(self, glb_path: Path) -> ThemeMaterialResult:
        """Basic GLB evaluation when pygltflib not available."""
        # Try to extract material names from JSON header
        materials: list[dict] = []
        try:
            with open(glb_path, "rb") as f:
                # Skip GLB header
                magic = f.read(4)
                if magic != b"glTF":
                    raise ValueError("Not a valid GLB file")

                f.read(8)  # version and length

                # Read JSON chunk
                chunk_length = int.from_bytes(f.read(4), "little")
                chunk_type = f.read(4)

                if chunk_type == b"JSON":
                    json_data = f.read(chunk_length).decode("utf-8")
                    gltf_json = json.loads(json_data)
                    materials = gltf_json.get("materials", [])
        except Exception as e:
            logger.error(f"Failed to parse GLB: {e}")

        # Extract material data
        material_names = [m.get("name", f"Material_{i}") for i, m in enumerate(materials)]
        roughness_values = []
        metalness_values = []

        for mat in materials:
            pbr = mat.get("pbrMetallicRoughness", {})
            if "roughnessFactor" in pbr:
                roughness_values.append(pbr["roughnessFactor"])
            if "metallicFactor" in pbr:
                metalness_values.append(pbr["metallicFactor"])

        return self._build_result(
            str(glb_path), material_names, roughness_values, metalness_values
        )

    def _evaluate_gltf(self, gltf: Any, path: str) -> ThemeMaterialResult:
        """Evaluate GLTF object."""
        material_names = []
        roughness_values = []
        metalness_values = []

        if gltf.materials:
            for i, mat in enumerate(gltf.materials):
                name = mat.name or f"Material_{i}"
                material_names.append(name)

                # Extract PBR values
                if mat.pbrMetallicRoughness:
                    pbr = mat.pbrMetallicRoughness
                    if pbr.roughnessFactor is not None:
                        roughness_values.append(pbr.roughnessFactor)
                    if pbr.metallicFactor is not None:
                        metalness_values.append(pbr.metallicFactor)

        return self._build_result(path, material_names, roughness_values, metalness_values)

    def evaluate_blend(self, blend_path: Path) -> ThemeMaterialResult:
        """
        Evaluate materials in a Blender file.

        Requires bpy (Blender Python API).

        Args:
            blend_path: Path to .blend file

        Returns:
            ThemeMaterialResult
        """
        try:
            import bpy
        except ImportError:
            logger.error("bpy not available - cannot evaluate .blend files outside Blender")
            return ThemeMaterialResult(
                score=0.0,
                passed=False,
                asset_path=str(blend_path),
                material_matches=[],
                canonical_coverage=0.0,
                unmatched_materials=[],
                disallowed_materials=[],
                roughness_dist=None,
                metalness_dist=None,
                roughness_compliance=0.0,
                metalness_compliance=0.0,
                category_distribution={},
                category_compliance=0.0,
                violations=["BPY_NOT_AVAILABLE"],
            )

        # Clear current file and load the blend
        bpy.ops.wm.open_mainfile(filepath=str(blend_path))

        material_names = []
        roughness_values = []
        metalness_values = []

        for mat in bpy.data.materials:
            if not mat.use_nodes:
                continue

            material_names.append(mat.name)

            # Find Principled BSDF
            principled = None
            for node in mat.node_tree.nodes:
                if node.type == "BSDF_PRINCIPLED":
                    principled = node
                    break

            if principled:
                # Get roughness
                roughness_input = principled.inputs.get("Roughness")
                if roughness_input:
                    roughness_values.append(roughness_input.default_value)

                # Get metallic
                metallic_input = principled.inputs.get("Metallic")
                if metallic_input:
                    metalness_values.append(metallic_input.default_value)

        return self._build_result(
            str(blend_path), material_names, roughness_values, metalness_values
        )

    def evaluate_material_list(
        self,
        material_names: list[str],
        roughness_values: list[float] | None = None,
        metalness_values: list[float] | None = None,
        asset_id: str = "inline",
    ) -> ThemeMaterialResult:
        """
        Evaluate a list of materials directly.

        Args:
            material_names: List of material names
            roughness_values: Optional list of roughness values
            metalness_values: Optional list of metalness values
            asset_id: Identifier for the asset

        Returns:
            ThemeMaterialResult
        """
        return self._build_result(
            asset_id,
            material_names,
            roughness_values or [],
            metalness_values or [],
        )

    def _build_result(
        self,
        asset_path: str,
        material_names: list[str],
        roughness_values: list[float],
        metalness_values: list[float],
    ) -> ThemeMaterialResult:
        """Build the evaluation result."""
        violations = []
        warnings = []

        # Match materials to canonical set
        matches = [self.match_to_canonical(name) for name in material_names]
        unmatched = [m.scene_material for m in matches if m.matched_canonical is None]
        disallowed = [m.scene_material for m in matches if not m.is_allowed]

        # Compute coverage
        matched_count = sum(1 for m in matches if m.matched_canonical is not None)
        canonical_coverage = matched_count / len(matches) if matches else 1.0

        if canonical_coverage < 0.5:
            warnings.append(f"LOW_CANONICAL_COVERAGE: {canonical_coverage:.1%}")

        if disallowed:
            violations.append(f"DISALLOWED_MATERIALS: {', '.join(disallowed)}")

        # Analyze roughness distribution
        roughness_dist = None
        roughness_compliance = 1.0
        if roughness_values:
            roughness_dist = self.analyze_pbr_distribution(
                roughness_values, self.roughness_min, self.roughness_max
            )
            roughness_compliance = roughness_dist.within_range

            if roughness_compliance < 0.7:
                warnings.append(
                    f"ROUGHNESS_OUT_OF_RANGE: {roughness_compliance:.1%} within "
                    f"[{self.roughness_min:.2f}, {self.roughness_max:.2f}]"
                )

            # Check matte preference
            if self.theme.finish_rules.matte_preference and roughness_dist.mean < 0.4:
                warnings.append(
                    f"THEME_PREFERS_MATTE: mean roughness {roughness_dist.mean:.2f} is glossy"
                )

        # Analyze metalness distribution
        metalness_dist = None
        metalness_compliance = 1.0
        if metalness_values:
            # Metalness should be mostly 0 or 1 (binary)
            metalness_dist = self.analyze_pbr_distribution(metalness_values, 0.0, 1.0)

            # Check if metalness aligns with theme material expectations
            mean_metal = metalness_dist.mean
            if self.has_metal_materials:
                # Theme uses metal - some metalness expected
                if mean_metal < 0.1:
                    warnings.append("LOW_METALNESS: theme includes metal materials")
                metalness_compliance = 1.0
            else:
                # Theme doesn't emphasize metal
                if mean_metal > 0.3:
                    warnings.append("HIGH_METALNESS: theme doesn't emphasize metal")
                    metalness_compliance = 1.0 - mean_metal

        # Compute category distribution
        category_distribution: dict[str, int] = {}
        for m in matches:
            if m.category:
                category_distribution[m.category] = category_distribution.get(m.category, 0) + 1

        # Category compliance - check if dominant categories match theme
        theme_categories = {m.category for m in self.theme.materials}
        matched_categories = set(category_distribution.keys())
        if theme_categories and matched_categories:
            category_compliance = len(matched_categories & theme_categories) / len(
                matched_categories
            )
        else:
            category_compliance = 1.0 if not matched_categories else 0.0

        # Compute overall score
        score_components = [
            canonical_coverage * 0.35,
            roughness_compliance * 0.25,
            metalness_compliance * 0.2,
            category_compliance * 0.2,
        ]
        score = sum(score_components)

        # Penalize for violations
        score -= len(violations) * 0.1

        passed = score >= 0.65 and len(violations) == 0

        return ThemeMaterialResult(
            score=max(0.0, min(1.0, score)),
            passed=passed,
            asset_path=asset_path,
            material_matches=matches,
            canonical_coverage=canonical_coverage,
            unmatched_materials=unmatched,
            disallowed_materials=disallowed,
            roughness_dist=roughness_dist,
            metalness_dist=metalness_dist,
            roughness_compliance=roughness_compliance,
            metalness_compliance=metalness_compliance,
            category_distribution=category_distribution,
            category_compliance=category_compliance,
            violations=violations,
            warnings=warnings,
        )


if __name__ == "__main__":
    import sys

    from cyntra.fab.theme import load_theme_by_id

    if len(sys.argv) < 3:
        print("Usage: python -m cyntra.fab.critics.theme_material <theme_id> <asset.glb>")
        sys.exit(1)

    theme_id = sys.argv[1]
    asset_path = Path(sys.argv[2])

    theme = load_theme_by_id(theme_id)
    critic = ThemeMaterialCritic(theme)

    if asset_path.suffix.lower() == ".glb":
        result = critic.evaluate_glb(asset_path)
    elif asset_path.suffix.lower() == ".blend":
        result = critic.evaluate_blend(asset_path)
    else:
        print(f"Unsupported file type: {asset_path.suffix}")
        sys.exit(1)

    print(json.dumps(result.to_dict(), indent=2))
    sys.exit(0 if result.passed else 1)
