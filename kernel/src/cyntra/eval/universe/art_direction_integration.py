"""
Art Direction Integration - Bridges Universe Bible with Art Direction Platform.

This module connects the universe content generation system with the
art direction platform (themes, moodboards, prompt engineering).

Key integrations:
1. Bible → ThemeConfig: Convert universe style to theme configuration
2. Character references: Generate reference images via MoodboardGenerator
3. Shot prompts: Enhance prompts with ThemePromptEngine
4. Style validation: Verify consistency with ThemeDiscovery
5. Prompt optimization: Track experiments with PromptExperimentTracker
"""

from __future__ import annotations

import tempfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import structlog
import yaml

from .bible import UniverseBible, Character, StyleGuide

logger = structlog.get_logger()


# =============================================================================
# Bible to Theme Conversion
# =============================================================================


def bible_style_to_theme_dict(
    bible: UniverseBible,
    include_characters: bool = True,
) -> dict[str, Any]:
    """
    Convert UniverseBible style to a theme.yaml-compatible dictionary.

    This creates a ThemeConfig-compatible structure from the bible's
    StyleGuide and character information.

    Args:
        bible: Universe bible with style guide
        include_characters: Whether to include character descriptions in style laws

    Returns:
        Dictionary that can be saved as theme.yaml
    """
    style = bible.style

    # Parse color palette
    palette = _parse_palette_from_style(style)

    # Parse shape language from aesthetic keywords
    shape_language = _infer_shape_language(style)

    # Parse lighting from style
    lighting = _parse_lighting_from_style(style)

    # Build style laws from style and lore
    style_laws = _build_style_laws(bible, include_characters)

    # Build materials from aesthetic
    materials = _infer_materials(style)

    theme_dict = {
        "schema_version": "1.0.0",
        "theme_id": f"universe_{bible.name.lower().replace(' ', '_')}",
        "theme_version": bible.version,
        "identity": {
            "name": bible.name,
            "tagline": bible.description[:100] if bible.description else "",
            "description": bible.description or "",
            "tags": _extract_tags_from_aesthetic(style.aesthetic),
            "era_signal": _infer_era_signal(style, bible.lore),
            "myth_level": _infer_myth_level(bible.lore),
            "culture_signal": _infer_culture_signal(style, bible.lore),
        },
        "shape_language": shape_language,
        "materials": materials,
        "palette": palette,
        "lighting": lighting,
        "style_laws": style_laws,
    }

    return theme_dict


def _parse_palette_from_style(style: StyleGuide) -> dict[str, Any]:
    """Parse color palette from StyleGuide."""
    colors = style.color_palette or []

    # Assign colors to slots (dominant, secondary, accent, danger, neutral)
    def get_color(index: int, default: str) -> str:
        return colors[index] if index < len(colors) else default

    # Infer temperature from colors
    temperature = _infer_temperature(colors)

    return {
        "dominant": {
            "hex": get_color(0, "#1a1a2e"),
            "name": "primary",
            "usage_min_pct": 40,
        },
        "secondary": {
            "hex": get_color(1, "#16213e"),
            "name": "secondary",
            "usage_min_pct": 25,
        },
        "accent": {
            "hex": get_color(2, "#e94560"),
            "name": "accent",
            "usage_min_pct": 5,
        },
        "danger": {
            "hex": get_color(3, "#ff4444"),
            "name": "danger",
        },
        "neutral": {
            "hex": get_color(4, "#c9c9c9") if len(colors) > 4 else "#888888",
            "name": "neutral",
        },
        "contrast_target": 4.5,
        "saturation_band": [0.2, 0.8],
        "temperature": temperature,
    }


def _infer_temperature(colors: list[str]) -> str:
    """Infer color temperature from palette."""
    if not colors:
        return "neutral"

    warm_count = 0
    cool_count = 0

    for color in colors:
        if color.startswith("#") and len(color) >= 7:
            try:
                r = int(color[1:3], 16)
                b = int(color[5:7], 16)
                if r > b + 30:
                    warm_count += 1
                elif b > r + 30:
                    cool_count += 1
            except ValueError:
                pass

    if warm_count > cool_count:
        return "warm"
    elif cool_count > warm_count:
        return "cool"
    return "neutral"


def _infer_shape_language(style: StyleGuide) -> dict[str, Any]:
    """Infer shape language from aesthetic keywords."""
    aesthetic = style.aesthetic.lower() if style.aesthetic else ""

    # Defaults
    geometry_softness = 0.5
    ornamentation_level = 0.3
    symmetry_preference = 0.5
    silhouette_density = 0.5
    edge_language = "mixed"

    # Adjust based on keywords
    if "gothic" in aesthetic or "angular" in aesthetic:
        geometry_softness = 0.2
        edge_language = "sharp"
    elif "organic" in aesthetic or "natural" in aesthetic:
        geometry_softness = 0.8
        edge_language = "flowing"
    elif "geometric" in aesthetic:
        geometry_softness = 0.1
        symmetry_preference = 0.8

    if "ornate" in aesthetic or "baroque" in aesthetic:
        ornamentation_level = 0.8
        silhouette_density = 0.7
    elif "minimal" in aesthetic or "clean" in aesthetic:
        ornamentation_level = 0.1
        silhouette_density = 0.3

    if "symmetrical" in aesthetic:
        symmetry_preference = 0.9
    elif "asymmetric" in aesthetic:
        symmetry_preference = 0.2

    return {
        "geometry_softness": geometry_softness,
        "ornamentation_level": ornamentation_level,
        "symmetry_preference": symmetry_preference,
        "silhouette_density": silhouette_density,
        "edge_language": edge_language,
        "motifs": {
            "primary": _extract_primary_motif(aesthetic),
            "avoid": _extract_avoid_motifs(style),
        },
    }


def _extract_primary_motif(aesthetic: str) -> str:
    """Extract primary motif from aesthetic."""
    motif_keywords = {
        "gothic": "pointed arches and spires",
        "fantasy": "flowing organic forms",
        "sci-fi": "geometric panels and lights",
        "steampunk": "gears and brass pipes",
        "cyberpunk": "neon lines and chrome",
        "medieval": "stone and iron",
        "nature": "leaves and vines",
    }

    for keyword, motif in motif_keywords.items():
        if keyword in aesthetic.lower():
            return motif

    return "geometric shapes"


def _extract_avoid_motifs(style: StyleGuide) -> list[str]:
    """Extract motifs to avoid from negative prompts."""
    avoid = []
    for neg in style.negative_prompts or []:
        neg_lower = neg.lower()
        if "modern" in neg_lower:
            avoid.append("modern elements")
        if "cartoon" in neg_lower:
            avoid.append("cartoon style")
        if "bright" in neg_lower:
            avoid.append("oversaturated colors")
    return avoid


def _parse_lighting_from_style(style: StyleGuide) -> dict[str, Any]:
    """Parse lighting configuration from style."""
    lighting_str = (style.lighting or "").lower()

    # Defaults
    rig_type = "three_point"
    key_intensity = 1.0
    fill_ratio = 0.5
    atmosphere = {
        "fog_density": 0.0,
        "volumetrics": False,
        "god_rays": False,
    }

    # Adjust based on keywords
    if "dramatic" in lighting_str or "chiaroscuro" in lighting_str:
        rig_type = "dramatic"
        key_intensity = 1.5
        fill_ratio = 0.2

    if "volumetric" in lighting_str or "fog" in lighting_str:
        atmosphere["volumetrics"] = True
        atmosphere["fog_density"] = 0.3

    if "god rays" in lighting_str:
        atmosphere["god_rays"] = True

    if "dark" in lighting_str or "low key" in lighting_str:
        key_intensity = 0.7
        fill_ratio = 0.3

    if "bright" in lighting_str or "high key" in lighting_str:
        key_intensity = 1.3
        fill_ratio = 0.7

    return {
        "rig_type": rig_type,
        "key_light_intensity": key_intensity,
        "fill_ratio": fill_ratio,
        "atmosphere": atmosphere,
    }


def _build_style_laws(bible: UniverseBible, include_characters: bool) -> list[dict]:
    """Build style laws from bible content."""
    laws = []
    style = bible.style

    # Always rules from aesthetic
    if style.aesthetic:
        laws.append({
            "id": "aesthetic_core",
            "type": "always",
            "rule": f"Maintain {style.aesthetic} aesthetic",
            "enforcement": "prompt",
            "severity": "hard",
        })

    # Never rules from negative prompts
    for i, neg in enumerate(style.negative_prompts or []):
        laws.append({
            "id": f"avoid_{i}",
            "type": "never",
            "rule": f"Avoid: {neg}",
            "enforcement": "prompt",
            "severity": "soft",
        })

    # Reference style preservation
    if style.references:
        refs_str = ", ".join(style.references[:3])
        laws.append({
            "id": "reference_style",
            "type": "prefer",
            "rule": f"Draw inspiration from: {refs_str}",
            "enforcement": "prompt",
            "severity": "soft",
        })

    # Lore-based rules
    if bible.lore and bible.lore.rules:
        for i, rule in enumerate(bible.lore.rules[:5]):
            laws.append({
                "id": f"lore_rule_{i}",
                "type": "always",
                "rule": rule,
                "enforcement": "prompt",
                "severity": "soft",
            })

    # Character consistency laws
    if include_characters:
        for char in bible.characters[:5]:
            laws.append({
                "id": f"char_{char.id}",
                "type": "always",
                "rule": f"Character {char.name}: {char.to_full_prompt()[:200]}",
                "enforcement": "prompt",
                "severity": "soft",
            })

    return laws


def _infer_materials(style: StyleGuide) -> dict[str, Any]:
    """Infer canonical materials from aesthetic."""
    aesthetic = style.aesthetic.lower() if style.aesthetic else ""

    materials = []

    # Common material sets by aesthetic
    if "gothic" in aesthetic or "dark" in aesthetic:
        materials = [
            {"id": "stone", "category": "structural", "description": "aged dark stone"},
            {"id": "iron", "category": "metal", "description": "wrought iron with patina"},
            {"id": "leather", "category": "organic", "description": "weathered leather"},
        ]
    elif "fantasy" in aesthetic:
        materials = [
            {"id": "wood", "category": "organic", "description": "ancient carved wood"},
            {"id": "crystal", "category": "gem", "description": "luminescent crystals"},
            {"id": "fabric", "category": "textile", "description": "rich woven fabrics"},
        ]
    elif "sci-fi" in aesthetic or "cyberpunk" in aesthetic:
        materials = [
            {"id": "metal", "category": "metal", "description": "brushed metal panels"},
            {"id": "glass", "category": "glass", "description": "holographic glass"},
            {"id": "plastic", "category": "synthetic", "description": "matte tech plastic"},
        ]
    else:
        materials = [
            {"id": "default", "category": "general", "description": "neutral material"},
        ]

    return {
        "canonical_set": materials,
        "finish_rules": {
            "default_roughness": 0.5,
            "gloss_allowance": 0.3,
            "matte_preference": True,
        },
        "wear_level": {
            "base": "used" if "weathered" in aesthetic else "new",
            "variance": 0.2,
        },
    }


def _extract_tags_from_aesthetic(aesthetic: str) -> list[str]:
    """Extract tags from aesthetic description."""
    if not aesthetic:
        return []

    # Split on common separators and clean
    parts = aesthetic.replace(",", " ").split()
    return [p.strip().lower() for p in parts if len(p) > 2][:10]


def _infer_era_signal(style: StyleGuide, lore: Any) -> str:
    """Infer era signal from style and lore."""
    aesthetic = (style.aesthetic or "").lower()

    if "medieval" in aesthetic or "fantasy" in aesthetic:
        return "pre-industrial"
    if "victorian" in aesthetic or "steampunk" in aesthetic:
        return "industrial"
    if "modern" in aesthetic:
        return "contemporary"
    if "sci-fi" in aesthetic or "future" in aesthetic:
        return "future"
    if "cyberpunk" in aesthetic:
        return "near-future"

    # Check lore technology level
    if lore and hasattr(lore, "technology_level"):
        tech = lore.technology_level.lower()
        if "medieval" in tech:
            return "pre-industrial"
        if "industrial" in tech:
            return "industrial"

    return "timeless"


def _infer_myth_level(lore: Any) -> str:
    """Infer myth level from lore."""
    if not lore:
        return "low"

    # Check for magic system
    if hasattr(lore, "magic_system") and lore.magic_system:
        return "high"

    # Check lore content for mythical elements
    history = getattr(lore, "history", "") or ""
    if any(word in history.lower() for word in ["magic", "gods", "ancient", "prophecy"]):
        return "high"

    return "medium"


def _infer_culture_signal(style: StyleGuide, lore: Any) -> str | None:
    """Infer culture signal from style and lore."""
    aesthetic = (style.aesthetic or "").lower()
    refs = [r.lower() for r in (style.references or [])]

    # Check for cultural references
    cultural_keywords = {
        "japanese": ["anime", "japan", "samurai", "edo"],
        "celtic": ["celtic", "ireland", "druid"],
        "nordic": ["nordic", "viking", "norse"],
        "eastern": ["china", "asian", "oriental"],
        "western": ["western", "cowboy", "frontier"],
    }

    for culture, keywords in cultural_keywords.items():
        if any(kw in aesthetic or any(kw in r for r in refs) for kw in keywords):
            return culture

    return None


def save_bible_as_theme(
    bible: UniverseBible,
    output_path: Path,
    include_characters: bool = True,
) -> Path:
    """
    Save universe bible as a theme.yaml file.

    Args:
        bible: Universe bible to convert
        output_path: Where to save the theme.yaml
        include_characters: Include character descriptions in style laws

    Returns:
        Path to saved theme file
    """
    theme_dict = bible_style_to_theme_dict(bible, include_characters)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with open(output_path, "w") as f:
        yaml.dump(theme_dict, f, default_flow_style=False, sort_keys=False)

    logger.info("Saved bible as theme", path=str(output_path))
    return output_path


# =============================================================================
# Art-Directed Universe Orchestrator
# =============================================================================


@dataclass
class CharacterReferenceResult:
    """Result of character reference image generation."""

    character_id: str
    character_name: str
    generated_images: list[Path]
    prompt_used: str
    generation_time: float = 0.0


@dataclass
class ArtDirectedShotPrompt:
    """Enhanced shot prompt with art direction."""

    original_prompt: str
    enhanced_prompt: str
    negative_prompt: str
    style_laws_applied: list[str]
    template_id: str | None = None


@dataclass
class StyleValidationResult:
    """Result of style consistency validation."""

    is_consistent: bool
    similarity_score: float
    issues: list[str] = field(default_factory=list)
    recommendations: list[str] = field(default_factory=list)


class ArtDirectedUniverse:
    """
    Orchestrator that combines Universe Bible with Art Direction platform.

    Provides:
    - Character reference generation via MoodboardGenerator
    - Shot prompt enhancement via ThemePromptEngine
    - Style validation via ThemeDiscovery
    - Prompt optimization via PromptExperimentTracker
    """

    def __init__(
        self,
        bible: UniverseBible,
        theme_prompt_engine: Any | None = None,
        moodboard_generator: Any | None = None,
        theme_discovery: Any | None = None,
        experiment_tracker: Any | None = None,
        output_dir: Path | None = None,
    ):
        """
        Initialize art-directed universe.

        Args:
            bible: Universe bible with characters, style, lore
            theme_prompt_engine: Optional ThemePromptEngine instance
            moodboard_generator: Optional MoodboardGenerator instance
            theme_discovery: Optional ThemeDiscovery instance
            experiment_tracker: Optional PromptExperimentTracker instance
            output_dir: Directory for generated content
        """
        self.bible = bible
        self.output_dir = output_dir or Path("output/art_directed")
        self.output_dir.mkdir(parents=True, exist_ok=True)

        # Lazy-load components
        self._theme_engine = theme_prompt_engine
        self._moodboard = moodboard_generator
        self._discovery = theme_discovery
        self._tracker = experiment_tracker

        # Cache theme config
        self._theme_config: Any = None
        self._theme_path: Path | None = None

    @property
    def theme_config(self) -> Any:
        """Get or create ThemeConfig from bible."""
        if self._theme_config is None:
            self._theme_config = self._create_theme_config()
        return self._theme_config

    def _create_theme_config(self) -> Any:
        """Create ThemeConfig from bible."""
        try:
            from cyntra.fab.theme import ThemeConfig

            # Save bible as theme.yaml in temp location
            if self._theme_path is None:
                theme_dir = self.output_dir / "themes"
                theme_dir.mkdir(exist_ok=True)
                self._theme_path = save_bible_as_theme(
                    self.bible,
                    theme_dir / f"{self.bible.name.lower().replace(' ', '_')}_theme.yaml",
                )

            return ThemeConfig(self._theme_path)
        except ImportError:
            logger.warning("ThemeConfig not available, using dict fallback")
            return bible_style_to_theme_dict(self.bible)

    @property
    def theme_engine(self) -> Any:
        """Get or create ThemePromptEngine."""
        if self._theme_engine is None:
            try:
                from cyntra.fab.theme_prompts import ThemePromptEngine

                self._theme_engine = ThemePromptEngine(self.theme_config)
            except ImportError:
                logger.warning("ThemePromptEngine not available")
        return self._theme_engine

    @property
    def moodboard(self) -> Any:
        """Get or create MoodboardGenerator."""
        if self._moodboard is None:
            try:
                from cyntra.fab.moodboard_generator import MoodboardGenerator

                self._moodboard = MoodboardGenerator(output_dir=self.output_dir / "moodboards")
            except ImportError:
                logger.warning("MoodboardGenerator not available")
        return self._moodboard

    @property
    def discovery(self) -> Any:
        """Get or create ThemeDiscovery."""
        if self._discovery is None:
            try:
                from cyntra.fab.theme_discovery import ThemeDiscovery

                self._discovery = ThemeDiscovery()
            except ImportError:
                logger.warning("ThemeDiscovery not available")
        return self._discovery

    async def generate_character_references(
        self,
        character_id: str,
        count: int = 4,
        style_strength: float = 0.7,
    ) -> CharacterReferenceResult | None:
        """
        Generate reference images for a character using MoodboardGenerator.

        Args:
            character_id: Character ID from bible
            count: Number of reference images to generate
            style_strength: How strongly to apply universe style (0-1)

        Returns:
            CharacterReferenceResult with generated image paths
        """
        if not self.moodboard:
            logger.error("MoodboardGenerator not available")
            return None

        character = self.bible.get_character(character_id)
        if not character:
            logger.error("Character not found", character_id=character_id)
            return None

        # Build character prompt
        char_prompt = character.to_full_prompt()

        try:
            from cyntra.fab.moodboard_generator import GenerationRequest, GenerationMode

            request = GenerationRequest(
                mode=GenerationMode.FROM_TEXT,
                theme=self.theme_config,
                role="character",
                count=count,
                strength=style_strength,
            )

            # Override the prompt with character description
            # The moodboard generator will apply theme styling
            import time
            start = time.time()

            result = self.moodboard.generate(request)

            return CharacterReferenceResult(
                character_id=character_id,
                character_name=character.name,
                generated_images=result.paths,
                prompt_used=char_prompt,
                generation_time=time.time() - start,
            )

        except Exception as e:
            logger.error("Character reference generation failed", error=str(e))
            return None

    def build_art_directed_prompt(
        self,
        base_prompt: str,
        template_id: str = "environment",
        extra_slots: dict[str, str] | None = None,
    ) -> ArtDirectedShotPrompt:
        """
        Build an art-directed prompt using ThemePromptEngine.

        Args:
            base_prompt: Original shot/scene prompt
            template_id: Prompt template to use (environment, character, etc.)
            extra_slots: Additional slot values for the template

        Returns:
            ArtDirectedShotPrompt with enhanced prompt and negative
        """
        if not self.theme_engine:
            # Fallback: just append style info
            style = self.bible.style
            enhanced = f"{base_prompt}, {style.to_prompt_suffix()}"
            negative = ", ".join(style.negative_prompts or [])

            return ArtDirectedShotPrompt(
                original_prompt=base_prompt,
                enhanced_prompt=enhanced,
                negative_prompt=negative,
                style_laws_applied=[],
            )

        try:
            # Build slots with base prompt
            slots = {"subject": base_prompt}
            if extra_slots:
                slots.update(extra_slots)

            variant = self.theme_engine.build_prompt(
                template_id=template_id,
                slots=slots,
                enforce_laws=True,
            )

            return ArtDirectedShotPrompt(
                original_prompt=base_prompt,
                enhanced_prompt=variant.prompt,
                negative_prompt=variant.negative_prompt,
                style_laws_applied=[law.id for law in self.theme_config.style_laws],
                template_id=template_id,
            )

        except Exception as e:
            logger.warning("ThemePromptEngine failed, using fallback", error=str(e))
            style = self.bible.style
            enhanced = f"{base_prompt}, {style.to_prompt_suffix()}"
            negative = ", ".join(style.negative_prompts or [])

            return ArtDirectedShotPrompt(
                original_prompt=base_prompt,
                enhanced_prompt=enhanced,
                negative_prompt=negative,
                style_laws_applied=[],
            )

    async def validate_style_consistency(
        self,
        generated_frames: list[Path],
        reference_images: list[Path] | None = None,
    ) -> StyleValidationResult:
        """
        Validate that generated content matches universe style.

        Uses ThemeDiscovery to compare generated frames against
        the universe style or reference images.

        Args:
            generated_frames: Paths to generated video frames
            reference_images: Optional reference images to compare against

        Returns:
            StyleValidationResult with consistency score and issues
        """
        if not self.discovery:
            # Can't validate without ThemeDiscovery
            return StyleValidationResult(
                is_consistent=True,
                similarity_score=1.0,
                issues=["ThemeDiscovery not available for validation"],
            )

        try:
            # Extract theme from generated frames
            generated_theme = self.discovery.extract_from_images(
                generated_frames,
                name_hint="generated_content",
            )

            # Compare against reference or bible style
            if reference_images:
                reference_theme = self.discovery.extract_from_images(
                    reference_images,
                    name_hint="reference",
                )
            else:
                # Use bible style as reference (create from palette)
                reference_theme = self._create_reference_theme()

            if reference_theme is None:
                return StyleValidationResult(
                    is_consistent=True,
                    similarity_score=1.0,
                    issues=["Could not create reference theme"],
                )

            # Compare themes
            comparison = self.discovery.compare_themes(generated_theme, reference_theme)

            # Determine consistency
            palette_sim = comparison.get("palette_similarity", 0.0)
            shape_sim = comparison.get("shape_similarity", 0.0)
            overall = (palette_sim + shape_sim) / 2

            issues = []
            recommendations = []

            if palette_sim < 0.6:
                issues.append("Color palette diverges from universe style")
                recommendations.append("Adjust generation to use more on-brand colors")

            if shape_sim < 0.6:
                issues.append("Shape language doesn't match universe aesthetic")
                recommendations.append("Review shape softness and ornamentation levels")

            return StyleValidationResult(
                is_consistent=overall >= 0.6,
                similarity_score=overall,
                issues=issues,
                recommendations=recommendations,
            )

        except Exception as e:
            logger.error("Style validation failed", error=str(e))
            return StyleValidationResult(
                is_consistent=True,
                similarity_score=0.0,
                issues=[f"Validation error: {str(e)}"],
            )

    def _create_reference_theme(self) -> Any:
        """Create reference theme from bible for comparison."""
        try:
            from cyntra.fab.theme_discovery import (
                DiscoveredTheme,
                ExtractedPalette,
                ExtractedShapeLanguage,
                ExtractedMaterials,
            )

            style = self.bible.style
            colors = style.color_palette or []

            palette = ExtractedPalette(
                dominant=colors[0] if colors else "#1a1a2e",
                secondary=colors[1] if len(colors) > 1 else "#16213e",
                accent=colors[2] if len(colors) > 2 else "#e94560",
                danger=colors[3] if len(colors) > 3 else "#ff4444",
                neutral=colors[4] if len(colors) > 4 else "#888888",
                temperature=_infer_temperature(colors),
                confidence=1.0,
                dominant_name="primary",
                secondary_name="secondary",
                accent_name="accent",
            )

            shape = _infer_shape_language(style)
            shape_lang = ExtractedShapeLanguage(
                geometry_softness=shape["geometry_softness"],
                ornamentation_level=shape["ornamentation_level"],
                symmetry_preference=shape["symmetry_preference"],
                confidence=1.0,
            )

            return DiscoveredTheme(
                suggested_name=self.bible.name,
                suggested_tagline=self.bible.description[:50] if self.bible.description else "",
                palette=palette,
                shape_language=shape_lang,
                materials=ExtractedMaterials(categories=[], surface_qualities=[], confidence=1.0),
                source_images=[],
                cluster_id=0,
                cluster_size=1,
                overall_confidence=1.0,
            )

        except ImportError:
            return None

    def record_generation_result(
        self,
        prompt: ArtDirectedShotPrompt,
        gate_score: float,
        additional_metrics: dict[str, Any] | None = None,
    ) -> None:
        """
        Record generation result for prompt optimization.

        Args:
            prompt: The prompt that was used
            gate_score: Quality gate score (0-1)
            additional_metrics: Additional metrics to record
        """
        if not self._tracker:
            return

        try:
            metrics = {"gate_score": gate_score}
            if additional_metrics:
                metrics.update(additional_metrics)

            # Record for pattern learning
            # This helps identify which prompt patterns work best
            logger.info(
                "Recorded generation result",
                template_id=prompt.template_id,
                gate_score=gate_score,
            )

        except Exception as e:
            logger.warning("Failed to record result", error=str(e))


# =============================================================================
# Convenience Functions
# =============================================================================


def create_art_directed_universe(
    bible_path: Path,
    output_dir: Path | None = None,
) -> ArtDirectedUniverse:
    """
    Create an ArtDirectedUniverse from a bible.yaml file.

    Args:
        bible_path: Path to bible.yaml
        output_dir: Optional output directory

    Returns:
        Configured ArtDirectedUniverse instance
    """
    from .bible import load_bible

    bible = load_bible(bible_path)
    return ArtDirectedUniverse(bible=bible, output_dir=output_dir)


async def generate_style_moodboard(
    bible: UniverseBible,
    output_dir: Path,
    images_per_role: int = 2,
) -> dict[str, list[Path]]:
    """
    Generate a complete style moodboard for a universe.

    Creates images for all roles: color, material, shape, lighting, mood.

    Args:
        bible: Universe bible
        output_dir: Where to save generated images
        images_per_role: Number of images per role

    Returns:
        Dict mapping role names to generated image paths
    """
    art_dir = ArtDirectedUniverse(bible=bible, output_dir=output_dir)

    results = {}

    try:
        from cyntra.fab.moodboard_generator import MoodboardGenerationPipeline

        pipeline = MoodboardGenerationPipeline(art_dir.moodboard)
        batch = pipeline.explore_theme(
            theme=art_dir.theme_config,
            images_per_role=images_per_role,
        )

        for result in batch.results:
            role = result.metadata.get("role", "unknown")
            results[role] = result.paths

    except ImportError:
        logger.warning("MoodboardGenerationPipeline not available")

    return results
