Nice, this is a great point in the stack to get crisp.

Below is a **package-level spec** you can basically drop into `packages/agents/docs/AGENTS_SPEC.md` (or extend your existing `MANIFEST.md`). It defines:

- What the `agents` package is responsible for
- The **public API** that `apps/backend` will consume
- Internal module layout (persona, graphs, tools, memory, adapters)
- How LangGraph + OpenAI Agents SDK fit together

---

# `packages/agents` – Package Spec

## 1. Purpose

The `agents` package contains **all pure agent/LLM logic** for Out-of-Scope:

- Persona + prompts for **Glyph**
- LangGraph-based **workflows** (Planner / Coach / Archivist)
- Tool definitions and bindings to backend services
- Memory abstractions (Postgres, Cognee, caches)

It is **framework-agnostic**: no FastAPI, no HTTP wiring, no request/response models.
`apps/backend` is responsible for exposing these agents over HTTP/WebSocket.

---

## 2. High-level architecture

### 2.1. Conceptual layers

```text
+-----------------------------+
| apps/backend (FastAPI)      |
| - /glyph endpoints          |
+--------------+--------------+
               |
               v
+-----------------------------+
| packages/agents             |
| - GlyphAgentService (public)|
+--------------+--------------+
               |
               v
+-----------------------------+
| Persona (OpenAI Agents SDK) |
+--------------+--------------+
               |
               v
+-----------------------------+
| Orchestration (LangGraph)   |
| - PlannerGraph              |
| - CoachGraph                |
| - ArchivistGraph            |
+--------------+--------------+
               |
               v
+-----------------------------+
| Tools + Memory Adapters     |
| - missions, timeline, ...   |
+-----------------------------+
```

---

## 3. Public API of the package

This is what `apps/backend` is allowed to import/use.

### 3.1. Main service class

```python
from segrada_agents import GlyphAgentService
```

**`GlyphAgentService` responsibilities:**

- Owns a configured **persona agent** + LangGraph runtime.
- Exposes high-level methods:

```python
class GlyphAgentService:
    async def chat(
        self,
        user_id: str,
        message: str,
        surface: SurfaceType,
        session_id: str | None = None,
    ) -> AgentResponse: ...

    async def plan_mission(
        self,
        user_id: str,
        request: PlanMissionRequest,
    ) -> PlanMissionResponse: ...

    async def run_session(
        self,
        user_id: str,
        request: RunSessionRequest,
    ) -> RunSessionResponse: ...

    async def reflect_period(
        self,
        user_id: str,
        request: ReflectPeriodRequest,
    ) -> ReflectPeriodResponse: ...
```

Where `SurfaceType` is an enum like `FOCUS_DOCK | OUTORA_LIBRARY | SIDEGLYPH`.

Backend endpoints are basically thin wrappers:

```python
# apps/backend/src/backend/endpoints/glyph.py
@glyph_router.post("/plan")
async def plan_mission(req: PlanMissionRequest, svc: GlyphAgentService = Depends(...)):
    return await svc.plan_mission(user_id=current_user.id, request=req)
```

### 3.2. Shared schemas

The package exports Pydantic models used in both backend and frontend contracts:

- `Mission`, `Block`, `Episode`, `UserProfile`
- `PlanMissionRequest/Response`
- `RunSessionRequest/Response`
- `ReflectPeriodRequest/Response`
- `AgentMessage`, `AgentResponse`, etc.

```python
from segrada_agents.schemas import (
    Mission,
    Block,
    Episode,
    PlanMissionRequest,
    PlanMissionResponse,
    ...
)
```

The backend can re-use these for request/response bodies, or wrap them in API-specific DTOs.

---

## 4. Package layout

Suggested tree under `packages/agents/src`:

```text
packages/agents/
  pyproject.toml
  src/
    segrada_agents/
      __init__.py          # exports GlyphAgentService, schemas, version
      config.py            # settings (model names, tool flags, etc.)

      schemas/             # pure Pydantic models
        __init__.py
        core.py            # Mission, Block, Episode, UserProfile
        api.py             # PlanMission*, RunSession*, ReflectPeriod*
        graph.py           # GraphNode, GraphEdge, etc.

      persona/             # Glyph persona + OpenAI Agents integration
        __init__.py
        prompts.py         # system prompt, style rules
        agent_factory.py   # builds OpenAI/Claude agent w/ tools
        message_types.py   # internal agent message abstraction

      graphs/              # LangGraph workflows
        __init__.py
        base.py            # shared state type, common utilities
        planner_graph.py   # plan_mission graph
        coach_graph.py     # run_session graph
        archivist_graph.py # reflect_period graph
        router.py          # call_graph(entrypoint, state)

      tools/               # logical tool groups (agent-facing)
        __init__.py
        missions.py
        timeline.py
        memory.py
        graph_tools.py
        external_signals.py
        ui_tools.py        # notifications, focus_mode_on/off, etc.

      memory/              # storage abstractions
        __init__.py
        interfaces.py      # abstract repo interfaces
        postgres_repo.py   # MissionsRepo, EpisodesRepo, ProfilesRepo
        cognee_store.py    # semantic/graph memory adapter
        cache.py           # in-memory / redis-friendly layer

      adapters/            # hooks into external systems (pure Python)
        __init__.py
        browser.py         # interface for browser/Sideglyph data
        ide.py             # coding activity
        calendar.py        # calendar availability, etc.
        telemetry.py       # logging hooks

      service/             # high-level orchestration facade
        __init__.py
        glyph_service.py   # GlyphAgentService implementation
```

**Constraints:**

- Everything in `segrada_agents/` must be **HTTP-framework free**.
- Side effects (DB sessions, Redis, etc.) are injected via constructor/config objects from `apps/backend`.

---

## 5. Responsibilities of each module

### 5.1. `schemas/`

- **Goal:** Single source of truth for the agent’s internal data contracts.
- Files:
  - `core.py`:
    - `Mission`, `Block`, `Episode`, `UserProfile`, `LeakEvent`, etc.

  - `api.py`:
    - `PlanMissionRequest`, `RunSessionRequest`, `ReflectPeriodRequest`, their responses.

  - `graph.py`:
    - `GraphNode`, `GraphEdge`, `ConceptLink`, etc.

These models are intentionally UI-agnostic but stable enough for backend<->frontend contracts.

---

### 5.2. `persona/`

- **Goal:** Define **who Glyph is** and how it talks to tools.

Pieces:

- `prompts.py`:
  - System prompt / style guide derived from the Manifest (tone, boundaries, goals).
  - Few-shot examples for:
    - planning,
    - coaching,
    - reflections.

- `agent_factory.py`:
  - Builds & configures an OpenAI / Claude **Agent** with:
    - The system prompt.
    - A tool spec that includes `call_graph(entrypoint, state)` + some read-only tools (`get_next_block`, `get_mission_overview`, etc.).

  - Provides a single function:

    ```python
    def create_glyph_persona(config: Settings, toolset: ToolRegistry) -> PersonaAgent: ...
    ```

- `message_types.py`:
  - Small helper types to normalize messages between:
    - Raw SDK messages
    - `AgentMessage` / `AgentResponse` Pydantic models.

Persona layer **never** touches DB; it only calls tools.

---

### 5.3. `graphs/`

- **Goal:** Implement the **Planner / Coach / Archivist** workflows as LangGraph graphs.

Core pieces:

- `base.py`:
  - Defines:
    - `GlyphState` (shared graph state: user_id, mission_id, context, scratchpad, etc.).
    - Shared utility nodes (e.g., load mission + profile, write episode).

  - Helper to build a LangGraph `StateGraph[GlyphState]`.

- `planner_graph.py`:
  - Graph nodes for:
    - `parse_mission_input`
    - `build_mission_object`
    - `query_graph_and_history`
    - `propose_plan`
    - `persist_and_summarize`

  - Export:

    ```python
    def build_planner_graph(toolset: ToolRegistry) -> CompiledGraph: ...
    ```

- `coach_graph.py`:
  - Graph nodes for:
    - `load_active_block`
    - `generate_session_brief`
    - `loop_on_signals` (loop node for session ticks)
    - `collect_reflection`
    - `write_session_episode`

  - Exports `build_coach_graph(...)`.

- `archivist_graph.py`:
  - Nodes for:
    - `load_period_data`
    - `summarize_period`
    - `update_profile_stats`
    - `write_period_episode`

- `router.py`:
  - `call_graph(entrypoint: GlyphEntrypoint, state: GlyphState) -> GlyphState`:
    - Dispatches to the appropriate compiled graph.

The graphs themselves rely on **tools** for everything side-effectful; they stay fairly pure.

---

### 5.4. `tools/`

- **Goal:** Agent-facing operations with clear contracts.

Each module defines a set of **callable tools** (either LangGraph tools or Agents SDK tools):

- `missions.py`
  - `create_mission`
  - `update_mission`
  - `get_mission`
  - `list_missions_for_user`

- `timeline.py`
  - `propose_blocks_for_mission`
  - `commit_blocks`
  - `get_today_blocks`

- `memory.py`
  - `save_episode`
  - `search_episodes`
  - `get_user_insights` (ex. pattern summaries)

- `graph_tools.py`
  - `get_node`
  - `get_neighbors`
  - `rank_next_nodes`

- `external_signals.py` (initially stubbed)
  - `get_browser_activity(window)`
  - `get_ide_activity(window)`
  - `get_calendar_slots(range)`

- `ui_tools.py`
  - `show_notification`
  - `focus_mode_on`
  - `focus_mode_off`

Each tool wraps one or more **repositories/adapters** and has clean IO types defined in `schemas`.

---

### 5.5. `memory/`

- **Goal:** Provide a testable abstraction over storage + semantic memory.

- `interfaces.py`
  - `MissionsRepository`
  - `BlocksRepository`
  - `EpisodesRepository`
  - `UserProfileRepository`
  - `SemanticMemory` (Cognee-ish interface)

- `postgres_repo.py`
  - SQLAlchemy/orm or raw DB implementations of the repos.

- `cognee_store.py`
  - Adapters implementing `SemanticMemory` with Cognee:
    - `add_episode_to_memory`
    - `search_similar_missions`
    - `search_pattern(query, filters=...)`

- `cache.py`
  - Optional: simple in-memory or Redis-aware cache helpers for hot paths.

All of this is wired through dependency injection into the tools and then into the service.

---

### 5.6. `adapters/`

- **Goal:** Abstract external systems so the tools don’t depend on specific implementations.

- `browser.py`
  - Interface to Sideglyph backend or event stream.

- `ide.py`
  - Interface to VS Code/WakaTime/other coding activity.

- `calendar.py`
  - Interface to Google/Microsoft calendar connectors.

- `telemetry.py`
  - Logging & tracing hooks.

These start as stubs, but the interfaces are important for future integration.

---

### 5.7. `service/glyph_service.py`

- **Goal:** One cohesive façade for `apps/backend`.

- Combines:
  - Persona agent (OpenAI/Claude agent from `persona/`).
  - Graph router (`graphs/router.py`).
  - Tools + memory implementations.

- Example constructor:

```python
class GlyphAgentService:
    def __init__(
        self,
        config: Settings,
        repos: RepositoryBundle,
        semantic_memory: SemanticMemory | None = None,
        telemetry: Telemetry | None = None,
    ): ...
```

- Responsible for:
  - Mapping **API request models** → initial `GlyphState`.
  - Calling the correct graph entrypoint or direct persona chat.
  - Returning **API response models**.

No FastAPI, no request objects—just pure Python.

---

## 6. Config & environments

The package should read minimal configuration via a `Settings` object passed in from `apps/backend`, so it doesn’t depend on envvar loading itself:

```python
@dataclass
class Settings:
    openai_model: str
    openai_base_url: str | None
    langgraph_checkpoint_store: CheckpointStoreConfig
    enable_cognee: bool
    # knobs for temperature, max tokens, etc.
```

`apps/backend` can construct this from environment, `pydantic-settings`, or whatever you prefer.

---

## 7. Testing strategy (high level)

- Unit tests **inside `packages/agents/tests`**:
  - Graph nodes as pure functions where possible.
  - Tools with mocked repositories.
  - Service methods with in-memory repos.

- Integration tests in `apps/backend`:
  - FastAPI endpoints calling `GlyphAgentService` against a test DB.
