"""
Cockpit schema definitions.

A cockpit is a user-facing development environment that bundles:
- Workcell template (what files are visible)
- Skill network (what skills are available)
- Knowledge base (learned context paths)
- Routing rules (toolchain preferences)
- Optional UI configuration
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any, Literal

import yaml


class UIType(str, Enum):
    """Type of UI for a cockpit."""

    NONE = "none"  # CLI only
    TAURI = "tauri"  # Desktop app
    WEB = "web"  # Web interface
    TERMINAL = "terminal"  # TUI


class GpuBackendPolicy(str, Enum):
    """Backend selection policy for GPU workloads."""

    CHEAPEST = "cheapest"
    FASTEST = "fastest"
    BALANCED = "balanced"
    PINNED = "pinned"


@dataclass
class SkillConfig:
    """Configuration for skills available in a cockpit."""

    # Core skills always available
    core: list[str] = field(default_factory=list)

    # Optional skills that can be enabled
    optional: list[str] = field(default_factory=list)

    # Skills explicitly disabled
    disabled: list[str] = field(default_factory=list)

    # Custom skill paths (for user-defined skills)
    custom_paths: list[str] = field(default_factory=list)


@dataclass
class KnowledgeConfig:
    """Configuration for knowledge base in a cockpit."""

    # Paths to learned context directories
    paths: list[str] = field(default_factory=list)

    # Whether to inherit from parent cockpit
    inherit: bool = True

    # Maximum context tokens to inject
    max_tokens: int = 4000

    # Priority for knowledge sources (higher = more important)
    priorities: dict[str, int] = field(default_factory=dict)


@dataclass
class RoutingConfig:
    """Configuration for task routing in a cockpit."""

    # Default toolchain for tasks
    default_toolchain: str = "claude"

    # Toolchain preferences by task type
    toolchain_preferences: dict[str, str] = field(default_factory=dict)

    # Speculation settings
    speculation_enabled: bool = True
    speculation_threshold: Literal["low", "medium", "high"] = "medium"

    # Maximum concurrent workcells
    max_concurrent: int = 2


@dataclass
class ResourcesConfig:
    """Resource allocation for shared GPU pools."""

    gpu_pool: str | None = None
    gpu_share: float | None = None
    max_concurrent: int | None = None
    max_gpu_hours_per_day: float | None = None
    priority: int | None = None
    gpu_backends: list[str] = field(default_factory=list)
    gpu_backend_policy: GpuBackendPolicy | None = None

    def __post_init__(self) -> None:
        if self.gpu_share is not None and not (0.0 <= self.gpu_share <= 1.0):
            raise ValueError("gpu_share must be between 0.0 and 1.0")
        if self.max_concurrent is not None and self.max_concurrent < 0:
            raise ValueError("max_concurrent must be >= 0")
        if self.max_gpu_hours_per_day is not None and self.max_gpu_hours_per_day < 0:
            raise ValueError("max_gpu_hours_per_day must be >= 0")
        if self.priority is not None and self.priority < 0:
            raise ValueError("priority must be >= 0")
        if self.gpu_backend_policy is not None and not isinstance(
            self.gpu_backend_policy, GpuBackendPolicy
        ):
            raise ValueError("gpu_backend_policy must be a valid policy enum")


@dataclass
class UIConfig:
    """Configuration for cockpit UI."""

    type: UIType = UIType.NONE

    # For tauri/web: entry point
    entry_point: str | None = None

    # Custom theme
    theme: str | None = None

    # Window settings (for desktop)
    width: int = 1200
    height: int = 800


@dataclass
class CockpitConfig:
    """Full configuration for a cockpit."""

    # Identity
    id: str
    name: str
    description: str = ""
    version: str = "1.0.0"

    # Base workcell template
    workcell_template: str = "full"

    # Skills
    skills: SkillConfig = field(default_factory=SkillConfig)

    # Knowledge base
    knowledge: KnowledgeConfig = field(default_factory=KnowledgeConfig)

    # Routing
    routing: RoutingConfig = field(default_factory=RoutingConfig)

    # Resources
    resources: ResourcesConfig = field(default_factory=ResourcesConfig)

    # UI
    ui: UIConfig = field(default_factory=UIConfig)

    # Inheritance
    extends: str | None = None

    # Tags for discovery
    tags: list[str] = field(default_factory=list)

    # Author info (for shared cockpits)
    author: str | None = None
    repository: str | None = None


@dataclass
class Cockpit:
    """
    A cockpit instance with resolved configuration.

    This is the runtime representation of a cockpit,
    with all inheritance resolved and paths expanded.
    """

    config: CockpitConfig
    source_path: Path | None = None  # Where the cockpit was loaded from

    # Resolved paths
    template_path: Path | None = None
    knowledge_paths: list[Path] = field(default_factory=list)
    skill_paths: list[Path] = field(default_factory=list)

    # Active state
    active_workcell: Path | None = None
    session_id: str | None = None

    @property
    def id(self) -> str:
        return self.config.id

    @property
    def name(self) -> str:
        return self.config.name

    @classmethod
    def from_yaml(cls, path: Path) -> Cockpit:
        """Load a cockpit from a YAML file."""
        with open(path, encoding="utf-8") as f:
            data = yaml.safe_load(f)

        # Parse nested configs
        skills_data = data.pop("skills", {})
        skills = SkillConfig(
            core=skills_data.get("core", []),
            optional=skills_data.get("optional", []),
            disabled=skills_data.get("disabled", []),
            custom_paths=skills_data.get("custom_paths", []),
        )

        knowledge_data = data.pop("knowledge", {})
        knowledge = KnowledgeConfig(
            paths=knowledge_data.get("paths", []),
            inherit=knowledge_data.get("inherit", True),
            max_tokens=knowledge_data.get("max_tokens", 4000),
            priorities=knowledge_data.get("priorities", {}),
        )

        routing_data = data.pop("routing", {})
        routing = RoutingConfig(
            default_toolchain=routing_data.get("default_toolchain", "claude"),
            toolchain_preferences=routing_data.get("toolchain_preferences", {}),
            speculation_enabled=routing_data.get("speculation_enabled", True),
            speculation_threshold=routing_data.get("speculation_threshold", "medium"),
            max_concurrent=routing_data.get("max_concurrent", 2),
        )

        resources_data = data.pop("resources", {})
        resources = ResourcesConfig(
            gpu_pool=resources_data.get("gpu_pool"),
            gpu_share=resources_data.get("gpu_share"),
            max_concurrent=resources_data.get("max_concurrent"),
            max_gpu_hours_per_day=resources_data.get("max_gpu_hours_per_day"),
            priority=resources_data.get("priority"),
            gpu_backends=resources_data.get("gpu_backends", []),
            gpu_backend_policy=GpuBackendPolicy(resources_data["gpu_backend_policy"])
            if resources_data.get("gpu_backend_policy")
            else None,
        )

        ui_data = data.pop("ui", {})
        ui = UIConfig(
            type=UIType(ui_data.get("type", "none")),
            entry_point=ui_data.get("entry_point"),
            theme=ui_data.get("theme"),
            width=ui_data.get("width", 1200),
            height=ui_data.get("height", 800),
        )

        config = CockpitConfig(
            skills=skills,
            knowledge=knowledge,
            routing=routing,
            resources=resources,
            ui=ui,
            **data,
        )

        return cls(config=config, source_path=path)

    def to_yaml(self) -> str:
        """Serialize cockpit to YAML."""
        data = {
            "id": self.config.id,
            "name": self.config.name,
            "description": self.config.description,
            "version": self.config.version,
            "workcell_template": self.config.workcell_template,
            "skills": {
                "core": self.config.skills.core,
                "optional": self.config.skills.optional,
                "disabled": self.config.skills.disabled,
                "custom_paths": self.config.skills.custom_paths,
            },
            "knowledge": {
                "paths": self.config.knowledge.paths,
                "inherit": self.config.knowledge.inherit,
                "max_tokens": self.config.knowledge.max_tokens,
                "priorities": self.config.knowledge.priorities,
            },
            "routing": {
                "default_toolchain": self.config.routing.default_toolchain,
                "toolchain_preferences": self.config.routing.toolchain_preferences,
                "speculation_enabled": self.config.routing.speculation_enabled,
                "speculation_threshold": self.config.routing.speculation_threshold,
                "max_concurrent": self.config.routing.max_concurrent,
            },
            "resources": {
                "gpu_pool": self.config.resources.gpu_pool,
                "gpu_share": self.config.resources.gpu_share,
                "max_concurrent": self.config.resources.max_concurrent,
                "max_gpu_hours_per_day": self.config.resources.max_gpu_hours_per_day,
                "priority": self.config.resources.priority,
                "gpu_backends": self.config.resources.gpu_backends,
                "gpu_backend_policy": (
                    self.config.resources.gpu_backend_policy.value
                    if self.config.resources.gpu_backend_policy
                    else None
                ),
            },
            "ui": {
                "type": self.config.ui.type.value,
                "entry_point": self.config.ui.entry_point,
                "theme": self.config.ui.theme,
            },
            "tags": self.config.tags,
        }

        if self.config.extends:
            data["extends"] = self.config.extends
        if self.config.author:
            data["author"] = self.config.author
        if self.config.repository:
            data["repository"] = self.config.repository

        return yaml.dump(data, default_flow_style=False, sort_keys=False)

    def get_available_skills(self) -> list[str]:
        """Get list of all available skills (core + optional - disabled)."""
        available = set(self.config.skills.core + self.config.skills.optional)
        available -= set(self.config.skills.disabled)
        return sorted(available)

    def is_skill_enabled(self, skill_id: str) -> bool:
        """Check if a skill is enabled in this cockpit."""
        if skill_id in self.config.skills.disabled:
            return False
        return skill_id in self.config.skills.core or skill_id in self.config.skills.optional
