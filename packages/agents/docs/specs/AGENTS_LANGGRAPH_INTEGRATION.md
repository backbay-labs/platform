# Glyph ↔ LangGraph Integration Spec (MVP-consistent)

## 1. Goal

Wire the **Glyph persona (OpenAI Agents SDK)** to the existing **LangGraph workflows** so that:

- Free-form `chat()` can trigger:
  - mission planning (`PlannerGraph`),
  - session coaching (`CoachGraph`),
  - period reflection (`ArchivistGraph`)
    **via tools**.

- Existing structured APIs (`plan_mission`, `run_session`, `reflect_period`) in `GlyphAgentService` keep using `GraphRouter` directly.

Conceptually:

```text
UI → GlyphAgentService.chat()
    → Glyph persona (Agents SDK)
        → tools:
            - plan_mission_via_graph
            - run_session_via_graph
            - reflect_period_via_graph
                ↳ GraphRouter.{plan_mission, run_session, reflect_period}
                    ↳ PlannerGraph / CoachGraph / ArchivistGraph
```

---

## 2. Workflow tools module

### 2.1 Location

Add a new module:

```text
packages/agents/src/segrada_agents/tools/workflow.py
```

### 2.2 Class API

```python
from segrada_agents.graphs import GraphRouter, GlyphEntrypoint
from segrada_agents.schemas import (
    PlanMissionRequest,
    PlanMissionResponse,
    RunSessionRequest,
    RunSessionResponse,
    ReflectPeriodRequest,
    ReflectPeriodResponse,
)
from segrada_commons import SurfaceType


class WorkflowTools:
    """Tools that invoke LangGraph workflows on behalf of Glyph.

    These are thin wrappers around GraphRouter so the Agents SDK
    can trigger the MVP graphs via function tools.
    """

    def __init__(self, router: GraphRouter, user_id: str):
        self._router = router
        self._user_id = user_id

    async def plan_mission_via_graph(
        self,
        raw_input: str,
        kind: str | None = None,
        deadline: str | None = None,
        estimated_hours: float | None = None,
        surface: str | None = None,
    ) -> PlanMissionResponse: ...

    async def run_session_via_graph(
        self,
        mission_id: str | None = None,
        block_id: str | None = None,
        available_minutes: int | None = None,
        energy_level: str | None = None,
        mood_note: str | None = None,
        is_continuation: bool | None = None,
        surface: str | None = None,
    ) -> RunSessionResponse: ...

    async def reflect_period_via_graph(
        self,
        kind: str,
        mission_id: str | None = None,
        block_id: str | None = None,
        start_date: str | None = None,
        end_date: str | None = None,
        user_reflection: str | None = None,
        focus_score: int | None = None,
        energy_score: int | None = None,
        surface: str | None = None,
    ) -> ReflectPeriodResponse: ...
```

### 2.3 Implementation details

Each method:

1. Converts simple JSON params into the **MVP request models** that the graphs already use.
2. Calls the appropriate `GraphRouter` method.
3. Returns the typed response; the `ToolDefinition` wrapper will serialize it.

**Example: `plan_mission_via_graph`**

```python
from datetime import date
from segrada_agents.schemas import MissionKind

async def plan_mission_via_graph(
    self,
    raw_input: str,
    kind: str | None = None,
    deadline: str | None = None,
    estimated_hours: float | None = None,
    surface: str | None = None,
) -> PlanMissionResponse:
    mission_kind = MissionKind(kind) if kind is not None else None

    deadline_date: date | None = None
    if deadline:
        # Expect ISO date (YYYY-MM-DD) or full ISO; graphs already handle isoformat strings
        deadline_date = date.fromisoformat(deadline[:10])

    request = PlanMissionRequest(
        raw_input=raw_input,
        kind=mission_kind,
        deadline=deadline_date,
        estimated_hours=estimated_hours,
        constraints=None,
        preferences=None,
        surface=SurfaceType(surface) if surface else SurfaceType.OTHER,
    )

    return await self._router.plan_mission(self._user_id, request)
```

**Example: `run_session_via_graph`**

```python
from segrada_agents.schemas import EnergyLevel  # or whatever enum is used

async def run_session_via_graph(
    self,
    mission_id: str | None = None,
    block_id: str | None = None,
    available_minutes: int | None = None,
    energy_level: str | None = None,
    mood_note: str | None = None,
    is_continuation: bool | None = None,
    surface: str | None = None,
) -> RunSessionResponse:
    energy_enum = EnergyLevel(energy_level) if energy_level is not None else None

    request = RunSessionRequest(
        mission_id=mission_id,
        block_id=block_id,
        available_minutes=available_minutes,
        energy_level=energy_enum,
        mood_note=mood_note,
        is_continuation=is_continuation or False,
        surface=SurfaceType(surface) if surface else SurfaceType.OTHER,
    )

    return await self._router.run_session(self._user_id, request)
```

**Example: `reflect_period_via_graph`**

```python
from datetime import date
from segrada_agents.schemas import ReflectPeriodKind

async def reflect_period_via_graph(
    self,
    kind: str,
    mission_id: str | None = None,
    block_id: str | None = None,
    start_date: str | None = None,
    end_date: str | None = None,
    user_reflection: str | None = None,
    focus_score: int | None = None,
    energy_score: int | None = None,
    surface: str | None = None,
) -> ReflectPeriodResponse:
    kind_enum = ReflectPeriodKind(kind)

    start: date | None = date.fromisoformat(start_date) if start_date else None
    end: date | None = date.fromisoformat(end_date) if end_date else None

    request = ReflectPeriodRequest(
        kind=kind_enum,
        mission_id=mission_id,
        block_id=block_id,
        start_date=start,
        end_date=end,
        user_reflection=user_reflection,
        focus_score=focus_score,
        energy_score=energy_score,
        surface=SurfaceType(surface) if surface else SurfaceType.OTHER,
    )

    return await self._router.reflect_period(self._user_id, request)
```

Because your `ToolDefinition.on_invoke` already converts dict/list results to JSON strings, you can either:

- return the Pydantic model directly (`PlanMissionResponse`) and call `.model_dump()` in the tool wrapper, or
- return `response.model_dump()` from `WorkflowTools` and let the wrapper JSON-encode it.

Either way is consistent with the MVP graphs.

---

## 3. Tool parameter schemas (Agents SDK)

Update `create_tool_registry_from_tools` to accept a `workflow_tools` instance and register **three new tools** whose schemas match the MVP request models.

### 3.1 Signature

```python
def create_tool_registry_from_tools(
    mission_tools: Any,
    timeline_tools: Any,
    memory_tools: Any,
    graph_tools: Any | None = None,
    ui_tools: Any | None = None,
    workflow_tools: Any | None = None,
) -> ToolRegistry:
    ...
```

### 3.2 JSON Schemas

```python
PLANNER_TOOL_SCHEMA = {
    "type": "object",
    "properties": {
        "raw_input": {
            "type": "string",
            "description": "User's natural-language description of the mission or overwhelm.",
        },
        "kind": {
            "type": "string",
            "enum": ["exam", "project", "habit", "life_admin", "other"],
            "description": "Optional mission kind. If unsure, omit.",
        },
        "deadline": {
            "type": "string",
            "description": "Optional deadline in ISO date format (YYYY-MM-DD).",
        },
        "estimated_hours": {
            "type": "number",
            "description": "Optional rough estimate of hours required.",
        },
        "surface": {
            "type": "string",
            "description": "Optional UI surface name (e.g. 'FOCUS_DOCK', 'OUTORA_LIBRARY').",
        },
    },
    "required": ["raw_input"],
}

COACH_TOOL_SCHEMA = {
    "type": "object",
    "properties": {
        "mission_id": {
            "type": "string",
            "description": "Optional mission ID to focus on. If omitted, use the active mission.",
        },
        "block_id": {
            "type": "string",
            "description": "Optional specific block ID to continue.",
        },
        "available_minutes": {
            "type": "integer",
            "description": "Approximate minutes the user has available for this session.",
        },
        "energy_level": {
            "type": "string",
            "enum": ["LOW", "MEDIUM", "HIGH"],  # match EnergyLevel enum
            "description": "User's approximate energy level, if known.",
        },
        "mood_note": {
            "type": "string",
            "description": "Short note about how the user feels going into this session.",
        },
        "is_continuation": {
            "type": "boolean",
            "description": "True if the user is continuing a session already in progress.",
        },
        "surface": {
            "type": "string",
            "description": "Optional UI surface name.",
        },
    },
    "required": [],
}

ARCHIVIST_TOOL_SCHEMA = {
    "type": "object",
    "properties": {
        "kind": {
            "type": "string",
            "enum": ["BLOCK", "DAY", "WEEK", "MISSION"],
            "description": "What period to reflect on. Use 'DAY' for today, 'WEEK' for a week view, etc.",
        },
        "mission_id": {
            "type": "string",
            "description": "Optional mission ID to focus the reflection on.",
        },
        "block_id": {
            "type": "string",
            "description": "Optional block ID to reflect on a single session.",
        },
        "start_date": {
            "type": "string",
            "description": "Optional period start date (YYYY-MM-DD).",
        },
        "end_date": {
            "type": "string",
            "description": "Optional period end date (YYYY-MM-DD).",
        },
        "user_reflection": {
            "type": "string",
            "description": "User's free-text reflection, if they already wrote one.",
        },
        "focus_score": {
            "type": "integer",
            "description": "Optional focus score (e.g., 1–5).",
        },
        "energy_score": {
            "type": "integer",
            "description": "Optional energy score (e.g., 1–5).",
        },
        "surface": {
            "type": "string",
            "description": "Optional UI surface name.",
        },
    },
    "required": ["kind"],
}
```

### 3.3 Registration

Inside `create_tool_registry_from_tools`:

```python
    if workflow_tools is not None:
        registry.register(
            name="plan_mission_via_graph",
            description=(
                "Plan a structured mission and proposed focus blocks using the "
                "planner workflow. Use this when the user is describing exams, "
                "projects, or general overwhelm and needs a concrete plan."
            ),
            parameters=PLANNER_TOOL_SCHEMA,
            handler=workflow_tools.plan_mission_via_graph,
        )

        registry.register(
            name="run_session_via_graph",
            description=(
                "Start or continue a focus session using the coach workflow. "
                "Use this when the user asks what to work on right now or how "
                "to use a block of time."
            ),
            parameters=COACH_TOOL_SCHEMA,
            handler=workflow_tools.run_session_via_graph,
        )

        registry.register(
            name="reflect_period_via_graph",
            description=(
                "Reflect on a session/day/week/mission using the archivist workflow. "
                "Use this when the user wants to look back on a period and see patterns."
            ),
            parameters=ARCHIVIST_TOOL_SCHEMA,
            handler=workflow_tools.reflect_period_via_graph,
        )
```

These three tools are then automatically turned into Agents-SDK `FunctionTool`s by your existing `ToolDefinition.to_function_tool()`.

---

## 4. Wiring workflow tools into `GlyphAgentService.chat`

The **structured methods** `plan_mission`, `run_session`, `reflect_period` in `GlyphAgentService` already use `GraphRouter` and should stay as they are.

For **chat sessions**, update the `session` creation branch in `GlyphAgentService.chat`:

```python
from segrada_agents.tools.workflow import WorkflowTools

if session_id not in self._sessions:
    profile = await self._repos.profiles.get_or_create(user_id)
    user_context = (
        f"Notes about this user: {profile.persona_notes}"
        if profile.persona_notes
        else None
    )

    workflow_tools = WorkflowTools(self._router, user_id=user_id)

    tool_registry = create_tool_registry_from_tools(
        self._mission_tools,
        self._timeline_tools,
        self._memory_tools,
        self._graph_tools,
        self._ui_tools,
        workflow_tools=workflow_tools,
    )

    persona = create_glyph_persona(
        settings=self._config,
        tool_registry=tool_registry,
        user_name=profile.display_name,
        user_context=user_context,
        session_id=session_id,
    )
    self._sessions[session_id] = persona
```

This keeps:

- `GraphRouter` as the single entrypoint for graphs,
- LangGraph flows unchanged,
- `GlyphAgentService` public API unchanged.

---

## 5. Prompt guidance for tool usage

To match the MVP flows, augment the Glyph system prompt (or add a short section) so the model knows when to reach for these tools:

- **`plan_mission_via_graph`**
  Use when:
  - the user is dumping a bunch of exams / projects / deadlines,
  - they say things like “finals week is killing me”, “I have X and Y due”, or
  - they explicitly ask for a plan / schedule for a goal.

- **`run_session_via_graph`**
  Use when:
  - the user says “what should I work on right now?”,
  - “I have 30–60 minutes before I need to go”, or
  - they want to start/continue a focus block.

- **`reflect_period_via_graph`**
  Use when:
  - the user wants to “look back on today / this week / this mission”,
  - they’re asking “how did I actually do?” or “why do I keep leaking focus?”.

This makes the spec fully aligned with the MVP graphs and router you already have: no new fields, just light wrappers that convert JSON tool calls into your existing `PlanMissionRequest`, `RunSessionRequest`, and `ReflectPeriodRequest` types.
