# Cyntra Kernel Architecture Specification

**Date:** 2026-01-15
**Status:** Draft
**Scope:** `kernel/src/cyntra/` — full architectural rationalization

---

## Executive Summary

This document defines the target architecture for `kernel/src/cyntra/`, reorganizing 50 packages and ~237,000 lines of code into 7 super-packages with enforced dependency rules and explicit public APIs.

### Current State

| Metric | Value |
|--------|-------|
| First-level packages | 50 |
| Root files (e.g., cli.py) | 13 |
| Total lines of code | ~237,000 |
| Packages with zero test coverage | 21 |
| Fab legacy files pending migration | 65 |
| Largest file (cli.py) | 7,384 lines |

**Key problems:**
- Unclear module boundaries and responsibilities
- No enforced dependency rules (circular imports possible)
- Implicit public APIs (no consistent `__all__` usage)
- Fragmented trust/security packages (9 separate modules)
- Incomplete fab migration creating confusion
- Monolithic CLI blocking maintainability

### Target State

| Metric | Target |
|--------|--------|
| Super-packages | 7 |
| Dependency violations | 0 (enforced via import-linter) |
| Public API coverage | 100% (`__all__` required) |
| Files >1000 lines | 0 (soft guideline) |

**Super-packages:**
1. `core/` — Orchestration engine (scheduler, dispatcher, verifier, adapters)
2. `fab/` — Asset pipeline (hexagonal architecture, unchanged internally)
3. `cognition/` — Intelligence and learning (memory, dynamics, evolve, planner)
4. `eval/` — Evaluation and testing (bench, playtest, universe, scenarios)
5. `infra/` — Infrastructure (api, mcp, cli, observability, hooks)
6. `domain/` — Domain-specific modules (skills, terraform, ui, audio, etc.)
7. `trust/` — Security and cryptography (attestation, shields, aegis, ledger)

### Architectural Styles (Hybrid)

| Super-package | Style | Rationale |
|---------------|-------|-----------|
| `core/` | Layered | Clear dependency flow: scheduler → dispatcher → verifier |
| `fab/` | Hexagonal | Complex external integrations (Blender, Godot, RunPod) |
| `cognition/` | Layered | Data flows: dynamics → memory → evolve |
| `eval/` | Modular | Independent evaluation systems |
| `infra/` | Layered | Interface layer depends on everything else |
| `domain/` | Modular | Independent feature modules, minimal coupling |
| `trust/` | Layered | Crypto primitives → protocols → policies |

### Migration Strategy

**Aggressive (big-bang):**
- Single coordinated restructure
- All imports updated simultaneously
- Atomic commits per super-package for partial revert capability
- No deprecation shims — direct moves only

---

## Super-Package Structure

### Overview

```
kernel/src/cyntra/
├── core/                   # Orchestration engine
├── fab/                    # Asset pipeline
├── cognition/              # Intelligence & learning
├── eval/                   # Evaluation & testing
├── infra/                  # Infrastructure
├── domain/                 # Domain-specific modules
├── trust/                  # Security & cryptography
├── cli.py                  # Thin entry point → infra/cli/
└── __init__.py             # Package root exports
```

---

### `core/` — Orchestration Engine

The heart of Cyntra: schedules tasks from Beads, dispatches to Workcells, verifies results.

```
core/
├── __init__.py             # Public API
├── scheduler/              # Task scheduling and prioritization
│   ├── __init__.py
│   ├── scheduler.py        # Main Scheduler class
│   ├── priority.py         # Priority calculation
│   ├── routing.py          # Toolchain routing rules
│   └── queue.py            # Task queue management
│
├── dispatcher/             # Workcell spawning and management
│   ├── __init__.py
│   ├── dispatcher.py       # Main Dispatcher class
│   ├── pool.py             # Workcell pool management
│   └── speculation.py      # Speculate+Vote logic
│
├── verifier/               # Quality gate validation
│   ├── __init__.py
│   ├── verifier.py         # Main Verifier class
│   ├── gates.py            # Gate orchestration
│   └── results.py          # Result aggregation
│
├── runner/                 # Main execution loop
│   ├── __init__.py
│   ├── runner.py           # KernelRunner class
│   ├── context.py          # RunContext dataclass
│   └── loop.py             # Main loop logic
│
├── state/                  # Beads integration
│   ├── __init__.py
│   ├── manager.py          # StateManager class
│   ├── models.py           # Issue, Proof models
│   └── transitions.py      # State machine
│
├── workcell/               # Git worktree management
│   ├── __init__.py
│   ├── manager.py          # WorkcellManager class
│   ├── isolation.py        # Isolation guarantees
│   └── cleanup.py          # Workcell cleanup
│
├── adapters/               # LLM toolchain adapters
│   ├── __init__.py
│   ├── base.py             # BaseAdapter protocol
│   ├── codex.py            # Codex (GPT-5.2) adapter
│   ├── claude.py           # Claude (Opus) adapter
│   ├── opencode.py         # OpenCode adapter
│   └── crush.py            # Crush (multi-provider) adapter
│
├── gates/                  # Quality check definitions
│   ├── __init__.py
│   ├── runner.py           # GateRunner class
│   ├── pytest_gate.py      # pytest integration
│   ├── mypy_gate.py        # mypy integration
│   └── ruff_gate.py        # ruff integration
│
└── sentinel/               # Background agents
    ├── __init__.py
    ├── base.py             # BaseSentinel protocol
    ├── bead_gardener.py    # Issue graph maintenance
    ├── doc_sync.py         # Documentation sync
    ├── memory_gardener.py  # Memory cleanup
    └── security.py         # Security monitoring
```

**Source mapping:**
| Current Location | Target Location |
|------------------|-----------------|
| `kernel/scheduler.py` | `core/scheduler/scheduler.py` |
| `kernel/dispatcher.py` | `core/dispatcher/dispatcher.py` |
| `kernel/verifier.py` | `core/verifier/verifier.py` |
| `kernel/runner.py` | `core/runner/runner.py` + `context.py` + `loop.py` |
| `kernel/sentinel.py` | `core/sentinel/*.py` (split) |
| `kernel/config.py` | `core/scheduler/routing.py` |
| `state/` | `core/state/` |
| `workcell/` | `core/workcell/` |
| `adapters/` | `core/adapters/` |
| `gates/` | `core/gates/` |

**Public API (`core/__init__.py`):**
```python
__all__ = [
    # Scheduler
    "Scheduler",
    "SchedulerConfig",
    "route_task",
    # Dispatcher
    "Dispatcher",
    "DispatchResult",
    "speculate_and_vote",
    # Verifier
    "Verifier",
    "VerificationResult",
    # Runner
    "KernelRunner",
    "RunContext",
    "run_once",
    "run_watch",
    # State
    "StateManager",
    "Issue",
    "Proof",
    # Workcell
    "WorkcellManager",
    "Workcell",
    # Adapters
    "BaseAdapter",
    "CodexAdapter",
    "ClaudeAdapter",
    "OpenCodeAdapter",
    "CrushAdapter",
    # Gates
    "GateRunner",
    "GateResult",
    # Sentinel
    "SentinelManager",
]
```

---

### `fab/` — Asset Pipeline

3D asset generation with multi-signal quality gates. **Internal structure unchanged** — already follows hexagonal architecture.

```
fab/
├── __init__.py             # Public API
├── api/                    # Public interface
│   ├── __init__.py
│   ├── runner.py           # WorldRunner
│   ├── gate.py             # run_gate()
│   └── cli.py              # CLI commands
│
├── core/                   # Core abstractions
│   ├── artifact/           # Artifact types
│   ├── backend/            # Backend protocols
│   ├── gate/               # Gate logic
│   ├── pipeline/           # Pipeline orchestration
│   ├── repair/             # Repair loop
│   ├── stage/              # Stage abstractions
│   └── state/              # Pipeline state
│
├── stages/                 # Stage executors (11 stages)
│   ├── blender/
│   ├── capture/
│   ├── gate/
│   ├── mesh_gen/
│   ├── material/
│   ├── template/
│   └── ...
│
├── critics/                # Quality evaluators
│   ├── geometry/           # Mesh validation
│   ├── visual/             # Render quality
│   ├── game_ready/         # Game integration
│   └── scene/              # Scene composition
│
├── adapters/               # External integrations
│   ├── blender/            # Blender integration
│   ├── godot/              # Godot integration
│   ├── comfyui/            # ComfyUI integration
│   ├── ml/                 # ML model integration
│   ├── runpod/             # RunPod GPU compute (NEW - consolidated)
│   ├── nitrogen/           # Nitrogen service (NEW - consolidated)
│   └── gamevla/            # GameVLA bridge (NEW)
│
├── domain/                 # Domain modules
│   ├── materials/
│   ├── themes/
│   ├── scaffolds/
│   ├── outora/
│   ├── meshes/             # NEW
│   ├── geometry/           # NEW
│   ├── generators/         # NEW
│   ├── publishing/         # NEW
│   ├── analysis/           # NEW
│   └── testing/            # NEW
│
└── infra/                  # Infrastructure
    ├── config/
    ├── logging/
    └── storage/
```

**Migration required:**
- 14 legacy files to DELETE (superseded)
- 40 legacy files to MOVE (to new locations within fab/)
- 4 legacy files to KEEP (thin entry points)

See `2026-01-15-fab-legacy-migration.md` for detailed file mapping.

**Public API (`fab/__init__.py`):**
```python
__all__ = [
    # Core API
    "WorldRunner",
    "run_world",
    "run_gate",
    "GateResult",
    # Pipeline
    "PipelineOrchestrator",
    "StageContext",
    "StageSpec",
    # Config
    "GateConfig",
    "load_gate_config",
    # Critics (optional)
    "CategoryCritic",
    "GeometryCritic",
    "RealismCritic",
    "AlignmentCritic",
]
```

---

### `cognition/` — Intelligence & Learning

Systems that make Cyntra learn and improve over time.

```
cognition/
├── __init__.py             # Public API
├── memory/                 # Agent memory system
│   ├── __init__.py
│   ├── database.py         # Memory storage
│   ├── vector_ops.py       # Vector operations
│   ├── consolidation.py    # Memory consolidation
│   ├── retrieval.py        # Memory retrieval
│   └── forgetting.py       # Strategic forgetting
│
├── dynamics/               # State transition analysis
│   ├── __init__.py
│   ├── transition_db.py    # Transition database
│   ├── potential.py        # Potential fitting
│   ├── action.py           # Action metrics
│   └── report.py           # Dynamics reports
│
├── evolve/                 # Prompt evolution
│   ├── __init__.py
│   ├── genome.py           # Prompt genomes
│   ├── mutation.py         # Mutation operators
│   ├── selection.py        # Selection strategies
│   ├── pareto.py           # Pareto frontier
│   └── kernel_eval.py      # Evaluation harness
│
├── sleeptime/              # Background optimization
│   ├── __init__.py
│   ├── orchestrator.py     # Sleeptime orchestrator
│   ├── patterns.py         # Pattern extraction
│   ├── context.py          # Context injection
│   └── priority.py         # Priority rebalancing
│
└── planner/                # Task planning
    ├── __init__.py
    ├── planner.py          # Main planner
    ├── tokenizer.py        # Plan tokenization
    ├── dataset.py          # Training data
    ├── artifacts.py        # Plan artifacts
    └── outcome.py          # Outcome evaluation
```

**Source mapping:**
| Current Location | Target Location |
|------------------|-----------------|
| `memory/` | `cognition/memory/` |
| `dynamics/` | `cognition/dynamics/` |
| `evolve/` | `cognition/evolve/` |
| `sleeptime/` | `cognition/sleeptime/` |
| `planner/` | `cognition/planner/` |

**Public API (`cognition/__init__.py`):**
```python
__all__ = [
    # Memory
    "MemoryDatabase",
    "MemoryBlock",
    "consolidate_memories",
    "retrieve_context",
    # Dynamics
    "TransitionDB",
    "compute_potential",
    "DynamicsReport",
    # Evolve
    "PromptGenome",
    "mutate_genome",
    "ParetoFrontier",
    # Sleeptime
    "SleeptimeOrchestrator",
    "extract_patterns",
    # Planner
    "TaskPlanner",
    "PlanArtifact",
]
```

---

### `eval/` — Evaluation & Testing

Systems for evaluating agent performance and running simulations.

```
eval/
├── __init__.py             # Public API
├── bench/                  # Benchmarking framework
│   ├── __init__.py
│   ├── executor.py         # Benchmark executor
│   ├── harness.py          # Agent harness
│   ├── metrics.py          # Metric calculation
│   ├── scoring.py          # Scoring logic
│   ├── aggregation.py      # Result aggregation
│   ├── reports.py          # Report generation
│   ├── trajectory.py       # Trajectory analysis
│   ├── regression.py       # Regression detection
│   └── validators/         # Data validators
│
├── playtest/               # Game playtesting
│   ├── __init__.py
│   ├── runner.py           # Playtest runner
│   ├── recorder.py         # Session recording
│   ├── metrics.py          # Playtest metrics
│   └── policies.py         # Test policies
│
├── universe/               # Multi-universe simulation
│   ├── __init__.py
│   ├── universe.py         # Universe class
│   ├── policy.py           # Universe policies
│   ├── substrate.py        # Memory substrate
│   ├── evolve_world.py     # World evolution
│   └── branching.py        # Universe branching
│
├── scenarios/              # Test scenarios
│   ├── __init__.py
│   ├── actions.py          # Scenario actions
│   ├── conditions.py       # Condition evaluation
│   ├── events.py           # Event processing
│   └── clock.py            # Simulation clock
│
└── tournaments/            # Competitive evaluation
    ├── __init__.py
    ├── tournament.py       # Tournament runner
    ├── brackets.py         # Bracket management
    └── rankings.py         # Ranking calculation
```

**Source mapping:**
| Current Location | Target Location |
|------------------|-----------------|
| `bench/` | `eval/bench/` |
| `playtest/` | `eval/playtest/` |
| `universe/` | `eval/universe/` |
| `scenarios/` | `eval/scenarios/` |
| `tournaments/` | `eval/tournaments/` |

**Public API (`eval/__init__.py`):**
```python
__all__ = [
    # Bench
    "BenchmarkExecutor",
    "AgentHarness",
    "BenchmarkResult",
    "run_benchmark",
    # Playtest
    "PlaytestRunner",
    "PlaytestSession",
    # Universe
    "Universe",
    "UniversePolicy",
    "branch_universe",
    # Scenarios
    "Scenario",
    "ScenarioRunner",
    # Tournaments
    "Tournament",
    "TournamentResult",
]
```

---

### `infra/` — Infrastructure

Cross-cutting infrastructure: APIs, CLI, observability.

```
infra/
├── __init__.py             # Public API
├── api/                    # HTTP API server
│   ├── __init__.py
│   ├── server.py           # FastAPI server
│   ├── routes/             # Route handlers
│   │   ├── issues.py
│   │   ├── runs.py
│   │   └── status.py
│   └── auth.py             # API authentication
│
├── mcp/                    # Model Context Protocol
│   ├── __init__.py
│   ├── server.py           # MCP server
│   ├── tools.py            # Tool definitions
│   └── runpod_tools.py     # RunPod-specific tools
│
├── cli/                    # CLI commands (decomposed from cli.py)
│   ├── __init__.py         # Main entry, arg parsing
│   ├── main.py             # CLI app setup
│   ├── kernel.py           # run, status, workcell commands
│   ├── fab.py              # gate, render, world commands
│   ├── dev.py              # test, lint, bench commands
│   ├── admin.py            # keys, config commands
│   ├── evolve.py           # evolution commands
│   └── common.py           # Shared utilities
│
├── observability/          # Metrics and tracing
│   ├── __init__.py
│   ├── metrics.py          # Metric collection
│   ├── tracing.py          # Distributed tracing
│   └── logging.py          # Structured logging
│
├── hooks/                  # Event hooks
│   ├── __init__.py
│   ├── registry.py         # Hook registry
│   ├── executor.py         # Hook execution
│   └── builtins.py         # Built-in hooks
│
└── prompts/                # Prompt templates
    ├── __init__.py
    ├── loader.py           # Template loading
    └── templates/          # Template files
```

**Source mapping:**
| Current Location | Target Location |
|------------------|-----------------|
| `api/` | `infra/api/` |
| `mcp/` | `infra/mcp/` |
| `cli.py` | `infra/cli/*.py` (decomposed) |
| `observability/` | `infra/observability/` |
| `hooks/` | `infra/hooks/` |
| `prompts/` | `infra/prompts/` |

**CLI decomposition detail:**

Current `cli.py` (7,384 lines) splits into:

| Command Group | Target File | Approx Lines |
|---------------|-------------|--------------|
| `run`, `status`, `workcell` | `cli/kernel.py` | ~1,500 |
| `gate`, `render`, `world`, `fab-*` | `cli/fab.py` | ~2,000 |
| `test`, `lint`, `bench`, `check` | `cli/dev.py` | ~1,200 |
| `keys`, `config`, `init` | `cli/admin.py` | ~800 |
| `evolve`, `genome`, `pareto` | `cli/evolve.py` | ~1,000 |
| Shared (output, config loading) | `cli/common.py` | ~500 |
| Entry point, arg parsing | `cli/__init__.py` | ~400 |

**Root `cli.py` becomes thin wrapper:**
```python
"""Cyntra CLI - compatibility wrapper."""
from cyntra.infra.cli import main

if __name__ == "__main__":
    main()
```

**Public API (`infra/__init__.py`):**
```python
__all__ = [
    # API
    "create_api_server",
    "APIConfig",
    # MCP
    "create_mcp_server",
    "MCPConfig",
    # CLI
    "main",
    "CLIContext",
    # Observability
    "MetricsCollector",
    "setup_tracing",
    # Hooks
    "HookRegistry",
    "register_hook",
]
```

---

### `domain/` — Domain-Specific Modules

Independent feature modules with minimal cross-dependencies.

```
domain/
├── __init__.py             # Public API
├── skills/                 # Agent skills library
│   ├── __init__.py
│   ├── registry.py         # Skill registry
│   ├── runner.py           # Skill runner
│   ├── spec.py             # SkillSpec schema
│   └── builtins/           # Built-in skills
│
├── terraform/              # Procedural terrain
│   ├── __init__.py
│   ├── generator.py        # Terrain generator
│   ├── heightmap.py        # Heightmap operations
│   ├── biomes.py           # Biome definitions
│   └── erosion.py          # Erosion simulation
│
├── ui/                     # UI quality critics
│   ├── __init__.py
│   ├── critics.py          # UI critics
│   ├── accessibility.py    # A11y checks
│   └── responsive.py       # Responsive checks
│
├── audio/                  # Audio processing
│   ├── __init__.py
│   ├── transcription.py    # Speech-to-text
│   ├── generation.py       # Audio generation
│   └── analysis.py         # Audio analysis
│
├── backbay/                # Backbay Imperium game
│   ├── __init__.py
│   └── ...                 # Game-specific code
│
├── cockpit/                # Project management UI
│   ├── __init__.py
│   ├── projects.py         # Project management
│   ├── terminals.py        # Terminal handling
│   └── viewer.py           # Asset viewer
│
├── research/               # Research agents
│   ├── __init__.py
│   ├── scheduler.py        # Research scheduler
│   ├── agents.py           # Research agents
│   └── registry.py         # Agent registry
│
└── immersa/                # Immersa integration
    ├── __init__.py
    └── generator.py        # Immersa generator
```

**Source mapping:**
| Current Location | Target Location |
|------------------|-----------------|
| `skills/` | `domain/skills/` |
| `terraform/` | `domain/terraform/` |
| `ui/` | `domain/ui/` |
| `audio/` | `domain/audio/` |
| `backbay/` | `domain/backbay/` |
| `cockpit/` | `domain/cockpit/` |
| `research/` | `domain/research/` |
| `immersa/` | `domain/immersa/` |

**Public API (`domain/__init__.py`):**
```python
__all__ = [
    # Skills
    "SkillRegistry",
    "SkillRunner",
    "SkillSpec",
    # Terraform
    "TerrainGenerator",
    "generate_terrain",
    # UI
    "UICritic",
    "check_accessibility",
    # Audio
    "transcribe_audio",
    "generate_audio",
    # Research
    "ResearchScheduler",
    "ResearchAgent",
]
```

---

### `trust/` — Security & Cryptography

Security primitives, attestation, and trust infrastructure.

```
trust/
├── __init__.py             # Public API
├── primitives/             # Core cryptography
│   ├── __init__.py
│   ├── merkle.py           # Merkle trees
│   ├── signatures.py       # Digital signatures
│   ├── hashing.py          # Hash functions
│   └── encryption.py       # Encryption utilities
│
├── attestation/            # Code/output attestation
│   ├── __init__.py
│   ├── schemas.py          # Attestation schemas
│   ├── pipeline.py         # Attestation pipeline
│   └── verification.py     # Attestation verification
│
├── shields/                # Security shields
│   ├── __init__.py
│   ├── manager.py          # Shield manager
│   ├── otel_exporter.py    # OpenTelemetry export
│   └── policies.py         # Shield policies
│
├── aegis/                  # Aegis security system
│   ├── __init__.py
│   ├── engine.py           # Aegis engine
│   ├── manifests.py        # Security manifests
│   └── rules.py            # Security rules
│
├── membrane/               # Boundary protection
│   ├── __init__.py
│   ├── receipt.py          # Receipt handling
│   ├── boundaries.py       # Boundary definitions
│   └── validation.py       # Input validation
│
├── federation/             # Multi-party trust
│   ├── __init__.py
│   ├── ccip.py             # Cross-chain protocol
│   ├── consensus.py        # Consensus mechanisms
│   └── peers.py            # Peer management
│
├── settlement/             # Settlement layer
│   ├── __init__.py
│   ├── oracle.py           # Oracle integration
│   ├── sas.py              # Settlement-as-service
│   └── treasury.py         # Treasury management
│
├── network/                # Network protocols
│   ├── __init__.py
│   ├── protocols.py        # Protocol definitions
│   ├── schemas.py          # Network schemas
│   └── trail_store.py      # Audit trail storage
│
└── ledger/                 # Audit ledger
    ├── __init__.py
    ├── writer.py           # Ledger writer
    ├── reader.py           # Ledger reader
    └── events.py           # Ledger events
```

**Source mapping:**
| Current Location | Target Location |
|------------------|-----------------|
| `trust/` | `trust/primitives/` |
| `attestation/` | `trust/attestation/` |
| `shields/` | `trust/shields/` |
| `aegis/` | `trust/aegis/` |
| `membrane/` | `trust/membrane/` |
| `federation/` | `trust/federation/` |
| `settlement/` | `trust/settlement/` |
| `network/` | `trust/network/` |
| `ledger/` | `trust/ledger/` |

**Public API (`trust/__init__.py`):**
```python
__all__ = [
    # Primitives
    "MerkleTree",
    "sign_message",
    "verify_signature",
    "compute_hash",
    # Attestation
    "Attestation",
    "create_attestation",
    "verify_attestation",
    # Shields
    "ShieldManager",
    "ShieldPolicy",
    # Aegis
    "AegisEngine",
    "SecurityManifest",
    # Federation
    "FederationPeer",
    "establish_trust",
    # Ledger
    "LedgerWriter",
    "LedgerEvent",
]
```

---

## Dependency Rules

### Dependency Graph

```
                    ┌─────────┐
                    │  infra  │  (CLI, API, MCP, observability)
                    └────┬────┘
                         │ depends on
        ┌────────────────┼────────────────┐
        ▼                ▼                ▼
   ┌─────────┐      ┌─────────┐      ┌─────────┐
   │  core   │      │   fab   │      │  eval   │
   └────┬────┘      └────┬────┘      └────┬────┘
        │                │                │
        └────────────────┼────────────────┘
                         │ depends on
                         ▼
                  ┌─────────────┐
                  │  cognition  │
                  └──────┬──────┘
                         │ depends on
            ┌────────────┴────────────┐
            ▼                         ▼
       ┌─────────┐               ┌─────────┐
       │ domain  │               │  trust  │
       └─────────┘               └─────────┘
```

### Allowed Dependencies Matrix

| From ↓ / To → | core | fab | cognition | eval | infra | domain | trust |
|---------------|------|-----|-----------|------|-------|--------|-------|
| **core** | — | ✗ | ✓ | ✗ | ✗ | ✓ | ✓ |
| **fab** | ✗ | — | ✓ | ✗ | ✗ | ✓ | ✓ |
| **cognition** | ✗ | ✗ | — | ✗ | ✗ | ✓ | ✓ |
| **eval** | ✓ | ✓ | ✓ | — | ✗ | ✓ | ✓ |
| **infra** | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ |
| **domain** | ✗ | ✗ | ✗ | ✗ | ✗ | — | ✓ |
| **trust** | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | — |

**Key rules:**
1. `trust/` is foundational — no dependencies on other super-packages
2. `domain/` only depends on `trust/` — feature modules are isolated
3. `cognition/` depends on `domain/` and `trust/` — learning uses domain concepts
4. `core/` and `fab/` depend on `cognition/`, `domain/`, `trust/` — orchestration uses learning
5. `eval/` can depend on everything except `infra/` — evaluation needs access to all systems
6. `infra/` can depend on everything — it's the interface layer

### Enforcement via import-linter

**Configuration (`.importlinter`):**

```ini
[importlinter]
root_package = cyntra
include_external_packages = False

[importlinter:contract:layers]
name = Super-package layer contract
type = layers
layers =
    cyntra.infra
    cyntra.eval
    cyntra.core
    cyntra.fab
    cyntra.cognition
    cyntra.domain
    cyntra.trust
containers =
    cyntra

[importlinter:contract:trust-independence]
name = Trust package has no internal dependencies
type = independence
modules =
    cyntra.trust

[importlinter:contract:domain-isolation]
name = Domain modules only depend on trust
type = forbidden
source_modules =
    cyntra.domain
forbidden_modules =
    cyntra.core
    cyntra.fab
    cyntra.cognition
    cyntra.eval
    cyntra.infra

[importlinter:contract:no-circular]
name = No circular dependencies between super-packages
type = independence
modules =
    cyntra.core
    cyntra.fab
```

**CI integration:**

```yaml
# .github/workflows/lint.yml
- name: Check import rules
  run: |
    pip install import-linter
    lint-imports
```

### Intra-Package Dependencies

Within each super-package, sub-packages follow their architectural style:

**`core/` (Layered):**
```
runner → dispatcher → scheduler
           ↓
       verifier → gates
           ↓
        state ← workcell
           ↓
       adapters
```

**`trust/` (Layered):**
```
federation → settlement → network
                ↓
            aegis → shields
                ↓
          attestation → membrane
                ↓
           primitives → ledger
```

**`fab/` (Hexagonal):**
```
        ┌─── api ───┐
        │           │
    stages ← core → critics
        │           │
        └─ adapters ┘
              ↓
           domain
              ↓
           infra
```

---

## Public API Requirements

### Rules

1. **Every `__init__.py` must define `__all__`** — No implicit exports
2. **Only `__all__` members are public API** — Everything else is internal
3. **Re-exports must be explicit** — `from .foo import Bar` in `__init__.py`
4. **Type annotations required** — All public functions must have type hints
5. **Docstrings required** — All public classes/functions must have docstrings

### Enforcement

**Ruff configuration (`pyproject.toml`):**

```toml
[tool.ruff.lint]
select = [
    "D",      # pydocstyle - docstring checks
    "ANN",    # flake8-annotations - type annotations
]

[tool.ruff.lint.pydocstyle]
convention = "google"

[tool.ruff.lint.per-file-ignores]
"**/__init__.py" = ["F401"]  # Allow unused imports in __init__.py (re-exports)
```

**Custom check for `__all__` (added to CI):**

```python
# scripts/check_all_exports.py
"""Verify all __init__.py files define __all__."""
import ast
from pathlib import Path

def check_init_files():
    errors = []
    for init_file in Path("kernel/src/cyntra").rglob("__init__.py"):
        content = init_file.read_text()
        tree = ast.parse(content)
        has_all = any(
            isinstance(node, ast.Assign)
            and any(t.id == "__all__" for t in node.targets if isinstance(t, ast.Name))
            for node in tree.body
        )
        if not has_all:
            errors.append(str(init_file))

    if errors:
        print("Missing __all__ in:")
        for e in errors:
            print(f"  {e}")
        exit(1)
    print("All __init__.py files define __all__")

if __name__ == "__main__":
    check_init_files()
```

### Documentation

Public APIs are documented in `docs/api/`:

```
docs/api/
├── core.md         # core/ public API reference
├── fab.md          # fab/ public API reference
├── cognition.md    # cognition/ public API reference
├── eval.md         # eval/ public API reference
├── infra.md        # infra/ public API reference
├── domain.md       # domain/ public API reference
└── trust.md        # trust/ public API reference
```

---

## Test Coverage Targets

### Coverage by Super-Package

| Super-Package | Current Coverage | Target Coverage | Priority |
|---------------|------------------|-----------------|----------|
| `core/` | ~27% | **80%** | P0 — Critical path |
| `fab/` | ~12% | **60%** | P1 — Complex, many integrations |
| `cognition/` | ~35% | **70%** | P1 — Learning systems |
| `eval/` | ~45% | **80%** | P0 — Must be reliable |
| `infra/` | ~20% | **60%** | P2 — Interface layer |
| `domain/` | ~15% | **50%** | P2 — Feature modules |
| `trust/` | ~25% | **90%** | P0 — Security critical |

### Test Organization

```
kernel/tests/
├── core/               # core/ tests
│   ├── test_scheduler.py
│   ├── test_dispatcher.py
│   ├── test_verifier.py
│   ├── test_runner.py
│   └── integration/
│
├── fab/                # fab/ tests (existing)
│   └── ...
│
├── cognition/          # cognition/ tests
│   ├── test_memory.py
│   ├── test_dynamics.py
│   ├── test_evolve.py
│   └── ...
│
├── eval/               # eval/ tests
│   ├── bench/
│   ├── universe/
│   └── ...
│
├── infra/              # infra/ tests
│   ├── test_api.py
│   ├── test_cli.py
│   └── ...
│
├── domain/             # domain/ tests
│   ├── skills/
│   ├── terraform/
│   └── ...
│
├── trust/              # trust/ tests
│   ├── test_primitives.py
│   ├── test_attestation.py
│   └── ...
│
└── integration/        # Cross-package integration tests
    ├── test_kernel_flow.py
    └── test_fab_pipeline.py
```

### CI Configuration

```yaml
# .github/workflows/test.yml
- name: Run tests with coverage
  run: |
    pytest --cov=cyntra --cov-report=xml --cov-fail-under=50

- name: Check critical package coverage
  run: |
    # Extract per-package coverage from XML
    python scripts/check_package_coverage.py \
      --package cyntra.core --min 80 \
      --package cyntra.trust --min 90 \
      --package cyntra.eval --min 80
```

---

## File Size Guidelines

### Soft Limits

| Threshold | Action |
|-----------|--------|
| **>500 lines** | Consider splitting if multiple concerns |
| **>1000 lines** | Should be split unless single cohesive concern |
| **>2000 lines** | Must be split — no exceptions |

### Current Violations

| File | Lines | Action |
|------|-------|--------|
| `cli.py` | 7,384 | Split into `infra/cli/` |
| `fab/stage_executor.py` | 2,560 | Delete (superseded) |
| `kernel/runner.py` | 2,145 | Split: `runner.py`, `context.py`, `loop.py` |
| `kernel/sentinel.py` | 2,019 | Split into `core/sentinel/` package |
| `fab/godot.py` | 1,518 | Move to `fab/adapters/godot/` |
| `fab/render.py` | 1,504 | Delete (superseded) |
| `fab/playability_gate.py` | 1,305 | Move to `fab/adapters/godot/` |
| `indexing/cocoindex_app.py` | 2,755 | Split by concern |

### Splitting Guidelines

**When to split:**
- Multiple unrelated classes in one file
- File has multiple "sections" separated by comments
- Imports at top span many unrelated modules
- Tests for the file are hard to organize

**How to split:**
1. Identify seams (interfaces, data classes, utilities)
2. Extract to separate files with clear names
3. Re-export from `__init__.py` for backward compatibility
4. Update imports across codebase

**Seam identification for large files:**

| File | Seams | Split Into |
|------|-------|------------|
| `cli.py` | Command groups | `kernel.py`, `fab.py`, `dev.py`, `admin.py`, `evolve.py` |
| `runner.py` | Context vs loop | `runner.py`, `context.py`, `loop.py` |
| `sentinel.py` | Each sentinel type | `base.py`, `bead_gardener.py`, `doc_sync.py`, ... |

---

## Migration Plan

### Phase Overview

| Phase | Description | Files Changed | Risk |
|-------|-------------|---------------|------|
| 1 | Create super-package structure | ~20 new `__init__.py` | Low |
| 2 | Move `trust/` packages | ~45 files | Low |
| 3 | Move `domain/` packages | ~120 files | Low |
| 4 | Move `cognition/` packages | ~85 files | Medium |
| 5 | Move `eval/` packages | ~95 files | Medium |
| 6 | Move `core/` packages + split large files | ~70 files | High |
| 7 | Move `infra/` packages + decompose CLI | ~50 files | High |
| 8 | Complete `fab/` internal migration | ~65 files | Medium |
| 9 | Cleanup and validation | — | Low |

### Phase 1: Create Super-Package Structure

**Create directory structure:**

```bash
mkdir -p kernel/src/cyntra/{core,cognition,eval,infra,domain,trust}
```

**Create `__init__.py` files with empty `__all__`:**

```python
# kernel/src/cyntra/core/__init__.py
"""Core orchestration engine."""

__all__: list[str] = []
```

**Validation:**
- `python -c "import cyntra.core"` succeeds
- `lint-imports` passes

---

### Phase 2: Move `trust/` Packages

**Moves:**
```
trust/          → trust/primitives/
attestation/    → trust/attestation/
shields/        → trust/shields/
aegis/          → trust/aegis/
membrane/       → trust/membrane/
federation/     → trust/federation/
settlement/     → trust/settlement/
network/        → trust/network/
ledger/         → trust/ledger/
```

**Script:**
```bash
# Move packages
mv kernel/src/cyntra/trust kernel/src/cyntra/trust_old
mkdir -p kernel/src/cyntra/trust/primitives
mv kernel/src/cyntra/trust_old/* kernel/src/cyntra/trust/primitives/
rmdir kernel/src/cyntra/trust_old

mv kernel/src/cyntra/attestation kernel/src/cyntra/trust/
mv kernel/src/cyntra/shields kernel/src/cyntra/trust/
mv kernel/src/cyntra/aegis kernel/src/cyntra/trust/
mv kernel/src/cyntra/membrane kernel/src/cyntra/trust/
mv kernel/src/cyntra/federation kernel/src/cyntra/trust/
mv kernel/src/cyntra/settlement kernel/src/cyntra/trust/
mv kernel/src/cyntra/network kernel/src/cyntra/trust/
mv kernel/src/cyntra/ledger kernel/src/cyntra/trust/

# Update all imports
find kernel/src kernel/tests -name "*.py" -exec sed -i '' \
  -e 's/from cyntra\.trust\./from cyntra.trust.primitives./g' \
  -e 's/from cyntra\.attestation/from cyntra.trust.attestation/g' \
  -e 's/from cyntra\.shields/from cyntra.trust.shields/g' \
  -e 's/from cyntra\.aegis/from cyntra.trust.aegis/g' \
  -e 's/from cyntra\.membrane/from cyntra.trust.membrane/g' \
  -e 's/from cyntra\.federation/from cyntra.trust.federation/g' \
  -e 's/from cyntra\.settlement/from cyntra.trust.settlement/g' \
  -e 's/from cyntra\.network/from cyntra.trust.network/g' \
  -e 's/from cyntra\.ledger/from cyntra.trust.ledger/g' \
  {} \;
```

**Validation:**
- `pytest kernel/tests/` passes
- `lint-imports` passes
- `ruff check kernel/` passes

---

### Phase 3: Move `domain/` Packages

**Moves:**
```
skills/     → domain/skills/
terraform/  → domain/terraform/
ui/         → domain/ui/
audio/      → domain/audio/
backbay/    → domain/backbay/
cockpit/    → domain/cockpit/
research/   → domain/research/
immersa/    → domain/immersa/
```

**Import update pattern:**
```
from cyntra.skills → from cyntra.domain.skills
from cyntra.terraform → from cyntra.domain.terraform
...
```

**Validation:** Same as Phase 2

---

### Phase 4: Move `cognition/` Packages

**Moves:**
```
memory/     → cognition/memory/
dynamics/   → cognition/dynamics/
evolve/     → cognition/evolve/
sleeptime/  → cognition/sleeptime/
planner/    → cognition/planner/
```

**Import update pattern:**
```
from cyntra.memory → from cyntra.cognition.memory
from cyntra.dynamics → from cyntra.cognition.dynamics
...
```

**Validation:** Same as Phase 2

---

### Phase 5: Move `eval/` Packages

**Moves:**
```
bench/       → eval/bench/
playtest/    → eval/playtest/
universe/    → eval/universe/
scenarios/   → eval/scenarios/
tournaments/ → eval/tournaments/
```

**Import update pattern:**
```
from cyntra.bench → from cyntra.eval.bench
from cyntra.universe → from cyntra.eval.universe
...
```

**Validation:** Same as Phase 2

---

### Phase 6: Move `core/` Packages + Split Large Files

**Moves:**
```
kernel/scheduler.py   → core/scheduler/scheduler.py
kernel/dispatcher.py  → core/dispatcher/dispatcher.py
kernel/verifier.py    → core/verifier/verifier.py
kernel/runner.py      → core/runner/runner.py + context.py + loop.py
kernel/sentinel.py    → core/sentinel/*.py (split)
kernel/config.py      → core/scheduler/routing.py
state/                → core/state/
workcell/             → core/workcell/
adapters/             → core/adapters/
gates/                → core/gates/
```

**Split `kernel/runner.py` (2,145 lines):**

| Extract | Target | Content |
|---------|--------|---------|
| `RunContext` dataclass | `core/runner/context.py` | ~200 lines |
| `_run_loop()` | `core/runner/loop.py` | ~800 lines |
| `KernelRunner` class | `core/runner/runner.py` | ~1,100 lines |

**Split `kernel/sentinel.py` (2,019 lines):**

| Extract | Target | Content |
|---------|--------|---------|
| `BaseSentinel` | `core/sentinel/base.py` | ~150 lines |
| `BeadGardener` | `core/sentinel/bead_gardener.py` | ~400 lines |
| `DocSync` | `core/sentinel/doc_sync.py` | ~350 lines |
| `MemoryGardener` | `core/sentinel/memory_gardener.py` | ~400 lines |
| `SecuritySentinel` | `core/sentinel/security.py` | ~350 lines |
| `SentinelManager` | `core/sentinel/manager.py` | ~350 lines |

**Validation:**
- All tests pass
- `from cyntra.core import Scheduler, Dispatcher, Verifier` works
- No circular imports

---

### Phase 7: Move `infra/` Packages + Decompose CLI

**Moves:**
```
api/           → infra/api/
mcp/           → infra/mcp/
observability/ → infra/observability/
hooks/         → infra/hooks/
prompts/       → infra/prompts/
```

**Decompose `cli.py` (7,384 lines):**

| Extract | Target | Content |
|---------|--------|---------|
| Kernel commands | `infra/cli/kernel.py` | `run`, `status`, `workcell` |
| Fab commands | `infra/cli/fab.py` | `gate`, `render`, `world`, `fab-*` |
| Dev commands | `infra/cli/dev.py` | `test`, `lint`, `bench`, `check` |
| Admin commands | `infra/cli/admin.py` | `keys`, `config`, `init` |
| Evolve commands | `infra/cli/evolve.py` | `evolve`, `genome`, `pareto` |
| Shared utilities | `infra/cli/common.py` | Output helpers, config loading |
| Entry point | `infra/cli/__init__.py` | `main()`, arg parsing |

**Root `cli.py` becomes:**
```python
"""Cyntra CLI - compatibility wrapper."""
from cyntra.infra.cli import main

if __name__ == "__main__":
    main()
```

**Update `pyproject.toml` entry points:**
```toml
[project.scripts]
cyntra = "cyntra.infra.cli:main"
```

**Validation:**
- `cyntra --help` works
- All CLI commands function correctly
- Entry point unchanged for users

---

### Phase 8: Complete `fab/` Internal Migration

Execute the plan in `2026-01-15-fab-legacy-migration.md`:

1. Delete 14 superseded legacy files
2. Move 40 files to new locations within `fab/`
3. Keep 4 thin entry points

**Key moves:**
- `fab/stage_executor.py` → DELETE
- `fab/render.py` → DELETE
- `fab/godot.py` → `fab/adapters/godot/export_gate.py`
- `fab/*_runpod.py` → `fab/adapters/runpod/`
- `fab/theme_*.py` → `fab/domain/themes/`
- `fab/mesh_*.py` → `fab/domain/meshes/`

**Validation:**
- `fab-world build` works
- `fab-gate` works
- All fab tests pass

---

### Phase 9: Cleanup and Validation

**Final checks:**

1. **No orphaned files:**
   ```bash
   find kernel/src/cyntra -maxdepth 1 -name "*.py" ! -name "__init__.py" ! -name "cli.py"
   # Should return nothing except cli.py
   ```

2. **All `__all__` defined:**
   ```bash
   python scripts/check_all_exports.py
   ```

3. **Dependency rules pass:**
   ```bash
   lint-imports
   ```

4. **Full test suite:**
   ```bash
   pytest kernel/tests/ -v
   ```

5. **Type checking:**
   ```bash
   mypy kernel/src/cyntra/
   ```

6. **Import test from clean environment:**
   ```python
   # Verify all public APIs importable
   from cyntra.core import Scheduler, Dispatcher, Verifier
   from cyntra.fab import WorldRunner, run_gate
   from cyntra.cognition import MemoryDatabase, PromptGenome
   from cyntra.eval import BenchmarkExecutor, Universe
   from cyntra.infra import create_api_server, main
   from cyntra.domain import SkillRegistry, TerrainGenerator
   from cyntra.trust import MerkleTree, Attestation
   ```

---

## Appendix A: Complete File Migration Matrix

### Files to DELETE

| Current Path | Reason |
|--------------|--------|
| `fab/stage_executor.py` | Superseded by `fab/core/stage/` |
| `fab/iteration.py` | Superseded by `fab/core/repair/` |
| `fab/mesh_generator.py` | Superseded by `fab/stages/mesh_gen/` |
| `fab/mesh_critic.py` | Superseded by `fab/critics/geometry/` |
| `fab/world_config.py` | Superseded by `fab/core/pipeline/` |
| `fab/world_manifest.py` | Superseded by `fab/core/pipeline/` |
| `fab/vault.py` | Superseded by `fab/infra/storage/` |
| `fab/dynamics_logger.py` | Superseded by `fab/infra/logging/` |
| `fab/comfyui_client.py` | Superseded by `fab/adapters/comfyui/` |
| `fab/templates.py` | Superseded by `fab/stages/template/` |
| `fab/render.py` | Superseded by `fab/adapters/blender/` |
| `fab/styleframe.py` | Unused |
| `fab/multi_category.py` | Unused |
| `fab/workflow_registry.py` | Unused |

### Files to MOVE (Summary)

| From | To | Count |
|------|----|-------|
| `trust/`, `attestation/`, etc. | `trust/*/` | 45 |
| `skills/`, `terraform/`, etc. | `domain/*/` | 120 |
| `memory/`, `dynamics/`, etc. | `cognition/*/` | 85 |
| `bench/`, `playtest/`, etc. | `eval/*/` | 95 |
| `kernel/`, `state/`, etc. | `core/*/` | 70 |
| `api/`, `mcp/`, etc. | `infra/*/` | 50 |
| `fab/*.py` (legacy) | `fab/*/` | 40 |

**Total files moved:** ~505

### Files to KEEP (Entry Points)

| File | Purpose |
|------|---------|
| `cli.py` | Thin wrapper → `infra/cli/` |
| `__init__.py` | Package root |
| `fab/world.py` | CLI entry |
| `fab/world_runner.py` | `run_world()` entry (reduced) |
| `fab/gate.py` | Gate CLI entry (reduced) |
| `fab/__init__.py` | Package init |

---

## Appendix B: Import Update Patterns

### Automated Replacement Script

```bash
#!/bin/bash
# scripts/migrate_imports.sh

set -e

# Phase 2: trust
sed -i '' 's/from cyntra\.trust\./from cyntra.trust.primitives./g' "$@"
sed -i '' 's/from cyntra\.attestation/from cyntra.trust.attestation/g' "$@"
sed -i '' 's/from cyntra\.shields/from cyntra.trust.shields/g' "$@"
sed -i '' 's/from cyntra\.aegis/from cyntra.trust.aegis/g' "$@"
sed -i '' 's/from cyntra\.membrane/from cyntra.trust.membrane/g' "$@"
sed -i '' 's/from cyntra\.federation/from cyntra.trust.federation/g' "$@"
sed -i '' 's/from cyntra\.settlement/from cyntra.trust.settlement/g' "$@"
sed -i '' 's/from cyntra\.network/from cyntra.trust.network/g' "$@"
sed -i '' 's/from cyntra\.ledger/from cyntra.trust.ledger/g' "$@"

# Phase 3: domain
sed -i '' 's/from cyntra\.skills/from cyntra.domain.skills/g' "$@"
sed -i '' 's/from cyntra\.terraform/from cyntra.domain.terraform/g' "$@"
sed -i '' 's/from cyntra\.ui/from cyntra.domain.ui/g' "$@"
sed -i '' 's/from cyntra\.audio/from cyntra.domain.audio/g' "$@"
sed -i '' 's/from cyntra\.backbay/from cyntra.domain.backbay/g' "$@"
sed -i '' 's/from cyntra\.cockpit/from cyntra.domain.cockpit/g' "$@"
sed -i '' 's/from cyntra\.research/from cyntra.domain.research/g' "$@"
sed -i '' 's/from cyntra\.immersa/from cyntra.domain.immersa/g' "$@"

# Phase 4: cognition
sed -i '' 's/from cyntra\.memory/from cyntra.cognition.memory/g' "$@"
sed -i '' 's/from cyntra\.dynamics/from cyntra.cognition.dynamics/g' "$@"
sed -i '' 's/from cyntra\.evolve/from cyntra.cognition.evolve/g' "$@"
sed -i '' 's/from cyntra\.sleeptime/from cyntra.cognition.sleeptime/g' "$@"
sed -i '' 's/from cyntra\.planner/from cyntra.cognition.planner/g' "$@"

# Phase 5: eval
sed -i '' 's/from cyntra\.bench/from cyntra.eval.bench/g' "$@"
sed -i '' 's/from cyntra\.playtest/from cyntra.eval.playtest/g' "$@"
sed -i '' 's/from cyntra\.universe/from cyntra.eval.universe/g' "$@"
sed -i '' 's/from cyntra\.scenarios/from cyntra.eval.scenarios/g' "$@"
sed -i '' 's/from cyntra\.tournaments/from cyntra.eval.tournaments/g' "$@"

# Phase 6: core
sed -i '' 's/from cyntra\.kernel/from cyntra.core/g' "$@"
sed -i '' 's/from cyntra\.state/from cyntra.core.state/g' "$@"
sed -i '' 's/from cyntra\.workcell/from cyntra.core.workcell/g' "$@"
sed -i '' 's/from cyntra\.adapters/from cyntra.core.adapters/g' "$@"
sed -i '' 's/from cyntra\.gates/from cyntra.core.gates/g' "$@"

# Phase 7: infra
sed -i '' 's/from cyntra\.api/from cyntra.infra.api/g' "$@"
sed -i '' 's/from cyntra\.mcp/from cyntra.infra.mcp/g' "$@"
sed -i '' 's/from cyntra\.observability/from cyntra.infra.observability/g' "$@"
sed -i '' 's/from cyntra\.hooks/from cyntra.infra.hooks/g' "$@"
sed -i '' 's/from cyntra\.prompts/from cyntra.infra.prompts/g' "$@"

echo "Import migration complete"
```

**Usage:**
```bash
find kernel/src kernel/tests -name "*.py" -exec ./scripts/migrate_imports.sh {} +
```

---

## Appendix C: Validation Checklist

### Pre-Migration

- [ ] Full test suite passes: `pytest kernel/tests/`
- [ ] Type checking passes: `mypy kernel/src/cyntra/`
- [ ] Linting passes: `ruff check kernel/`
- [ ] Git working tree clean

### Per-Phase

- [ ] Files moved to correct locations
- [ ] Imports updated across codebase
- [ ] `__init__.py` created with `__all__`
- [ ] Tests pass
- [ ] `lint-imports` passes
- [ ] Commit created with descriptive message

### Post-Migration

- [ ] All entry points work (`cyntra --help`, `fab-world`, etc.)
- [ ] No orphaned files at old locations
- [ ] All `__all__` exports defined
- [ ] Dependency rules enforced
- [ ] Documentation updated
- [ ] CHANGELOG updated

---

## Appendix D: Rollback Procedures

### Per-Phase Rollback

Each phase is a single commit. To rollback:

```bash
git revert <phase-commit-sha>
```

### Full Rollback

If migration fails catastrophically:

```bash
git reset --hard <pre-migration-sha>
```

### Partial Rollback

If specific super-package has issues:

1. Identify the phase commit for that super-package
2. `git revert <phase-commit>`
3. Fix issues
4. Re-apply phase

---

## Changelog

| Date | Version | Changes |
|------|---------|---------|
| 2026-01-15 | 0.1.0 | Initial draft |
