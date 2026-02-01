"""
Built-in cockpit registry.

Provides programmatically-defined cockpits for common use cases.
These can be overridden by YAML cockpits in cockpits/ or .cyntra/cockpits/.
"""

from cyntra.domain.cockpit.schema import (
    Cockpit,
    CockpitConfig,
    KnowledgeConfig,
    RoutingConfig,
    SkillConfig,
    UIConfig,
    UIType,
)


class CockpitRegistry:
    """Registry for programmatic cockpits."""

    _cockpits: dict[str, Cockpit] = {}

    @classmethod
    def register(cls, cockpit: Cockpit) -> None:
        """Register a cockpit."""
        cls._cockpits[cockpit.id] = cockpit

    @classmethod
    def get(cls, cockpit_id: str) -> Cockpit | None:
        """Get a cockpit by ID."""
        return cls._cockpits.get(cockpit_id)

    @classmethod
    def list_all(cls) -> list[Cockpit]:
        """List all registered cockpits."""
        return list(cls._cockpits.values())


# =============================================================================
# Built-in Cockpits
# =============================================================================

# Fab Studio - Complete 3D asset pipeline
FAB_STUDIO = Cockpit(
    config=CockpitConfig(
        id="fab-studio",
        name="Fab Studio",
        description="Complete 3D asset pipeline from concept to playable",
        version="1.0.0",
        workcell_template="fab-asset",
        skills=SkillConfig(
            core=[
                "fab-gate-evaluator",
                "blender-deterministic-render",
                "godot-integration-validator",
                "lookdev-render-harness",
                "asset-proof-packager",
            ],
            optional=[
                "sverchok-scaffold-generator",
                "material-library-sampler",
                "multi-signal-critic",
                "asset-repair-playbook",
            ],
        ),
        knowledge=KnowledgeConfig(
            paths=[
                ".cyntra/learned_context/fab/",
                "docs/fab-godot-marker-contract.md",
            ],
            max_tokens=4000,
            priorities={
                "docs/fab-godot-marker-contract.md": 100,
            },
        ),
        routing=RoutingConfig(
            default_toolchain="claude",
            toolchain_preferences={
                "render": "claude",
                "repair": "codex",
            },
            speculation_enabled=True,
            speculation_threshold="medium",
            max_concurrent=2,
        ),
        ui=UIConfig(type=UIType.NONE),
        tags=["fab", "blender", "godot", "3d", "asset"],
    ),
)

# Fab Playtest - NitroGen-based playtesting
FAB_PLAYTEST = Cockpit(
    config=CockpitConfig(
        id="fab-playtest",
        name="Fab Playtest",
        description="Automated playtesting with NitroGen VLA",
        version="1.0.0",
        workcell_template="fab-playtest",
        skills=SkillConfig(
            core=[
                "fab-gate-evaluator",
                "godot-integration-validator",
            ],
            optional=[
                "deterministic-world-builder",
                "fab-world-stage-runner",
            ],
        ),
        knowledge=KnowledgeConfig(
            paths=[
                ".cyntra/learned_context/fab/",
                ".cyntra/learned_context/playtest/",
            ],
            max_tokens=3000,
        ),
        routing=RoutingConfig(
            default_toolchain="claude",
            speculation_enabled=False,  # Playtest needs determinism
            max_concurrent=1,
        ),
        ui=UIConfig(type=UIType.NONE),
        tags=["fab", "playtest", "nitrogen", "godot", "qa"],
    ),
)

# Kernel Dev - Kernel development
KERNEL_DEV = Cockpit(
    config=CockpitConfig(
        id="kernel-dev",
        name="Kernel Dev",
        description="Cyntra kernel development and testing",
        version="1.0.0",
        workcell_template="kernel-dev",
        skills=SkillConfig(
            core=[
                "quality-gate-runner",
                "find-tests",
                "check-coverage",
                "systematic-debugging",
            ],
            optional=[
                "cyntra-schema-validator",
                "beads-graph-ops",
                "workcell-lifecycle",
                "integration-smoke-test",
            ],
        ),
        knowledge=KnowledgeConfig(
            paths=[
                ".cyntra/learned_context/kernel/",
                "docs/",
            ],
            max_tokens=5000,
        ),
        routing=RoutingConfig(
            default_toolchain="claude",
            toolchain_preferences={
                "test": "codex",
                "debug": "claude",
            },
            speculation_enabled=True,
            speculation_threshold="high",  # More conservative for kernel
            max_concurrent=2,
        ),
        ui=UIConfig(type=UIType.NONE),
        tags=["kernel", "python", "rust", "development"],
    ),
)

# Bench Evolution - Benchmark and evolution
BENCH_EVOLUTION = Cockpit(
    config=CockpitConfig(
        id="bench-evolution",
        name="Bench Evolution",
        description="CyntraBench scenario development and evolution",
        version="1.0.0",
        workcell_template="bench-evolution",
        skills=SkillConfig(
            core=[
                "quality-gate-runner",
                "find-tests",
                "cyntra-schema-validator",
            ],
            optional=[
                "genome-mutator",
                "pareto-frontier-updater",
                "exploration-controller",
                "rollout-reflector",
            ],
        ),
        knowledge=KnowledgeConfig(
            paths=[
                ".cyntra/learned_context/bench/",
                ".cyntra/benchmarks/",
            ],
            max_tokens=4000,
        ),
        routing=RoutingConfig(
            default_toolchain="codex",  # Faster iteration
            speculation_enabled=True,
            speculation_threshold="low",  # More aggressive for benchmarks
            max_concurrent=4,
        ),
        ui=UIConfig(type=UIType.NONE),
        tags=["bench", "evolution", "scenarios", "testing"],
    ),
)

# App Desktop - Desktop app development
APP_DESKTOP = Cockpit(
    config=CockpitConfig(
        id="app-desktop",
        name="Mission Control",
        description="Desktop app (Tauri + React) development",
        version="1.0.0",
        workcell_template="app-desktop",
        skills=SkillConfig(
            core=[
                "quality-gate-runner",
                "find-tests",
            ],
            optional=[
                "frontend-design",
                "visual-qa",
            ],
        ),
        knowledge=KnowledgeConfig(
            paths=[
                ".cyntra/learned_context/desktop/",
            ],
            max_tokens=3000,
        ),
        routing=RoutingConfig(
            default_toolchain="claude",
            speculation_enabled=False,  # UI work needs consistency
            max_concurrent=1,
        ),
        ui=UIConfig(
            type=UIType.TAURI,
            entry_point="apps/desktop/",
        ),
        tags=["desktop", "tauri", "react", "typescript", "frontend"],
    ),
)

# Sleeptime - Background processing
SLEEPTIME = Cockpit(
    config=CockpitConfig(
        id="sleeptime",
        name="Sleeptime Processor",
        description="Background knowledge consolidation and optimization",
        version="1.0.0",
        workcell_template="full",  # Needs access to everything
        skills=SkillConfig(
            core=[
                "history-ingester",
                "pattern-distiller",
                "memory-consolidator",
                "context-compressor",
                "memory-block-writer",
                "strategic-forgetter",
                "priority-rebalancer",
                "trap-detector",
                "context-injector",
            ],
            optional=[
                "psn-skill-canary",
                "psn-backlog-builder",
            ],
        ),
        knowledge=KnowledgeConfig(
            paths=[
                ".cyntra/learned_context/",
                ".cyntra/runs/",
            ],
            max_tokens=8000,  # More context for consolidation
        ),
        routing=RoutingConfig(
            default_toolchain="claude",
            speculation_enabled=False,
            max_concurrent=1,  # Sequential processing
        ),
        ui=UIConfig(type=UIType.NONE),
        tags=["sleeptime", "background", "memory", "consolidation"],
    ),
)

# Research - Web research and documentation
RESEARCH = Cockpit(
    config=CockpitConfig(
        id="research",
        name="Research",
        description="Web research and documentation exploration",
        version="1.0.0",
        workcell_template="full",
        skills=SkillConfig(
            core=[
                "web-research",
                "firecrawl-search",
                "firecrawl-scrape",
                "firecrawl-crawl",
                "firecrawl-extract",
            ],
            optional=[
                "docs-explorer",
                "code-example-finder",
            ],
        ),
        knowledge=KnowledgeConfig(
            paths=[],
            max_tokens=2000,
        ),
        routing=RoutingConfig(
            default_toolchain="claude",
            speculation_enabled=False,
            max_concurrent=1,
        ),
        ui=UIConfig(type=UIType.NONE),
        tags=["research", "web", "documentation"],
    ),
)


# Register all built-in cockpits
BUILTIN_COCKPITS: dict[str, Cockpit] = {
    "fab-studio": FAB_STUDIO,
    "fab-playtest": FAB_PLAYTEST,
    "kernel-dev": KERNEL_DEV,
    "bench-evolution": BENCH_EVOLUTION,
    "app-desktop": APP_DESKTOP,
    "sleeptime": SLEEPTIME,
    "research": RESEARCH,
}

for cockpit in BUILTIN_COCKPITS.values():
    CockpitRegistry.register(cockpit)
