"""
UI Gate Configuration

Dataclasses and loading for UI gate configurations.
Mirrors the fab gate config structure for consistency.
"""

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml


@dataclass
class CaptureConfig:
    """Screenshot capture settings for determinism."""

    viewport_width: int = 1280
    viewport_height: int = 720
    device_scale_factor: float = 1.0
    color_scheme: str = "light"  # "light" | "dark"
    timezone: str = "UTC"
    disable_animations: bool = True
    wait_for_fonts: bool = True
    wait_for_network_idle: bool = True
    timeout_ms: int = 30000


@dataclass
class TypographyCriticConfig:
    """Typography critic configuration."""

    enabled: bool = True
    banned_fonts: list[str] = field(
        default_factory=lambda: ["Inter", "Roboto", "Arial", "system-ui", "sans-serif"]
    )
    min_hierarchy_ratio: float = 1.25  # Minimum size ratio between heading levels
    min_body_size_px: int = 14
    max_line_length_ch: int = 80


@dataclass
class ColorCriticConfig:
    """Color/accessibility critic configuration."""

    enabled: bool = True
    wcag_level: str = "AA"  # "A" | "AA" | "AAA"
    check_color_blindness: bool = True
    harmony_model: str = "clip"  # "clip" | "rule-based"
    clip_model: str = "ViT-L/14"
    harmony_min: float = 0.60
    # Anti-patterns to detect via CLIP
    anti_patterns: list[str] = field(
        default_factory=lambda: [
            "purple gradient on white background",
            "generic blue tech gradient",
            "rainbow gradient text",
        ]
    )
    anti_pattern_threshold: float = 0.25


@dataclass
class SpacingCriticConfig:
    """Spacing/layout critic configuration."""

    enabled: bool = True
    grid_base_px: int = 4  # 4-point grid (allows 4, 8, 12, 16, 20, 24...)
    grid_adherence_min: float = 0.65
    alignment_tolerance_px: int = 2
    check_visual_rhythm: bool = True


@dataclass
class AccessibilityCriticConfig:
    """Accessibility critic configuration (axe-core based)."""

    enabled: bool = True
    rules: list[str] = field(
        default_factory=lambda: [
            "color-contrast",
            "image-alt",
            "label",
            "link-name",
            "button-name",
        ]
    )
    fail_on_serious: bool = True
    fail_on_moderate: bool = False


@dataclass
class AestheticCriticConfig:
    """
    VLM-based aesthetic critic configuration.

    Uses ensemble of models with calibration techniques for reliability.
    """

    enabled: bool = True

    # Model ensemble (avoid self-preference bias)
    models: list[str] = field(
        default_factory=lambda: ["gpt-4-vision", "claude-3-opus", "gemini-pro-vision"]
    )

    # Self-consistency sampling
    samples_per_model: int = 3
    temperature: float = 0.3  # Low but > 0 for sampling

    # Scoring
    min_score: float = 3.5  # On 1-5 scale
    use_position_swap: bool = True  # Compare A vs B, then B vs A

    # Anchor examples (paths to reference screenshots)
    anchor_good: list[str] = field(default_factory=list)
    anchor_bad: list[str] = field(default_factory=list)

    # Anti-pattern detection via CLIP
    detect_anti_patterns: bool = True
    anti_patterns: list[str] = field(
        default_factory=lambda: [
            "generic AI generated website",
            "Inter font with purple gradient",
            "stock illustration with flat design",
            "cookie cutter template design",
            "overused shadow and blur effects",
        ]
    )


@dataclass
class UICriticConfig:
    """Configuration for a single UI critic."""

    enabled: bool = True
    params: dict[str, Any] = field(default_factory=dict)


@dataclass
class UIDecisionConfig:
    """Gate decision parameters."""

    weights: dict[str, float] = field(
        default_factory=lambda: {
            "typography": 0.20,
            "color": 0.20,
            "spacing": 0.15,
            "accessibility": 0.15,
            "aesthetic": 0.30,
        }
    )
    overall_pass_min: float = 0.70

    # Subscore floors (prevent Goodharting)
    subscore_floors: dict[str, float] = field(
        default_factory=lambda: {
            "typography": 0.50,
            "color": 0.50,
            "accessibility": 0.60,  # Accessibility is non-negotiable
            "aesthetic": 0.45,
        }
    )


@dataclass
class UIIterationConfig:
    """Iteration loop settings."""

    max_iterations: int = 3
    uncertainty_band: float = 0.05


@dataclass
class UIGateConfig:
    """Complete UI gate configuration."""

    gate_config_id: str
    version: str = "1.0.0"
    description: str = ""

    # Capture settings
    capture: CaptureConfig = field(default_factory=CaptureConfig)

    # Individual critic configs
    typography: TypographyCriticConfig = field(default_factory=TypographyCriticConfig)
    color: ColorCriticConfig = field(default_factory=ColorCriticConfig)
    spacing: SpacingCriticConfig = field(default_factory=SpacingCriticConfig)
    accessibility: AccessibilityCriticConfig = field(default_factory=AccessibilityCriticConfig)
    aesthetic: AestheticCriticConfig = field(default_factory=AestheticCriticConfig)

    # Generic critic configs (for extensibility)
    critics: dict[str, UICriticConfig] = field(default_factory=dict)

    # Decision parameters
    decision: UIDecisionConfig = field(default_factory=UIDecisionConfig)
    iteration: UIIterationConfig = field(default_factory=UIIterationConfig)

    # Failure handling
    hard_fail_codes: list[str] = field(
        default_factory=lambda: [
            "TYPOGRAPHY_UNREADABLE",
            "COLOR_WCAG_AAA_FAIL",
            "ACCESSIBILITY_CRITICAL",
            "CAPTURE_FAILED",
            "AESTHETIC_OBVIOUS_AI_SLOP",
        ]
    )

    repair_playbook: dict[str, dict[str, Any]] = field(default_factory=dict)


def load_ui_gate_config(config_path: Path) -> UIGateConfig:
    """
    Load UI gate configuration from YAML file.

    Args:
        config_path: Path to gate config YAML file

    Returns:
        Parsed UIGateConfig object

    Raises:
        FileNotFoundError: If config file doesn't exist
        ValueError: If config is invalid
    """
    if not config_path.exists():
        raise FileNotFoundError(f"UI gate config not found: {config_path}")

    with open(config_path) as f:
        raw = yaml.safe_load(f)

    if not isinstance(raw, dict):
        raise ValueError(f"Invalid config format in {config_path}")

    # Parse capture config
    capture_raw = raw.get("capture", {})
    capture = CaptureConfig(
        viewport_width=capture_raw.get("viewport_width", 1280),
        viewport_height=capture_raw.get("viewport_height", 720),
        device_scale_factor=capture_raw.get("device_scale_factor", 1.0),
        color_scheme=capture_raw.get("color_scheme", "light"),
        timezone=capture_raw.get("timezone", "UTC"),
        disable_animations=capture_raw.get("disable_animations", True),
        wait_for_fonts=capture_raw.get("wait_for_fonts", True),
        wait_for_network_idle=capture_raw.get("wait_for_network_idle", True),
        timeout_ms=capture_raw.get("timeout_ms", 30000),
    )

    # Parse typography config
    typo_raw = raw.get("typography", raw.get("critics", {}).get("typography", {}))
    typography = TypographyCriticConfig(
        enabled=typo_raw.get("enabled", True),
        banned_fonts=typo_raw.get("banned_fonts", TypographyCriticConfig().banned_fonts),
        min_hierarchy_ratio=typo_raw.get("min_hierarchy_ratio", 1.25),
        min_body_size_px=typo_raw.get("min_body_size_px", 14),
        max_line_length_ch=typo_raw.get("max_line_length_ch", 80),
    )

    # Parse color config
    color_raw = raw.get("color", raw.get("critics", {}).get("color", {}))
    color = ColorCriticConfig(
        enabled=color_raw.get("enabled", True),
        wcag_level=color_raw.get("wcag_level", "AA"),
        check_color_blindness=color_raw.get("check_color_blindness", True),
        harmony_model=color_raw.get("harmony_model", "clip"),
        clip_model=color_raw.get("clip_model", "ViT-L/14"),
        harmony_min=color_raw.get("harmony_min", 0.60),
        anti_patterns=color_raw.get("anti_patterns", ColorCriticConfig().anti_patterns),
        anti_pattern_threshold=color_raw.get("anti_pattern_threshold", 0.25),
    )

    # Parse spacing config
    spacing_raw = raw.get("spacing", raw.get("critics", {}).get("spacing", {}))
    spacing = SpacingCriticConfig(
        enabled=spacing_raw.get("enabled", True),
        grid_base_px=spacing_raw.get("grid_base_px", 8),
        grid_adherence_min=spacing_raw.get("grid_adherence_min", 0.70),
        alignment_tolerance_px=spacing_raw.get("alignment_tolerance_px", 2),
        check_visual_rhythm=spacing_raw.get("check_visual_rhythm", True),
    )

    # Parse accessibility config
    a11y_raw = raw.get("accessibility", raw.get("critics", {}).get("accessibility", {}))
    accessibility = AccessibilityCriticConfig(
        enabled=a11y_raw.get("enabled", True),
        rules=a11y_raw.get("rules", AccessibilityCriticConfig().rules),
        fail_on_serious=a11y_raw.get("fail_on_serious", True),
        fail_on_moderate=a11y_raw.get("fail_on_moderate", False),
    )

    # Parse aesthetic config
    aes_raw = raw.get("aesthetic", raw.get("critics", {}).get("aesthetic", {}))
    aesthetic = AestheticCriticConfig(
        enabled=aes_raw.get("enabled", True),
        models=aes_raw.get("models", AestheticCriticConfig().models),
        samples_per_model=aes_raw.get("samples_per_model", 3),
        temperature=aes_raw.get("temperature", 0.3),
        min_score=aes_raw.get("min_score", 3.5),
        use_position_swap=aes_raw.get("use_position_swap", True),
        anchor_good=aes_raw.get("anchor_good", []),
        anchor_bad=aes_raw.get("anchor_bad", []),
        detect_anti_patterns=aes_raw.get("detect_anti_patterns", True),
        anti_patterns=aes_raw.get("anti_patterns", AestheticCriticConfig().anti_patterns),
    )

    # Parse decision config
    decision_raw = raw.get("decision", {})
    decision = UIDecisionConfig(
        weights=decision_raw.get("weights", UIDecisionConfig().weights),
        overall_pass_min=decision_raw.get("overall_pass_min", 0.70),
        subscore_floors=decision_raw.get("subscore_floors", UIDecisionConfig().subscore_floors),
    )

    # Parse iteration config
    iter_raw = raw.get("iteration", {})
    iteration = UIIterationConfig(
        max_iterations=iter_raw.get("max_iterations", 3),
        uncertainty_band=iter_raw.get("uncertainty_band", 0.05),
    )

    return UIGateConfig(
        gate_config_id=raw.get("gate_config_id", config_path.stem),
        version=raw.get("version", "1.0.0"),
        description=raw.get("description", ""),
        capture=capture,
        typography=typography,
        color=color,
        spacing=spacing,
        accessibility=accessibility,
        aesthetic=aesthetic,
        critics=raw.get("critics", {}),
        decision=decision,
        iteration=iteration,
        hard_fail_codes=raw.get("hard_fail_codes", [
            "TYPOGRAPHY_UNREADABLE",
            "COLOR_WCAG_AAA_FAIL",
            "ACCESSIBILITY_CRITICAL",
            "CAPTURE_FAILED",
            "AESTHETIC_OBVIOUS_AI_SLOP",
        ]),
        repair_playbook=raw.get("repair_playbook", {}),
    )


def find_ui_gate_config(gate_config_id: str, search_paths: list[Path] | None = None) -> Path:
    """
    Find UI gate config file by ID.

    Args:
        gate_config_id: Gate configuration identifier (e.g., "ui_aesthetic_v001")
        search_paths: Paths to search for configs

    Returns:
        Path to config file

    Raises:
        FileNotFoundError: If config not found
    """
    if search_paths is None:
        search_paths = [Path("fab/gates"), Path(".ui-gates")]

        # Search upwards from CWD
        cwd = Path.cwd().resolve()
        for parent in [cwd, *cwd.parents]:
            search_paths.append(parent / "fab" / "gates")
            search_paths.append(parent / "apps" / "desktop" / "fab" / "gates")

        # De-duplicate
        seen: set[Path] = set()
        search_paths = [p for p in search_paths if not (p in seen or seen.add(p))]

    for base_path in search_paths:
        config_path = base_path / f"{gate_config_id}.yaml"
        if config_path.exists():
            return config_path

    raise FileNotFoundError(f"UI gate config '{gate_config_id}' not found in: {search_paths}")
