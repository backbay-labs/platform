"""
Theme Configuration Loading and Validation.

Loads and validates theme.yaml files according to the Fab Art Direction schema.
Provides typed access to theme properties and helper methods for asset generation.
"""

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml


@dataclass
class ColorSlot:
    """A color slot in the theme palette."""

    hex: str
    name: str
    usage_min_pct: float | None = None

    @property
    def rgb(self) -> tuple[int, int, int]:
        """Convert hex to RGB tuple."""
        h = self.hex.lstrip("#")
        return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))  # type: ignore

    @property
    def rgb_normalized(self) -> tuple[float, float, float]:
        """Convert hex to normalized RGB (0-1 range)."""
        r, g, b = self.rgb
        return (r / 255.0, g / 255.0, b / 255.0)


@dataclass
class Material:
    """A material in the theme's canonical set."""

    id: str
    category: str
    description: str
    pbr_reference: str | None = None


@dataclass
class StyleLaw:
    """An enforceable style law."""

    id: str
    type: str  # always, never, prefer, avoid
    rule: str
    check: str | None = None
    enforcement: str = "prompt"  # gate, prompt, review
    severity: str = "soft"  # hard, soft
    examples: list[str] = field(default_factory=list)

    @property
    def is_gate_enforced(self) -> bool:
        """Check if this law is enforced by a gate."""
        return self.enforcement == "gate"

    @property
    def is_hard(self) -> bool:
        """Check if this is a hard (blocking) law."""
        return self.severity == "hard"


@dataclass
class Palette:
    """Theme color palette."""

    dominant: ColorSlot
    secondary: ColorSlot
    accent: ColorSlot
    danger: ColorSlot
    neutral: ColorSlot
    contrast_target: str
    saturation_band: tuple[float, float]
    temperature: str

    def all_colors(self) -> list[ColorSlot]:
        """Return all color slots."""
        return [self.dominant, self.secondary, self.accent, self.danger, self.neutral]

    def get_by_name(self, name: str) -> ColorSlot | None:
        """Get color slot by attribute name."""
        return getattr(self, name, None)


@dataclass
class ShapeLanguage:
    """Theme shape language constraints."""

    geometry_softness: float
    ornamentation_level: float
    symmetry_preference: float
    silhouette_density: str
    edge_language: str
    motifs_primary: str
    motifs_secondary: str | None = None
    motifs_tertiary: str | None = None
    motifs_avoid: list[str] = field(default_factory=list)


@dataclass
class Atmosphere:
    """Lighting atmosphere settings."""

    fog_density: float
    volumetrics: bool
    god_rays: bool
    haze_color: str | None = None


@dataclass
class Lighting:
    """Theme lighting configuration."""

    rig_type: str
    key_light_intensity: float
    fill_ratio: float
    atmosphere: Atmosphere


@dataclass
class FinishRules:
    """Material finish rules."""

    default_roughness: float
    gloss_allowance: float
    matte_preference: bool


@dataclass
class WearLevel:
    """Material wear level configuration."""

    base: str
    variance: float


class ThemeConfig:
    """Parsed and validated theme configuration."""

    def __init__(self, config_path: Path):
        """Load and validate theme.yaml."""
        self.config_path = config_path
        self.theme_dir = config_path.parent

        # Load YAML
        with open(config_path) as f:
            self.raw_config = yaml.safe_load(f)

        # Validate against schema
        self._validate_schema()

        # Parse required fields
        self.schema_version = self.raw_config["schema_version"]
        self.theme_id = self.raw_config["theme_id"]
        self.theme_version = self.raw_config["theme_version"]
        self.extends = self.raw_config.get("extends")

        # Parse identity
        identity = self.raw_config["identity"]
        self.name = identity["name"]
        self.tagline = identity.get("tagline", "")
        self.description = identity.get("description", "")
        self.tags = identity.get("tags", [])
        self.era_signal = identity["era_signal"]
        self.myth_level = identity["myth_level"]
        self.culture_signal = identity.get("culture_signal")

        # Parse shape language
        self.shape_language = self._parse_shape_language()

        # Parse materials
        self.materials = self._parse_materials()
        self.finish_rules = self._parse_finish_rules()
        self.wear_level = self._parse_wear_level()

        # Parse palette
        self.palette = self._parse_palette()

        # Parse lighting
        self.lighting = self._parse_lighting()

        # Parse style laws
        self.style_laws = self._parse_style_laws()

        # Optional sections
        self.camera = self.raw_config.get("camera", {})
        self.realism = self.raw_config.get("realism", {})
        self.budgets = self.raw_config.get("budgets", {})
        self.gates = self.raw_config.get("gates", {})
        self.seeds = self.raw_config.get("seeds", {})

    def _validate_schema(self):
        """Validate configuration against JSON schema."""
        schema_path = (
            Path(__file__).parent.parent.parent.parent.parent
            / "schemas"
            / "fab"
            / "art-direction"
            / "theme.schema.json"
        )

        if not schema_path.exists():
            # Fallback to basic validation
            self._basic_validation()
            return

        with open(schema_path) as f:
            schema = json.load(f)

        try:
            import jsonschema

            jsonschema.validate(instance=self.raw_config, schema=schema)
        except ImportError:
            self._basic_validation()

    def _basic_validation(self):
        """Basic validation when jsonschema not available."""
        required = [
            "schema_version",
            "theme_id",
            "theme_version",
            "identity",
            "shape_language",
            "materials",
            "palette",
            "lighting",
            "style_laws",
        ]
        for field in required:
            if field not in self.raw_config:
                raise ValueError(f"Missing required field: {field}")

    def _parse_shape_language(self) -> ShapeLanguage:
        """Parse shape language section."""
        sl = self.raw_config["shape_language"]
        motifs = sl.get("motifs", {})
        return ShapeLanguage(
            geometry_softness=sl["geometry_softness"],
            ornamentation_level=sl["ornamentation_level"],
            symmetry_preference=sl["symmetry_preference"],
            silhouette_density=sl["silhouette_density"],
            edge_language=sl["edge_language"],
            motifs_primary=motifs.get("primary", ""),
            motifs_secondary=motifs.get("secondary"),
            motifs_tertiary=motifs.get("tertiary"),
            motifs_avoid=motifs.get("avoid", []),
        )

    def _parse_materials(self) -> list[Material]:
        """Parse canonical material set."""
        materials_cfg = self.raw_config["materials"]
        canonical = materials_cfg.get("canonical_set", [])
        return [
            Material(
                id=m["id"],
                category=m["category"],
                description=m["description"],
                pbr_reference=m.get("pbr_reference"),
            )
            for m in canonical
        ]

    def _parse_finish_rules(self) -> FinishRules:
        """Parse material finish rules."""
        fr = self.raw_config["materials"].get("finish_rules", {})
        return FinishRules(
            default_roughness=fr.get("default_roughness", 0.5),
            gloss_allowance=fr.get("gloss_allowance", 0.3),
            matte_preference=fr.get("matte_preference", True),
        )

    def _parse_wear_level(self) -> WearLevel:
        """Parse wear level configuration."""
        wl = self.raw_config["materials"].get("wear_level", {})
        return WearLevel(
            base=wl.get("base", "used"),
            variance=wl.get("variance", 0.2),
        )

    def _parse_palette(self) -> Palette:
        """Parse color palette."""
        pal = self.raw_config["palette"]

        def parse_color(data: dict) -> ColorSlot:
            return ColorSlot(
                hex=data["hex"],
                name=data["name"],
                usage_min_pct=data.get("usage_min_pct"),
            )

        sat_band = pal.get("saturation_band", [0.0, 1.0])
        return Palette(
            dominant=parse_color(pal["dominant"]),
            secondary=parse_color(pal["secondary"]),
            accent=parse_color(pal["accent"]),
            danger=parse_color(pal["danger"]),
            neutral=parse_color(pal["neutral"]),
            contrast_target=pal["contrast_target"],
            saturation_band=(sat_band[0], sat_band[1]),
            temperature=pal["temperature"],
        )

    def _parse_lighting(self) -> Lighting:
        """Parse lighting configuration."""
        lt = self.raw_config["lighting"]
        atm = lt.get("atmosphere", {})
        return Lighting(
            rig_type=lt["rig_type"],
            key_light_intensity=lt["key_light_intensity"],
            fill_ratio=lt["fill_ratio"],
            atmosphere=Atmosphere(
                fog_density=atm.get("fog_density", 0.0),
                volumetrics=atm.get("volumetrics", False),
                god_rays=atm.get("god_rays", False),
                haze_color=atm.get("haze_color"),
            ),
        )

    def _parse_style_laws(self) -> list[StyleLaw]:
        """Parse style laws."""
        laws = self.raw_config.get("style_laws", [])
        return [
            StyleLaw(
                id=law["id"],
                type=law["type"],
                rule=law["rule"],
                check=law.get("check"),
                enforcement=law.get("enforcement", "prompt"),
                severity=law.get("severity", "soft"),
                examples=law.get("examples", []),
            )
            for law in laws
        ]

    # --- Helper Methods ---

    def get_material(self, material_id: str) -> Material | None:
        """Get material by ID."""
        for m in self.materials:
            if m.id == material_id:
                return m
        return None

    def get_materials_by_category(self, category: str) -> list[Material]:
        """Get all materials in a category."""
        return [m for m in self.materials if m.category == category]

    def get_style_law(self, law_id: str) -> StyleLaw | None:
        """Get style law by ID."""
        for law in self.style_laws:
            if law.id == law_id:
                return law
        return None

    def get_gate_enforced_laws(self) -> list[StyleLaw]:
        """Get all laws that are gate-enforced."""
        return [law for law in self.style_laws if law.is_gate_enforced]

    def get_hard_laws(self) -> list[StyleLaw]:
        """Get all hard (blocking) laws."""
        return [law for law in self.style_laws if law.is_hard]

    def get_master_seed(self) -> int:
        """Get master seed for determinism."""
        return self.seeds.get("master_seed", 42)

    def get_derived_seed(self, name: str) -> int:
        """Get a derived seed by name."""
        derived = self.seeds.get("derived_seeds", {})
        return derived.get(name, self.get_master_seed())

    def get_budget(self, asset_class: str) -> dict[str, Any]:
        """Get budget for an asset class."""
        by_class = self.budgets.get("by_asset_class", {})
        return by_class.get(asset_class, {})

    def get_realism_target(self) -> str:
        """Get realism target."""
        return self.realism.get("target", "stylized_pbr")

    def is_photoreal(self) -> bool:
        """Check if theme targets photoreal rendering."""
        return self.get_realism_target() == "photoreal"

    def get_moodboard_dir(self) -> Path:
        """Get path to moodboards directory."""
        return self.theme_dir / "moodboards"

    def to_prompt_context(self) -> str:
        """
        Generate a text summary suitable for injection into generation prompts.

        Returns:
            Formatted string describing the theme constraints.
        """
        lines = [
            f"# Theme: {self.name}",
            f"Tagline: {self.tagline}",
            "",
            "## Shape Language",
            f"- Geometry: {'Soft/organic' if self.shape_language.geometry_softness > 0.5 else 'Hard/angular'}",
            f"- Ornamentation: {'Ornate' if self.shape_language.ornamentation_level > 0.5 else 'Minimal'}",
            f"- Symmetry: {'High' if self.shape_language.symmetry_preference > 0.7 else 'Moderate' if self.shape_language.symmetry_preference > 0.3 else 'Low'}",
            f"- Primary motif: {self.shape_language.motifs_primary}",
        ]

        if self.shape_language.motifs_avoid:
            lines.append(f"- Avoid: {', '.join(self.shape_language.motifs_avoid)}")

        lines.extend(
            [
                "",
                "## Color Palette",
                f"- Dominant: {self.palette.dominant.name} ({self.palette.dominant.hex})",
                f"- Secondary: {self.palette.secondary.name} ({self.palette.secondary.hex})",
                f"- Accent: {self.palette.accent.name} ({self.palette.accent.hex})",
                f"- Temperature: {self.palette.temperature}",
                f"- Contrast: {self.palette.contrast_target}",
                "",
                "## Materials",
            ]
        )

        for mat in self.materials[:6]:  # Top 6 materials
            lines.append(f"- {mat.id}: {mat.description}")

        lines.extend(
            [
                "",
                "## Lighting",
                f"- Rig: {self.lighting.rig_type}",
                f"- Volumetrics: {'Yes' if self.lighting.atmosphere.volumetrics else 'No'}",
                f"- God rays: {'Yes' if self.lighting.atmosphere.god_rays else 'No'}",
                "",
                "## Style Laws (MUST FOLLOW)",
            ]
        )

        for law in self.get_hard_laws():
            lines.append(f"- {law.type.upper()}: {law.rule}")

        return "\n".join(lines)


def load_theme(theme_path: Path) -> ThemeConfig:
    """
    Load theme configuration from directory or theme.yaml file.

    Args:
        theme_path: Path to theme directory or theme.yaml file

    Returns:
        Validated ThemeConfig instance
    """
    config_file = theme_path / "theme.yaml" if theme_path.is_dir() else theme_path

    if not config_file.exists():
        raise FileNotFoundError(f"Theme config not found: {config_file}")

    return ThemeConfig(config_file)


def load_theme_by_id(theme_id: str, themes_dir: Path | None = None) -> ThemeConfig:
    """
    Load theme by ID from the themes directory.

    Args:
        theme_id: Theme identifier (e.g., "cyntra_sigil")
        themes_dir: Optional override for themes directory

    Returns:
        Validated ThemeConfig instance
    """
    if themes_dir is None:
        # Default to fab/themes relative to project root
        themes_dir = Path(__file__).parent.parent.parent.parent.parent.parent / "fab" / "themes"

    theme_path = themes_dir / theme_id
    if not theme_path.exists():
        raise FileNotFoundError(f"Theme not found: {theme_id} (looked in {themes_dir})")

    return load_theme(theme_path)


def list_available_themes(themes_dir: Path | None = None) -> list[str]:
    """
    List all available theme IDs.

    Args:
        themes_dir: Optional override for themes directory

    Returns:
        List of theme IDs
    """
    if themes_dir is None:
        themes_dir = Path(__file__).parent.parent.parent.parent.parent.parent / "fab" / "themes"

    if not themes_dir.exists():
        return []

    return [
        d.name
        for d in themes_dir.iterdir()
        if d.is_dir() and (d / "theme.yaml").exists()
    ]
