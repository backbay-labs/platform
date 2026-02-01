# Fab Architecture Proposal

**Date:** 2026-01-14
**Status:** Draft
**Context:** Restructuring fab system for WorldPlay + mesh gen integration

---

## Kernel ↔ Fab Integration

> **Critical Context**: Before discussing internal fab architecture, we must understand how fab integrates with the Cyntra kernel autonomous agent system.

### The Two Systems

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           CYNTRA KERNEL                                      │
│  Scheduler → Dispatcher → Workcells → Verifier → Issue State                │
│                                                                              │
│  Owns: Beads graph, routing, LLM agents, retry/escalation logic             │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                    ┌───────────────┼───────────────┐
                    │               │               │
                    ▼               ▼               ▼
            ┌─────────────┐ ┌─────────────┐ ┌─────────────┐
            │ Code Gates  │ │  Fab Gates  │ │ Fab World   │
            │ (test/lint) │ │ (realism)   │ │ (pipeline)  │
            └─────────────┘ └─────────────┘ └─────────────┘
                                    │               │
                                    └───────┬───────┘
                                            ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                            FAB SYSTEM                                        │
│  Gates → Critics → Renders → WorldRunner → Stage Executors                  │
│                                                                              │
│  Owns: Quality evaluation, deterministic rendering, world pipelines         │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Two Modes of Operation

| Mode | Trigger | Orchestrator | LLM Involved? | Example |
|------|---------|--------------|---------------|---------|
| **Gate Mode** | `asset:car` + `gate:realism` | Kernel (Verifier) | Yes - agent generates asset | Car model generation |
| **World Mode** | `asset:world` | Fab (WorldRunner) | No - deterministic pipeline | Crystal cave world build |

#### Gate Mode: Kernel Orchestrates, Fab Evaluates

```
Bead Issue: "Generate realistic car model"
  tags: [asset:car, gate:realism]
         │
         ▼
┌─────────────────────────────────────────────────────────────────┐
│ KERNEL DISPATCHER                                                │
│   Routes to Claude/Codex agent                                   │
│   Manifest: job_type="code", gates={fab-realism, fab-godot}     │
└─────────────────────────────────────────────────────────────────┘
         │
         ▼ Agent generates car.blend
         │
┌─────────────────────────────────────────────────────────────────┐
│ KERNEL VERIFIER                                                  │
│   Runs code gates (test, lint)                                   │
│   Calls fab gates (realism, godot)                               │
└─────────────────────────────────────────────────────────────────┘
         │
         ▼ fab.gate.run_gate()
         │
┌─────────────────────────────────────────────────────────────────┐
│ FAB GATE                                                         │
│   Renders asset (Blender CPU)                                    │
│   Evaluates critics (CLIP, geometry, realism)                    │
│   Returns verdict + next_actions                                 │
└─────────────────────────────────────────────────────────────────┘
         │
         ▼ {verdict: "fail", next_actions: [...]}
         │
┌─────────────────────────────────────────────────────────────────┐
│ KERNEL RUNNER                                                    │
│   Injects repair hints into issue description                    │
│   Sets status="ready" for retry OR creates escalation            │
└─────────────────────────────────────────────────────────────────┘
```

#### World Mode: Fab Orchestrates Internally

```
Bead Issue: "Build crystal cave world"
  tags: [asset:world]
         │
         ▼
┌─────────────────────────────────────────────────────────────────┐
│ KERNEL DISPATCHER                                                │
│   Routes to FabWorldAdapter (non-LLM)                            │
│   Manifest: job_type="fab-world", world_config={...}            │
└─────────────────────────────────────────────────────────────────┘
         │
         ▼ FabWorldAdapter.execute()
         │
┌─────────────────────────────────────────────────────────────────┐
│ FAB WORLD RUNNER                                                 │
│   Loads world.yaml                                               │
│   Executes stages in DAG order:                                  │
│     capture → reconstruction → mesh_gen → gate → template        │
│   Each stage has its own executor                                │
└─────────────────────────────────────────────────────────────────┘
         │
         ▼ PatchProof with verification
         │
┌─────────────────────────────────────────────────────────────────┐
│ KERNEL RUNNER                                                    │
│   Receives proof from FabWorldAdapter                            │
│   Updates issue status based on verification                     │
└─────────────────────────────────────────────────────────────────┘
```

### Where New Stages Fit

The new stages (reconstruction, scene_understanding, template) are **World Mode** components:

```yaml
# fab/worlds/crystal_cave/world.yaml
stages:
  - id: capture           # WorldPlay video capture
    type: capture

  - id: reconstruct       # Gen3R video → point cloud (NEW)
    type: reconstruction

  - id: mesh_env          # Point cloud → mesh
    type: blender

  - id: mesh_props        # Keyframes → prop meshes
    type: mesh_gen

  - id: gate_quality      # Quality check
    type: gate

  - id: understand_scene  # Semantic labels, spawns (NEW)
    type: scene_understanding

  - id: sim_ready_compile # Inject markers + colliders + physics defaults (NEW)
    type: blender         # (future: dedicated stage type)

  - id: export_godot      # GLB + navmesh
    type: godot

  - id: instantiate_game  # Apply fps_explorer template (NEW)
    type: template
```

See `docs/plans/2026-01-15-godot-simready-offline-pipeline.md` for the “SimReady”/physics-compiler
spec that grounds `sim_ready_compile` in existing Fab Godot gates and templates.

### Agent-Driven Repair Integration

When a **Gate Mode** fab gate fails, the kernel's retry loop handles it:

```python
# Kernel writes repair hints to issue (runner.py)
issue.description += """
<!-- DEV_KERNEL_AUTOGEN_REPAIR -->
## Kernel Repair Hints (Attempt 2)
### fab-realism
- [P1] `GEO_SCALE_IMPLAUSIBLE`: Asset is too large for category.
  Fix: Scale uniformly to match typical car dimensions (4-5m length).
<!-- /DEV_KERNEL_AUTOGEN_REPAIR -->
"""
```

For **World Mode**, repair happens differently:
1. Gate stage fails within WorldRunner
2. RepairRouter decides: auto-repair (Blender script) or regenerate
3. If exhausted, WorldRunner returns failure to FabWorldAdapter
4. Kernel receives failed proof, can create escalation issue

### The Boundary

| Responsibility | Kernel | Fab |
|----------------|--------|-----|
| Issue scheduling | ✓ | |
| Toolchain routing | ✓ | |
| Workcell sandboxing | ✓ | |
| LLM agent dispatch | ✓ | |
| Retry/escalation logic | ✓ | |
| Issue state management | ✓ | |
| Quality gate execution | ✓ (invokes) | ✓ (implements) |
| Critic evaluation | | ✓ |
| Deterministic rendering | | ✓ |
| World pipeline orchestration | | ✓ |
| Repair playbooks | | ✓ |
| Stage execution | | ✓ |

### Architectural Implication

The fab architecture proposal must:

1. **Preserve the gate interface** - `run_gate()` returns verdict + next_actions for kernel
2. **Keep WorldRunner as internal orchestrator** - Not exposed to kernel scheduling
3. **Support both modes** - Some components (critics, renderers) serve both modes
4. **Not duplicate kernel responsibilities** - No retry logic in fab, that's kernel's job

```
┌─────────────────────────────────────────────────────────────────┐
│                        KERNEL                                    │
│  ┌─────────┐  ┌────────────┐  ┌──────────┐  ┌───────────────┐  │
│  │ Beads   │→ │ Dispatcher │→ │ Workcell │→ │   Verifier    │  │
│  └─────────┘  └────────────┘  └──────────┘  └───────────────┘  │
│                     │                              │             │
│              ┌──────┴──────┐                ┌──────┴──────┐     │
│              ▼             ▼                ▼             ▼     │
│         Claude/Codex  FabWorldAdapter   CodeGates    FabGates   │
│              │             │                             │      │
└──────────────│─────────────│─────────────────────────────│──────┘
               │             │                             │
               ▼             ▼                             ▼
┌──────────────────────────────────────────────────────────────────┐
│                          FAB                                      │
│                                                                   │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │                     WorldRunner                              │ │
│  │  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐        │ │
│  │  │ capture │→ │reconstruct│→ │mesh_gen │→ │  gate   │→ ...  │ │
│  │  └─────────┘  └─────────┘  └─────────┘  └─────────┘        │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                   │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │                     GateEvaluator                            │ │
│  │  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐        │ │
│  │  │ render  │→ │ critics │→ │ verdict │→ │next_acts│        │ │
│  │  └─────────┘  └─────────┘  └─────────┘  └─────────┘        │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                   │
└──────────────────────────────────────────────────────────────────┘
```

---

## Executive Summary

The current fab system has grown organically into ~100 Python files with duplicated patterns, mixed abstraction levels, and scattered domain concepts. This proposal defines a clean architecture that:

1. **Unifies the stage/backend pattern** - One generic system, not per-stage-type copies
2. **Separates core domain from adapters** - Clean boundaries for external systems
3. **Introduces artifact contracts** - Explicit geometric conventions
4. **Consolidates configuration** - One coherent config system
5. **Enables the new stages** - Reconstruction, scene understanding, templates

## Current Pain Points

### 1. Duplicated Patterns

`MeshGenBackend` and `CaptureBackend` have identical structure:

```python
# mesh_gen/backends/base.py
class MeshGenBackend(ABC):
    name: str
    capabilities: list[BackendCapability]
    requirements: BackendRequirements
    async def generate(inputs, output_dir, params) -> MeshGenOutput

# capture/backends/base.py
class CaptureBackend(ABC):
    name: str
    supported_modes: list[CaptureMode]
    async def capture(inputs, output_dir, mode, params) -> CaptureOutput
```

Adding reconstruction, scene_understanding, and template stages requires copying this pattern 3 more times.

### 2. Flat File Structure

```
fab/
├── gate.py                  # Core
├── world_runner.py          # Core
├── nitrogen_client.py       # External integration
├── nitrogen_runpod.py       # External integration
├── theme.py                 # Domain: themes
├── theme_analytics.py       # Domain: themes
├── theme_discovery.py       # Domain: themes
├── theme_gate.py            # Domain: themes
├── theme_inheritance.py     # Domain: themes
├── theme_preview_server.py  # Domain: themes
├── theme_prompts.py         # Domain: themes
├── theme_report.py          # Domain: themes
├── material_generator.py    # Domain: materials
├── material_library.py      # Domain: materials
├── material_postprocess.py  # Domain: materials
├── material_batch.py        # Domain: materials
├── ... (80+ more files)
```

No clear boundaries between core, adapters, and domain modules.

### 3. Mixed Abstraction Levels

`stage_executor.py` has both:
- High-level dispatch logic (`execute_stage`)
- Low-level Blender subprocess management
- ComfyUI async handling
- Lazy import tricks

### 4. No Unified Registry

Each subsystem has its own registry pattern:
- `mesh_gen/registry.py` - BackendRegistry
- `scaffolds/registry.py` - ScaffoldRegistry
- `workflow_registry.py` - WorkflowRegistry

### 5. Implicit Contracts

Stage outputs don't declare:
- Coordinate system (Blender Z-up vs Godot Y-up)
- Units (meters, centimeters)
- Pose conventions (rotation order, matrix layout)

---

## Proposed Architecture

### Design Principles

1. **Hexagonal Architecture** - Core domain in center, adapters at edges
2. **Generic Abstractions** - One stage/backend pattern, parameterized
3. **Explicit Contracts** - Every artifact declares its conventions
4. **Composition over Inheritance** - Stage types compose behaviors
5. **Dependency Inversion** - Core depends on abstractions, not implementations

### Directory Structure

```
kernel/src/cyntra/fab/
│
├── core/                           # DOMAIN LOGIC (no external deps)
│   ├── __init__.py
│   │
│   ├── stage/                      # Stage abstraction
│   │   ├── __init__.py
│   │   ├── types.py                # StageType enum, StageSpec dataclass
│   │   ├── executor.py             # StageExecutorProtocol
│   │   ├── result.py               # StageResult, StageError
│   │   └── registry.py             # StageTypeRegistry
│   │
│   ├── backend/                    # Generic backend abstraction
│   │   ├── __init__.py
│   │   ├── base.py                 # Backend[I, O] generic protocol
│   │   ├── capability.py           # Capability system
│   │   ├── requirements.py         # HardwareRequirements
│   │   ├── registry.py             # BackendRegistry[T]
│   │   └── selection.py            # BackendSelector
│   │
│   ├── artifact/                   # Artifact contracts
│   │   ├── __init__.py
│   │   ├── contract.py             # ArtifactContract dataclass
│   │   ├── reference.py            # ArtifactRef (path + hash + contract)
│   │   ├── coordinates.py          # CoordinateSystem, transforms
│   │   └── validation.py           # Contract validation
│   │
│   ├── gate/                       # Quality gates
│   │   ├── __init__.py
│   │   ├── verdict.py              # GateVerdict, FailCode
│   │   ├── score.py                # GateScore, WeightedScore
│   │   ├── critic.py               # CriticProtocol, CriticResult
│   │   ├── evaluator.py            # GateEvaluator
│   │   └── config.py               # GateConfig, CriticConfig
│   │
│   ├── repair/                     # Repair system
│   │   ├── __init__.py
│   │   ├── action.py               # RepairAction enum
│   │   ├── decision.py             # RepairDecision
│   │   ├── history.py              # RepairHistory
│   │   ├── router.py               # RepairRouter
│   │   └── service.py              # RepairService (unified)
│   │
│   ├── state/                      # State & dynamics
│   │   ├── __init__.py
│   │   ├── asset_state.py          # FabAssetState (existing)
│   │   ├── transition.py           # FabTransition
│   │   └── dynamics.py             # DynamicsTracker
│   │
│   └── pipeline/                   # Pipeline orchestration
│       ├── __init__.py
│       ├── dag.py                  # DAG, topological sort
│       ├── orchestrator.py         # PipelineOrchestrator
│       ├── manifest.py             # WorldManifest (existing)
│       └── world_config.py         # WorldConfig (existing)
│
├── stages/                         # STAGE TYPE IMPLEMENTATIONS
│   ├── __init__.py
│   │
│   ├── blender/                    # type: blender
│   │   ├── __init__.py
│   │   ├── executor.py             # BlenderStageExecutor
│   │   ├── harness.py              # Blender subprocess harness
│   │   └── scripts/                # Bundled Blender scripts
│   │
│   ├── mesh_gen/                   # type: mesh_gen
│   │   ├── __init__.py
│   │   ├── executor.py             # MeshGenStageExecutor
│   │   ├── input.py                # MeshGenInput
│   │   ├── output.py               # MeshGenOutput
│   │   └── backends/
│   │       ├── __init__.py
│   │       ├── hunyuan3d.py
│   │       ├── triposg.py
│   │       └── midi.py
│   │
│   ├── capture/                    # type: capture
│   │   ├── __init__.py
│   │   ├── executor.py             # CaptureStageExecutor
│   │   ├── input.py                # CaptureInput
│   │   ├── output.py               # CaptureOutput
│   │   └── backends/
│   │       ├── __init__.py
│   │       ├── static.py
│   │       └── worldplay.py
│   │
│   ├── reconstruction/             # type: reconstruction (NEW)
│   │   ├── __init__.py
│   │   ├── executor.py             # ReconstructionStageExecutor
│   │   ├── input.py                # ReconstructionInput
│   │   ├── output.py               # ReconstructionOutput
│   │   └── backends/
│   │       ├── __init__.py
│   │       └── gen3r.py
│   │
│   ├── scene_understanding/        # type: scene_understanding (NEW)
│   │   ├── __init__.py
│   │   ├── executor.py
│   │   ├── semantic_labels.py      # SemanticLabels schema
│   │   ├── spawn_analysis.py       # SpawnAnalysis schema
│   │   ├── heuristics.py           # Level 1: Godot-side heuristics
│   │   └── models/
│   │       ├── __init__.py
│   │       ├── grounded_sam.py     # Level 3: Full 2D→3D
│   │       └── clip_classifier.py  # Level 2: Scene classification
│   │
│   ├── template/                   # type: template (NEW)
│   │   ├── __init__.py
│   │   ├── executor.py             # TemplateStageExecutor
│   │   ├── instantiator.py         # Template application
│   │   ├── registry.py             # TemplateRegistry
│   │   └── presets/
│   │       ├── __init__.py
│   │       ├── fps_explorer.py
│   │       ├── survival_vignette.py
│   │       └── ctf_micro.py
│   │
│   ├── gate/                       # type: gate
│   │   ├── __init__.py
│   │   └── executor.py             # GateStageExecutor
│   │
│   ├── godot/                      # type: godot
│   │   ├── __init__.py
│   │   ├── executor.py
│   │   └── exporter.py
│   │
│   └── comfyui/                    # type: comfyui
│       ├── __init__.py
│       ├── executor.py
│       └── client.py
│
├── critics/                        # CRITIC IMPLEMENTATIONS
│   ├── __init__.py
│   ├── geometry/
│   │   ├── manifold.py
│   │   ├── topology.py
│   │   └── bounds.py
│   ├── visual/
│   │   ├── alignment.py
│   │   ├── realism.py
│   │   ├── category.py
│   │   └── silhouette.py
│   ├── game_ready/
│   │   ├── uv_coverage.py
│   │   ├── material_slots.py
│   │   └── godot_compat.py
│   └── scene/
│       ├── coverage.py
│       ├── spawn_quality.py
│       └── navmesh_coverage.py
│
├── adapters/                       # EXTERNAL SYSTEM ADAPTERS
│   ├── __init__.py
│   │
│   ├── blender/                    # Blender integration
│   │   ├── __init__.py
│   │   ├── subprocess.py           # Blender subprocess runner
│   │   ├── render_harness.py       # Deterministic rendering
│   │   └── repairs/                # Auto-repair scripts
│   │       ├── make_watertight.py
│   │       ├── auto_uv.py
│   │       └── fix_normals.py
│   │
│   ├── godot/                      # Godot integration
│   │   ├── __init__.py
│   │   ├── exporter.py
│   │   ├── playability.py          # Playability gate
│   │   └── template_injector.py
│   │
│   ├── runpod/                     # RunPod GPU workers
│   │   ├── __init__.py
│   │   ├── manager.py
│   │   └── worker_pool.py
│   │
│   ├── comfyui/                    # ComfyUI workflows
│   │   ├── __init__.py
│   │   └── client.py
│   │
│   ├── nitrogen/                   # NitroGen policy provider
│   │   ├── __init__.py
│   │   ├── client.py
│   │   └── benchmark.py
│   │
│   └── ml/                         # ML model adapters
│       ├── __init__.py
│       ├── clip.py
│       ├── dino.py
│       └── grounded_sam.py
│
├── domain/                         # DOMAIN-SPECIFIC MODULES
│   ├── __init__.py
│   │
│   ├── themes/                     # Theme system
│   │   ├── __init__.py
│   │   ├── theme.py
│   │   ├── discovery.py
│   │   ├── inheritance.py
│   │   └── prompts.py
│   │
│   ├── materials/                  # Material system
│   │   ├── __init__.py
│   │   ├── library.py
│   │   ├── generator.py
│   │   └── batch.py
│   │
│   ├── scaffolds/                  # Procedural generation
│   │   ├── __init__.py
│   │   ├── base.py
│   │   ├── registry.py
│   │   └── presets/
│   │
│   └── outora/                     # Outora-specific
│       ├── __init__.py
│       ├── paths.py
│       └── game_contract.py
│
├── infra/                          # INFRASTRUCTURE
│   ├── __init__.py
│   │
│   ├── config/                     # Configuration loading
│   │   ├── __init__.py
│   │   ├── loader.py               # Unified config loader
│   │   ├── gate_config.py          # Gate config schema
│   │   ├── world_config.py         # World config schema
│   │   └── schemas/                # JSON schemas
│   │
│   ├── logging/                    # Logging & telemetry
│   │   ├── __init__.py
│   │   ├── dynamics.py             # Dynamics logger
│   │   └── telemetry.py
│   │
│   └── storage/                    # Storage abstractions
│       ├── __init__.py
│       ├── vault.py                # Asset vault
│       └── cache.py                # Model cache
│
└── api/                            # PUBLIC API
    ├── __init__.py
    ├── runner.py                   # WorldRunner (simplified)
    ├── gate.py                     # run_gate() entry point
    └── cli.py                      # CLI commands
```

---

## Core Abstractions

### 1. Unified Stage System

```python
# core/stage/types.py
from dataclasses import dataclass, field
from typing import Any, NewType

# Open type: strings with validation, not a closed Enum
# Allows plugins to register custom stage types
StageType = NewType("StageType", str)

# Built-in stage types (validated, but not exhaustive)
BUILTIN_STAGE_TYPES: set[str] = {
    "blender",
    "mesh_gen",
    "capture",
    "reconstruction",
    "scene_understanding",
    "template",
    "gate",
    "godot",
    "comfyui",
    "python",
}


def validate_stage_type(stage_type: str, registry: "StageTypeRegistry") -> list[str]:
    """Validate stage type is registered."""
    if stage_type not in registry.registered_types:
        return [f"Unknown stage type: {stage_type}. Registered: {registry.registered_types}"]
    return []


@dataclass(frozen=True)
class StageSpec:
    """Specification for a stage in a pipeline."""
    id: str
    type: str  # Open string, validated against registry
    depends_on: tuple[str, ...] = ()
    inputs: dict[str, Any] = field(default_factory=dict)
    params: dict[str, Any] = field(default_factory=dict)
    outputs: tuple[str, ...] = ()
    optional: bool = False

    # Backend selection (for stages that use backends)
    backend: str | None = None
    backend_fallback_chain: str | None = None


# core/stage/executor.py
from typing import Protocol, runtime_checkable
from .result import StageResult

@runtime_checkable
class StageExecutor(Protocol):
    """Protocol for stage executors."""

    stage_type: str  # Open string, not Enum

    async def execute(
        self,
        spec: StageSpec,
        context: StageContext,
    ) -> StageResult:
        """Execute a stage and return results."""
        ...

    def validate_spec(self, spec: StageSpec) -> list[str]:
        """Validate stage specification, return errors."""
        ...


# core/stage/registry.py
class StageTypeRegistry:
    """Registry for stage type executors."""

    _executors: dict[str, StageExecutor]

    def __init__(self) -> None:
        self._executors = {}

    @property
    def registered_types(self) -> set[str]:
        """Get all registered stage types."""
        return set(self._executors.keys())

    def register(self, executor: StageExecutor) -> None:
        """Register an executor for a stage type."""
        self._executors[executor.stage_type] = executor

    def get_executor(self, stage_type: str) -> StageExecutor:
        """Get executor for stage type."""
        if stage_type not in self._executors:
            raise ValueError(f"No executor registered for {stage_type}")
        return self._executors[stage_type]

    async def execute(self, spec: StageSpec, context: StageContext) -> StageResult:
        """Execute a stage using the appropriate executor (async)."""
        executor = self.get_executor(spec.type)
        return await executor.execute(spec, context)
```

### 2. Generic Backend System

```python
# core/backend/base.py
from typing import Protocol, TypeVar, Generic, runtime_checkable
from dataclasses import dataclass
from abc import abstractmethod

I = TypeVar("I")  # Input type
O = TypeVar("O")  # Output type


@dataclass(frozen=True)
class HardwareRequirements:
    """Hardware requirements for a backend."""
    vram_gb: float
    vram_gb_max: float | None = None
    cuda: bool = True
    min_ram_gb: int = 16


@runtime_checkable
class Backend(Protocol[I, O]):
    """Generic protocol for backends."""

    name: str
    requirements: HardwareRequirements

    def can_handle(self, inputs: I) -> bool:
        """Check if backend can handle these inputs."""
        ...

    async def execute(self, inputs: I, output_dir: Path, params: dict) -> O:
        """Execute the backend operation."""
        ...


class LoadableBackend(Backend[I, O], Protocol):
    """Backend that requires model loading."""

    @property
    def is_loaded(self) -> bool:
        """Check if model is loaded."""
        ...

    async def load_model(self) -> None:
        """Load model into memory/VRAM."""
        ...

    async def unload_model(self) -> None:
        """Unload model from memory/VRAM."""
        ...


# core/backend/registry.py
from typing import Generic, TypeVar

T = TypeVar("T", bound=Backend)


@dataclass
class BackendSelection(Generic[T]):
    """Result of backend selection."""
    backend_id: str
    backend: T
    reason: str
    fallback_chain: list[str]


class BackendRegistry(Generic[T]):
    """Generic registry for backends."""

    def __init__(self) -> None:
        self._backends: dict[str, T] = {}
        self._priorities: dict[str, int] = {}
        self._fallback_chains: dict[str, list[str]] = {}

    def register(
        self,
        backend_id: str,
        backend: T,
        priority: int = 10,
    ) -> None:
        """Register a backend."""
        self._backends[backend_id] = backend
        self._priorities[backend_id] = priority

    def select(
        self,
        inputs: Any | None = None,
        preferred: str | None = None,
        available_vram_gb: float | None = None,
        fallback_chain: str | None = None,
    ) -> BackendSelection[T] | None:
        """Select best backend for requirements."""
        candidates = self._filter(inputs, available_vram_gb)
        if not candidates:
            return None

        # Prefer specified backend
        if preferred and preferred in candidates:
            return self._make_selection(preferred, candidates, fallback_chain)

        # Sort by priority
        sorted_ids = sorted(candidates, key=lambda x: self._priorities.get(x, 10))
        return self._make_selection(sorted_ids[0], candidates, fallback_chain)
```

### 3. Artifact Contract System

**Design Decision**: Single canonical format, convert only at boundaries.

Rather than supporting arbitrary pairwise transforms (which gets hairy fast), we define
**one canonical contract** for all internal mesh artifacts. Conversion happens only at
system boundaries (import from external tools, export to Godot).

```python
# core/artifact/contract.py
from dataclasses import dataclass, field
from pathlib import Path


# ============================================================================
# CANONICAL CONTRACT - All internal artifacts use this format
# ============================================================================

@dataclass(frozen=True)
class CanonicalContract:
    """
    The ONE contract for all fab mesh artifacts.

    All stages produce artifacts in this format.
    Conversion happens only at boundaries:
    - Input boundary: Gen3R/OpenCV outputs → canonical
    - Output boundary: canonical → Godot Y-up
    """
    # Coordinate system: Blender convention (most fab work happens here)
    up_axis: str = "Z"
    forward_axis: str = "-Y"
    handedness: str = "right"

    # Units: always meters
    unit: str = "meters"

    # Rotation: quaternion xyzw (matches EpisodeTrace convention)
    rotation_format: str = "quaternion_xyzw"

    # Origin: world space
    origin: str = "world"


# Singleton canonical contract
CANONICAL = CanonicalContract()


# ============================================================================
# ARTIFACT REFERENCE - Tracks provenance, always canonical
# ============================================================================

@dataclass(frozen=True)
class ArtifactRef:
    """
    Reference to an artifact with provenance.

    All artifacts are in canonical contract - no need to store it.
    """
    path: Path
    sha256: str

    # Provenance
    stage_id: str
    created_at: str

    # Optional metadata
    size_bytes: int | None = None
    metadata: dict = field(default_factory=dict)

    @property
    def contract(self) -> CanonicalContract:
        """All artifacts use canonical contract."""
        return CANONICAL
```

**Note**: `core/artifact/` is purely declarative (no numpy/trimesh). Boundary converters
and mesh validation live in `adapters/` and `critics/` respectively.

```python
# adapters/coordinates.py (NOT in core/ - has numpy dependency)
import numpy as np

class BoundaryConverter:
    """
    Converts between external formats and canonical.

    This is the ONLY place coordinate transforms happen.
    Lives in adapters/ because it has numpy dependency.
    """

    @staticmethod
    def from_opencv(points: np.ndarray) -> np.ndarray:
        """Convert OpenCV Y-down to canonical Z-up."""
        # OpenCV: X-right, Y-down, Z-forward
        # Canonical (Blender): X-right, Y-forward, Z-up
        # Transform: x'=x, y'=-z, z'=y
        return points @ np.array([
            [1, 0, 0],
            [0, 0, 1],
            [0, -1, 0],
        ])

    @staticmethod
    def to_godot(points: np.ndarray) -> np.ndarray:
        """Convert canonical Z-up to Godot Y-up with -Z forward."""
        # Canonical (Blender): X-right, Y-forward, Z-up
        # Godot: X-right, Y-up, Z-back (-Z forward)
        # Transform: x'=x, y'=z, z'=-y
        return points @ np.array([
            [1, 0, 0],
            [0, 0, -1],
            [0, 1, 0],
        ])

    @staticmethod
    def quaternion_opencv_to_canonical(q_xyzw: list[float]) -> list[float]:
        """
        Convert quaternion from OpenCV frame to canonical (Blender) frame.

        Both use xyzw ordering. This rotates the frame, not just reorders.
        """
        # The quaternion that rotates OpenCV→Blender is the same as point transform
        # q_canonical = q_frame_rotation * q_opencv * q_frame_rotation.conjugate()
        import numpy as np
        from scipy.spatial.transform import Rotation

        # Frame rotation: same as point transform matrix
        R_frame = Rotation.from_matrix([
            [1, 0, 0],
            [0, 0, 1],
            [0, -1, 0],
        ])

        q_opencv = Rotation.from_quat(q_xyzw)  # scipy uses xyzw
        q_canonical = R_frame * q_opencv * R_frame.inv()

        return q_canonical.as_quat().tolist()

    @staticmethod
    def from_gen3r(
        points: np.ndarray,
        camera_poses: list[dict],
    ) -> tuple[np.ndarray, list[dict]]:
        """Convert Gen3R output to canonical format."""
        canonical_points = BoundaryConverter.from_opencv(points)

        canonical_poses = []
        for pose in camera_poses:
            pos = pose["camera_pose"][:3]
            quat = pose["camera_pose"][3:]

            # Convert position and quaternion
            canonical_pos = BoundaryConverter.from_opencv(np.array([pos]))[0]
            canonical_quat = BoundaryConverter.quaternion_opencv_to_canonical(quat)

            canonical_poses.append({
                **pose,
                "camera_pose": list(canonical_pos) + canonical_quat,
            })

        return canonical_points, canonical_poses


# ============================================================================
# VALIDATION - Lives in critics/, not core/ (has trimesh dependency)
# ============================================================================

# critics/geometry/canonical_validator.py
def validate_canonical_mesh(mesh_path: Path) -> list[str]:
    """
    Validate mesh conforms to canonical contract.

    Lives in critics/ because it requires trimesh.
    """
    import trimesh

    errors = []
    mesh = trimesh.load(mesh_path)

    # Check Z-up: most meshes should have Z as the tallest dimension
    bounds = mesh.bounds
    extents = bounds[1] - bounds[0]

    # Check scale (should be in meters - typical objects 0.1m to 100m)
    max_extent = max(extents)
    if max_extent < 0.01:
        errors.append(f"Mesh too small ({max_extent:.4f}m) - likely wrong units")
    if max_extent > 1000:
        errors.append(f"Mesh too large ({max_extent:.1f}m) - likely wrong units")

    return errors
```

**Why this approach?**

1. **Simpler**: No N² transform matrix maintenance
2. **Predictable**: Every stage knows exactly what format to expect
3. **Debuggable**: If something's wrong, it's a boundary converter bug
4. **Aligned with playtest**: EpisodeTrace uses same quaternion convention

### 4. Unified Critic System

```python
# core/gate/critic.py
from typing import Protocol, runtime_checkable
from dataclasses import dataclass


@dataclass
class CriticResult:
    """Result from a critic evaluation."""

    critic_id: str
    score: float  # 0.0 - 1.0
    passed: bool
    fail_codes: list[str]
    details: dict

    # Timing
    duration_ms: int | None = None


@runtime_checkable
class Critic(Protocol):
    """Protocol for quality critics."""

    critic_id: str

    def evaluate(
        self,
        artifact: ArtifactRef,
        renders: list[Path] | None,
        config: CriticConfig,
    ) -> CriticResult:
        """Evaluate artifact quality."""
        ...


# core/gate/evaluator.py
class GateEvaluator:
    """Orchestrates critic evaluation and verdict."""

    def __init__(self, critics: dict[str, Critic]):
        self._critics = critics

    def evaluate(
        self,
        artifact: ArtifactRef,
        config: GateConfig,
        renders: list[Path] | None = None,
    ) -> GateVerdict:
        """Run all enabled critics and produce verdict."""

        results: dict[str, CriticResult] = {}

        for critic_id, critic_config in config.critics.items():
            if not critic_config.enabled:
                continue

            critic = self._critics.get(critic_id)
            if not critic:
                continue

            result = critic.evaluate(artifact, renders, critic_config)
            results[critic_id] = result

        return self._compute_verdict(results, config.decision)
```

### 5. Stage Context

```python
# core/stage/context.py
@dataclass
class StageContext:
    """Context passed to stage executors."""

    # Directories
    run_dir: Path
    stage_dir: Path
    world_dir: Path

    # Configuration
    world_config: WorldConfig
    seed: int

    # Manifest for tracking
    manifest: WorldManifest

    # Resolved inputs from dependencies (all in canonical contract)
    resolved_inputs: dict[str, ArtifactRef]

    # Registries (keyed by string, not Enum)
    stage_registry: StageTypeRegistry
    backend_registries: dict[str, BackendRegistry]  # "mesh_gen" -> registry

    # Worker pool for GPU operations
    worker_pool: WorkerPool | None = None

    # Membox context for repair hints (from playtest integration)
    repair_hints: str | None = None
```

---

## Stage Type Implementations

Each stage type implements `StageExecutor` and registers itself:

```python
# stages/mesh_gen/executor.py
from cyntra.fab.core.stage import StageExecutor, StageSpec, StageContext, StageResult
from cyntra.fab.core.backend import BackendRegistry
from .input import MeshGenInput
from .output import MeshGenOutput

class MeshGenStageExecutor(StageExecutor):
    """Executor for mesh_gen stages."""

    stage_type = "mesh_gen"  # String, not Enum

    def __init__(self, backend_registry: BackendRegistry[MeshGenBackend]):
        self._backends = backend_registry

    async def execute(self, spec: StageSpec, context: StageContext) -> StageResult:
        # Parse inputs (already in canonical contract)
        inputs = MeshGenInput.from_spec(spec, context)

        # Select backend
        selection = self._backends.select(
            inputs=inputs,
            preferred=spec.backend,
            available_vram_gb=self._detect_vram(),
            fallback_chain=spec.backend_fallback_chain,
        )

        if not selection:
            return StageResult.failure("No suitable backend found")

        # Execute
        backend = selection.backend
        if isinstance(backend, LoadableBackend) and not backend.is_loaded:
            await backend.load_model()

        output = await backend.execute(inputs, context.stage_dir, spec.params)

        # Output is already in canonical contract (enforced by backend)
        artifacts = self._wrap_artifacts(output, context)

        return StageResult.success(artifacts=artifacts, metadata=output.metadata)


# Registration
def register_mesh_gen(registry: StageTypeRegistry, backends: BackendRegistry):
    """Register mesh_gen stage type."""
    executor = MeshGenStageExecutor(backends)
    registry.register(executor)
```

---

## Migration Strategy

### Phase 1: Core Abstractions

1. Create `core/` directory with new abstractions
2. Implement `StageExecutor` protocol (async throughout)
3. Implement `Backend[I, O]` generic
4. Implement canonical contract + boundary converters
5. **No changes to existing code yet**

### Phase 2: Stage Type Migration

1. Create `stages/` directory
2. Migrate `mesh_gen` to new pattern (preserve compatibility)
3. Migrate `capture` to new pattern
4. Migrate `blender` to new pattern
5. Add shims in old locations that delegate to new

### Phase 3: New Stage Types

1. Implement `reconstruction` stage type with Gen3R
2. Implement `scene_understanding` stage type
3. Implement `template` stage type
4. Register all in `StageTypeRegistry`

### Phase 4: Critics & Gates

1. Migrate critics to `Critic` protocol
2. Reorganize into `critics/geometry/`, `critics/visual/`, etc.
3. Implement `GateEvaluator` using new system
4. Add new critics for environments/scenes

### Phase 5: Adapters & Infrastructure

1. Create `adapters/` directory
2. Move external integrations (RunPod, Nitrogen, ComfyUI)
3. Implement `WorkerPool` for GPU management
4. Create `infra/config/` with unified loading

### Phase 6: Domain Modules

1. Create `domain/` directory
2. Consolidate theme modules
3. Consolidate material modules
4. Consolidate scaffolds

### Phase 7: Cleanup

1. Remove old shims and deprecated paths
2. Update all imports
3. Update tests
4. Update documentation

---

## Backward Compatibility

During migration, maintain compatibility via:

```python
# Old location: fab/mesh_gen/registry.py
# Delegates to new location

from cyntra.fab.stages.mesh_gen import backend_registry

# Re-export for backward compat
BackendRegistry = backend_registry.__class__
create_default_registry = lambda: backend_registry

import warnings
warnings.warn(
    "cyntra.fab.mesh_gen.registry is deprecated. "
    "Use cyntra.fab.stages.mesh_gen instead.",
    DeprecationWarning,
)
```

---

## Benefits

1. **Adding new stage types is trivial** - Implement `StageExecutor`, register, done
2. **Backend pattern is reusable** - `BackendRegistry[T]` works for any stage type
3. **Explicit contracts prevent bugs** - No more coordinate system confusion
4. **Clear module boundaries** - Core vs stages vs adapters vs domain
5. **Testability** - Protocols enable easy mocking
6. **Type safety** - Generics catch misuse at type-check time

---

## Open Questions

1. **Async everywhere?** - Current mix of sync/async is awkward. Should we commit to async?
2. **Worker pool scope?** - Per-stage-type pools or global pool?
3. **Config file format?** - Stick with YAML or move to something more schema-friendly?
4. **Deprecation timeline?** - How long to maintain old paths?

---

## Kernel Integration Details

### How FabWorldAdapter Works

```python
# kernel/src/cyntra/adapters/fab_world.py (conceptual)
class FabWorldAdapter(Adapter):
    """Non-LLM adapter that runs deterministic world pipelines."""

    name = "fab-world"
    supports_mcp = False
    supports_streaming = False

    async def execute(self, manifest: dict, workcell_path: Path) -> PatchProof:
        """Run fab world pipeline in workcell."""

        world_config = manifest["world_config"]
        seed = manifest.get("seed", 42)

        # Invoke fab CLI in subprocess
        result = subprocess.run([
            "python", "-m", "cyntra.fab.world", "build",
            "--world", world_config["world_id"],
            "--seed", str(seed),
            "--run-dir", str(workcell_path / ".cyntra/runs"),
        ], capture_output=True)

        # Parse manifest.json from run
        manifest_path = workcell_path / ".cyntra/runs/latest/manifest.json"
        run_manifest = json.loads(manifest_path.read_text())

        # Build PatchProof from results
        return PatchProof(
            verification={
                "passed": run_manifest["is_success"],
                "gates": self._extract_gate_results(run_manifest),
            },
            artifacts=run_manifest["final_outputs"],
        )
```

### Agent-Driven Repair in World Mode

When a world pipeline gate fails, we have options:

#### Option A: Internal Repair Loop (Current)

```yaml
# world.yaml
stages:
  - id: gate_quality
    type: gate
    config: fab/gates/mesh_gen_quality_v001.yaml
    repair:
      enabled: true
      max_attempts: 3
      auto_repair: [MESH_NOT_WATERTIGHT]
      # Repair stays inside WorldRunner
```

WorldRunner handles retry internally:
```
Stage N (gate) → FAIL
    ↓
RepairRouter → auto_repair script
    ↓
Re-run gate → PASS or FAIL
    ↓ (max_attempts reached)
WorldRunner returns failure to FabWorldAdapter
```

**Limitation**: Only Blender scripts, no LLM reasoning for complex repairs.

#### Option B: Escalate to Kernel for Agent Repair (Proposed)

```yaml
# world.yaml
stages:
  - id: gate_quality
    type: gate
    repair:
      auto_repair: [MESH_NOT_WATERTIGHT]
      agent_repair: [TOPOLOGY_ISSUES, ALIGNMENT_MISMATCH]
      # Complex failures escalate to kernel
```

When `agent_repair` codes are hit:

```
WorldRunner → Gate fails with TOPOLOGY_ISSUES
    ↓
FabWorldAdapter returns partial failure with:
  - completed_stages: [capture, reconstruct, mesh_gen]
  - failed_stage: gate_quality
  - fail_codes: [TOPOLOGY_ISSUES]
  - repair_context: {mesh_path, reference_image, critic_feedback}
    ↓
Kernel creates repair issue:
  title: "[WORLD-REPAIR] Fix mesh topology for crystal_cave"
  tags: [fab:mesh-repair, agent-repair]
  body: |
    WorldRunner stopped at gate_quality with TOPOLOGY_ISSUES.

    Context:
    - Mesh: .cyntra/runs/xxx/mesh_gen/cave_structure.glb
    - Reference: .cyntra/runs/xxx/capture/keyframe_002.png
    - Feedback: Self-intersecting geometry at vertices 1234-1567

    Please fix the mesh topology issues and update the file.
    ↓
Kernel routes to Claude agent
    ↓
Agent fixes mesh in workcell
    ↓
Kernel re-invokes FabWorldAdapter with:
  - resume_from: gate_quality
  - repaired_artifacts: {mesh: "..."}
```

#### Integration Points for Agent Repair

```python
# core/pipeline/orchestrator.py
class PipelineOrchestrator:
    """Orchestrates world pipeline with agent-repair support."""

    async def run(self, config: WorldConfig, context: PipelineContext) -> PipelineResult:
        for stage in self._topological_order(config.stages):
            result = await self._execute_stage(stage, context)

            if not result.success:
                repair_decision = self._decide_repair(result, stage)

                if repair_decision.action == RepairAction.AUTO_REPAIR:
                    # Handle internally
                    result = await self._auto_repair(stage, result, context)

                elif repair_decision.action == RepairAction.AGENT_REPAIR:
                    # Return to kernel for LLM intervention
                    return PipelineResult(
                        status="needs_agent_repair",
                        completed_stages=context.completed,
                        failed_stage=stage.id,
                        repair_context=self._build_repair_context(result),
                    )

                elif repair_decision.action == RepairAction.ESCALATE:
                    return PipelineResult(status="failed", ...)

        return PipelineResult(status="success", ...)


# FabWorldAdapter handles the agent-repair flow
class FabWorldAdapter(Adapter):
    async def execute(self, manifest, workcell_path) -> PatchProof:
        result = await self._run_pipeline(manifest, workcell_path)

        if result.status == "needs_agent_repair":
            # Signal to kernel that we need LLM help
            return PatchProof(
                verification={
                    "passed": False,
                    "needs_agent_repair": True,
                    "repair_context": result.repair_context,
                },
            )

        return self._build_proof(result)
```

### Kernel-Side Agent Repair Handling

```python
# kernel/src/cyntra/kernel/runner.py (conceptual extension)
class Runner:
    async def _handle_fab_world_result(self, proof: PatchProof, issue: Issue):
        if proof.verification.get("needs_agent_repair"):
            # Create child issue for agent repair
            repair_issue = Issue(
                id=f"{issue.id}-repair-{uuid4().hex[:8]}",
                title=f"[WORLD-REPAIR] {issue.title}",
                body=self._format_repair_body(proof.verification["repair_context"]),
                tags=["fab:mesh-repair", "agent-repair"],
                dk_parent=issue.id,
                dk_tool_hint="claude",  # Use LLM for repair
            )
            await self.beads.create_issue(repair_issue)

            # Mark parent as waiting
            issue.status = "blocked"
            issue.blocked_by = repair_issue.id

        elif proof.verification["passed"]:
            issue.status = "done"
        else:
            self._handle_failure(issue, proof)
```

### Agent-Repair Schema Contracts

Explicit schemas for agent-repair handoff (fits into existing PatchProof/manifest shapes):

```python
# kernel/schemas/fab/agent_repair.schema.json (conceptual)

@dataclass(frozen=True)
class RepairContext:
    """Context passed from fab to kernel for agent repair."""

    # What failed
    failed_stage_id: str
    fail_codes: list[str]
    attempt_number: int

    # Artifacts to repair
    artifact_path: Path           # Path to broken mesh/asset
    artifact_sha256: str          # For cache invalidation

    # Context for agent
    reference_images: list[Path]  # What it should look like
    critic_feedback: str          # Human-readable failure description
    repair_hints: str | None      # From Membox or previous attempts

    # Pipeline state for resume
    completed_stages: list[str]   # Already done, don't re-run
    pipeline_checkpoint: Path     # Serialized StageContext


@dataclass(frozen=True)
class AgentRepairResult:
    """Result of agent repair, returned to fab for resume."""

    # Repaired artifacts (keyed by stage output name)
    repaired_artifacts: dict[str, ArtifactRef]

    # Resume point
    resume_from_stage: str        # Stage to resume from (usually the gate)

    # Provenance
    repair_issue_id: str
    repair_workcell_id: str


# PatchProof extension for agent repair signaling
@dataclass
class FabWorldProof:
    """Extended PatchProof for fab world results."""

    verification: dict  # Standard verification dict

    # Agent repair signaling (mutually exclusive with passed=True)
    needs_agent_repair: bool = False
    repair_context: RepairContext | None = None

    # Resume support
    resume_from: str | None = None           # Stage ID to resume from
    repaired_artifacts: dict[str, ArtifactRef] | None = None  # From agent repair

    def to_patch_proof(self) -> PatchProof:
        """Convert to standard PatchProof for kernel."""
        return PatchProof(
            verification={
                **self.verification,
                "needs_agent_repair": self.needs_agent_repair,
                "repair_context": self.repair_context.to_dict() if self.repair_context else None,
            },
        )


# Manifest extension for resumable pipelines
@dataclass
class WorldManifestCheckpoint:
    """Checkpoint for resuming world pipeline after agent repair."""

    manifest_id: str
    seed: int
    world_config_hash: str

    # Completed work
    completed_stages: dict[str, StageResult]
    stage_outputs: dict[str, list[ArtifactRef]]

    # Resume point
    failed_stage_id: str
    fail_codes: list[str]

    # Serialization
    checkpoint_path: Path

    @classmethod
    def load(cls, path: Path) -> "WorldManifestCheckpoint":
        """Load checkpoint from disk."""
        ...

    def save(self) -> None:
        """Save checkpoint to disk."""
        ...
```

### Summary: The New Flow

```
┌────────────────────────────────────────────────────────────────────┐
│                           KERNEL                                    │
│                                                                     │
│  Issue: "Build crystal cave"                                        │
│  tags: [asset:world]                                                │
│           │                                                         │
│           ▼                                                         │
│  ┌─────────────────┐                                               │
│  │ FabWorldAdapter │──────────────────────────────────┐            │
│  └─────────────────┘                                  │            │
│           │                                           │            │
└───────────│───────────────────────────────────────────│────────────┘
            │                                           │
            ▼                                           │
┌───────────────────────────────────────────────────────│────────────┐
│           FAB                                         │            │
│                                                       │            │
│  WorldRunner                                          │            │
│    ├─ capture ✓                                       │            │
│    ├─ reconstruction ✓                                │            │
│    ├─ mesh_gen ✓                                      │            │
│    ├─ gate_quality ✗ (TOPOLOGY_ISSUES)               │            │
│    │      │                                           │            │
│    │      ├─ auto_repair? No (not in auto list)      │            │
│    │      └─ agent_repair? Yes → return to kernel ───┘            │
│    ├─ (scene_understanding - not reached)                          │
│    └─ (template - not reached)                                     │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
            │
            │ needs_agent_repair=true
            ▼
┌─────────────────────────────────────────────────────────────────────┐
│                           KERNEL                                     │
│                                                                      │
│  Creates repair issue:                                               │
│    "[WORLD-REPAIR] Fix mesh topology for crystal_cave"              │
│    tags: [fab:mesh-repair, agent-repair]                            │
│    dk_tool_hint: claude                                              │
│           │                                                          │
│           ▼                                                          │
│  Dispatcher → Claude agent                                           │
│           │                                                          │
│           ▼ Agent fixes mesh                                         │
│                                                                      │
│  Kernel re-invokes FabWorldAdapter with resume_from=gate_quality    │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

This design:
1. **Preserves kernel as orchestrator** - Agent dispatch stays in kernel
2. **Fab remains deterministic** - No LLM calls inside fab
3. **Clean handoff** - Fab returns `needs_agent_repair`, kernel handles the rest
4. **Resumable pipelines** - WorldRunner can resume from checkpoint

---

## Autonomous Playtest Loop Integration

> **Cross-reference**: See `docs/specs/cyntra-autonomous-playtest-loop.md` for full playtest architecture.

The fab world pipeline and autonomous playtest system share infrastructure and produce complementary artifacts. This section defines their integration points.

### Shared Artifact: EpisodeTrace

**EpisodeTrace** is the atomic unit of gameplay data that connects both systems:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    FAB ↔ PLAYTEST DATA FLOW                                  │
│                                                                              │
│  FAB WORLD PIPELINE                        PLAYTEST SYSTEM                   │
│  ─────────────────                        ───────────────                    │
│                                                                              │
│  capture (WorldPlay) ─────────────┐                                          │
│       │                           │                                          │
│       ▼                           ▼                                          │
│  reconstruction ────────────► EpisodeTrace v0 ────────► GameVLA training    │
│       │                           │                           │              │
│       ▼                           ▼                           ▼              │
│  mesh_gen                    PointWorld training         Membox ingest      │
│       │                           │                           │              │
│       ▼                           ▼                           ▼              │
│  gate_quality ◄─────────── playability_gate ────────► DRQ fitness eval     │
│       │                           │                                          │
│       ▼                           ▼                                          │
│  template ──────────────► playable_game.tscn                                │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Playability Gate: Shared Infrastructure

The playability gate serves **both** systems:

| Mode | Trigger | Purpose | Outputs |
|------|---------|---------|---------|
| **Fab Gate** | `world.yaml` gate stage | Verify generated environment is playable | GateVerdict + EpisodeTrace artifact |
| **Training Data** | Autonomous loop | Generate EpisodeTrace for GameVLA/PointWorld | EpisodeTrace v0/v1 artifact |
| **DRQ Fitness** | Evolution loop | Evaluate warriors against environment | metrics for fitness |

**Key Design**: EpisodeTrace is an **explicit artifact output**, not a side-effect. This enables:
- Proper provenance tracking (SHA256, stage_id, contract)
- Caching/resume behavior (don't re-run playtest if episode exists)
- Clear dependency graph (downstream stages can depend on episode artifact)

```python
# fab/adapters/godot/playability.py (conceptual)

@dataclass(frozen=True)
class PlayabilityGateOutput:
    """Explicit outputs from playability gate."""

    # Primary output: gate verdict
    verdict: GateVerdict

    # Artifact output: EpisodeTrace (not a side-effect!)
    episode_trace: ArtifactRef  # Points to .cyntra/playtest/episodes/<id>/episode.json

    # Optional: raw playtest results for debugging
    playtest_results: ArtifactRef | None = None


class PlayabilityGate:
    """Quality gate that produces EpisodeTrace as explicit artifact."""

    async def evaluate(
        self,
        artifact: ArtifactRef,
        config: GateConfig,
        context: StageContext,
    ) -> PlayabilityGateOutput:
        """
        Run playtest and evaluate.

        Returns PlayabilityGateOutput with both verdict AND episode artifact.
        """
        # Check cache: if episode exists for this (artifact, seed, policy), reuse it
        cache_key = self._compute_cache_key(artifact, context.seed, config)
        cached_episode = self._check_episode_cache(cache_key)

        if cached_episode:
            # Reuse cached episode, just re-evaluate verdict
            verdict = self._evaluate_verdict(cached_episode.metrics, config.thresholds)
            return PlayabilityGateOutput(
                verdict=verdict,
                episode_trace=cached_episode.artifact_ref,
            )

        # Run Godot playtest with real policy actions
        episode = await self._run_playtest(
            game_build=artifact.path,
            seed=context.seed,
            policy=self._get_policy(config),
        )

        # Write EpisodeTrace as proper artifact
        episode_ref = await self._write_episode_artifact(episode, context)

        # Evaluate metrics for gate verdict
        verdict = self._evaluate_verdict(episode.metrics, config.thresholds)

        return PlayabilityGateOutput(
            verdict=verdict,
            episode_trace=episode_ref,
        )

    async def _write_episode_artifact(
        self,
        episode: EpisodeTrace,
        context: StageContext,
    ) -> ArtifactRef:
        """Write EpisodeTrace as a tracked artifact with provenance."""
        episode_dir = context.run_dir / "playtest" / "episodes" / episode.episode_id
        episode_dir.mkdir(parents=True, exist_ok=True)

        # Write episode.json
        episode_path = episode_dir / "episode.json"
        episode_path.write_text(episode.to_json())

        # Compute SHA256
        sha256 = hashlib.sha256(episode_path.read_bytes()).hexdigest()

        # Return as proper artifact reference
        return ArtifactRef(
            path=episode_path,
            sha256=sha256,
            stage_id=context.current_stage_id,
            created_at=datetime.utcnow().isoformat(),
            metadata={
                "episode_id": episode.episode_id,
                "seed": episode.seed,
                "policy_provider": episode.reproducibility.get("policy", {}).get("provider"),
            },
        )
```

**world.yaml integration**: The playability gate stage declares EpisodeTrace as an output:

```yaml
# fab/worlds/crystal_cave/world.yaml
stages:
  - id: gate_playability
    type: gate
    config: fab/gates/gameplay_playability_v001.yaml
    inputs:
      game_build: "${godot_export.game_tscn}"
    outputs:
      - verdict          # GateVerdict (pass/fail)
      - episode_trace    # ArtifactRef to EpisodeTrace (explicit!)

  # Downstream stages can depend on episode_trace
  - id: train_data_export
    type: python
    depends_on: [gate_playability]
    inputs:
      episode: "${gate_playability.episode_trace}"
```

### Membox Integration: Cross-Pipeline Coherence

Membox provides long-term memory that improves fab pipeline coherence:

```yaml
# .cyntra/config.yaml
memory:
  membox:
    enabled: true
    sources:
      # Ingest fab world run summaries
      - type: "fab_world_run"
        enabled: true
        pattern: ".cyntra/runs/*/manifest.json"

      # Ingest playtest episodes
      - type: "playtest_episode"
        enabled: true
        pattern: ".cyntra/playtest/episodes/**/episode.json"

      # Ingest gate failures (repair learning)
      - type: "gate_failure"
        enabled: true
```

**Use cases in fab**:

1. **Repair Context**: Retrieve similar past failures to inform agent repair
2. **Gate Tuning**: Track which thresholds cause frequent failures
3. **Pipeline Optimization**: Learn which stage parameters work best

```python
# core/pipeline/orchestrator.py extension
class PipelineOrchestrator:
    async def run(self, config: WorldConfig, context: PipelineContext) -> PipelineResult:
        # Inject Membox context for agent repair
        if context.membox_enabled:
            repair_context = await self._get_repair_context(config)
            context.repair_hints = repair_context

        # ... run stages ...

    async def _get_repair_context(self, config: WorldConfig) -> str:
        """Retrieve relevant past repair experiences from Membox."""
        query = f"fab world repair {config.world_id}"
        memboxes = await self.membox.retrieve_top_k(query, k=5)
        return self._format_repair_hints(memboxes)
```

### Digital Red Queen: Gate Evolution

DRQ can evolve fab quality gates to catch more failure modes:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    DRQ ↔ FAB GATE EVOLUTION                                  │
│                                                                              │
│  Current Gates                    GateWarriors                               │
│  ─────────────                    ────────────                               │
│  mesh_gen_quality_v001.yaml       Generate test cases that bypass gates     │
│  visual_sanity_v001.yaml          Find meshes that pass but are broken      │
│                                                                              │
│         │                              │                                     │
│         ▼                              ▼                                     │
│  ┌─────────────────────────────────────────────────────────────────┐        │
│  │                      DRQ Battle Arena                            │        │
│  │                                                                  │        │
│  │  GateWarrior generates tricky mesh                               │        │
│  │       │                                                          │        │
│  │       ▼                                                          │        │
│  │  Current gates evaluate mesh                                     │        │
│  │       │                                                          │        │
│  │       ▼                                                          │        │
│  │  Did gates catch the issue?                                      │        │
│  │       │                                                          │        │
│  │       ├─ Yes: GateWarrior loses, iterate                         │        │
│  │       └─ No:  GateWarrior wins, new test case!                   │        │
│  │                                                                  │        │
│  └─────────────────────────────────────────────────────────────────┘        │
│                                                                              │
│  Output: Updated gate configs with new failure modes                         │
│  ───────────────────────────────────────────────────                         │
│  mesh_gen_quality_v002.yaml (stricter thresholds)                           │
│  new_critic: topology_corner_cases                                           │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

```python
# evolve/red_queen/fab_integration.py (conceptual)
class FabGateEvolver:
    """Uses DRQ to evolve stronger fab quality gates."""

    async def evolve_gates(
        self,
        current_gates: list[GateConfig],
        mesh_generator: MeshGenStageExecutor,
        rounds: int = 10,
    ) -> list[GateConfig]:
        """
        Evolve gates through adversarial generation.

        Process:
        1. GateWarriors generate tricky meshes
        2. Current gates evaluate them
        3. Meshes that "fool" gates become new test cases
        4. Gates are updated to catch these cases
        """
        drq = DigitalRedQueen(
            warrior_type=FabGateWarrior,
            arena=FabGateArena(current_gates, mesh_generator),
        )

        for round_num in range(rounds):
            champion = await drq.run_round(round_num)

            # Extract successful exploits as new test cases
            if champion.found_gate_bypass:
                self._add_test_case(champion.bypass_mesh, champion.bypass_analysis)

        return self._updated_gates(current_gates)
```

### WorldPlay → Gen3R → Playtest Pipeline

The full integration connects WorldPlay capture through to playtest:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│               IMAGINATION → RECONSTRUCTION → PLAYTEST LOOP                   │
│                                                                              │
│  1. IMAGINATION (WorldPlay)                                                  │
│     ───────────────────────                                                  │
│     concept_art.png → WorldPlay agent explores → video + trajectory         │
│           │                                                                  │
│           ▼ EpisodeTrace-compatible trajectory JSONL                         │
│                                                                              │
│  2. RECONSTRUCTION (Gen3R)                                                   │
│     ──────────────────────                                                   │
│     video + trajectory → Gen3R allview → point cloud                        │
│           │                                                                  │
│           ▼ Point cloud with camera poses                                    │
│                                                                              │
│  3. MESH GENERATION (Blender/mesh_gen)                                       │
│     ──────────────────────────────────                                       │
│     point cloud → meshing → UV + materials → GLB                            │
│           │                                                                  │
│           ▼ Game-ready mesh                                                  │
│                                                                              │
│  4. QUALITY GATES (playability + realism)                                    │
│     ─────────────────────────────────────                                    │
│     GLB → playability gate → EpisodeTrace v0                                │
│           │                                                                  │
│           ├─ PASS: Continue to template                                      │
│           └─ FAIL: Repair loop (auto/agent)                                  │
│                                                                              │
│  5. TEMPLATE INSTANTIATION (Godot)                                           │
│     ──────────────────────────────────                                       │
│     GLB + template → .tscn with spawns, navmesh, dialogue                   │
│           │                                                                  │
│           ▼ playable_game.tscn                                               │
│                                                                              │
│  6. PLAYTEST LOOP (GameVLA/PointWorld)                                       │
│     ──────────────────────────────────                                       │
│     playable_game → GameVLA plays → more EpisodeTraces                      │
│           │                                                                  │
│           ▼ Training data + DRQ fitness                                      │
│                                                                              │
│  7. EVOLUTION (DRQ)                                                          │
│     ─────────────────                                                        │
│     EpisodeTraces + failures → stronger gates + better prompts              │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Shared Schemas & Contracts

Both systems use common schemas defined in `kernel/schemas/`:

| Schema | Location | Used By |
|--------|----------|---------|
| EpisodeTrace v0 | `kernel/schemas/playtest/episode_trace.schema.json` | Playability gate, GameVLA, PointWorld, Membox |
| PointWorld trajectory | `kernel/schemas/playtest/pointworld-trajectory-frame.schema.json` | WorldPlay capture, Gen3R reconstruction |
| Artifact contract | `kernel/schemas/fab/artifact_contract.schema.json` | All fab stages |
| Gate verdict | `kernel/schemas/fab/gate_verdict.schema.json` | All quality gates |

### Camera Pose Contract Alignment

**Critical**: WorldPlay capture and Gen3R reconstruction must agree on camera pose format:

```python
# Both use: [x, y, z, qx, qy, qz, qw] (quaternion with w last)
# Coordinate system: Blender Z-up, right-handed

@dataclass(frozen=True)
class CameraPoseContract:
    """Explicit contract for camera poses across pipeline."""

    format: str = "xyzqxqyqzqw"  # Position + quaternion
    coordinate_system: CoordinateSystem = CoordinateSystem.BLENDER
    up_axis: str = "Z"

    # Quaternion convention
    quaternion_order: str = "xyzw"  # w is last
    quaternion_convention: str = "hamilton"

    # Units
    position_unit: str = "meters"

# Validation at stage boundaries
def validate_trajectory_pose_contract(
    trajectory: list[dict],
    expected: CameraPoseContract,
) -> list[str]:
    """Validate trajectory matches expected pose contract."""
    errors = []
    for frame in trajectory:
        pose = frame.get("camera_pose", [])
        if len(pose) != 7:
            errors.append(f"Frame {frame['frame']}: pose must have 7 elements")
        # ... more validation
    return errors
```

### Implementation Priority

Given the dependency structure, integration should follow this order:

1. **Phase 0 (Blocks Everything)**: Playability gate emits EpisodeTrace v0
   - Already partially implemented (`playability_gate.py:524`)
   - Complete: real policy actions + mandatory emission

2. **Phase 1 (Membox)**: Cross-pipeline memory
   - Ingest fab run summaries and gate failures
   - Provide repair context for agent repair

3. **Phase 2 (WorldPlay → Gen3R)**: Capture + reconstruction stages
   - Align trajectory format with EpisodeTrace contract
   - Gen3R produces point clouds for meshing

4. **Phase 3 (DRQ Gate Evolution)**: Adversarial gate improvement
   - GateWarriors generate tricky test cases
   - Evolved gates catch more failure modes

---

## Appendix: File Count Comparison

| Category | Current | Proposed |
|----------|---------|----------|
| Top-level files | ~70 | 0 |
| Core abstractions | ~5 | ~25 |
| Stage implementations | ~10 | ~40 |
| Critics | ~15 | ~15 |
| Adapters | ~20 (scattered) | ~20 (organized) |
| Domain | ~30 (scattered) | ~20 (organized) |
| Infrastructure | ~5 | ~10 |
| **Total** | ~100 | ~130 |

More files, but much clearer organization and boundaries.
