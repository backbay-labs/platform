"""
Cockpit - User-facing development environments.

A cockpit bundles:
- Workcell template (filesystem scope)
- Skill network (available skills)
- Knowledge base (learned context)
- Routing rules (toolchain preferences)
- Personality (autonomy, risk tolerance)
- Testing (smoke tests, benchmarks)

Cockpits can be forked and customized by users.

V2 cockpits use the new schema with:
- Full scope configuration (sparse checkout, symlinks, virtual files)
- Skill network with dependencies and bundles
- Knowledge injection with token budgets
- Task routing with speculation support
- Personality and behavior settings
- Smoke tests and benchmark integration
"""

# V1 schema (deprecated but still supported)
from cyntra.domain.cockpit.schema import (
    Cockpit,
    CockpitConfig,
    KnowledgeConfig,
    RoutingConfig,
    SkillConfig,
    UIConfig,
)
from cyntra.domain.cockpit.manager import CockpitManager
from cyntra.domain.cockpit.registry import BUILTIN_COCKPITS, CockpitRegistry

# V2 schema (recommended)
from cyntra.domain.cockpit.schema_v2 import (
    CockpitConfigV2,
    ScopeConfig,
    ScopeMode,
    GpuBackendPolicy,
    SkillsConfig,
    SkillRef,
    SkillBundle,
    SkillType,
    KnowledgeConfig as KnowledgeConfigV2,
    StaticKnowledge,
    DynamicKnowledge,
    GeneratedKnowledge,
    KnowledgeSource,
    InjectionStrategy,
    RoutingConfig as RoutingConfigV2,
    TaskRoute,
    TaskMatcher,
    ModelConfig,
    SpeculationConfig,
    SpeculationThreshold,
    VoteStrategy,
    PersonalityConfig,
    PersonalityStyle,
    AutonomyLevel,
    RiskTolerance,
    ResourcesConfig,
    TestingConfig,
    SmokeTest,
    TestType,
    BenchmarkConfig,
    MetadataConfig,
)

# V2 managers and components
from cyntra.domain.cockpit.manager_v2 import (
    CockpitManagerV2,
    CockpitSession,
    CockpitContext,
)
from cyntra.domain.cockpit.scope import (
    ScopeApplicator,
    ScopeStats,
    register_generator,
)
from cyntra.domain.cockpit.skills import (
    SkillLoader,
    SkillNetwork,
    SkillDefinition,
    LoadedSkill,
    BUILTIN_SKILLS,
)
from cyntra.domain.cockpit.knowledge import (
    KnowledgeInjector,
    InjectedKnowledge,
    KnowledgeItem,
    register_knowledge_generator,
)
from cyntra.domain.cockpit.routing import (
    TaskRouter,
    TaskContext,
    RoutingDecision,
    SpeculationManager,
)
from cyntra.domain.cockpit.testing import (
    SmokeTestRunner,
    ValidationReport,
    TestResult,
    BenchmarkRunner,
)

# HSM Bridge (Cockpit ↔ HSM integration)
from cyntra.domain.cockpit.hsm_bridge import (
    CockpitHSMConfig,
    cockpit_to_state_context,
    create_cockpit_guards,
    create_cockpit_hsm,
    get_hsm_status,
    RISK_TO_FAILURES,
    AUTONOMY_GUARD_THRESHOLDS,
)

__all__ = [
    # V1 (deprecated)
    "Cockpit",
    "CockpitConfig",
    "CockpitManager",
    "CockpitRegistry",
    "KnowledgeConfig",
    "RoutingConfig",
    "SkillConfig",
    "UIConfig",
    "BUILTIN_COCKPITS",
    # V2 Schema
    "CockpitConfigV2",
    "ScopeConfig",
    "ScopeMode",
    "GpuBackendPolicy",
    "SkillsConfig",
    "SkillRef",
    "SkillBundle",
    "SkillType",
    "KnowledgeConfigV2",
    "StaticKnowledge",
    "DynamicKnowledge",
    "GeneratedKnowledge",
    "KnowledgeSource",
    "InjectionStrategy",
    "RoutingConfigV2",
    "TaskRoute",
    "TaskMatcher",
    "ModelConfig",
    "SpeculationConfig",
    "SpeculationThreshold",
    "VoteStrategy",
    "PersonalityConfig",
    "PersonalityStyle",
    "AutonomyLevel",
    "RiskTolerance",
    "ResourcesConfig",
    "TestingConfig",
    "SmokeTest",
    "TestType",
    "BenchmarkConfig",
    "MetadataConfig",
    # V2 Managers
    "CockpitManagerV2",
    "CockpitSession",
    "CockpitContext",
    # V2 Components
    "ScopeApplicator",
    "ScopeStats",
    "register_generator",
    "SkillLoader",
    "SkillNetwork",
    "SkillDefinition",
    "LoadedSkill",
    "BUILTIN_SKILLS",
    "KnowledgeInjector",
    "InjectedKnowledge",
    "KnowledgeItem",
    "register_knowledge_generator",
    "TaskRouter",
    "TaskContext",
    "RoutingDecision",
    "SpeculationManager",
    "SmokeTestRunner",
    "ValidationReport",
    "TestResult",
    "BenchmarkRunner",
    # HSM Bridge
    "CockpitHSMConfig",
    "cockpit_to_state_context",
    "create_cockpit_guards",
    "create_cockpit_hsm",
    "get_hsm_status",
    "RISK_TO_FAILURES",
    "AUTONOMY_GUARD_THRESHOLDS",
]
