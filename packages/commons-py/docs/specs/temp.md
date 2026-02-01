## 1. Switch your models to `BaseSchema`

Anywhere in `segrada_agents` you currently do:

```python
from pydantic import BaseModel

class Mission(BaseModel):
    ...
```

change to:

```python
from segrada_commons import BaseSchema

class Mission(BaseSchema):
    ...
```

Especially for:

* `schemas/core.py` (`Mission`, `Block`, `Episode`, `UserProfile`, etc.)
* `schemas/api.py` (request/response models)
* Any internal models you serialize/deserialize across boundaries

You immediately get:

* Consistent config (`extra="ignore"`, `populate_by_name`, etc.)
* Standard `.to_dict()` / `.to_json()` if you add those helpers.

---

## 2. Use shared IDs & types

If you’re doing your own `uuid4()` or ad-hoc strings in agents:

```python
import uuid

mission_id = str(uuid.uuid4())
```

prefer:

```python
from segrada_commons import new_id

mission_id = new_id()
```

Also, when you define Glyph’s chat API:

**Before:**

```python
class SurfaceType(str, Enum):
    FOCUS_DOCK = "focus_dock"
    OUTORA_LIBRARY = "outora_library"
    SIDEGLYPH = "sideglyph"
```

**After:**

```python
from segrada_commons import SurfaceType
```

and use that in your public API:

```python
class GlyphAgentService:
    async def chat(
        self,
        user_id: str,
        message: str,
        surface: SurfaceType,
        session_id: str | None = None,
    ) -> AgentResponse:
        ...
```

So every service (backend, workers, agents) agrees on surface values.

---

## 3. Hook into shared config types

If you already have a local `config.py` in `segrada_agents` with your own `Settings`, refactor to lean on commons:

**Before (inside agents):**

```python
from pydantic_settings import BaseSettings

class AgentSettings(BaseSettings):
    openai_model: str
    openai_base_url: str | None = None
    ...
```

**After:**

```python
from segrada_commons import BaseSettings
from segrada_commons.config.openai import LLMDeployment

class AgentSettings(BaseSettings):
    glyph: LLMDeployment  # main persona
    planner: LLMDeployment | None = None
    coach: LLMDeployment | None = None
```

Then your `GlyphAgentService` takes an `AgentSettings` (built in the backend) instead of bespoke fields/kwargs.

---

## 4. Standardize logging via `get_logger`

Where you currently do:

```python
import logging
logger = logging.getLogger(__name__)
```

change to:

```python
from segrada_commons import get_logger

logger = get_logger(__name__)
```

Then in `apps/backend` you call `configure_logging()` once at startup, and both backend & agents logs share a consistent format and correlation IDs.

If you’re doing any manual correlation IDs/user IDs in logs, consider wiring in:

```python
from segrada_commons.telemetry.context import set_correlation_id, set_user_id
```

in the backend request middleware, and the logger inside agents will automatically include those.

---

## 5. Errors: use `ServiceError`/`ErrorCode` for agent failures

If you have custom error classes inside `segrada_agents` like:

```python
class AgentError(Exception):
    ...
```

or you’re just throwing `RuntimeError` / `ValueError`, replace with:

```python
from segrada_commons import ServiceError, ErrorCode

raise ServiceError(
    code=ErrorCode.DEPENDENCY_FAILURE,
    message="Failed to call LangGraph planner",
    details={"entrypoint": "plan_mission"},
)
```

Then in the backend:

* you can catch `ServiceError` centrally,
* convert it to `ErrorPayload`,
* and return a consistent error body from every endpoint (including `/glyph/...`).

---

## 6. Time: reuse `now_utc` and helpers

If the agents package currently defines its own `now_utc()` or mixes naive datetimes, switch to:

```python
from segrada_commons import now_utc

episode.created_at = now_utc()
```

And when you need day/week ranges for planning or reflection:

```python
from segrada_commons.time.utils import start_of_day, start_of_week
```

This keeps all time math consistent with whatever you do in the backend.

---

## 7. Optional: events & telemetry wiring

If your agents code is going to emit events (e.g. “mission created” or “block completed”) to a queue or log stream, have it use the shared envelopes:

```python
from segrada_commons import new_id, now_utc
from segrada_commons.events import EventEnvelope
from segrada_commons.events.focus_events import BlockCompletedEvent

event = EventEnvelope(
    id=new_id(),
    type="block.completed",
    source="segrada_agents",
    created_at=now_utc(),
    payload=BlockCompletedEvent(
        block_id=block.id,
        mission_id=block.mission_id,
        user_id=block.user_id,
        completed_at=block.actual_end or now_utc(),
        focused_minutes=block.planned_duration_minutes,
    ).to_dict(),
)
```

Then any worker or analytics service can consume that consistently.

---

## 8. What you *don’t* need to touch (yet)

You **do not** need to:

* Move your mission/block/episode models into `commons` — they can stay in `segrada_agents.schemas`.
* Change LangGraph or OpenAI Agents wiring just because commons exists.
* Refactor your entire directory layout; we already designed `segrada_agents` with clean boundaries.

---

### TL;DR migration checklist for `packages/agents`

If you want a quick punch list:

1. **Schemas**

   * [ ] Switch all Pydantic models to inherit from `BaseSchema`.

2. **Types & IDs**

   * [ ] Use `new_id()` for internal ID generation.
   * [ ] Use `SurfaceType` for any surface-related enums (Focus Dock, etc.).

3. **Config**

   * [ ] Update `AgentSettings` to inherit from `BaseSettings` and embed `LLMDeployment` / `OpenAIConfig`.

4. **Logging & telemetry**

   * [ ] Replace `logging.getLogger` with `get_logger`.
   * [ ] (Optional) Use telemetry context helpers for correlation/user IDs.

5. **Errors & time**

   * [ ] Replace ad-hoc exceptions with `ServiceError` + `ErrorCode`.
   * [ ] Replace custom time helpers with `now_utc` and `time.utils`.

6. **Events (optional future)**

   * [ ] When emitting cross-service events, wrap them in `EventEnvelope` using the shared focus event schemas.

