"""
Theme-Aware Prompt Engineering

Systematically constructs generation prompts from theme specifications.
Enforces style laws at prompt time and learns from gate results.

Usage:
    # Build prompts from theme
    engine = ThemePromptEngine(theme)
    variant = engine.build_prompt("asset_general", {"asset_type": "sword"})

    # A/B testing
    tracker = PromptExperimentTracker(Path(".cyntra/experiments"))
    experiment = tracker.create_experiment(theme.theme_id, variants)
    tracker.record_result(experiment.id, variant.id, {"gate_score": 0.85})
"""

from __future__ import annotations

import hashlib
import itertools
import json
import logging
import re
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from .theme import ThemeConfig

logger = logging.getLogger(__name__)


@dataclass
class PromptTemplate:
    """Template for generating prompts."""

    id: str
    base_prompt: str
    slots: dict[str, str] = field(default_factory=dict)
    negative_prompt: str = ""
    category: str = "general"  # asset, material, environment, character
    description: str = ""


@dataclass
class PromptVariant:
    """A specific prompt instance with metadata."""

    id: str
    template_id: str
    prompt: str
    negative_prompt: str
    theme_id: str
    metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        """Convert to JSON-serializable dict."""
        return {
            "id": self.id,
            "template_id": self.template_id,
            "prompt": self.prompt,
            "negative_prompt": self.negative_prompt,
            "theme_id": self.theme_id,
            "metadata": self.metadata,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> PromptVariant:
        """Create from dict."""
        return cls(
            id=data["id"],
            template_id=data["template_id"],
            prompt=data["prompt"],
            negative_prompt=data["negative_prompt"],
            theme_id=data["theme_id"],
            metadata=data.get("metadata", {}),
        )


class ThemePromptEngine:
    """Constructs theme-aware prompts with style law enforcement."""

    # Slot patterns in templates
    SLOT_PATTERN = re.compile(r"\{(\w+)\}")

    # Default templates for various asset types
    DEFAULT_TEMPLATES: dict[str, PromptTemplate] = {
        "asset_general": PromptTemplate(
            id="asset_general",
            base_prompt=(
                "{theme_style}, {asset_type}, "
                "{palette_description}, {shape_description}, "
                "high quality, detailed, professional 3D render"
            ),
            negative_prompt="blurry, low quality, watermark, text, artifacts",
            category="asset",
            description="General purpose 3D asset generation",
        ),
        "asset_prop": PromptTemplate(
            id="asset_prop",
            base_prompt=(
                "{theme_style} prop, {asset_type}, "
                "{materials}, {palette_description}, "
                "game-ready, optimized, clean topology"
            ),
            negative_prompt="distorted, deformed, noisy, artifacts",
            category="asset",
            description="Game-ready props and items",
        ),
        "asset_weapon": PromptTemplate(
            id="asset_weapon",
            base_prompt=(
                "{theme_style} weapon design, {asset_type}, "
                "{shape_description}, {materials}, "
                "{palette_description}, detailed, ornate handle"
            ),
            negative_prompt="modern, futuristic, plain, simple",
            category="asset",
            description="Weapons and combat equipment",
        ),
        "material_study": PromptTemplate(
            id="material_study",
            base_prompt=(
                "{theme_style} material study, {material_type}, "
                "{surface_quality}, {palette_description}, "
                "texture detail, close-up, studio lighting"
            ),
            negative_prompt="distorted, stretched, tiled, repetitive",
            category="material",
            description="Material and texture studies",
        ),
        "material_pbr": PromptTemplate(
            id="material_pbr",
            base_prompt=(
                "PBR material, {material_type}, {surface_quality}, "
                "{palette_description}, seamless tileable, "
                "high resolution, photorealistic"
            ),
            negative_prompt="visible seams, low resolution, blurry",
            category="material",
            description="PBR-ready tileable materials",
        ),
        "environment": PromptTemplate(
            id="environment",
            base_prompt=(
                "{theme_style} environment, {environment_type}, "
                "{lighting_mood}, {palette_description}, {atmosphere}, "
                "concept art, matte painting, cinematic"
            ),
            negative_prompt="people, characters, watermark, frame, text",
            category="environment",
            description="Environment concept art",
        ),
        "environment_interior": PromptTemplate(
            id="environment_interior",
            base_prompt=(
                "{theme_style} interior, {environment_type}, "
                "{lighting_mood}, {palette_description}, "
                "architectural visualization, detailed props"
            ),
            negative_prompt="exterior, outdoor, people, watermark",
            category="environment",
            description="Interior environment scenes",
        ),
        "environment_exterior": PromptTemplate(
            id="environment_exterior",
            base_prompt=(
                "{theme_style} landscape, {environment_type}, "
                "{lighting_mood}, {atmosphere}, {palette_description}, "
                "panoramic, epic scale, matte painting"
            ),
            negative_prompt="interior, indoor, close-up, watermark",
            category="environment",
            description="Exterior landscape and vistas",
        ),
        "character": PromptTemplate(
            id="character",
            base_prompt=(
                "{theme_style} character design, {character_type}, "
                "{palette_description}, {costume_style}, "
                "detailed, full body, concept art"
            ),
            negative_prompt="deformed, extra limbs, blurry face, bad anatomy",
            category="character",
            description="Character concept design",
        ),
        "character_portrait": PromptTemplate(
            id="character_portrait",
            base_prompt=(
                "{theme_style} character portrait, {character_type}, "
                "{palette_description}, expressive face, "
                "detailed features, dramatic lighting"
            ),
            negative_prompt="deformed, bad anatomy, blurry, cropped",
            category="character",
            description="Character portrait close-ups",
        ),
        "lighting_study": PromptTemplate(
            id="lighting_study",
            base_prompt=(
                "{theme_style} lighting study, {lighting_mood}, "
                "{atmosphere}, {palette_description}, "
                "dramatic shadows, volumetric light, cinematic"
            ),
            negative_prompt="flat lighting, overexposed, underexposed",
            category="lighting",
            description="Lighting and atmosphere studies",
        ),
    }

    def __init__(
        self,
        theme: ThemeConfig,
        custom_templates: dict[str, PromptTemplate] | None = None,
    ) -> None:
        """
        Initialize the prompt engine with a theme.

        Args:
            theme: ThemeConfig to use for prompt generation
            custom_templates: Additional templates to register
        """
        self.theme = theme
        self.templates: dict[str, PromptTemplate] = {}

        # Copy default templates
        for tid, template in self.DEFAULT_TEMPLATES.items():
            self.templates[tid] = PromptTemplate(
                id=template.id,
                base_prompt=template.base_prompt,
                slots=dict(template.slots),
                negative_prompt=template.negative_prompt,
                category=template.category,
                description=template.description,
            )

        # Add custom templates
        if custom_templates:
            self.templates.update(custom_templates)

    def register_template(self, template: PromptTemplate) -> None:
        """Register a custom template."""
        self.templates[template.id] = template

    def list_templates(self, category: str | None = None) -> list[PromptTemplate]:
        """List available templates, optionally filtered by category."""
        templates = list(self.templates.values())
        if category:
            templates = [t for t in templates if t.category == category]
        return templates

    def build_prompt(
        self,
        template_id: str,
        slots: dict[str, str] | None = None,
        enforce_laws: bool = True,
    ) -> PromptVariant:
        """
        Build a prompt from template with theme injection.

        Args:
            template_id: Which template to use
            slots: Custom slot values to fill
            enforce_laws: Whether to check and enforce style laws

        Returns:
            PromptVariant with filled prompt and metadata
        """
        template = self.templates.get(template_id)
        if not template:
            available = ", ".join(self.templates.keys())
            raise ValueError(f"Unknown template: {template_id}. Available: {available}")

        # Collect slot values from theme
        all_slots = self._get_theme_slots()

        # Override with custom slots
        if slots:
            all_slots.update(slots)

        # Fill template with slots
        prompt = self._fill_template(template.base_prompt, all_slots)
        negative_prompt = template.negative_prompt

        # Apply style laws if theme has them
        violations: list[str] = []
        if enforce_laws and hasattr(self.theme, "style_laws"):
            prompt, negative_prompt, violations = self._apply_style_laws(
                prompt, negative_prompt
            )

        # Generate deterministic variant ID from content
        variant_id = hashlib.md5(
            f"{template_id}:{prompt}:{negative_prompt}".encode()
        ).hexdigest()[:8]

        return PromptVariant(
            id=variant_id,
            template_id=template_id,
            prompt=prompt,
            negative_prompt=negative_prompt,
            theme_id=self.theme.theme_id,
            metadata={
                "slots": all_slots,
                "law_violations": violations,
                "laws_enforced": enforce_laws,
                "template_category": template.category,
            },
        )

    def _get_theme_slots(self) -> dict[str, str]:
        """Extract slot values from theme configuration."""
        theme = self.theme

        # Handle both dict and dataclass palette
        if hasattr(theme, "palette"):
            palette = theme.palette

            # Try to access as dataclass
            try:
                dominant_name = palette.dominant.name if hasattr(palette.dominant, "name") else palette.dominant.get("name", "dominant")
                secondary_name = palette.secondary.name if hasattr(palette.secondary, "name") else palette.secondary.get("name", "secondary")
                accent_name = palette.accent.name if hasattr(palette.accent, "name") else palette.accent.get("name", "accent")
                temperature = palette.temperature if hasattr(palette, "temperature") else palette.get("temperature", "neutral")
            except (AttributeError, TypeError):
                # Fallback for dict-style access
                dominant_name = "dominant"
                secondary_name = "secondary"
                accent_name = "accent"
                temperature = "neutral"

            palette_desc = (
                f"{dominant_name} dominant, "
                f"{secondary_name} secondary, "
                f"{accent_name} accents, "
                f"{temperature} tones"
            )
        else:
            palette_desc = "neutral color palette"
            temperature = "neutral"

        # Handle shape language
        if hasattr(theme, "shape_language"):
            shape = theme.shape_language

            try:
                softness = shape.geometry_softness if hasattr(shape, "geometry_softness") else shape.get("geometry_softness", 0.5)
                ornamentation = shape.ornamentation_level if hasattr(shape, "ornamentation_level") else shape.get("ornamentation_level", 0.5)
                symmetry = shape.symmetry_preference if hasattr(shape, "symmetry_preference") else shape.get("symmetry_preference", 0.5)
            except (AttributeError, TypeError):
                softness = 0.5
                ornamentation = 0.5
                symmetry = 0.5

            geometry = "organic curves" if softness > 0.5 else "geometric forms"
            orn_desc = (
                "ornate details"
                if ornamentation > 0.6
                else "minimal decoration"
                if ornamentation < 0.3
                else "moderate ornamentation"
            )
            sym_desc = (
                "symmetrical"
                if symmetry > 0.7
                else "asymmetrical"
                if symmetry < 0.3
                else "balanced"
            )

            shape_desc = f"{geometry}, {orn_desc}, {sym_desc}"
        else:
            shape_desc = "balanced forms"

        # Handle materials
        materials = "mixed materials"
        if hasattr(theme, "materials") and theme.materials:
            try:
                mat_list = theme.materials[:3]
                mat_names = []
                for m in mat_list:
                    if hasattr(m, "category"):
                        mat_names.append(m.category)
                    elif isinstance(m, dict):
                        mat_names.append(m.get("category", "material"))
                if mat_names:
                    materials = ", ".join(mat_names)
            except (TypeError, AttributeError):
                pass

        # Lighting mood based on temperature
        lighting = (
            "warm lighting"
            if temperature == "warm"
            else "cool lighting"
            if temperature == "cool"
            else "neutral lighting"
        )

        # Theme name and tagline
        theme_name = getattr(theme, "name", "Unknown") if hasattr(theme, "name") else "Unknown"
        tagline = getattr(theme, "tagline", "") if hasattr(theme, "tagline") else ""

        return {
            "theme_style": f"{theme_name} style, {tagline}" if tagline else f"{theme_name} style",
            "palette_description": palette_desc,
            "shape_description": shape_desc,
            "materials": materials,
            "lighting_mood": lighting,
            "atmosphere": f"{tagline} atmosphere" if tagline else "atmospheric",
            "dominant_color": dominant_name if "dominant_name" in dir() else "dominant",
            "accent_color": accent_name if "accent_name" in dir() else "accent",
            "temperature": temperature,
        }

    def _fill_template(self, template: str, slots: dict[str, str]) -> str:
        """Fill template slots with values."""
        result = template

        # Find and replace all slots
        for match in self.SLOT_PATTERN.finditer(template):
            slot_name = match.group(1)
            if slot_name in slots:
                result = result.replace(
                    f"{{{slot_name}}}",
                    slots[slot_name],
                )
            else:
                # Leave unfilled slots as empty
                result = result.replace(f"{{{slot_name}}}", "")
                logger.debug(f"Unfilled slot: {slot_name}")

        # Clean up formatting issues
        result = re.sub(r"\s+", " ", result)  # Multiple spaces to single
        result = re.sub(r",\s*,", ",", result)  # Double commas
        result = re.sub(r"^\s*,\s*", "", result)  # Leading comma
        result = re.sub(r"\s*,\s*$", "", result)  # Trailing comma
        result = result.strip()

        return result

    def _apply_style_laws(
        self,
        prompt: str,
        negative_prompt: str,
    ) -> tuple[str, str, list[str]]:
        """
        Apply style laws from theme to prompt.

        Style law types:
            - always: Term must be in prompt
            - never: Term must NOT be in prompt, added to negative
            - prefer: Term is added if not present
            - avoid: Term is discouraged, added to negative

        Returns:
            Tuple of (modified_prompt, modified_negative, violations)
        """
        violations: list[str] = []
        style_laws = getattr(self.theme, "style_laws", [])

        for law in style_laws:
            # Handle both dataclass and dict style laws
            if hasattr(law, "type"):
                law_type = law.type
                law_rule = law.rule
            elif isinstance(law, dict):
                law_type = law.get("type", "")
                law_rule = law.get("rule", "")
            else:
                continue

            if not law_type or not law_rule:
                continue

            rule_lower = law_rule.lower()
            prompt_lower = prompt.lower()

            if law_type == "always":
                # Ensure term is in prompt
                if rule_lower not in prompt_lower:
                    prompt = f"{prompt}, {law_rule}"
                    logger.debug(f"Added required term: {law_rule}")

            elif law_type == "never":
                # Ensure term is NOT in prompt
                if rule_lower in prompt_lower:
                    violations.append(f"Prompt contains forbidden term: {law_rule}")
                    # Remove from prompt
                    prompt = re.sub(
                        rf"\b{re.escape(law_rule)}\b",
                        "",
                        prompt,
                        flags=re.IGNORECASE,
                    )
                    logger.debug(f"Removed forbidden term: {law_rule}")

                # Add to negative prompt if not present
                if rule_lower not in negative_prompt.lower():
                    negative_prompt = f"{negative_prompt}, {law_rule}"

            elif law_type == "prefer":
                # Boost term if not present
                if rule_lower not in prompt_lower:
                    prompt = f"{prompt}, {law_rule}"

            elif law_type == "avoid":
                # Flag if present, add to negative
                if rule_lower in prompt_lower:
                    violations.append(f"Prompt contains discouraged term: {law_rule}")
                if rule_lower not in negative_prompt.lower():
                    negative_prompt = f"{negative_prompt}, {law_rule}"

        # Clean up after modifications
        prompt = re.sub(r"\s+", " ", prompt).strip(" ,")
        negative_prompt = re.sub(r"\s+", " ", negative_prompt).strip(" ,")

        return prompt, negative_prompt, violations

    def generate_variants(
        self,
        template_id: str,
        slot_variations: dict[str, list[str]],
        max_variants: int = 10,
    ) -> list[PromptVariant]:
        """
        Generate multiple prompt variants for A/B testing.

        Args:
            template_id: Base template to use
            slot_variations: Dict mapping slot names to lists of possible values
            max_variants: Maximum number of variants to generate

        Returns:
            List of PromptVariants with different slot combinations

        Example:
            variants = engine.generate_variants(
                "asset_general",
                {
                    "asset_type": ["sword", "shield", "helmet"],
                    "materials": ["steel", "bronze", "iron"],
                },
                max_variants=6
            )
        """
        keys = list(slot_variations.keys())
        value_lists = [slot_variations[k] for k in keys]

        variants = []
        for combo in itertools.islice(
            itertools.product(*value_lists),
            max_variants,
        ):
            slots = dict(zip(keys, combo, strict=True))
            variant = self.build_prompt(template_id, slots)
            variants.append(variant)

        logger.info(f"Generated {len(variants)} prompt variants for {template_id}")
        return variants

    def suggest_slots(self, template_id: str) -> list[str]:
        """Get list of slots used in a template."""
        template = self.templates.get(template_id)
        if not template:
            return []

        slots = set()
        for match in self.SLOT_PATTERN.finditer(template.base_prompt):
            slots.add(match.group(1))

        return sorted(slots)


@dataclass
class PromptExperiment:
    """A/B test for prompt variants."""

    id: str
    theme_id: str
    variants: list[PromptVariant]
    results: dict[str, dict[str, Any]] = field(default_factory=dict)
    created_at: str = ""
    status: str = "active"  # active, completed, abandoned

    def to_dict(self) -> dict[str, Any]:
        """Convert to JSON-serializable dict."""
        return {
            "id": self.id,
            "theme_id": self.theme_id,
            "variants": [v.to_dict() for v in self.variants],
            "results": self.results,
            "created_at": self.created_at,
            "status": self.status,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> PromptExperiment:
        """Create from dict."""
        return cls(
            id=data["id"],
            theme_id=data["theme_id"],
            variants=[PromptVariant.from_dict(v) for v in data["variants"]],
            results=data.get("results", {}),
            created_at=data.get("created_at", ""),
            status=data.get("status", "active"),
        )


class PromptExperimentTracker:
    """Tracks prompt experiments and learns optimal patterns."""

    def __init__(self, storage_path: Path) -> None:
        """
        Initialize tracker with storage path.

        Args:
            storage_path: Directory to store experiment data
        """
        self.storage_path = storage_path
        self.storage_path.mkdir(parents=True, exist_ok=True)
        self.experiments: dict[str, PromptExperiment] = {}

        # Load existing experiments
        self._load_all_experiments()

    def _load_all_experiments(self) -> None:
        """Load all experiments from storage."""
        for path in self.storage_path.glob("*.json"):
            try:
                with open(path) as f:
                    data = json.load(f)
                exp = PromptExperiment.from_dict(data)
                self.experiments[exp.id] = exp
            except Exception as e:
                logger.warning(f"Failed to load experiment {path}: {e}")

    def create_experiment(
        self,
        theme_id: str,
        variants: list[PromptVariant],
        description: str = "",
    ) -> PromptExperiment:
        """
        Create a new prompt experiment.

        Args:
            theme_id: Theme being tested
            variants: Prompt variants to compare
            description: Optional experiment description

        Returns:
            Created PromptExperiment
        """
        from datetime import datetime

        experiment = PromptExperiment(
            id=str(uuid.uuid4())[:8],
            theme_id=theme_id,
            variants=variants,
            created_at=datetime.now().isoformat(),
        )

        self.experiments[experiment.id] = experiment
        self._save_experiment(experiment)

        logger.info(
            f"Created experiment {experiment.id} with {len(variants)} variants"
        )
        return experiment

    def record_result(
        self,
        experiment_id: str,
        variant_id: str,
        metrics: dict[str, Any],
    ) -> None:
        """
        Record metrics for a variant in an experiment.

        Args:
            experiment_id: Experiment to update
            variant_id: Variant that was tested
            metrics: Dict of metric name -> value
                Common metrics: gate_score, render_time, critic_scores
        """
        if experiment_id not in self.experiments:
            self._load_experiment(experiment_id)

        if experiment_id not in self.experiments:
            raise ValueError(f"Experiment not found: {experiment_id}")

        exp = self.experiments[experiment_id]

        # Verify variant exists
        variant_ids = {v.id for v in exp.variants}
        if variant_id not in variant_ids:
            raise ValueError(f"Variant {variant_id} not in experiment {experiment_id}")

        # Record result
        if variant_id not in exp.results:
            exp.results[variant_id] = {"runs": []}

        # Append this run's metrics
        exp.results[variant_id]["runs"].append(metrics)

        # Update aggregate stats
        all_runs = exp.results[variant_id]["runs"]
        for key in metrics:
            values = [r.get(key) for r in all_runs if isinstance(r.get(key), (int, float))]
            if values:
                exp.results[variant_id][f"{key}_mean"] = sum(values) / len(values)
                exp.results[variant_id][f"{key}_max"] = max(values)
                exp.results[variant_id][f"{key}_min"] = min(values)

        self._save_experiment(exp)
        logger.debug(f"Recorded result for {variant_id} in {experiment_id}")

    def get_experiment(self, experiment_id: str) -> PromptExperiment | None:
        """Get experiment by ID."""
        if experiment_id not in self.experiments:
            self._load_experiment(experiment_id)
        return self.experiments.get(experiment_id)

    def get_best_variant(
        self,
        experiment_id: str,
        metric: str = "gate_score",
        use_mean: bool = True,
    ) -> PromptVariant | None:
        """
        Get best performing variant by metric.

        Args:
            experiment_id: Experiment to analyze
            metric: Metric to rank by
            use_mean: Whether to use mean (True) or max (False)

        Returns:
            Best performing PromptVariant or None
        """
        exp = self.get_experiment(experiment_id)
        if not exp or not exp.results:
            return None

        # Determine which stat to use
        stat_key = f"{metric}_mean" if use_mean else f"{metric}_max"

        # Filter to variants with results
        scored = []
        for variant in exp.variants:
            if variant.id in exp.results:
                result = exp.results[variant.id]
                score = result.get(stat_key, result.get(metric, 0))
                if isinstance(score, (int, float)):
                    scored.append((variant, score))

        if not scored:
            return None

        # Return highest scoring variant
        scored.sort(key=lambda x: x[1], reverse=True)
        return scored[0][0]

    def get_patterns(
        self,
        theme_id: str,
        min_samples: int = 2,
    ) -> dict[str, float]:
        """
        Analyze experiments to find successful prompt patterns.

        Identifies slot values that correlate with high gate scores.

        Args:
            theme_id: Theme to analyze patterns for
            min_samples: Minimum samples required for a pattern

        Returns:
            Dict mapping "slot:value" -> average gate score
        """
        patterns: dict[str, list[float]] = {}

        for exp in self.experiments.values():
            if exp.theme_id != theme_id:
                continue

            for variant in exp.variants:
                if variant.id not in exp.results:
                    continue

                # Get score for this variant
                result = exp.results[variant.id]
                score = result.get("gate_score_mean", result.get("gate_score", 0))

                if not isinstance(score, (int, float)):
                    continue

                # Extract slot values from metadata
                slots = variant.metadata.get("slots", {})
                for slot, value in slots.items():
                    if not isinstance(value, str):
                        continue

                    key = f"{slot}:{value}"
                    if key not in patterns:
                        patterns[key] = []
                    patterns[key].append(float(score))

        # Filter by min samples and compute averages
        result = {}
        for key, scores in patterns.items():
            if len(scores) >= min_samples:
                result[key] = sum(scores) / len(scores)

        # Sort by score descending
        return dict(sorted(result.items(), key=lambda x: x[1], reverse=True))

    def get_recommendations(
        self,
        theme_id: str,
        template_id: str,
        top_k: int = 5,
    ) -> dict[str, str]:
        """
        Get recommended slot values based on experiment results.

        Args:
            theme_id: Theme to get recommendations for
            template_id: Template to get slot recommendations for
            top_k: Number of top patterns to consider

        Returns:
            Dict mapping slot -> recommended value
        """
        patterns = self.get_patterns(theme_id)

        # Filter to this template's slots
        template_patterns = {
            k: v for k, v in patterns.items()
            if k.split(":")[0] in self._get_template_slots(template_id)
        }

        # Get top pattern per slot
        recommendations: dict[str, str] = {}
        seen_slots: set[str] = set()

        for key in list(template_patterns.keys())[:top_k * 2]:
            slot, value = key.split(":", 1)
            if slot not in seen_slots:
                recommendations[slot] = value
                seen_slots.add(slot)

            if len(recommendations) >= top_k:
                break

        return recommendations

    def _get_template_slots(self, template_id: str) -> set[str]:
        """Get slots used in a template."""
        # This would ideally reference the ThemePromptEngine
        # For now, return common slots
        return {
            "asset_type",
            "material_type",
            "environment_type",
            "character_type",
            "surface_quality",
            "costume_style",
        }

    def complete_experiment(self, experiment_id: str) -> None:
        """Mark an experiment as completed."""
        exp = self.get_experiment(experiment_id)
        if exp:
            exp.status = "completed"
            self._save_experiment(exp)

    def abandon_experiment(self, experiment_id: str) -> None:
        """Mark an experiment as abandoned."""
        exp = self.get_experiment(experiment_id)
        if exp:
            exp.status = "abandoned"
            self._save_experiment(exp)

    def list_experiments(
        self,
        theme_id: str | None = None,
        status: str | None = None,
    ) -> list[PromptExperiment]:
        """List experiments with optional filtering."""
        experiments = list(self.experiments.values())

        if theme_id:
            experiments = [e for e in experiments if e.theme_id == theme_id]

        if status:
            experiments = [e for e in experiments if e.status == status]

        # Sort by creation date descending
        experiments.sort(key=lambda e: e.created_at, reverse=True)
        return experiments

    def get_experiment_summary(self, experiment_id: str) -> dict[str, Any]:
        """Get summary statistics for an experiment."""
        exp = self.get_experiment(experiment_id)
        if not exp:
            return {}

        # Compute summary
        variants_with_results = sum(1 for v in exp.variants if v.id in exp.results)
        total_runs = sum(
            len(r.get("runs", [])) for r in exp.results.values()
        )

        # Get best and worst
        best = self.get_best_variant(experiment_id, "gate_score")
        worst = None
        if exp.results:
            scored = []
            for v in exp.variants:
                if v.id in exp.results:
                    score = exp.results[v.id].get("gate_score_mean", 0)
                    scored.append((v, score))
            if scored:
                scored.sort(key=lambda x: x[1])
                worst = scored[0][0]

        return {
            "id": exp.id,
            "theme_id": exp.theme_id,
            "status": exp.status,
            "created_at": exp.created_at,
            "total_variants": len(exp.variants),
            "variants_with_results": variants_with_results,
            "total_runs": total_runs,
            "best_variant_id": best.id if best else None,
            "worst_variant_id": worst.id if worst else None,
            "best_score": exp.results.get(best.id, {}).get("gate_score_mean") if best else None,
        }

    def _save_experiment(self, exp: PromptExperiment) -> None:
        """Save experiment to disk."""
        path = self.storage_path / f"{exp.id}.json"
        with open(path, "w") as f:
            json.dump(exp.to_dict(), f, indent=2)

    def _load_experiment(self, experiment_id: str) -> None:
        """Load a single experiment from disk."""
        path = self.storage_path / f"{experiment_id}.json"
        if not path.exists():
            return

        try:
            with open(path) as f:
                data = json.load(f)
            self.experiments[experiment_id] = PromptExperiment.from_dict(data)
        except Exception as e:
            logger.error(f"Failed to load experiment {experiment_id}: {e}")


def create_prompt_gate_integration(
    engine: ThemePromptEngine,
    tracker: PromptExperimentTracker,
) -> dict[str, Any]:
    """
    Create integration config for prompt-gate feedback loop.

    Returns configuration for automatically recording gate results
    back to prompt experiments.
    """
    return {
        "engine": engine,
        "tracker": tracker,
        "auto_record": True,
        "metrics_to_track": [
            "gate_score",
            "palette_score",
            "lighting_score",
            "material_score",
            "silhouette_score",
        ],
        "on_gate_complete": lambda variant_id, metrics: tracker.record_result(
            experiment_id="current",
            variant_id=variant_id,
            metrics=metrics,
        ),
    }
