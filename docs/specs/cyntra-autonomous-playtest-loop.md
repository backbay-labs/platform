# Cyntra Autonomous Playtest & Self-Improvement Loop

**Specification Version**: 1.1.0
**Date**: 2026-01-11
**Status**: Draft (Updated with implementation verification)

## Executive Summary

This specification defines the integration of four complementary AI systems into Cyntra's existing architecture to create a unified **autonomous playtest + self-improvement loop**:

| Layer | Paper | Function | Cyntra Role |
|-------|-------|----------|-------------|
| **Policy** | VLM4VLA | Vision→Language→Action | Deterministic game playtester |
| **World Model** | PointWorld | Action-conditioned 3D prediction | Fast surrogate simulator / MPC planning |
| **Memory** | Membox | Topic-continuous long-range memory | Cross-workcell coherence / trace linking |
| **Evolution** | Digital Red Queen | Adversarial self-play + MAP-Elites | Continuous hardening of agents/gates/content |

These systems connect through a shared artifact format (**EpisodeTrace**) and integrate with Cyntra's existing Beads → Workcells → Gates → Archive pipeline.

---

## Scope & Repo Alignment (Reality Check)

This is a forward-looking design spec. Many code blocks are illustrative pseudocode and some file paths shown below are **proposed** and not yet implemented.

### Already Implemented (verified 2026-01-11)

| Component | Status | Location |
|-----------|--------|----------|
| **Playability gate** | ✅ Implemented | `kernel/src/cyntra/fab/playability_gate.py` |
| **EpisodeTrace v0 emission** | ✅ Implemented | `playability_gate.py:524` (`_write_episode_trace_v0()`) |
| **EpisodeTrace schema** | ✅ Implemented | `kernel/schemas/playtest/episode_trace.schema.json` |
| **FabPlaytest.gd (real VLA actions)** | ✅ Implemented | `FabPlaytest.gd:1461` (`apply_vla_action()`) |
| **GameWorld model** | ✅ Implemented | `kernel/src/cyntra/playtest/world_model/model.py` |
| **PointFlow representations** | ✅ Implemented | `kernel/src/cyntra/playtest/world_model/point_flow.py` |
| **Membox (Phase 1 scaffolding)** | ✅ Implemented | `kernel/src/cyntra/memory/membox/` (7 files) |

### Not Yet Implemented

| Component | Status | Proposed Location |
|-----------|--------|-------------------|
| **GameVLA model** | ❌ Proposed | `kernel/src/cyntra/playtest/vla/` |
| **Streaming KV-cache** | ❌ Proposed | `kernel/src/cyntra/playtest/world_model/cache.py` |
| **MPC Planner** | ❌ Proposed | `kernel/src/cyntra/playtest/world_model/mpc_planner.py` |
| **Digital Red Queen** | ❌ Proposed | `kernel/src/cyntra/evolve/red_queen/` |
| **reflect.py** | ❌ Stub only | `kernel/src/cyntra/evolve/reflect.py` |

### Baseline Components

- **Fab playability gate (NitroGen)**: `kernel/src/cyntra/fab/playability_gate.py`, `kernel/src/cyntra/fab/nitrogen_client.py`
- **Godot playtest harness**: `fab/vault/godot/templates/fab_game_template/project/scripts/FabPlaytest.gd` — **now executes real VLA actions** via `apply_vla_action()` (line 1461), with `--offline` fallback to scripted agent
- **Prototype planner+executor stack**: `research/monet-nitrogen/` (Monet planner + NitroGen executor)

**Phase 0 is partially complete**: EpisodeTrace v0 is emitted and real VLA actions execute. Remaining work focuses on GameVLA training, streaming cache, and DRQ evolution loops.

---

## Table of Contents

1. [Scope & Repo Alignment (Reality Check)](#scope--repo-alignment-reality-check)
2. [Architectural Overview](#1-architectural-overview)
3. [EpisodeTrace: Shared Artifact Format](#2-episodetrace-shared-artifact-format)
4. [VLM4VLA/GameVLA Integration](#3-vlm4vlagamevla-integration)
5. [PointWorld Integration](#4-pointworld-integration)
6. [Membox Integration](#5-membox-integration)
7. [Digital Red Queen Integration](#6-digital-red-queen-integration)
8. [Unified Cyntra Loop](#7-unified-cyntra-loop)
9. [New Bead Types & Gates](#8-new-bead-types--gates)
10. [Implementation Roadmap](#9-implementation-roadmap)
11. [Appendix: Schemas](#appendix-schemas)

---

## 1. Architectural Overview

### 1.1 Existing Cyntra Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  Desktop App (React + Tauri)                                │
│  Projects, Terminals (PTY), Runs, Kernel Monitor, Viewer    │
└────────────────────────────┬────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────┐
│  Cyntra Kernel (Scheduler → Dispatcher → Verifier)          │
│  Routes tasks via .cyntra/config.yaml rules                 │
└────────────────────────────┬────────────────────────────────┘
                             │ spawn workcells
┌────────────────────────────▼────────────────────────────────┐
│  Workcell Pool (isolated git worktrees)                     │
│  Codex (gpt-5.2) | Claude (opus) | OpenCode | Crush         │
└────────────────────────────┬────────────────────────────────┘
                             │ Patch + Proof
┌────────────────────────────▼────────────────────────────────┐
│  Quality Gates: pytest, mypy, ruff, fab-realism, fab-godot  │
└─────────────────────────────────────────────────────────────┘
```

### 1.2 Extended Architecture (Cycle B: Playtest Intelligence)

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                         CYCLE A: Build → Verify → Ship                       │
│  ┌────────────┐   ┌────────────┐   ┌────────────┐   ┌────────────┐          │
│  │   Beads    │ → │  Workcells │ → │   Gates    │ → │  Archive   │          │
│  │ (Work Graph)│   │ (Execution)│   │   (QA)     │   │  (Proofs)  │          │
│  └────────────┘   └────────────┘   └────────────┘   └────────────┘          │
└─────────────────────────────────────┬────────────────────────────────────────┘
                                      │ EpisodeTrace (shared artifact)
┌─────────────────────────────────────▼────────────────────────────────────────┐
│                     CYCLE B: Playtest Intelligence                           │
│                                                                              │
│  ┌──────────────┐     ┌──────────────┐     ┌──────────────┐                 │
│  │  Game Build  │ --> │  GameVLA     │ --> │  Trace Logs  │                 │
│  │ (Godot head) │     │ (VLM4VLA)    │     │ (episodes)   │                 │
│  └──────┬───────┘     └──────┬───────┘     └──────┬───────┘                 │
│         │                    │                    │                          │
│         │                    ▼                    ▼                          │
│         │             ┌──────────────┐     ┌──────────────┐                 │
│         │             │  World Model │     │   Membox     │                 │
│         │             │ (PointWorld) │     │ (Topic/Trace)│                 │
│         │             └──────┬───────┘     └──────┬───────┘                 │
│         │                    │                    │                          │
│         ▼                    ▼                    ▼                          │
│  ┌──────────────┐     ┌──────────────┐     ┌──────────────┐                 │
│  │  Gates (QA)  │ <-- │ Planner/MPC  │ <-- │  Retrieval   │                 │
│  │ (playability)│     │ (use WM)     │     │ (topic-aware)│                 │
│  └──────┬───────┘     └──────┬───────┘     └──────┬───────┘                 │
│         │                    │                    │                          │
│         └────────────┬───────┴────────────┬───────┘                          │
│                      ▼                    ▼                                  │
│               ┌──────────────┐     ┌──────────────┐                         │
│               │ DRQ Evolution│ --> │ New Opponents│                         │
│               │ (MAP-Elites) │     │ New Gates    │                         │
│               └──────────────┘     └──────────────┘                         │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 1.3 Key Design Principles

1. **EpisodeTrace as Currency**: All four systems consume and produce EpisodeTrace artifacts
2. **Determinism**: Fixed seeds, CPU-only rendering, pinned dependencies
3. **Start From Existing Baselines**: Phase 0 upgrades the existing NitroGen playability gate into an EpisodeTrace producer
4. **Incremental Adoption**: Each system can be enabled independently
5. **Gate Integration**: New capabilities integrate with existing gate infrastructure
6. **Workcell Isolation**: All training/evolution runs in isolated git worktrees

---

## 2. EpisodeTrace: Shared Artifact Format

### 2.1 Purpose

EpisodeTrace is the atomic unit of gameplay data that connects all four subsystems:
- **VLM4VLA** trains on EpisodeTrace (imitation learning)
- **PointWorld** trains on EpisodeTrace (predict point flow from RGBD + action)
- **Membox** converts EpisodeTrace events into topic-continuous memory
- **DRQ** uses EpisodeTrace-derived metrics for fitness evaluation

### 2.2 Schema

EpisodeTrace is versioned:
- **EpisodeTrace v0 (MVP, normative)**: unblock the autonomous loop with a minimal, reproducible artifact built from the existing playability gate output. Full JSON Schema is in **Appendix A.1**.
- **EpisodeTrace v1 (full, aspirational)**: training-grade dataset (frames/depth/state/action/event timelines) for GameVLA, GameWorld, and richer gates. The field listing below describes v1.

```yaml
# (proposed) kernel/schemas/playtest/episode-trace.schema.json
schema_version: "1.0.0"
episode_id: string           # UUID v4
created_at: string           # ISO8601Z timestamp

# Reproducibility
seed: integer                # Global random seed
world_hash: string           # SHA256 of world configuration
build_hash: string           # SHA256 of game build
godot_version: string        # e.g., "4.3.0"

# Goal/Task
goal:
  type: string               # "free_exploration" | "guided" | "stress" | "quest"
  description: string        # Natural language instruction
  success_criteria: array    # List of success conditions
  timeout_seconds: number    # Max episode duration

# Frame Data (stored as separate files, referenced here)
frames:
  format: string             # "png" | "jpg" | "exr"
  resolution: [width, height]
  count: integer
  directory: string          # Relative path to frames/
  depth_available: boolean   # Whether depth buffer captured

# State Timeline
states:
  format: string             # "jsonl"
  file: string               # Relative path to state/states.jsonl
  schema:
    timestep: integer
    timestamp_ms: number
    camera_pose: [x, y, z, qx, qy, qz, qw]
    agent_pose: [x, y, z, qx, qy, qz, qw]
    agent_velocity: [vx, vy, vz]
    animation_state: string
    inventory: object
    health: number
    custom: object           # Game-specific state

# Action Timeline
actions:
  format: string             # "jsonl"
  file: string               # Relative path to actions.jsonl
  schema:
    timestep: integer
    timestamp_ms: number
    # Continuous actions
    move_vector: [x, y, z]   # Normalized movement direction
    look_delta: [pitch, yaw] # Camera rotation delta
    # Discrete actions
    jump: boolean
    interact: boolean
    use_item: boolean
    attack: boolean
    sprint: boolean
    crouch: boolean
    # Action chunk (for VLA)
    chunk_horizon: integer   # Future steps predicted
    chunk_actions: array     # Predicted action sequence

# Extracted Events (for Membox)
events:
  format: string             # "jsonl"
  file: string               # Relative path to events.jsonl
  schema:
    timestep: integer
    event_type: string       # "pickup" | "interact" | "damage" | "complete" | ...
    description: string      # Natural language description
    entities: array          # Involved game entities
    location: [x, y, z]
    metadata: object

# Episode Outcome
outcome:
  status: string             # "success" | "failure" | "timeout" | "crash"
  final_timestep: integer
  duration_ms: number
  success_rate: number       # 0.0-1.0 for multi-objective
  failure_reason: string     # If failed

# Metrics (for gates and DRQ fitness)
metrics:
  # Navigation
  distance_traveled: number
  unique_positions_visited: integer
  coverage_percentage: number

  # Interactions
  objects_interacted: integer
  items_collected: integer
  npcs_engaged: integer

  # Performance
  average_fps: number
  frame_drops: integer

  # Stuck Detection
  stuck_episodes: integer
  stuck_total_seconds: number

  # Custom (game-specific)
  custom: object
```

### 2.3 Storage Layout

EpisodeTrace v0 is a **subset** of the layout below (minimum: `episode.json` + `playtest_results.json` + optional `actions.jsonl`). EpisodeTrace v1 adds frames/depth/state/event timelines.

**Phase 0 hardening requirement:** the playability gate must **explicitly fail** if EpisodeTrace v0 is missing or schema-invalid (so the gate cannot “pass” without emitting both `episode.json` and `playtest_results.json`). Recommended failure codes: `PLAY_EPISODE_TRACE_MISSING`, `PLAY_EPISODE_TRACE_INVALID`.

```
.cyntra/playtest/episodes/
├── {episode_id}/
│   ├── episode.json        # Main EpisodeTrace metadata
│   ├── playtest_results.json # Raw playtest output (gate/harness metrics; includes episode_dir/events_path when recording)
│   ├── frames/
│   │   ├── 000000.png
│   │   ├── 000001.png
│   │   └── ...
│   ├── depth/              # Optional depth frames
│   │   ├── 000000.exr
│   │   └── ...
│   ├── state/
│   │   └── states.jsonl
│   ├── actions.jsonl
│   ├── events.jsonl
│   └── manifest.json       # Reproducibility manifest
└── index.jsonl             # Episode index for fast lookup
```

When `FabPlaytest.gd` records an episode, `playtest_results.json` includes `episode_dir` and
`events_path` to make EpisodeTrace discovery easier for downstream tools.

### 2.3.1 Playtest Results (playtest_results.json)

Short summary of the harness output that accompanies EpisodeTrace. This file is the source of
truth for gate metrics; EpisodeTrace v0 references it via `artifacts.playtest_results_path`.

Minimal example (fields may be omitted if a subsystem is disabled):

```json
{
  "episode_id": "dcb4bae9-e603-d2f3-0b12-657e2527e439",
  "frames_processed": 2,
  "total_playtime_seconds": 27.0,
  "stuck_ratio": 0.0,
  "coverage_estimate": 0.23,
  "movement_distance": 24.8,
  "event_count": 2,
  "physics": {
    "max_linear_velocity_mps": 5.19,
    "max_penetration_m": 0.0
  },
  "water": {
    "water_enter_count": 2,
    "water_exit_count": 0
  },
  "metrics": {
    "physics": { "max_linear_velocity_mps": 5.19, "max_penetration_m": 0.0 },
    "water": { "water_enter_count": 2, "water_exit_count": 0 }
  },
  "episode_dir": "user://episodes/dcb4bae9-e603-d2f3-0b12-657e2527e439",
  "events_path": "user://episodes/dcb4bae9-e603-d2f3-0b12-657e2527e439/events.jsonl"
}
```

Minimal JSON Schema (kept intentionally small; additional fields are allowed):

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "PlaytestResults (minimal)",
  "type": "object",
  "additionalProperties": true,
  "properties": {
    "episode_id": { "type": "string" },
    "frames_processed": { "type": "integer", "minimum": 0 },
    "total_playtime_seconds": { "type": "number", "minimum": 0 },
    "stuck_ratio": { "type": "number", "minimum": 0, "maximum": 1 },
    "coverage_estimate": { "type": "number", "minimum": 0, "maximum": 1 },
    "physics": { "type": "object" },
    "water": { "type": "object" },
    "metrics": { "type": "object" },
    "episode_dir": { "type": "string" },
    "events_path": { "type": "string" }
  },
  "required": ["episode_id", "frames_processed", "total_playtime_seconds"]
}
```

### 2.4 EpisodeTrace Writer

```python
# (proposed) kernel/src/cyntra/playtest/trace_writer.py

# Phase 0 note:
# - The first implementation should live alongside the existing playability gate and
#   Godot harness (FabPlaytest.gd), emitting EpisodeTrace v0 directly from a headless run.
# - v1 can be layered on later once frame/state capture and action logging are stable.

@dataclass
class EpisodeTraceWriter:
    """Streams episode data to disk during gameplay."""

    episode_id: str
    output_dir: Path

    _frame_count: int = 0
    _states_file: TextIO = None
    _actions_file: TextIO = None
    _events_file: TextIO = None

    def begin(self, goal: Goal, seed: int, world_hash: str, build_hash: str):
        """Initialize episode recording."""

    def write_frame(self, rgb: np.ndarray, depth: Optional[np.ndarray] = None):
        """Write frame to disk."""

    def write_state(self, state: GameState):
        """Append state to timeline."""

    def write_action(self, action: Action, chunk: Optional[ActionChunk] = None):
        """Append action to timeline."""

    def write_event(self, event: GameEvent):
        """Append event for Membox extraction."""

    def finalize(self, outcome: Outcome, metrics: Metrics) -> EpisodeTrace:
        """Finalize episode and return complete trace."""
```

### 2.5 PointWorld Trajectory JSONL (Camera Pose Contract)

PointWorld temporal rendering consumes a JSONL stream aligned with EpisodeTrace `camera_pose`.
Each line represents one frame and uses the same pose ordering as EpisodeTrace:

- `camera_pose`: `[x, y, z, qx, qy, qz, qw]` (world-space, quaternion with `w` last)

Required fields per line:

```json
{"frame": 0, "scene_frame": 1, "timestamp_ms": 0, "camera_pose": [0.0, 1.6, 2.0, 0.0, 0.0, 0.0, 1.0]}
```

Schema (per-line): `kernel/schemas/playtest/pointworld-trajectory-frame.schema.json`.

---

## 3. VLM4VLA/GameVLA Integration

### 3.1 Paper Summary

**VLM4VLA** (arXiv:2601.03309) proposes a minimal adaptation pipeline to convert general VLMs into VLA policies:

**Key Architecture:**
1. **Action Query Token**: Learnable token that pulls control-relevant representation from VLM
2. **MLP Policy Head**: Small decoder (few hundred parameters) that outputs action chunk
3. **<1% Extra Parameters**: Most weights from pretrained VLM

**Critical Finding:**
> "Freezing the vision encoder crushes performance... the vision encoder is the bottleneck, and there's a 'semantic gap' between VLM visual representations and fine-grained cues needed for control."

**Training Objective:**
- Huber/MSE loss for continuous actions (movement, look)
- BCE loss for discrete actions (jump, interact)
- Imitation learning from demonstration data

### 3.2 Existing Baseline in Repo: NitroGen Playability Gate

Cyntra already has an automated playtesting gate based on NitroGen (vision-to-action):
- Gate runner: `kernel/src/cyntra/kernel/verifier.py` (`_run_playability_gate`)
- Gate implementation: `kernel/src/cyntra/fab/playability_gate.py`
- NitroGen client: `kernel/src/cyntra/fab/nitrogen_client.py`
- Gate config: `fab/gates/gameplay_playability_v001.yaml` (+ environment variants)
- Godot harness: `fab/vault/godot/templates/fab_game_template/project/scripts/FabPlaytest.gd`

**Phase 0 of this roadmap upgrades this baseline to produce EpisodeTrace v0** (and to execute *real* policy actions rather than simulated/random actions).

### 3.3 Proposed Cyntra Integration: GameVLA (VLM4VLA)

#### Module Location
```
(proposed) kernel/src/cyntra/playtest/vla/
├── __init__.py
├── model.py              # GameVLA model definition
├── training.py           # Training loop
├── inference.py          # Real-time inference
├── action_schema.py      # Action space definition
└── adapters/
    ├── qwen2_vl.py       # Qwen2-VL adaptation
    ├── internvl.py       # InternVL adaptation
    └── llava.py          # LLaVA adaptation
```

#### Model Architecture

```python
# (proposed) kernel/src/cyntra/playtest/vla/model.py

class GameVLA(nn.Module):
    """
    Vision-Language-Action model for game playtesting.

    Based on VLM4VLA minimal adaptation approach:
    - Adds learnable action query token
    - Small MLP policy head for action decoding
    - Fine-tunes vision encoder (critical for performance)
    """

    def __init__(
        self,
        vlm_name: str = "Qwen/Qwen2-VL-7B",
        action_dim: int = 12,        # move(3) + look(2) + discrete(7)
        chunk_horizon: int = 8,       # Predict 8 future steps
        hidden_dim: int = 256,
        freeze_llm: bool = True,      # Freeze language model
        freeze_vision: bool = False,  # DO NOT freeze vision encoder
    ):
        super().__init__()

        # Load pretrained VLM
        self.vlm = AutoModel.from_pretrained(vlm_name)

        # Action query token (learnable, pulled from VLM hidden states)
        self.action_query = nn.Parameter(
            torch.randn(1, 1, self.vlm.config.hidden_size)
        )

        # Cross-attention to extract control-relevant features
        self.action_cross_attn = nn.MultiheadAttention(
            embed_dim=self.vlm.config.hidden_size,
            num_heads=8,
            batch_first=True,
        )

        # Policy head (small MLP)
        self.policy_head = nn.Sequential(
            nn.Linear(self.vlm.config.hidden_size, hidden_dim),
            nn.GELU(),
            nn.Linear(hidden_dim, hidden_dim),
            nn.GELU(),
            nn.Linear(hidden_dim, action_dim * chunk_horizon),
        )

        # Apply freezing
        if freeze_llm:
            for param in self.vlm.language_model.parameters():
                param.requires_grad = False

        # Note: Vision encoder NOT frozen by default (VLM4VLA finding)
        if freeze_vision:
            for param in self.vlm.vision_model.parameters():
                param.requires_grad = False

    def forward(
        self,
        pixel_values: torch.Tensor,    # (B, C, H, W)
        input_ids: torch.Tensor,       # Task description tokens
        attention_mask: torch.Tensor,
    ) -> ActionChunk:
        """
        Forward pass: image + text instruction → action chunk.
        """
        # Get VLM hidden states
        vlm_outputs = self.vlm(
            pixel_values=pixel_values,
            input_ids=input_ids,
            attention_mask=attention_mask,
            output_hidden_states=True,
        )

        # Last hidden state
        hidden_states = vlm_outputs.hidden_states[-1]  # (B, seq_len, hidden)

        # Cross-attend with action query token
        action_query = self.action_query.expand(hidden_states.size(0), -1, -1)
        action_features, _ = self.action_cross_attn(
            query=action_query,
            key=hidden_states,
            value=hidden_states,
        )

        # Decode to action chunk
        action_logits = self.policy_head(action_features.squeeze(1))

        return self._parse_action_chunk(action_logits)

    def _parse_action_chunk(self, logits: torch.Tensor) -> ActionChunk:
        """Parse raw logits into structured action chunk."""
        # Split into continuous and discrete actions
        # Apply appropriate activations (tanh for continuous, sigmoid for discrete)
        ...
```

#### Action Schema

```python
# (proposed) kernel/src/cyntra/playtest/vla/action_schema.py

@dataclass
class Action:
    """Single timestep action for game control."""

    # Continuous actions (normalized to [-1, 1])
    move_vector: np.ndarray     # [x, y, z] movement direction
    look_delta: np.ndarray      # [pitch, yaw] camera rotation

    # Discrete actions (boolean)
    jump: bool = False
    interact: bool = False
    use_item: bool = False
    attack: bool = False
    sprint: bool = False
    crouch: bool = False
    menu: bool = False

    @classmethod
    def from_tensor(cls, tensor: torch.Tensor) -> "Action":
        """Parse from model output tensor."""
        return cls(
            move_vector=tensor[:3].cpu().numpy(),
            look_delta=tensor[3:5].cpu().numpy(),
            jump=tensor[5] > 0.5,
            interact=tensor[6] > 0.5,
            use_item=tensor[7] > 0.5,
            attack=tensor[8] > 0.5,
            sprint=tensor[9] > 0.5,
            crouch=tensor[10] > 0.5,
            menu=tensor[11] > 0.5,
        )

@dataclass
class ActionChunk:
    """Predicted action sequence for temporal consistency."""

    actions: list[Action]
    horizon: int
    confidence: float

    def execute_first(self) -> Action:
        """Return first action for execution."""
        return self.actions[0]
```

#### Training Configuration

```yaml
# (proposed) .cyntra/config.yaml (playtest.gamevla.training)

model:
  vlm_name: "Qwen/Qwen2-VL-7B"
  action_dim: 12
  chunk_horizon: 8
  hidden_dim: 256

training:
  # Critical: Do NOT freeze vision encoder (VLM4VLA finding)
  freeze_vision: false
  freeze_llm: true

  # Optimizer
  learning_rate: 1.0e-4
  weight_decay: 0.01
  warmup_steps: 1000

  # Loss weights
  continuous_loss: "huber"  # Huber loss for continuous actions
  discrete_loss: "bce"      # BCE for discrete actions
  loss_weights:
    move: 1.0
    look: 1.0
    discrete: 0.5

  # Data
  batch_size: 32
  gradient_accumulation: 4
  max_epochs: 50

data:
  episode_sources:
    - ".cyntra/playtest/episodes/"
    - "fab/playtest/golden_episodes/"

  augmentations:
    color_jitter: true
    random_crop: false  # Preserve spatial information
    temporal_subsample: 2

  validation_split: 0.1

# Determinism
seed: 42
deterministic: true
```

#### Training Script

```python
# (proposed) kernel/src/cyntra/playtest/vla/training.py

class GameVLATrainer:
    """Trains GameVLA from EpisodeTrace data."""

    def __init__(self, config: GameVLAConfig):
        self.config = config
        self.model = GameVLA(**config.model)
        self.optimizer = AdamW(
            self.model.parameters(),
            lr=config.training.learning_rate,
            weight_decay=config.training.weight_decay,
        )

    def train_epoch(self, dataloader: DataLoader) -> dict:
        """Single training epoch."""
        self.model.train()

        epoch_losses = defaultdict(float)

        for batch in dataloader:
            # Forward pass
            action_chunks = self.model(
                pixel_values=batch["frames"],
                input_ids=batch["goal_tokens"],
                attention_mask=batch["attention_mask"],
            )

            # Compute losses
            loss_continuous = self._huber_loss(
                action_chunks.continuous,
                batch["target_continuous"],
            )
            loss_discrete = F.binary_cross_entropy_with_logits(
                action_chunks.discrete,
                batch["target_discrete"],
            )

            total_loss = (
                self.config.training.loss_weights.move * loss_continuous
                + self.config.training.loss_weights.discrete * loss_discrete
            )

            # Backward pass
            self.optimizer.zero_grad()
            total_loss.backward()
            self.optimizer.step()

            epoch_losses["total"] += total_loss.item()
            epoch_losses["continuous"] += loss_continuous.item()
            epoch_losses["discrete"] += loss_discrete.item()

        return {k: v / len(dataloader) for k, v in epoch_losses.items()}
```

### 3.4 Godot Integration (Phase 0 → Phase 2)

**Phase 0 (required):** extend the existing Fab playtest harness to execute real actions and emit EpisodeTrace v0:
- Existing file: `fab/vault/godot/templates/fab_game_template/project/scripts/FabPlaytest.gd`
- Current state: contains `TODO: Implement ... communication` and simulates actions; this must be replaced with a real policy loop.
- Recommended architecture: Godot sends frames + minimal state to a **local Python bridge** started by the gate; the bridge calls NitroGen (or GameVLA later) and returns actions. This avoids re-implementing NitroGen wire protocols in GDScript and keeps policy integrations swappable.

**Policy provider configuration (current gate):** the playability gate now supports a
config-selectable policy provider. NitroGen remains the default; swapping providers
only changes the bridge command/metadata (not the gate logic).

Example (default NitroGen):

```yaml
playtest:
  policy_provider: nitrogen   # default if omitted

nitrogen:
  host: localhost
  port: 5555
```

Example (custom provider, e.g. Monet planner + NitroGen executor offline bridge):

```yaml
playtest:
  policy_provider: monet
  policy_kind: unknown
  policy_bridge_module: cyntra.fab.gamevla_bridge
  policy_bridge_args:
    - --nitrogen-host
    - localhost
    - --nitrogen-port
    - "5555"
  policy_upstream_host: localhost
  policy_upstream_port: 5555
  policy_upstream_required: true
  policy_upstream_failure_code: PLAY_POLICY_UNAVAILABLE
```

Optional overrides:
- `playtest.policy_bridge_env`: key/value environment vars for the bridge process.
- `playtest.policy_model_id`, `playtest.policy_endpoint`, `playtest.policy_weights_hash`:
  metadata only, surfaced in EpisodeTrace `reproducibility.policy`.

**Monet-NitroGen offline logs:** convert research logs to EpisodeTrace (for Membox ingestion)
without wiring Monet into the live playability gate:

```bash
cyntra playtest convert-monet-logs \
  --log-dir research/monet-nitrogen/data/logs \
  --output-root .cyntra/playtest/episodes

# optional: ingest into Membox
cyntra memory membox ingest-episodes --episodes-root .cyntra/playtest/episodes
```

**Phase 2+ (optional):** add a dedicated controller for GameVLA (same bridge pattern, different backend).

```gdscript
# (proposed) fab/vault/godot/templates/fab_game_template/project/scripts/GameVLAController.gd

extends Node
class_name GameVLAController

## Connects to external GameVLA inference server for AI-controlled playtesting.

signal action_received(action: Dictionary)
signal episode_completed(outcome: Dictionary)

@export var inference_url: String = "http://localhost:8765/infer"
@export var target_fps: int = 10  # VLA inference rate

var _current_goal: String = ""
var _frame_buffer: PackedByteArray
var _http_request: HTTPRequest

func _ready():
    _http_request = HTTPRequest.new()
    add_child(_http_request)
    _http_request.request_completed.connect(_on_inference_complete)

func start_episode(goal: String, seed: int):
    """Begin new playtest episode with goal."""
    _current_goal = goal
    # Reset game state with seed
    get_tree().call_group("resettable", "reset", seed)

func _process(delta):
    # Capture frame at target FPS
    if Engine.get_frames_drawn() % (60 / target_fps) == 0:
        _capture_and_infer()

func _capture_and_infer():
    """Capture current frame and send to VLA for inference."""
    var viewport = get_viewport()
    var img = viewport.get_texture().get_image()

    var request_body = {
        "frame": Marshalls.raw_to_base64(img.save_png_to_buffer()),
        "goal": _current_goal,
        "game_state": _get_game_state(),
    }

    _http_request.request(
        inference_url,
        ["Content-Type: application/json"],
        HTTPClient.METHOD_POST,
        JSON.stringify(request_body)
    )

func _on_inference_complete(result, response_code, headers, body):
    if response_code != 200:
        push_error("VLA inference failed: %d" % response_code)
        return

    var response = JSON.parse_string(body.get_string_from_utf8())
    var action = _parse_action(response.action)
    action_received.emit(action)

func _parse_action(action_data: Dictionary) -> Dictionary:
    """Convert VLA output to game input."""
    return {
        "move": Vector3(action_data.move[0], action_data.move[1], action_data.move[2]),
        "look": Vector2(action_data.look[0], action_data.look[1]),
        "jump": action_data.get("jump", false),
        "interact": action_data.get("interact", false),
        "use": action_data.get("use_item", false),
    }
```

### 3.5 Quality Gates for Policy (Existing + Proposed)

Existing playability quality gate config lives in `fab/gates/gameplay_playability_v001.yaml`. The GameVLA-specific gate below is **proposed** and should be added only once GameVLA exists and EpisodeTrace v1 data is available.

```yaml
# (proposed) fab/gates/gamevla_quality_v001.yaml

gate_config_id: gamevla_quality_v001
category: vla_agent
version: "1.0.0"

# Evaluation on held-out test episodes
evaluation:
  test_episodes_dir: "fab/playtest/test_episodes/"
  min_episodes: 100

# Performance thresholds
thresholds:
  # Task completion
  success_rate_min: 0.70          # 70% of goals completed
  partial_success_min: 0.85       # 85% partial progress

  # Behavioral quality
  stuck_ratio_max: 0.10           # <10% time stuck
  coverage_min: 0.40              # 40% level coverage

  # Determinism
  action_determinism: 0.95        # Same input → same output 95% of time

  # Efficiency
  inference_time_max_ms: 100      # Max 100ms per inference

# Regression detection
regression:
  enabled: true
  baseline_checkpoint: "models/gamevla_baseline.pt"
  max_regression: 0.05            # Max 5% performance drop

# Hard fail codes
hard_fail_codes:
  - CRASH_DURING_INFERENCE
  - DETERMINISM_VIOLATION
  - TIMEOUT_EXCEEDED
  - MEMORY_OVERFLOW
```

---

## 4. PointWorld Integration

### 4.1 Paper Summary

**PointWorld** (arXiv:2601.03782) is a large pre-trained 3D world model:

**Key Innovation:**
- **Unified State-Action Space**: Both state and action represented as 3D point flows
- **Embodiment-Agnostic**: Actions as point displacements, not joint positions
- **Scale**: ~2M trajectories, 500 hours of training data
- **Real-Time**: 0.1s inference for MPC integration

**Architecture:**
1. Input: RGB-D frames + action sequence (as point flows)
2. Scene points featurized with a frozen DINO/DINOv2-class encoder (exact backbone to be confirmed against the paper + available checkpoints)
3. Robot points with temporal embeddings
4. Point backbone predicts per-point 3D displacements

**Training Objective:**
- Predict point flow (3D displacement per point) over horizon
- L2 loss on predicted vs. actual displacements

### 4.2 Cyntra Integration: GameWorld Model

#### Module Location
```
(proposed) kernel/src/cyntra/playtest/world_model/
├── __init__.py
├── point_flow.py         # Point flow representations
├── model.py              # GameWorld model
├── training.py           # Training loop
├── mpc_planner.py        # Model-Predictive Control
└── physics_critic.py     # Physics violation detection
```

#### Point Flow Representation

```python
# (proposed) kernel/src/cyntra/playtest/world_model/point_flow.py

@dataclass
class PointCloud:
    """3D point cloud with features."""

    points: np.ndarray      # (N, 3) xyz coordinates
    colors: np.ndarray      # (N, 3) RGB colors
    features: np.ndarray    # (N, D) DINO-class features
    normals: Optional[np.ndarray] = None

    @classmethod
    def from_rgbd(
        cls,
        rgb: np.ndarray,
        depth: np.ndarray,
        camera_matrix: np.ndarray,
        dino_model: nn.Module,
    ) -> "PointCloud":
        """Create point cloud from RGB-D frame."""
        # Back-project depth to 3D
        points = depth_to_points(depth, camera_matrix)

        # Extract DINO features
        with torch.no_grad():
            features = dino_model(torch.from_numpy(rgb).permute(2,0,1).unsqueeze(0))

        # Interpolate features to point positions
        point_features = interpolate_features(features, points, rgb.shape[:2])

        return cls(
            points=points,
            colors=rgb.reshape(-1, 3) / 255.0,
            features=point_features,
        )


@dataclass
class ActionFlow:
    """Action represented as 3D point flow.

    Instead of embodiment-specific joint positions, actions are
    represented as the 3D displacement of agent geometry over time.
    """

    agent_points_t0: np.ndarray   # (M, 3) agent geometry at t=0
    agent_points_t1: np.ndarray   # (M, 3) agent geometry at t=1

    @property
    def flow(self) -> np.ndarray:
        """3D displacement vectors."""
        return self.agent_points_t1 - self.agent_points_t0

    @classmethod
    def from_action(
        cls,
        action: Action,
        agent_mesh: trimesh.Trimesh,
        agent_pose_t0: np.ndarray,
        physics_dt: float = 1/60,
    ) -> "ActionFlow":
        """
        Convert discrete action to point flow.

        Simulates what the agent geometry would look like after
        applying the action, then computes displacement.
        """
        # Sample points on agent mesh
        points_t0 = agent_mesh.sample(1024)
        points_t0 = transform_points(points_t0, agent_pose_t0)

        # Simulate action effect (simple forward model)
        agent_pose_t1 = simulate_action(agent_pose_t0, action, physics_dt)
        points_t1 = transform_points(agent_mesh.sample(1024), agent_pose_t1)

        return cls(agent_points_t0=points_t0, agent_points_t1=points_t1)
```

#### GameWorld Model

```python
# (proposed) kernel/src/cyntra/playtest/world_model/model.py

class GameWorld(nn.Module):
    """
    Action-conditioned 3D world model for game environments.

    Based on PointWorld architecture:
    - Predicts per-point 3D displacements given action flow
    - Enables fast surrogate simulation for MPC planning
    """

    def __init__(
        self,
        point_dim: int = 3,
        feature_dim: int = 768,       # DINO-class feature dimension
        hidden_dim: int = 512,
        num_layers: int = 6,
        num_heads: int = 8,
        horizon: int = 16,            # Prediction horizon
    ):
        super().__init__()

        self.horizon = horizon

        # Frozen feature encoder for scene features.
        # Determinism note: avoid torch.hub in production; pin and load local weights.
        self.dino = torch.hub.load('facebookresearch/dinov2', 'dinov2_vitl14')
        for param in self.dino.parameters():
            param.requires_grad = False

        # Point encoder
        self.point_encoder = nn.Sequential(
            nn.Linear(point_dim + feature_dim, hidden_dim),
            nn.GELU(),
            nn.Linear(hidden_dim, hidden_dim),
        )

        # Temporal embedding for action sequence
        self.temporal_embed = nn.Embedding(horizon, hidden_dim)

        # Action encoder (action flow → hidden)
        self.action_encoder = nn.Sequential(
            nn.Linear(point_dim * 2, hidden_dim),  # t0 + t1 points
            nn.GELU(),
            nn.Linear(hidden_dim, hidden_dim),
        )

        # Transformer backbone for point-action reasoning
        self.transformer = nn.TransformerEncoder(
            nn.TransformerEncoderLayer(
                d_model=hidden_dim,
                nhead=num_heads,
                dim_feedforward=hidden_dim * 4,
                batch_first=True,
            ),
            num_layers=num_layers,
        )

        # Flow prediction head
        self.flow_head = nn.Sequential(
            nn.Linear(hidden_dim, hidden_dim // 2),
            nn.GELU(),
            nn.Linear(hidden_dim // 2, point_dim * horizon),
        )

    def forward(
        self,
        scene_points: PointCloud,
        action_flows: list[ActionFlow],
    ) -> torch.Tensor:
        """
        Predict scene point displacements given action sequence.

        Args:
            scene_points: Current scene point cloud
            action_flows: Sequence of action flows (length = horizon)

        Returns:
            predicted_flow: (N, horizon, 3) per-point displacement
        """
        # Encode scene points
        point_features = self.point_encoder(
            torch.cat([scene_points.points, scene_points.features], dim=-1)
        )

        # Encode action sequence with temporal embedding
        action_features = []
        for t, flow in enumerate(action_flows):
            action_enc = self.action_encoder(
                torch.cat([flow.agent_points_t0, flow.agent_points_t1], dim=-1)
            )
            action_enc = action_enc.mean(dim=0) + self.temporal_embed(torch.tensor(t))
            action_features.append(action_enc)

        action_features = torch.stack(action_features, dim=0)  # (horizon, hidden)

        # Concatenate points and actions for transformer
        combined = torch.cat([
            point_features,
            action_features.unsqueeze(0).expand(point_features.size(0), -1, -1),
        ], dim=1)

        # Transformer reasoning
        transformed = self.transformer(combined)

        # Predict flow for each point
        point_output = transformed[:, :point_features.size(1)]
        predicted_flow = self.flow_head(point_output)

        return predicted_flow.reshape(-1, self.horizon, 3)
```

### 4.3 MPC Planner

```python
# (proposed) kernel/src/cyntra/playtest/world_model/mpc_planner.py

class MPCPlanner:
    """
    Model-Predictive Control using GameWorld as surrogate.

    Workflow:
    1. Sample N candidate action sequences
    2. Predict outcomes using GameWorld (fast)
    3. Score each sequence against objective
    4. Execute top-k sequences in real Godot for verification
    5. Return best verified action
    """

    def __init__(
        self,
        world_model: GameWorld,
        num_candidates: int = 1024,
        horizon: int = 16,
        top_k_verify: int = 8,
    ):
        self.world_model = world_model
        self.num_candidates = num_candidates
        self.horizon = horizon
        self.top_k_verify = top_k_verify

    def plan(
        self,
        current_state: GameState,
        goal: Goal,
        godot_verifier: Optional[GodotVerifier] = None,
    ) -> ActionSequence:
        """
        Plan action sequence using MPC.
        """
        # Get current scene point cloud
        scene_points = PointCloud.from_rgbd(
            current_state.rgb,
            current_state.depth,
            current_state.camera_matrix,
            self.world_model.dino,
        )

        # Sample candidate action sequences
        candidates = self._sample_candidates(current_state)

        # Predict outcomes with world model (batched for speed)
        with torch.no_grad():
            predicted_flows = []
            for candidate in candidates:
                action_flows = [
                    ActionFlow.from_action(a, current_state.agent_mesh, current_state.agent_pose)
                    for a in candidate
                ]
                flow = self.world_model(scene_points, action_flows)
                predicted_flows.append(flow)

        # Score candidates against goal
        scores = [self._score_sequence(flow, goal) for flow in predicted_flows]

        # Select top-k for verification
        top_indices = np.argsort(scores)[-self.top_k_verify:]
        top_candidates = [candidates[i] for i in top_indices]

        # Optional: Verify in real Godot
        if godot_verifier:
            verified_scores = []
            for candidate in top_candidates:
                outcome = godot_verifier.simulate(current_state, candidate)
                verified_scores.append(self._score_outcome(outcome, goal))

            best_idx = np.argmax(verified_scores)
            return top_candidates[best_idx]

        # Return top predicted candidate
        return top_candidates[-1]

    def _sample_candidates(self, state: GameState) -> list[ActionSequence]:
        """Sample diverse action sequences."""
        candidates = []

        # MPPI-style sampling around previous best
        for _ in range(self.num_candidates):
            actions = []
            for t in range(self.horizon):
                action = Action(
                    move_vector=np.random.randn(3) * 0.5,
                    look_delta=np.random.randn(2) * 0.2,
                    jump=np.random.random() > 0.9,
                    interact=np.random.random() > 0.95,
                )
                actions.append(action)
            candidates.append(actions)

        return candidates

    def _score_sequence(self, predicted_flow: torch.Tensor, goal: Goal) -> float:
        """Score predicted outcome against goal."""
        # Predict final positions
        final_positions = predicted_flow[:, -1, :]

        # Distance to goal (if spatial goal)
        if goal.target_position is not None:
            distance = np.linalg.norm(final_positions.mean(0) - goal.target_position)
            return -distance  # Negative because we maximize

        # Coverage (if exploration goal)
        if goal.type == "exploration":
            unique_cells = len(np.unique(final_positions // 1.0, axis=0))
            return unique_cells

        return 0.0
```

### 4.4 Physics Critic

```python
# (proposed) kernel/src/cyntra/playtest/world_model/physics_critic.py

class PhysicsCritic:
    """
    Uses world model to detect physics violations.

    Flags:
    - Interpenetration (points moving into solid geometry)
    - Impossible velocities (exceeding physics limits)
    - Stability violations (predicted collapse/explosion)
    """

    def __init__(self, world_model: GameWorld):
        self.world_model = world_model

    def critique(
        self,
        scene: PointCloud,
        proposed_actions: list[Action],
    ) -> PhysicsCritiqueResult:
        """Analyze proposed actions for physics violations."""

        # Predict point flows
        action_flows = [ActionFlow.from_action(a, ...) for a in proposed_actions]
        predicted_flow = self.world_model(scene, action_flows)

        violations = []

        # Check interpenetration
        for t in range(len(proposed_actions)):
            predicted_positions = scene.points + predicted_flow[:, t, :]

            # Simple collision check with static geometry
            collisions = self._check_collisions(predicted_positions, scene)
            if collisions.any():
                violations.append(PhysicsViolation(
                    type="interpenetration",
                    timestep=t,
                    severity=collisions.sum() / len(scene.points),
                ))

        # Check velocity bounds
        velocities = np.linalg.norm(predicted_flow, axis=-1)
        if velocities.max() > MAX_PLAUSIBLE_VELOCITY:
            violations.append(PhysicsViolation(
                type="impossible_velocity",
                timestep=np.argmax(velocities.max(axis=0)),
                severity=velocities.max() / MAX_PLAUSIBLE_VELOCITY,
            ))

        # Check stability
        if self._detect_instability(predicted_flow):
            violations.append(PhysicsViolation(
                type="instability",
                timestep=-1,
                severity=1.0,
            ))

        return PhysicsCritiqueResult(
            passed=len(violations) == 0,
            violations=violations,
            predicted_flow=predicted_flow,
        )
```

### 4.5 Quality Gates for World Model

```yaml
# fab/gates/world_model_quality_v001.yaml

gate_config_id: world_model_quality_v001
category: world_model
version: "1.0.0"

evaluation:
  test_trajectories_dir: "fab/playtest/test_trajectories/"
  rollout_horizons: [4, 8, 16, 32]

thresholds:
  # Prediction accuracy
  flow_l2_error_max:
    horizon_4: 0.05      # 5cm error at 4 steps
    horizon_8: 0.10      # 10cm error at 8 steps
    horizon_16: 0.20     # 20cm error at 16 steps

  # Consistency
  temporal_consistency_min: 0.90  # Smooth predictions

  # Performance
  inference_time_max_ms: 100      # Real-time requirement

  # Robustness
  perturbation_stability: 0.95    # Stable under noise

hard_fail_codes:
  - PREDICTION_DIVERGENCE
  - INFERENCE_TIMEOUT
  - NAN_IN_OUTPUT
```

---

## 5. Membox Integration

### 5.1 Paper Summary

**Membox** (arXiv:2601.03785) addresses topic continuity in agent memory:

**Problem with Existing Memory:**
1. **Fragmentation**: Breaking dialogue into isolated chunks loses narrative coherence
2. **Semantic-Proximity Bias**: Embedding retrieval misses topically related but lexically different content

**Solution - Two-Stage Architecture:**

1. **Topic Loom**: Sliding-window LLM classifier that groups consecutive same-topic turns into "memboxes" at storage time
2. **Trace Weaver**: Links memboxes across discontinuities into long-range event-timeline traces

**Key Results:**
- 68% F1 improvement on temporal reasoning (LoCoMo benchmark)
- Fewer tokens required than baselines
- Topic-continuous memory >> fragmented memory

### 5.2 Cyntra Integration

#### Module Location
```
(proposed) kernel/src/cyntra/memory/membox/
├── __init__.py
├── topic_loom.py         # Sliding-window topic classifier
├── trace_weaver.py       # Cross-membox linking
├── membox_store.py       # Storage backend
├── retrieval.py          # Topic-aware retrieval
└── integration.py        # Cyntra kernel integration
```

**Integration note (important for Cyntra):** Cyntra already has an LLM-backed memory pipeline (`kernel/src/cyntra/memory/`) including extraction, dedup, vector search, and link classification. Membox should be implemented as an **incremental layer on top of the existing MemoryStore/VectorOps/LinkingService**, not as a parallel memory system with its own database unless/until proven necessary.

**Phase 1 automation (practical requirement):**
- After each `fab-playability` gate run, ingest the freshly-produced EpisodeTrace (prefer `events.jsonl`; fall back to goal metadata) into Membox immediately.
- After each coding workcell run, ingest workcell telemetry + summary into Membox so injected context reflects dev activity, not only playtests.
- Relevance-based retrieval + injection: rank traces/memboxes against the current issue/manifest text (lexical overlap first; upgrade to embeddings later) and inject top N under a token budget.
- Provide inspection CLI: `cyntra memory membox ls`, `cyntra memory membox traces`, and `cyntra memory membox preview-context` to show what would be injected and why.

#### Retrieval + Injection (Phase 1)

- Build a query from issue title/description/criteria + manifest metadata (job_type, toolchain, gates).
- Rank traces+memboxes with simple lexical token overlap (deterministic, local-first).
- Select top hits under a token budget and inject them as a single `## Membox Context` section in prompts.
- Diagnostics: `cyntra memory membox preview-context --workcell-id ...` (or `--issue-id ...`) renders the exact injected Markdown + per-hit match terms.

#### Topic Loom

```python
# (proposed) kernel/src/cyntra/memory/membox/topic_loom.py

class TopicLoom:
    """
    Sliding-window topic-break classifier.

    Groups consecutive same-topic messages into coherent memboxes.
    Cuts cleanly where thematic shifts occur.
    """

    def __init__(
        self,
        llm: BaseLLM,
        window_size: int = 2,
        min_box_size: int = 2,
    ):
        self.llm = llm
        self.window_size = window_size
        self.min_box_size = min_box_size

        self._current_box: list[Message] = []
        self._sealed_boxes: list[Membox] = []

    async def process_message(self, message: Message) -> Optional[Membox]:
        """
        Process incoming message.

        Returns sealed membox if topic break detected, None otherwise.
        """
        if len(self._current_box) == 0:
            self._current_box.append(message)
            return None

        # Get sliding window for context
        window = self._current_box[-self.window_size:]

        # Classify topic continuity
        classification = await self._classify_continuity(window, message)

        if classification in ["continuous"]:
            # Append to current box
            self._current_box.append(message)
            return None

        elif classification in ["partial_shift", "discontinuous"]:
            # Seal current box
            sealed = await self._seal_box(self._current_box)

            # Start new box with this message
            self._current_box = [message]

            return sealed

    async def _classify_continuity(
        self,
        window: list[Message],
        new_message: Message,
    ) -> str:
        """Use LLM to classify topic continuity."""

        prompt = f"""Determine whether the current message continues with the main topic of the previous messages.

Previous messages:
{self._format_window(window)}

Current message:
{new_message.content}

Answer only: Yes/No/Partially Shifted"""

        response = await self.llm.complete(prompt)

        if "yes" in response.lower():
            return "continuous"
        elif "partially" in response.lower():
            return "partial_shift"
        else:
            return "discontinuous"

    async def _seal_box(self, messages: list[Message]) -> Membox:
        """
        Seal membox and extract structured representation.

        Returns membox with:
        - topic: Core topic phrase
        - events: Extracted concrete events
        - keywords: Salient terms
        """
        content = "\n".join([m.content for m in messages])

        extraction_prompt = f"""Analyze this dialogue and extract:
1. Core topic (one clear phrase)
2. Explicit events mentioned (concrete actions or occurrences)
3. Salient keywords (3-8 nouns/entities)

Content:
{content}

Output as JSON:
{{
  "topic": "...",
  "events": ["..."],
  "keywords": ["..."]
}}"""

        response = await self.llm.complete(extraction_prompt)
        extracted = json.loads(response)

        membox = Membox(
            id=str(uuid4()),
            messages=messages,
            topic=extracted["topic"],
            events=extracted["events"],
            keywords=extracted["keywords"],
            created_at=datetime.utcnow(),
        )

        self._sealed_boxes.append(membox)
        return membox
```

#### Trace Weaver

```python
# (proposed) kernel/src/cyntra/memory/membox/trace_weaver.py

class TraceWeaver:
    """
    Links memboxes across discontinuities into event-timeline traces.

    Traces represent macro-topic recurrences across conversation.
    """

    def __init__(
        self,
        embedding_model: EmbeddingModel,
        llm: BaseLLM,
        similarity_threshold: float = 0.7,
    ):
        self.embedding_model = embedding_model
        self.llm = llm
        self.similarity_threshold = similarity_threshold

        self._traces: list[EventTrace] = []

    async def link_membox(self, membox: Membox) -> list[TraceLink]:
        """
        Link membox events to existing traces.

        Returns list of links created.
        """
        if len(self._traces) == 0:
            # Initialize traces from first membox
            new_traces = await self._initialize_traces(membox.events)
            self._traces.extend(new_traces)
            return [TraceLink(membox.id, t.id, "init") for t in new_traces]

        links = []
        unlinked_events = []

        for event in membox.events:
            # Find best matching trace via embedding similarity
            event_embedding = self.embedding_model.embed(event)

            best_trace = None
            best_similarity = 0.0

            for trace in self._traces:
                for existing_event in trace.events:
                    similarity = cosine_similarity(
                        event_embedding,
                        self.embedding_model.embed(existing_event),
                    )
                    if similarity > best_similarity:
                        best_similarity = similarity
                        best_trace = trace

            if best_similarity >= self.similarity_threshold:
                # Verify with LLM
                should_link = await self._verify_link(event, best_trace)

                if should_link:
                    best_trace.events.append(event)
                    links.append(TraceLink(membox.id, best_trace.id, event))
                else:
                    unlinked_events.append(event)
            else:
                unlinked_events.append(event)

        # Create new traces for unlinked events
        if unlinked_events:
            new_traces = await self._initialize_traces(unlinked_events)
            self._traces.extend(new_traces)
            links.extend([TraceLink(membox.id, t.id, "new") for t in new_traces])

        return links

    async def _verify_link(self, event: str, trace: EventTrace) -> bool:
        """LLM batch verification of event-to-trace link."""

        prompt = f"""Determine if this new event belongs to the existing event chain.

Existing chain (summary: {trace.summary}):
{json.dumps(trace.events[-5:], indent=2)}

New event:
{event}

Does this event continue or relate to the same core activity? Answer: Yes/No"""

        response = await self.llm.complete(prompt)
        return "yes" in response.lower()
```

#### Membox Store

```python
# (proposed) kernel/src/cyntra/memory/membox/membox_store.py

class MemboxStore:
    """
    Persistent storage for memboxes and traces.

    Uses:
    - SQLite for structured data
    - pgvector for embeddings
    - JSONL for event log
    """

    # Prefer creating Membox tables inside the existing local Cyntra memory DB
    # (so Membox is an incremental layer, not a parallel datastore).
    def __init__(self, db_path: Path = Path(".cyntra/memory/cyntra-mem.db")):
        self.db_path = db_path
        self._init_db()

    def _init_db(self):
        """Initialize SQLite schema."""
        with sqlite3.connect(self.db_path) as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS memboxes (
                    id TEXT PRIMARY KEY,
                    topic TEXT,
                    keywords TEXT,  -- JSON array
                    events TEXT,    -- JSON array
                    messages TEXT,  -- JSON array
                    created_at TEXT
                )
            """)

            conn.execute("""
                CREATE TABLE IF NOT EXISTS traces (
                    id TEXT PRIMARY KEY,
                    summary TEXT,
                    events TEXT,    -- JSON array
                    membox_ids TEXT, -- JSON array
                    created_at TEXT,
                    updated_at TEXT
                )
            """)

            conn.execute("""
                CREATE TABLE IF NOT EXISTS embeddings (
                    id TEXT PRIMARY KEY,
                    membox_id TEXT,
                    embedding BLOB,
                    FOREIGN KEY (membox_id) REFERENCES memboxes(id)
                )
            """)

    def store_membox(self, membox: Membox, embedding: np.ndarray):
        """Store membox with embedding."""
        with sqlite3.connect(self.db_path) as conn:
            conn.execute("""
                INSERT INTO memboxes (id, topic, keywords, events, messages, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
            """, (
                membox.id,
                membox.topic,
                json.dumps(membox.keywords),
                json.dumps(membox.events),
                json.dumps([m.to_dict() for m in membox.messages]),
                membox.created_at.isoformat(),
            ))

            conn.execute("""
                INSERT INTO embeddings (id, membox_id, embedding)
                VALUES (?, ?, ?)
            """, (str(uuid4()), membox.id, embedding.tobytes()))

    def retrieve_top_k(
        self,
        query_embedding: np.ndarray,
        k: int = 5,
    ) -> list[Membox]:
        """Retrieve top-k memboxes by embedding similarity."""
        with sqlite3.connect(self.db_path) as conn:
            rows = conn.execute("""
                SELECT m.*, e.embedding
                FROM memboxes m
                JOIN embeddings e ON m.id = e.membox_id
            """).fetchall()

        # Compute similarities
        similarities = []
        for row in rows:
            embedding = np.frombuffer(row[-1], dtype=np.float32)
            sim = cosine_similarity(query_embedding, embedding)
            similarities.append((sim, row))

        # Sort and return top-k
        similarities.sort(reverse=True, key=lambda x: x[0])

        return [self._row_to_membox(row) for _, row in similarities[:k]]
```

### 5.3 Cyntra Kernel Integration

```python
# (proposed) kernel/src/cyntra/memory/membox/integration.py

class MemboxKernelBridge:
    """
    Integrates Membox with Cyntra kernel for:

    1. Workcell transcript processing → memboxes
    2. Bead issue threads → memboxes
    3. Playtest episode events → memboxes
    4. Context injection into new workcells
    """

    def __init__(
        self,
        topic_loom: TopicLoom,
        trace_weaver: TraceWeaver,
        store: MemboxStore,
    ):
        self.topic_loom = topic_loom
        self.trace_weaver = trace_weaver
        self.store = store

    async def process_workcell_transcript(
        self,
        workcell_id: str,
        transcript: list[Message],
    ):
        """Process workcell transcript into memboxes."""

        for message in transcript:
            message.source = f"workcell:{workcell_id}"

            sealed = await self.topic_loom.process_message(message)

            if sealed:
                # Store membox
                embedding = self.embedding_model.embed(sealed.topic)
                self.store.store_membox(sealed, embedding)

                # Link to traces
                await self.trace_weaver.link_membox(sealed)

    async def process_episode_events(
        self,
        episode: EpisodeTrace,
    ):
        """Convert playtest episode events to memboxes."""

        for event in episode.events:
            message = Message(
                content=f"{event.event_type}: {event.description}",
                source=f"playtest:{episode.episode_id}",
                timestamp=event.timestamp,
            )

            sealed = await self.topic_loom.process_message(message)

            if sealed:
                embedding = self.embedding_model.embed(sealed.topic)
                self.store.store_membox(sealed, embedding)
                await self.trace_weaver.link_membox(sealed)

    def inject_context(
        self,
        manifest: Manifest,
        max_tokens: int = 2000,
    ) -> str:
        """
        Inject relevant memory context into workcell manifest.

        Progressive disclosure:
        1. Trace summaries (broad context)
        2. Relevant membox topics
        3. Specific events if space allows
        """
        context_parts = []
        tokens_used = 0

        # Get relevant memboxes
        query = manifest.issue.title + " " + manifest.issue.description
        query_embedding = self.embedding_model.embed(query)
        relevant_memboxes = self.store.retrieve_top_k(query_embedding, k=10)

        # Add trace summaries first (most compressed)
        trace_summaries = self._get_trace_summaries(relevant_memboxes)
        for summary in trace_summaries:
            if tokens_used + len(summary.split()) > max_tokens:
                break
            context_parts.append(f"## Trace: {summary}")
            tokens_used += len(summary.split())

        # Add membox topics
        for membox in relevant_memboxes:
            topic_line = f"- **{membox.topic}**: {', '.join(membox.keywords[:5])}"
            if tokens_used + len(topic_line.split()) > max_tokens:
                break
            context_parts.append(topic_line)
            tokens_used += len(topic_line.split())

        return "\n".join(context_parts)
```

### 5.4 Configuration

```yaml
# (proposed) .cyntra/config.yaml (memory.membox)

topic_loom:
  llm_model: "claude-3-haiku"
  window_size: 2
  min_box_size: 2

trace_weaver:
  embedding_model: "text-embedding-3-small"
  similarity_threshold: 0.70
  max_events_per_trace: 100

store:
  db_path: ".cyntra/memory/cyntra-mem.db" # Membox tables live inside the main Cyntra memory DB
  embedding_dim: 1536

integration:
  process_workcell_transcripts: true
  process_episode_events: true
  max_context_tokens: 2000

# What gets processed
sources:
  - type: "workcell_transcript"
    enabled: true
  - type: "bead_thread"
    enabled: true
  - type: "playtest_episode"
    enabled: true
  - type: "gate_failure"
    enabled: true
```

---

## 6. Digital Red Queen Integration

### 6.1 Paper Summary

**Digital Red Queen (DRQ)** (arXiv:2601.03335) is an adversarial self-play algorithm:

**Core Mechanism:**
- Each round: evolve new "warrior" to defeat ALL previous warriors
- Uses **MAP-Elites** to preserve diversity in deceptive search space
- Behavioral descriptors for quality-diversity (threads spawned, memory coverage)
- Over rounds: warriors become increasingly general against held-out suite

**Key Insight:**
> "Red Queen dynamics via continual adaptation to a changing objective... warriors become less behaviorally diverse across independent runs, indicating convergence toward a general-purpose behavioral strategy."

### 6.2 Cyntra Integration

#### Module Location
```
(proposed) kernel/src/cyntra/evolve/red_queen/
├── __init__.py
├── warrior_types.py      # Warrior definitions
├── map_elites.py         # Quality-diversity archive
├── fitness.py            # Fitness functions
├── evolution.py          # DRQ evolution loop
├── lineage.py            # Champion tracking
└── integration.py        # Bead/gate integration
```

**Integration note (important for Cyntra):** Cyntra already has an evolution subsystem (`kernel/src/cyntra/evolve/`) for prompt genomes, evaluation, and selection. DRQ should reuse Cyntra’s existing evaluation plumbing where possible (cases, metrics, artifacts) and introduce MAP-Elites/arms-race dynamics as an additional strategy, not a separate parallel evolution stack.

#### Warrior Types

```python
# (proposed) kernel/src/cyntra/evolve/red_queen/warrior_types.py

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any

@dataclass
class WarriorGenome:
    """Base genome for all warrior types."""
    id: str
    generation: int
    parent_id: Optional[str]
    mutations: list[str]
    created_at: datetime

class Warrior(ABC):
    """Abstract base for evolvable warriors."""

    @abstractmethod
    def battle(self, opponent: "Warrior", arena: Arena) -> BattleResult:
        """Compete against opponent in arena."""
        pass

    @abstractmethod
    def get_behavior_descriptor(self) -> np.ndarray:
        """Return behavioral descriptor for MAP-Elites."""
        pass


class PlaytestOpponentWarrior(Warrior):
    """
    NPC policy that tries to beat/exploit player agents.

    Evolves to find exploits, softlocks, edge cases.
    """

    def __init__(self, genome: WarriorGenome, policy: nn.Module):
        self.genome = genome
        self.policy = policy

    def battle(self, player_agent: GameVLA, arena: Arena) -> BattleResult:
        """Run episode where this warrior tries to disrupt player."""
        episode = arena.run_episode(
            player=player_agent,
            opponent=self,
        )

        return BattleResult(
            winner="opponent" if episode.player_stuck or episode.player_failed else "player",
            metrics={
                "player_stuck_time": episode.stuck_seconds,
                "player_success": episode.player_success,
                "exploit_triggered": episode.exploit_count,
            },
        )

    def get_behavior_descriptor(self) -> np.ndarray:
        """
        Behavioral descriptors:
        - aggression: how often attacks/blocks player
        - exploration_radius: how far from spawn
        - tool_usage: variety of abilities used
        """
        return np.array([
            self._compute_aggression(),
            self._compute_exploration_radius(),
            self._compute_tool_usage(),
        ])


class ExploitWarrior(Warrior):
    """
    Level breaker that finds softlocks, sequence breaks, perf issues.
    """

    def __init__(self, genome: WarriorGenome, exploit_script: str):
        self.genome = genome
        self.exploit_script = exploit_script

    def battle(self, level: GameLevel, arena: Arena) -> BattleResult:
        """Try to break the level."""
        result = arena.run_exploit_test(
            level=level,
            exploit_script=self.exploit_script,
        )

        return BattleResult(
            winner="exploit" if result.broke_level else "level",
            metrics={
                "softlocks_found": result.softlock_count,
                "sequence_breaks": result.sequence_break_count,
                "perf_spikes": result.perf_spike_count,
                "crashes": result.crash_count,
            },
        )

    def get_behavior_descriptor(self) -> np.ndarray:
        return np.array([
            self._compute_movement_chaos(),
            self._compute_interaction_density(),
            self._compute_boundary_probing(),
        ])


class GateWarrior(Warrior):
    """
    Test generator that creates hard-to-pass test cases.

    Fitness: find new failing cases that previous gates missed.
    """

    def __init__(self, genome: WarriorGenome, test_generator: TestGenerator):
        self.genome = genome
        self.test_generator = test_generator

    def battle(self, existing_gates: list[Gate], arena: Arena) -> BattleResult:
        """Generate tests that break existing gates."""
        new_tests = self.test_generator.generate(count=10)

        failures_found = 0
        for test in new_tests:
            # Check if test reveals issues not caught by existing gates
            for gate in existing_gates:
                if not gate.would_catch(test):
                    if arena.run_test(test).fails:
                        failures_found += 1
                        break

        return BattleResult(
            winner="gate_warrior" if failures_found > 0 else "existing_gates",
            metrics={
                "new_failures_found": failures_found,
                "test_flakiness": self._compute_flakiness(new_tests),
            },
        )


class PromptWarrior(Warrior):
    """
    Prompt/toolchain configuration that competes on task success.
    """

    def __init__(self, genome: WarriorGenome, prompt_config: PromptConfig):
        self.genome = genome
        self.prompt_config = prompt_config

    def battle(self, task_suite: list[Bead], arena: Arena) -> BattleResult:
        """Run tasks with this prompt configuration."""
        successes = 0
        total_cost = 0
        total_time = 0

        for task in task_suite:
            result = arena.run_task(task, self.prompt_config)
            if result.passed_gates:
                successes += 1
            total_cost += result.token_cost
            total_time += result.duration_ms

        return BattleResult(
            winner="prompt" if successes / len(task_suite) > 0.8 else "tasks",
            metrics={
                "success_rate": successes / len(task_suite),
                "total_cost": total_cost,
                "total_time": total_time,
            },
        )

    def get_behavior_descriptor(self) -> np.ndarray:
        return np.array([
            len(self.prompt_config.system_prompt.split()),  # verbosity
            self.prompt_config.tool_call_frequency,
            self.prompt_config.context_window_usage,
        ])
```

#### MAP-Elites Archive

```python
# (proposed) kernel/src/cyntra/evolve/red_queen/map_elites.py

class MAPElitesArchive:
    """
    Quality-diversity archive for maintaining diverse warriors.

    Discretizes behavior space into cells.
    Each cell contains the highest-fitness warrior with that behavior.
    """

    def __init__(
        self,
        behavior_dims: int,
        cells_per_dim: int = 10,
    ):
        self.behavior_dims = behavior_dims
        self.cells_per_dim = cells_per_dim

        # Archive: mapping from cell index to (warrior, fitness)
        self.archive: dict[tuple, tuple[Warrior, float]] = {}

        # Behavior bounds (learned or specified)
        self.behavior_min = np.zeros(behavior_dims)
        self.behavior_max = np.ones(behavior_dims)

    def add(self, warrior: Warrior, fitness: float) -> bool:
        """
        Attempt to add warrior to archive.

        Returns True if warrior was added (new cell or better fitness).
        """
        behavior = warrior.get_behavior_descriptor()
        cell = self._behavior_to_cell(behavior)

        if cell not in self.archive:
            self.archive[cell] = (warrior, fitness)
            return True

        existing_warrior, existing_fitness = self.archive[cell]
        if fitness > existing_fitness:
            self.archive[cell] = (warrior, fitness)
            return True

        return False

    def sample_for_mutation(self, n: int = 1) -> list[Warrior]:
        """Sample warriors from archive for mutation."""
        if len(self.archive) == 0:
            return []

        cells = list(self.archive.keys())
        selected = np.random.choice(len(cells), size=min(n, len(cells)), replace=False)

        return [self.archive[cells[i]][0] for i in selected]

    def get_coverage(self) -> float:
        """Fraction of cells filled."""
        total_cells = self.cells_per_dim ** self.behavior_dims
        return len(self.archive) / total_cells

    def get_elites(self, top_n: int = 10) -> list[Warrior]:
        """Get top-N warriors by fitness."""
        sorted_entries = sorted(
            self.archive.values(),
            key=lambda x: x[1],
            reverse=True,
        )
        return [w for w, _ in sorted_entries[:top_n]]

    def _behavior_to_cell(self, behavior: np.ndarray) -> tuple:
        """Map continuous behavior to discrete cell index."""
        normalized = (behavior - self.behavior_min) / (self.behavior_max - self.behavior_min + 1e-8)
        normalized = np.clip(normalized, 0, 0.999)
        cell_indices = (normalized * self.cells_per_dim).astype(int)
        return tuple(cell_indices)
```

#### DRQ Evolution Loop

```python
# (proposed) kernel/src/cyntra/evolve/red_queen/evolution.py

class DigitalRedQueen:
    """
    Red Queen evolution: each round evolves warrior to beat all history.
    """

    def __init__(
        self,
        warrior_type: type[Warrior],
        arena: Arena,
        llm: BaseLLM,
        archive: MAPElitesArchive,
    ):
        self.warrior_type = warrior_type
        self.arena = arena
        self.llm = llm
        self.archive = archive

        self.champion_lineage: list[Warrior] = []
        self.held_out_suite: list[Any] = []  # For generality testing

    async def run_round(self, round_num: int, candidates_per_round: int = 50) -> Warrior:
        """
        Single DRQ round: evolve warrior to defeat all champions.

        Returns new champion.
        """
        # Generate candidates via mutation
        candidates = []

        # Sample parents from archive
        parents = self.archive.sample_for_mutation(n=candidates_per_round // 2)

        for parent in parents:
            # Generate mutations using LLM
            mutations = await self._generate_mutations(parent, round_num)

            for mutation in mutations:
                child = self._apply_mutation(parent, mutation)
                candidates.append(child)

        # Also generate some random candidates
        for _ in range(candidates_per_round // 4):
            candidates.append(self._generate_random_warrior())

        # Evaluate each candidate against all champions (history-based opponents)
        fitness_scores = []
        for candidate in candidates:
            fitness = self._evaluate_against_history(candidate)
            fitness_scores.append(fitness)

            # Add to archive if good
            self.archive.add(candidate, fitness)

        # Select best candidate as new champion
        best_idx = np.argmax(fitness_scores)
        new_champion = candidates[best_idx]

        self.champion_lineage.append(new_champion)

        # Test generality against held-out suite
        generality = self._test_generality(new_champion)

        logger.info(f"Round {round_num}: New champion fitness={fitness_scores[best_idx]:.3f}, generality={generality:.3f}")

        return new_champion

    def _evaluate_against_history(self, warrior: Warrior) -> float:
        """
        Fitness = win rate against all previous champions.

        Red Queen dynamics: must beat entire history, not just recent.
        """
        if len(self.champion_lineage) == 0:
            # First round: evaluate against baseline
            result = warrior.battle(self._get_baseline_opponent(), self.arena)
            return 1.0 if result.winner == "warrior" else 0.0

        wins = 0
        for champion in self.champion_lineage:
            result = warrior.battle(champion, self.arena)
            if result.winner == "warrior":
                wins += 1

        return wins / len(self.champion_lineage)

    def _test_generality(self, warrior: Warrior) -> float:
        """Test warrior against held-out suite (like human warriors in DRQ)."""
        wins = 0
        for opponent in self.held_out_suite:
            result = warrior.battle(opponent, self.arena)
            if result.winner == "warrior":
                wins += 1

        return wins / len(self.held_out_suite) if self.held_out_suite else 0.0

    async def _generate_mutations(self, parent: Warrior, round_num: int) -> list[str]:
        """Use LLM to generate mutation suggestions."""

        prompt = f"""You are evolving a {self.warrior_type.__name__} to beat increasingly strong opponents.

Current warrior (generation {parent.genome.generation}):
{parent.genome.to_string()}

Previous mutations that worked:
{self._format_successful_mutations()}

Round {round_num} objective: Beat all {len(self.champion_lineage)} previous champions.

Suggest 3 mutations to improve this warrior. Be creative but focused on the objective.

Mutations:
1."""

        response = await self.llm.complete(prompt)
        mutations = self._parse_mutations(response)

        return mutations
```

### 6.3 Integration with Cyntra Gates

```python
# (proposed) kernel/src/cyntra/evolve/red_queen/integration.py

class DRQGateIntegration:
    """
    Uses DRQ to evolve stronger quality gates.

    Process:
    1. Current gates define the "existing champions"
    2. GateWarriors evolve to find cases they miss
    3. Successful exploits become new test cases
    4. Gates are updated to catch new cases
    """

    def __init__(self, drq: DigitalRedQueen, gate_runner: GateRunner):
        self.drq = drq
        self.gate_runner = gate_runner

    async def evolve_gates(
        self,
        current_gates: list[Gate],
        rounds: int = 10,
    ) -> list[Gate]:
        """
        Evolve gates through adversarial discovery.

        Returns updated gates that catch new failure modes.
        """
        new_test_cases = []

        for round_num in range(rounds):
            # Run DRQ round with GateWarriors
            champion = await self.drq.run_round(round_num)

            # Extract successful exploits as new test cases
            for test in champion.generated_tests:
                if test.found_new_failure:
                    new_test_cases.append(test)

        # Create updated gate configuration
        updated_gates = []
        for gate in current_gates:
            new_gate = gate.copy()

            # Add new test cases to gate
            for test_case in new_test_cases:
                if test_case.applies_to_gate(gate):
                    new_gate.add_test_case(test_case)

            updated_gates.append(new_gate)

        return updated_gates


class DRQPlaytestIntegration:
    """
    Uses DRQ to evolve stronger playtest opponents.

    Process:
    1. Current GameVLA agents are "existing capability"
    2. PlaytestOpponentWarriors evolve to exploit/break them
    3. Successful exploits inform agent training
    4. Cycle continues for continuous hardening
    """

    async def evolve_opponents(
        self,
        player_agent: GameVLA,
        rounds: int = 10,
    ) -> list[PlaytestOpponentWarrior]:
        """Evolve challenging opponents for player agent."""

        # Set player as the thing to beat
        self.drq.held_out_suite = [player_agent]

        champions = []
        for round_num in range(rounds):
            champion = await self.drq.run_round(round_num)
            champions.append(champion)

        return champions
```

### 6.4 DRQ Bead Type

```yaml
# Example bead issue template (location TBD; Cyntra stores issues in .beads/issues.jsonl)

bead_type: drq_evolution
title: "[DRQ] Evolve {warrior_type} - Round {round_num}"
description: |
  Digital Red Queen evolution round.
  Objective: Evolve {warrior_type} to beat all {num_champions} previous champions.

tags:
  - evolution
  - drq
  - automated

dk_priority: P2
dk_risk: medium
dk_size: L
dk_tool_hint: codex  # DRQ runs in isolated environment

dk_quality_gates:
  - drq_fitness_min: 0.5
  - drq_generality_min: 0.3
  - drq_diversity: true

dk_artifacts:
  - type: champion
    path: ".cyntra/drq/{warrior_type}/champions/{round_num}.json"
  - type: archive
    path: ".cyntra/drq/{warrior_type}/archive.json"
  - type: lineage
    path: ".cyntra/drq/{warrior_type}/lineage.json"
```

---

## 7. Unified Cyntra Loop

### 7.1 Combined Data Flow

```
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                              CYNTRA UNIFIED LOOP                                    │
├─────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                     │
│  ┌─────────────┐                                                                   │
│  │    BEADS    │ ──────────────────────────────────────────────────────────────┐  │
│  │ (Work Graph)│                                                                │  │
│  └──────┬──────┘                                                                │  │
│         │                                                                        │  │
│         ▼                                                                        │  │
│  ┌─────────────┐     ┌─────────────┐     ┌─────────────┐     ┌─────────────┐   │  │
│  │  SCHEDULER  │ ──▶ │  DISPATCHER │ ──▶ │  WORKCELL   │ ──▶ │  VERIFIER   │   │  │
│  │ + DRQ prio  │     │ + VLA tests │     │ + Membox    │     │ + WM critic │   │  │
│  └─────────────┘     └─────────────┘     └─────────────┘     └──────┬──────┘   │  │
│                                                                      │          │  │
│         ┌────────────────────────────────────────────────────────────┘          │  │
│         ▼                                                                        │  │
│  ┌─────────────┐                                                                │  │
│  │   ARCHIVE   │ ──────────────────────────────────────────────────────────────┘  │
│  │ (Proofs +   │                                                                   │
│  │  Episodes)  │                                                                   │
│  └──────┬──────┘                                                                   │
│         │                                                                           │
│         ▼                                                                           │
│  ┌─────────────────────────────────────────────────────────────────────────────┐  │
│  │                         PLAYTEST SUBSYSTEM                                   │  │
│  │                                                                              │  │
│  │  ┌───────────────┐    ┌───────────────┐    ┌───────────────┐               │  │
│  │  │   GAMEVLA     │ ◀─ │  EPISODE      │ ─▶ │   MEMBOX      │               │  │
│  │  │  (VLM4VLA)    │    │  TRACE        │    │  (Topic Loom  │               │  │
│  │  │               │    │               │    │   + Weaver)   │               │  │
│  │  │ Train on      │    │ Shared        │    │               │               │  │
│  │  │ episodes      │    │ artifact      │    │ Long-term     │               │  │
│  │  │               │    │               │    │ memory        │               │  │
│  │  └───────┬───────┘    └───────┬───────┘    └───────┬───────┘               │  │
│  │          │                    │                    │                        │  │
│  │          │                    ▼                    │                        │  │
│  │          │             ┌───────────────┐           │                        │  │
│  │          │             │   GAMEWORLD   │           │                        │  │
│  │          └────────────▶│  (PointWorld) │◀──────────┘                        │  │
│  │                        │               │                                    │  │
│  │                        │ MPC planning  │                                    │  │
│  │                        │ Physics critic│                                    │  │
│  │                        └───────┬───────┘                                    │  │
│  │                                │                                            │  │
│  └────────────────────────────────┼────────────────────────────────────────────┘  │
│                                   │                                                │
│         ┌─────────────────────────┘                                                │
│         ▼                                                                           │
│  ┌─────────────────────────────────────────────────────────────────────────────┐  │
│  │                         DRQ EVOLUTION SUBSYSTEM                              │  │
│  │                                                                              │  │
│  │  ┌───────────────┐    ┌───────────────┐    ┌───────────────┐               │  │
│  │  │   OPPONENT    │    │    GATE       │    │   PROMPT      │               │  │
│  │  │   WARRIORS    │    │   WARRIORS    │    │   WARRIORS    │               │  │
│  │  │               │    │               │    │               │               │  │
│  │  │ Harder NPCs   │    │ New test      │    │ Better        │               │  │
│  │  │               │    │ cases         │    │ toolchains    │               │  │
│  │  └───────┬───────┘    └───────┬───────┘    └───────┬───────┘               │  │
│  │          │                    │                    │                        │  │
│  │          └────────────────────┼────────────────────┘                        │  │
│  │                               ▼                                             │  │
│  │                        ┌───────────────┐                                    │  │
│  │                        │  MAP-ELITES   │                                    │  │
│  │                        │   ARCHIVE     │                                    │  │
│  │                        │               │                                    │  │
│  │                        │ Diverse       │                                    │  │
│  │                        │ champions     │                                    │  │
│  │                        └───────────────┘                                    │  │
│  │                                                                              │  │
│  └──────────────────────────────────────────────────────────────────────────────┘  │
│                                                                                     │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

### 7.2 Integration Points

| Component | Consumes | Produces | Integration Point |
|-----------|----------|----------|-------------------|
| NitroGen (baseline) | Frames (streaming) | Actions, playability metrics | Playability gate, EpisodeTrace v0 |
| GameVLA | EpisodeTrace (training) | Actions, Episode outcomes | Playtest gates |
| GameWorld | EpisodeTrace, Actions | Predicted flows, Physics verdicts | Planner, Physics critic |
| Membox | Transcripts, Events | Topic-aware context | Manifest injection |
| DRQ | Gate results, Episodes | New warriors, Updated gates | Gate evolution bead |

### 7.3 Configuration Integration

```yaml
# (proposed) .cyntra/config.yaml additions
#
# Implementation note:
# - The current KernelConfig loader is strict and ignores unknown top-level keys.
# - Adding playtest/memory/evolution configs requires extending `kernel/src/cyntra/kernel/config.py`
#   (or loading a separate subsystem config file explicitly).

playtest:
  enabled: true

  gamevla:
    model_path: ".cyntra/models/gamevla_latest.pt"
    inference_url: "http://localhost:8765"
    training:
      enabled: true
      schedule: "0 2 * * *"  # Nightly training
      min_episodes: 1000

  world_model:
    model_path: ".cyntra/models/gameworld_latest.pt"
    use_for_planning: true
    use_for_physics_critic: true
    mpc:
      candidates: 1024
      horizon: 16
      top_k_verify: 8

memory:
  membox:
    enabled: true
    process_workcells: true
    process_episodes: true
    max_context_tokens: 2000

evolution:
  drq:
    enabled: true
    warrior_types:
      - playtest_opponent
      - gate
      - prompt
    rounds_per_cycle: 10
    schedule: "0 4 * * 0"  # Weekly evolution

gates:
  playtest:
    - name: gamevla-quality
      config: fab/gates/gamevla_quality_v001.yaml
      required: true
    - name: world-model-accuracy
      config: fab/gates/world_model_quality_v001.yaml
      required: false
```

---

## 8. New Bead Types & Gates

### 8.1 New Bead Types

```yaml
# Playtest Infrastructure
bead:build_game_headless:
  description: "Build Godot game in headless mode for testing"
  tags: [playtest, build]
  dk_tool_hint: codex

bead:record_episode_traces:
  description: "Run GameVLA to generate EpisodeTrace data"
  tags: [playtest, data]
  dk_tool_hint: codex
  depends_on: [bead:build_game_headless]

bead:train_gamevla:
  description: "Train GameVLA model on collected episodes"
  tags: [playtest, training, ml]
  dk_tool_hint: codex
  dk_size: XL
  depends_on: [bead:record_episode_traces]

bead:train_world_model:
  description: "Train GameWorld model on collected episodes"
  tags: [playtest, training, ml]
  dk_tool_hint: codex
  dk_size: XL
  depends_on: [bead:record_episode_traces]

# Memory Operations
bead:memory_weave_membox:
  description: "Process recent transcripts into memboxes"
  tags: [memory, sleeptime]
  dk_tool_hint: claude
  dk_size: S

# Evolution
bead:evolve_drq_opponents:
  description: "Run DRQ to evolve stronger playtest opponents"
  tags: [evolution, drq]
  dk_tool_hint: codex
  dk_size: L

bead:evolve_drq_gates:
  description: "Run DRQ to evolve stronger quality gates"
  tags: [evolution, drq]
  dk_tool_hint: codex
  dk_size: L

bead:playtest_regression_suite:
  description: "Run full playtest regression with current models"
  tags: [playtest, regression]
  dk_tool_hint: codex
  depends_on: [bead:train_gamevla, bead:train_world_model]
```

### 8.2 New Gate Groups

```yaml
# (proposed) fab/gates/playtest/

# Gameplay quality
gameplay_playability_v002.yaml:
  critics:
    - gamevla_success_rate
    - stuck_detection
    - coverage_analysis
    - physics_validation
  thresholds:
    success_rate_min: 0.70
    stuck_ratio_max: 0.10
    coverage_min: 0.40

# Agent quality
agent_quality_v001.yaml:
  critics:
    - determinism
    - inference_latency
    - regression_vs_baseline
  thresholds:
    determinism_min: 0.95
    inference_time_max_ms: 100
    regression_max: 0.05

# World model quality
world_model_v001.yaml:
  critics:
    - rollout_accuracy
    - temporal_consistency
    - inference_latency
  thresholds:
    flow_error_max: 0.10
    consistency_min: 0.90
    inference_time_max_ms: 100

# Memory quality
memory_coherence_v001.yaml:
  # NOTE: Phase 1 can start with a lightweight fail-code gate:
  # - MEMBOX_NO_ENTRIES (workcell produced nothing)
  # - MEMBOX_RETRIEVAL_EMPTY (nontrivial run + prior memory + empty retrieval)
  # Later phases can promote this into critic+threshold scoring as below.
  critics:
    - topic_continuity
    - trace_completeness
    - retrieval_relevance
  thresholds:
    topic_f1_min: 0.70
    trace_coverage_min: 0.80
    retrieval_precision_min: 0.75

# Evolution quality
drq_fitness_v001.yaml:
  critics:
    - fitness_improvement
    - generality_score
    - archive_diversity
  thresholds:
    fitness_improvement_min: 0.10
    generality_min: 0.30
    diversity_min: 0.20
```

---

## 9. Implementation Roadmap

### Phase 0: Make Playability Gate Real + Emit EpisodeTrace v0 (Unblocks Everything)

**Why First**: The repo already has a playability gate scaffold, but the Godot harness still simulates actions and there is no standardized EpisodeTrace artifact. Without real closed-loop actions + traces, GameVLA/GameWorld training and DRQ-style adversarial hardening are blocked.

**Tasks**:
1. Define EpisodeTrace v0 JSON Schema (Appendix A.1) and storage layout under `.cyntra/playtest/episodes/`
2. Update `FabPlaytest.gd` to request actions from a local bridge and apply them deterministically
3. Implement a local “policy bridge” inside the playability gate (NitroGen first; GameVLA later) and log actions + key metrics
4. Persist EpisodeTrace v0 (episode.json + playtest_results.json + optional actions.jsonl) and index it
5. Harden the gate: explicitly fail with `PLAY_EPISODE_TRACE_MISSING` / `PLAY_EPISODE_TRACE_INVALID` if EpisodeTrace v0 is missing or schema-invalid (so the gate cannot “pass” without `episode.json` + `playtest_results.json`)

**Duration**: 3-7 days
**Dependencies**: None (uses existing gate + harness)
**Deliverables**:
- Updated: `fab/vault/godot/templates/fab_game_template/project/scripts/FabPlaytest.gd`
- Updated: `kernel/src/cyntra/fab/playability_gate.py` (bridge + trace emission)
- New: `.cyntra/playtest/episodes/<episode_id>/...` (artifact layout)

### Phase 1: Membox (Highest Leverage, Lowest Dependency)

**Why Phase 1**: Stops swarm amnesia, makes every future loop cheaper/more coherent.

**Tasks**:
1. Implement TopicLoom with LLM-based classification
2. Implement TraceWeaver with embedding + LLM verification
3. Auto-ingest EpisodeTrace episodes immediately after each playability-gate run
4. Ingest coding workcell telemetry + summaries into Membox on workcell end (reduce swarm amnesia for dev runs)
5. Integrate with existing memory infrastructure
6. Add context injection to manifest builder
7. Add inspection CLI (`cyntra memory membox ls` / `cyntra memory membox traces` / `cyntra memory membox preview-context`)
8. Add relevance-based retrieval + token-budget injection (lexical first; embeddings later)
9. Create memory quality gates (start with `memory_coherence_v001`)

**Duration**: 2-3 weeks
**Dependencies**: Phase 0 (so playtest/gate outputs can also become memory inputs)
**Deliverables**:
- `kernel/src/cyntra/memory/membox/`
- Membox quality gate
- Context injection in manifests

### Phase 2: GameVLA (Deterministic Playtester, Optional Replacement for NitroGen)

**Why Phase 2**: Enables automated playtest gate, generates EpisodeTrace at scale.

**Tasks**:
1. Port VLM4VLA architecture to GameVLA
2. Implement action schema for Godot
3. Create Godot integration (GDScript controller)
4. Set up training pipeline
5. Create playtest quality gates

**Duration**: 3-4 weeks
**Dependencies**: Phase 0 + Godot headless playtest harness infrastructure
**Deliverables**:
- `kernel/src/cyntra/playtest/vla/`
- GameVLA inference server
- Godot controller script
- Playtest gates

### Phase 3: DRQ Evolution (Adversarial Hardening)

**Why Phase 3**: Once we have traces + playtesters, we can start evolving stronger tests.

**Tasks**:
1. Implement warrior type hierarchy
2. Implement MAP-Elites archive
3. Implement DRQ evolution loop
4. Create integration with gates and playtest
5. Add evolution beads to scheduler

**Duration**: 2-3 weeks
**Dependencies**: Phase 0 (EpisodeTrace) + at least one working policy loop (NitroGen baseline or Phase 2)
**Deliverables**:
- `kernel/src/cyntra/evolve/red_queen/`
- DRQ bead types
- Updated gate configurations

### Phase 4: GameWorld (Performance Multiplier)

**Why Phase 4**: Once we have traces, this becomes a performance multiplier for planning.

**Tasks**:
1. Port PointWorld architecture to GameWorld
2. Implement point flow representations
3. Create MPC planner
4. Implement physics critic
5. Integrate with playtest loop

**Duration**: 3-4 weeks
**Dependencies**: Phase 0 (EpisodeTrace) + extended capture (RGB-D/state) once v1 data is available
**Deliverables**:
- `kernel/src/cyntra/playtest/world_model/`
- MPC integration
- Physics critic gate

---

## Appendix: Schemas

### A.1 EpisodeTrace v0 JSON Schema (MVP, Normative)

This schema is intentionally minimal to unblock Phase 0. EpisodeTrace v1 extends this with frames/depth/state/action/event timelines (see Section 2.2 field listing).

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "EpisodeTrace (v0)",
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "schema_version": { "type": "string" },
    "episode_id": { "type": "string", "format": "uuid" },
    "created_at": { "type": "string", "format": "date-time" },
    "seed": { "type": "integer" },
    "reproducibility": {
      "type": "object",
      "additionalProperties": true,
      "properties": {
        "world_hash": { "type": "string" },
        "build_hash": { "type": "string" },
        "godot_version": { "type": "string" },
        "policy": {
          "type": "object",
          "additionalProperties": true,
          "properties": {
            "kind": { "type": "string", "enum": ["nitrogen", "gamevla", "human", "unknown"] },
            "model_id": { "type": "string" },
            "endpoint": { "type": "string" },
            "weights_hash": { "type": "string" }
          }
        }
      }
    },
    "goal": {
      "type": "object",
      "additionalProperties": true,
      "properties": {
        "type": { "type": "string" },
        "description": { "type": "string" },
        "timeout_seconds": { "type": "number" }
      },
      "required": ["type", "description", "timeout_seconds"]
    },
    "outcome": {
      "type": "object",
      "additionalProperties": true,
      "properties": {
        "status": { "type": "string", "enum": ["success", "failure", "timeout", "crash"] },
        "failure_reason": { "type": "string" }
      },
      "required": ["status"]
    },
    "artifacts": {
      "type": "object",
      "additionalProperties": true,
      "properties": {
        "playtest_results_path": { "type": "string" },
        "actions_path": { "type": "string" },
        "poses_path": { "type": "string" },
        "events_path": { "type": "string" },
        "frames_dir": { "type": "string" }
      }
    },
    "metrics": {
      "type": "object",
      "additionalProperties": true,
      "properties": {
        "frames_processed": { "type": "integer", "minimum": 0 },
        "total_playtime_seconds": { "type": "number", "minimum": 0 },
        "stuck_frames": { "type": "integer", "minimum": 0 },
        "stuck_ratio": { "type": "number", "minimum": 0, "maximum": 1 },
        "interaction_attempts": { "type": "integer", "minimum": 0 },
        "jump_attempts": { "type": "integer", "minimum": 0 },
        "movement_distance": { "type": "number", "minimum": 0 },
        "positions_visited": { "type": "integer", "minimum": 0 },
        "coverage_estimate": { "type": "number", "minimum": 0, "maximum": 1 },
        "nitrogen_timeouts": { "type": "integer", "minimum": 0 }
      },
      "required": ["frames_processed", "total_playtime_seconds", "stuck_ratio", "coverage_estimate"]
    }
  },
  "required": ["schema_version", "episode_id", "created_at", "seed", "goal", "outcome", "metrics"]
}
```

### A.2 Membox Schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "id": {"type": "string", "format": "uuid"},
    "topic": {"type": "string"},
    "keywords": {"type": "array", "items": {"type": "string"}},
    "events": {"type": "array", "items": {"type": "string"}},
    "messages": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "role": {"type": "string"},
          "content": {"type": "string"},
          "timestamp": {"type": "string", "format": "date-time"}
        }
      }
    },
    "created_at": {"type": "string", "format": "date-time"}
  },
  "required": ["id", "topic", "messages", "created_at"]
}
```

### A.3 Warrior Genome Schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "id": {"type": "string", "format": "uuid"},
    "type": {"type": "string", "enum": ["playtest_opponent", "exploit", "gate", "prompt"]},
    "generation": {"type": "integer", "minimum": 0},
    "parent_id": {"type": ["string", "null"]},
    "mutations": {"type": "array", "items": {"type": "string"}},
    "fitness": {"type": "number"},
    "behavior_descriptor": {"type": "array", "items": {"type": "number"}},
    "created_at": {"type": "string", "format": "date-time"}
  },
  "required": ["id", "type", "generation", "created_at"]
}
```

### A.4 DRQ Archive Schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "warrior_type": {"type": "string"},
    "behavior_dims": {"type": "integer"},
    "cells_per_dim": {"type": "integer"},
    "coverage": {"type": "number"},
    "cells": {
      "type": "object",
      "additionalProperties": {
        "type": "object",
        "properties": {
          "warrior_id": {"type": "string"},
          "fitness": {"type": "number"}
        }
      }
    },
    "updated_at": {"type": "string", "format": "date-time"}
  }
}
```

---

## References

1. Zhang et al. (2026). "VLM4VLA: Revisiting Vision-Language-Models in Vision-Language-Action Models." arXiv:2601.03309
2. Huang et al. (2026). "PointWorld: Scaling 3D World Models for In-The-Wild Robotic Manipulation." arXiv:2601.03782
3. Tao et al. (2026). "Membox: Weaving Topic Continuity into Long-Range Memory for LLM Agents." arXiv:2601.03785
4. Kumar et al. (2026). "Digital Red Queen: Adversarial Program Evolution in Core War with LLMs." arXiv:2601.03335

---

*Document generated by Cyntra AI*
