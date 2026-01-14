"""
Cockpit Schema v2 - Full-featured cockpit definitions.

A cockpit defines:
- What the agent SEES (scope)
- What the agent CAN DO (skills)
- What the agent KNOWS (knowledge)
- How the agent BEHAVES (routing, personality)
- How the user INTERACTS (ui)
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any, Literal

import yaml


# =============================================================================
# Enums
# =============================================================================


class ScopeMode(str, Enum):
    """How files are selected for the cockpit."""

    SPARSE = "sparse"  # Git sparse checkout
    FULL = "full"  # Full repository
    VIRTUAL = "virtual"  # Virtual filesystem


class SymlinkMode(str, Enum):
    """Symlink access mode."""

    READONLY = "readonly"
    READWRITE = "readwrite"


class OverrideStrategy(str, Enum):
    """How to merge inherited values."""

    MERGE = "merge"  # Combine parent and child
    REPLACE = "replace"  # Child replaces parent
    EXTEND = "extend"  # Child extends parent list


class SkillType(str, Enum):
    """Type of skill."""

    PROMPT = "prompt"  # Prompt template
    TOOL = "tool"  # External tool
    AGENT = "agent"  # Sub-agent
    COMPOSITE = "composite"  # Multi-step orchestration


class KnowledgeSource(str, Enum):
    """Source of dynamic knowledge."""

    LEARNED_CONTEXT = "learned_context"
    CODEBASE_INDEX = "codebase_index"
    SEMANTIC_SEARCH = "semantic_search"


class InjectionStrategy(str, Enum):
    """Strategy for knowledge injection."""

    PRIORITY_THEN_RECENCY = "priority_then_recency"
    ROUND_ROBIN = "round_robin"
    SEMANTIC = "semantic"


class SpeculationThreshold(str, Enum):
    """When to enable speculation."""

    NEVER = "never"
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    ALWAYS = "always"


class VoteStrategy(str, Enum):
    """How to pick winner in speculation."""

    BEST_PASSING = "best_passing"
    CONSENSUS = "consensus"
    FASTEST = "fastest"


class PersonalityStyle(str, Enum):
    """Communication style."""

    PROFESSIONAL = "professional"
    CASUAL = "casual"
    TERSE = "terse"
    VERBOSE = "verbose"


class RiskTolerance(str, Enum):
    """Risk tolerance level."""

    CONSERVATIVE = "conservative"
    MODERATE = "moderate"
    AGGRESSIVE = "aggressive"


class AutonomyLevel(str, Enum):
    """Agent autonomy level."""

    LOW = "low"  # Ask before everything
    MEDIUM = "medium"  # Ask for important decisions
    HIGH = "high"  # Mostly autonomous
    FULL = "full"  # Fully autonomous


class GpuBackendPolicy(str, Enum):
    """Backend selection policy for GPU workloads."""

    CHEAPEST = "cheapest"
    FASTEST = "fastest"
    BALANCED = "balanced"
    PINNED = "pinned"


class UIType(str, Enum):
    """UI surface type."""

    NONE = "none"
    TERMINAL = "terminal"
    WEB = "web"
    TAURI = "tauri"


class SecretSourceType(str, Enum):
    """Where secrets come from."""

    ENV = "env"
    KEYCHAIN = "keychain"
    FILE = "file"
    VAULT = "vault"


class TestType(str, Enum):
    """Type of smoke test."""

    SKILL_CHECK = "skill_check"
    COMMAND = "command"
    SECRET_CHECK = "secret_check"
    FILE_EXISTS = "file_exists"


# =============================================================================
# Scope Configuration
# =============================================================================


@dataclass
class SymlinkConfig:
    """Symlink for shared directories."""

    path: str  # Path in workcell
    target: str  # Target path (supports ${REPO_ROOT})
    mode: SymlinkMode = SymlinkMode.READONLY


@dataclass
class VirtualFileConfig:
    """Virtual file generated at runtime."""

    path: str  # Path in workcell
    generator: str  # Generator ID
    args: dict[str, Any] = field(default_factory=dict)


@dataclass
class ScopeConfig:
    """Filesystem scope configuration."""

    mode: ScopeMode = ScopeMode.SPARSE

    # Patterns to include (git sparse-checkout syntax)
    include: list[str] = field(default_factory=list)

    # Patterns to exclude
    exclude: list[str] = field(default_factory=lambda: [
        "**/__pycache__/",
        "**/*.pyc",
        "**/node_modules/",
        "**/.git/",
    ])

    # Symlinks for large directories
    symlinks: list[SymlinkConfig] = field(default_factory=list)

    # Virtual files
    virtual: list[VirtualFileConfig] = field(default_factory=list)


# =============================================================================
# Skills Configuration
# =============================================================================


@dataclass
class SkillRef:
    """Reference to a skill with optional config."""

    id: str
    config: dict[str, Any] = field(default_factory=dict)
    enabled: bool = True


@dataclass
class SkillBundle:
    """Group of related skills."""

    id: str
    name: str = ""
    description: str = ""
    skills: list[str] = field(default_factory=list)
    config: dict[str, Any] = field(default_factory=dict)


@dataclass
class CustomSkillDef:
    """Custom skill defined in cockpit."""

    path: str  # Path to skill YAML


@dataclass
class SkillsConfig:
    """Skills configuration."""

    # Core skills (always available)
    core: list[SkillRef] = field(default_factory=list)

    # Optional skills (user can enable/disable)
    optional: list[SkillRef] = field(default_factory=list)

    # Skill bundles
    bundles: list[SkillBundle] = field(default_factory=list)

    # Custom skills
    custom: list[CustomSkillDef] = field(default_factory=list)


# =============================================================================
# Knowledge Configuration
# =============================================================================


@dataclass
class StaticKnowledge:
    """Static knowledge file."""

    path: str
    priority: int = 50  # Higher = injected first
    max_tokens: int = 2000


@dataclass
class DynamicKnowledge:
    """Dynamic knowledge source."""

    source: KnowledgeSource
    paths: list[str] = field(default_factory=list)
    max_tokens: int = 2000
    recency_weight: float = 0.5  # Weight for recent items
    query_budget: int = 5  # For search sources


@dataclass
class GeneratedKnowledge:
    """Knowledge generated at session start."""

    id: str
    generator: str
    args: dict[str, Any] = field(default_factory=dict)
    cache_ttl: int = 3600  # Seconds


@dataclass
class KnowledgeConfig:
    """Knowledge configuration."""

    # Static files
    static: list[StaticKnowledge] = field(default_factory=list)

    # Dynamic sources
    dynamic: list[DynamicKnowledge] = field(default_factory=list)

    # Generated knowledge
    generated: list[GeneratedKnowledge] = field(default_factory=list)

    # Total token budget
    total_budget: int = 8000

    # Injection strategy
    strategy: InjectionStrategy = InjectionStrategy.PRIORITY_THEN_RECENCY


# =============================================================================
# Routing Configuration
# =============================================================================


@dataclass
class ModelConfig:
    """Model preferences."""

    default: str = "claude-sonnet-4-20250514"
    complex: str = "claude-opus-4-20250514"
    fast: str = "claude-haiku-3-5-20250620"


@dataclass
class TaskMatcher:
    """Matcher for task routing."""

    tags: list[str] = field(default_factory=list)
    domain: str | None = None
    risk: str | None = None  # low, medium, high
    size: str | None = None  # small, medium, large


@dataclass
class TaskRoute:
    """Routing rule for tasks."""

    match: TaskMatcher
    toolchain: str = "claude"
    model: str | None = None  # None = use default
    speculate: bool = False
    speculate_count: int = 2


@dataclass
class SpeculationConfig:
    """Speculation settings."""

    enabled: bool = True
    threshold: SpeculationThreshold = SpeculationThreshold.MEDIUM
    max_parallel: int = 3
    vote_strategy: VoteStrategy = VoteStrategy.BEST_PASSING


@dataclass
class LimitsConfig:
    """Rate limiting."""

    max_concurrent_workcells: int = 2
    max_api_calls_per_hour: int = 100
    max_tokens_per_task: int = 50000


@dataclass
class RoutingConfig:
    """Routing configuration."""

    default_toolchain: str = "claude"
    models: ModelConfig = field(default_factory=ModelConfig)
    task_routing: list[TaskRoute] = field(default_factory=list)
    speculation: SpeculationConfig = field(default_factory=SpeculationConfig)
    limits: LimitsConfig = field(default_factory=LimitsConfig)


# =============================================================================
# Personality Configuration
# =============================================================================


@dataclass
class BehaviorsConfig:
    """Agent behaviors."""

    auto_commit: bool = False
    auto_test: bool = True
    ask_before_delete: bool = True
    prefer_edit_over_write: bool = True


@dataclass
class PersonalityConfig:
    """Personality configuration."""

    style: PersonalityStyle = PersonalityStyle.PROFESSIONAL
    risk_tolerance: RiskTolerance = RiskTolerance.MODERATE
    autonomy: AutonomyLevel = AutonomyLevel.HIGH
    system_prompt_additions: str = ""
    behaviors: BehaviorsConfig = field(default_factory=BehaviorsConfig)


# =============================================================================
# Environment Configuration
# =============================================================================


@dataclass
class RequiredTool:
    """Required tool specification."""

    name: str
    version: str = ""  # e.g., ">=3.11"
    optional: bool = False


@dataclass
class EnvironmentConfig:
    """Environment configuration."""

    # Required tools
    required_tools: list[RequiredTool] = field(default_factory=list)

    # Setup commands (run once)
    setup: list[str] = field(default_factory=list)

    # Activation commands (run each session)
    activate: list[str] = field(default_factory=list)

    # Environment variables
    variables: dict[str, str] = field(default_factory=dict)


# =============================================================================
# Resources Configuration
# =============================================================================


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


# =============================================================================
# Secrets Configuration
# =============================================================================


@dataclass
class SecretSource:
    """Secret source configuration."""

    type: SecretSourceType
    path: str | None = None  # For file source
    encrypted: bool = False


@dataclass
class SecretPolicy:
    """Secret injection policy."""

    inject_to_env: bool = True
    inject_to_files: bool = False
    audit_access: bool = True


@dataclass
class SecretsConfig:
    """Secrets configuration."""

    sources: list[SecretSource] = field(default_factory=lambda: [
        SecretSource(type=SecretSourceType.ENV)
    ])
    required: list[str] = field(default_factory=list)
    optional: list[str] = field(default_factory=list)
    policy: SecretPolicy = field(default_factory=SecretPolicy)


# =============================================================================
# UI Configuration
# =============================================================================


@dataclass
class TerminalUIConfig:
    """Terminal UI settings."""

    theme: str = "dark"
    show_progress: bool = True
    show_token_usage: bool = True
    show_cost: bool = True


@dataclass
class KeybindingsConfig:
    """Keybindings."""

    cancel: str = "ctrl+c"
    approve: str = "enter"
    reject: str = "escape"
    toggle_verbose: str = "ctrl+v"


@dataclass
class UIConfig:
    """UI configuration."""

    type: UIType = UIType.TERMINAL
    entry_point: str | None = None
    terminal: TerminalUIConfig = field(default_factory=TerminalUIConfig)
    keybindings: KeybindingsConfig = field(default_factory=KeybindingsConfig)


# =============================================================================
# Testing Configuration
# =============================================================================


@dataclass
class SmokeTest:
    """Smoke test definition."""

    name: str
    type: TestType
    skills: list[str] = field(default_factory=list)  # For skill_check
    command: str = ""  # For command
    secrets: list[str] = field(default_factory=list)  # For secret_check
    path: str = ""  # For file_exists


@dataclass
class BenchmarkConfig:
    """Benchmark configuration."""

    scenarios: list[str] = field(default_factory=list)
    min_pass_rate: float = 0.7
    timeout_minutes: int = 60


@dataclass
class TestingConfig:
    """Testing configuration."""

    smoke: list[SmokeTest] = field(default_factory=list)
    benchmarks: BenchmarkConfig = field(default_factory=BenchmarkConfig)


# =============================================================================
# Metadata
# =============================================================================


@dataclass
class ChangelogEntry:
    """Changelog entry."""

    version: str
    date: str
    changes: list[str] = field(default_factory=list)


@dataclass
class MetadataConfig:
    """Metadata configuration."""

    author: str = ""
    repository: str = ""
    license: str = ""
    tags: list[str] = field(default_factory=list)
    changelog: list[ChangelogEntry] = field(default_factory=list)


# =============================================================================
# Inheritance Configuration
# =============================================================================


@dataclass
class OverridesConfig:
    """Override strategies for inheritance."""

    skills: OverrideStrategy = OverrideStrategy.MERGE
    knowledge: OverrideStrategy = OverrideStrategy.EXTEND
    routing: OverrideStrategy = OverrideStrategy.REPLACE


# =============================================================================
# Main Cockpit Config
# =============================================================================


@dataclass
class CockpitConfigV2:
    """
    Complete cockpit configuration v2.

    This is the authoritative schema for cockpit definitions.
    """

    # Identity
    id: str
    name: str
    description: str = ""
    version: str = "1.0.0"
    icon: str = ""

    # Inheritance
    extends: str | None = None
    overrides: OverridesConfig = field(default_factory=OverridesConfig)

    # Core configurations
    scope: ScopeConfig = field(default_factory=ScopeConfig)
    skills: SkillsConfig = field(default_factory=SkillsConfig)
    knowledge: KnowledgeConfig = field(default_factory=KnowledgeConfig)
    routing: RoutingConfig = field(default_factory=RoutingConfig)
    personality: PersonalityConfig = field(default_factory=PersonalityConfig)
    environment: EnvironmentConfig = field(default_factory=EnvironmentConfig)
    resources: ResourcesConfig = field(default_factory=ResourcesConfig)
    secrets: SecretsConfig = field(default_factory=SecretsConfig)
    ui: UIConfig = field(default_factory=UIConfig)
    testing: TestingConfig = field(default_factory=TestingConfig)
    metadata: MetadataConfig = field(default_factory=MetadataConfig)

    @classmethod
    def from_yaml(cls, path: Path) -> CockpitConfigV2:
        """Load from YAML file."""
        with open(path, encoding="utf-8") as f:
            data = yaml.safe_load(f)
        return cls.from_dict(data)

    @classmethod
    def from_dict(cls, data: dict) -> CockpitConfigV2:
        """Create from dictionary."""
        # Parse scope
        scope_data = data.pop("scope", {})
        scope = ScopeConfig(
            mode=ScopeMode(scope_data.get("mode", "sparse")),
            include=scope_data.get("include", []),
            exclude=scope_data.get("exclude", []),
            symlinks=[
                SymlinkConfig(
                    path=s["path"],
                    target=s["target"],
                    mode=SymlinkMode(s.get("mode", "readonly")),
                )
                for s in scope_data.get("symlinks", [])
            ],
            virtual=[
                VirtualFileConfig(
                    path=v["path"],
                    generator=v["generator"],
                    args=v.get("args", {}),
                )
                for v in scope_data.get("virtual", [])
            ],
        )

        # Parse skills
        skills_data = data.pop("skills", {})
        skills = SkillsConfig(
            core=[
                SkillRef(
                    id=s["id"] if isinstance(s, dict) else s,
                    config=s.get("config", {}) if isinstance(s, dict) else {},
                    enabled=s.get("enabled", True) if isinstance(s, dict) else True,
                )
                for s in skills_data.get("core", [])
            ],
            optional=[
                SkillRef(
                    id=s["id"] if isinstance(s, dict) else s,
                    config=s.get("config", {}) if isinstance(s, dict) else {},
                    enabled=s.get("enabled", True) if isinstance(s, dict) else True,
                )
                for s in skills_data.get("optional", [])
            ],
            bundles=[
                SkillBundle(
                    id=b["id"],
                    name=b.get("name", ""),
                    description=b.get("description", ""),
                    skills=b.get("skills", []),
                    config=b.get("config", {}),
                )
                for b in skills_data.get("bundles", [])
            ],
            custom=[
                CustomSkillDef(path=c["path"])
                for c in skills_data.get("custom", [])
            ],
        )

        # Parse knowledge
        knowledge_data = data.pop("knowledge", {})
        knowledge = KnowledgeConfig(
            static=[
                StaticKnowledge(
                    path=s["path"],
                    priority=s.get("priority", 50),
                    max_tokens=s.get("max_tokens", 2000),
                )
                for s in knowledge_data.get("static", [])
            ],
            dynamic=[
                DynamicKnowledge(
                    source=KnowledgeSource(d["source"]),
                    paths=d.get("paths", []),
                    max_tokens=d.get("max_tokens", 2000),
                    recency_weight=d.get("recency_weight", 0.5),
                    query_budget=d.get("query_budget", 5),
                )
                for d in knowledge_data.get("dynamic", [])
            ],
            generated=[
                GeneratedKnowledge(
                    id=g["id"],
                    generator=g["generator"],
                    args=g.get("args", {}),
                    cache_ttl=g.get("cache_ttl", 3600),
                )
                for g in knowledge_data.get("generated", [])
            ],
            total_budget=knowledge_data.get("total_budget", 8000),
            strategy=InjectionStrategy(
                knowledge_data.get("strategy", "priority_then_recency")
            ),
        )

        # Parse routing
        routing_data = data.pop("routing", {})
        models_data = routing_data.get("models", {})
        speculation_data = routing_data.get("speculation", {})
        limits_data = routing_data.get("limits", {})

        routing = RoutingConfig(
            default_toolchain=routing_data.get("default_toolchain", "claude"),
            models=ModelConfig(
                default=models_data.get("default", "claude-sonnet-4-20250514"),
                complex=models_data.get("complex", "claude-opus-4-20250514"),
                fast=models_data.get("fast", "claude-haiku-3-5-20250620"),
            ),
            task_routing=[
                TaskRoute(
                    match=TaskMatcher(
                        tags=r["match"].get("tags", []),
                        domain=r["match"].get("domain"),
                        risk=r["match"].get("risk"),
                        size=r["match"].get("size"),
                    ),
                    toolchain=r.get("toolchain", "claude"),
                    model=r.get("model"),
                    speculate=r.get("speculate", False),
                    speculate_count=r.get("speculate_count", 2),
                )
                for r in routing_data.get("task_routing", [])
            ],
            speculation=SpeculationConfig(
                enabled=speculation_data.get("enabled", True),
                threshold=SpeculationThreshold(
                    speculation_data.get("threshold", "medium")
                ),
                max_parallel=speculation_data.get("max_parallel", 3),
                vote_strategy=VoteStrategy(
                    speculation_data.get("vote_strategy", "best_passing")
                ),
            ),
            limits=LimitsConfig(
                max_concurrent_workcells=limits_data.get("max_concurrent_workcells", 2),
                max_api_calls_per_hour=limits_data.get("max_api_calls_per_hour", 100),
                max_tokens_per_task=limits_data.get("max_tokens_per_task", 50000),
            ),
        )

        # Parse personality
        personality_data = data.pop("personality", {})
        behaviors_data = personality_data.get("behaviors", {})

        personality = PersonalityConfig(
            style=PersonalityStyle(personality_data.get("style", "professional")),
            risk_tolerance=RiskTolerance(
                personality_data.get("risk_tolerance", "moderate")
            ),
            autonomy=AutonomyLevel(personality_data.get("autonomy", "high")),
            system_prompt_additions=personality_data.get("system_prompt_additions", ""),
            behaviors=BehaviorsConfig(
                auto_commit=behaviors_data.get("auto_commit", False),
                auto_test=behaviors_data.get("auto_test", True),
                ask_before_delete=behaviors_data.get("ask_before_delete", True),
                prefer_edit_over_write=behaviors_data.get("prefer_edit_over_write", True),
            ),
        )

        # Parse environment
        environment_data = data.pop("environment", {})
        environment = EnvironmentConfig(
            required_tools=[
                RequiredTool(
                    name=t["name"],
                    version=t.get("version", ""),
                    optional=t.get("optional", False),
                )
                for t in environment_data.get("required_tools", [])
            ],
            setup=environment_data.get("setup", []),
            activate=environment_data.get("activate", []),
            variables=environment_data.get("variables", {}),
        )

        # Parse resources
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

        # Parse secrets
        secrets_data = data.pop("secrets", {})
        policy_data = secrets_data.get("policy", {})

        secrets = SecretsConfig(
            sources=[
                SecretSource(
                    type=SecretSourceType(s["type"]),
                    path=s.get("path"),
                    encrypted=s.get("encrypted", False),
                )
                for s in secrets_data.get("sources", [{"type": "env"}])
            ],
            required=secrets_data.get("required", []),
            optional=secrets_data.get("optional", []),
            policy=SecretPolicy(
                inject_to_env=policy_data.get("inject_to_env", True),
                inject_to_files=policy_data.get("inject_to_files", False),
                audit_access=policy_data.get("audit_access", True),
            ),
        )

        # Parse UI
        ui_data = data.pop("ui", {})
        terminal_data = ui_data.get("terminal", {})
        keybindings_data = ui_data.get("keybindings", {})

        ui = UIConfig(
            type=UIType(ui_data.get("type", "terminal")),
            entry_point=ui_data.get("entry_point"),
            terminal=TerminalUIConfig(
                theme=terminal_data.get("theme", "dark"),
                show_progress=terminal_data.get("show_progress", True),
                show_token_usage=terminal_data.get("show_token_usage", True),
                show_cost=terminal_data.get("show_cost", True),
            ),
            keybindings=KeybindingsConfig(
                cancel=keybindings_data.get("cancel", "ctrl+c"),
                approve=keybindings_data.get("approve", "enter"),
                reject=keybindings_data.get("reject", "escape"),
                toggle_verbose=keybindings_data.get("toggle_verbose", "ctrl+v"),
            ),
        )

        # Parse testing
        testing_data = data.pop("testing", {})
        benchmarks_data = testing_data.get("benchmarks", {})

        testing = TestingConfig(
            smoke=[
                SmokeTest(
                    name=t["name"],
                    type=TestType(t["type"]),
                    skills=t.get("skills", []),
                    command=t.get("command", ""),
                    secrets=t.get("secrets", []),
                    path=t.get("path", ""),
                )
                for t in testing_data.get("smoke", [])
            ],
            benchmarks=BenchmarkConfig(
                scenarios=benchmarks_data.get("scenarios", []),
                min_pass_rate=benchmarks_data.get("min_pass_rate", 0.7),
                timeout_minutes=benchmarks_data.get("timeout_minutes", 60),
            ),
        )

        # Parse metadata
        metadata_data = data.pop("metadata", {})
        metadata = MetadataConfig(
            author=metadata_data.get("author", ""),
            repository=metadata_data.get("repository", ""),
            license=metadata_data.get("license", ""),
            tags=metadata_data.get("tags", []),
            changelog=[
                ChangelogEntry(
                    version=c["version"],
                    date=c["date"],
                    changes=c.get("changes", []),
                )
                for c in metadata_data.get("changelog", [])
            ],
        )

        # Parse overrides
        overrides_data = data.pop("overrides", {})
        overrides = OverridesConfig(
            skills=OverrideStrategy(overrides_data.get("skills", "merge")),
            knowledge=OverrideStrategy(overrides_data.get("knowledge", "extend")),
            routing=OverrideStrategy(overrides_data.get("routing", "replace")),
        )

        return cls(
            id=data.get("id", ""),
            name=data.get("name", ""),
            description=data.get("description", ""),
            version=data.get("version", "1.0.0"),
            icon=data.get("icon", ""),
            extends=data.get("extends"),
            overrides=overrides,
            scope=scope,
            skills=skills,
            knowledge=knowledge,
            routing=routing,
            personality=personality,
            environment=environment,
            resources=resources,
            secrets=secrets,
            ui=ui,
            testing=testing,
            metadata=metadata,
        )

    def to_dict(self) -> dict:
        """Convert to dictionary for serialization."""
        # This would be a full serialization implementation
        # Omitted for brevity - mirrors from_dict in reverse
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "version": self.version,
            # ... rest of fields
        }

    def to_yaml(self) -> str:
        """Serialize to YAML."""
        return yaml.dump(self.to_dict(), default_flow_style=False, sort_keys=False)

    def get_all_skills(self) -> list[str]:
        """Get all available skill IDs."""
        skills = []
        for s in self.skills.core:
            if s.enabled:
                skills.append(s.id)
        for s in self.skills.optional:
            if s.enabled:
                skills.append(s.id)
        for bundle in self.skills.bundles:
            skills.extend(bundle.skills)
        return list(set(skills))

    def get_scope_patterns(self) -> list[str]:
        """Get all include patterns for scope."""
        patterns = list(self.scope.include)
        return patterns

    def estimate_tokens(self) -> int:
        """Estimate total tokens for knowledge injection."""
        total = 0
        for static in self.knowledge.static:
            total += static.max_tokens
        for dynamic in self.knowledge.dynamic:
            total += dynamic.max_tokens
        return min(total, self.knowledge.total_budget)
