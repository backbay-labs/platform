# Agent Backend Spec

_FastAPI API for `segrada_agents` + mission data_

## 1. Purpose & Scope

The Agent Backend is a FastAPI service that:

1. Exposes **HTTP APIs** for:
   - Missions / blocks / episodes / user profile
   - Agent operations (`plan_mission`, `run_session`, `chat`, `reflect_period`)

2. Manages **persistence**:
   - Postgres database for missions, blocks, episodes, profiles, users.

3. Orchestrates **dependencies**:
   - Initializes `GlyphAgentService` from `segrada_agents`
   - Wiring for logging, telemetry, auth, and DB sessions.

Out of scope:

- Core agent logic, prompts, LangGraph graphs (owned by `segrada_agents`)
- Heavy analytics / long-running jobs
- Static frontend assets

---

## 2. Code Layout

```text
apps/backend/
  pyproject.toml
  alembic.ini
  Dockerfile
  .env
  docs/
    MANIFEST.md
    specs/BACKEND_SPEC.md            # this file
  migrations/
    versions/...
  src/backend/
    __init__.py
    config.py                  # AppSettings
    main.py                    # FastAPI app factory
    models.py                  # SQLAlchemy ORM models
    deps.py                    # FastAPI dependencies (DB session, auth, agent svc)
    endpoints/
      __init__.py
      health.py
      missions.py
      blocks.py
      episodes.py
      agent.py
      admin.py
    services/
      __init__.py
      db.py                    # session mgmt, base repo types
      missions_service.py
      blocks_service.py
      episodes_service.py
      agent_adapter.py         # wrapper around GlyphAgentService
      events.py                # event emission helpers (optional)
  test/
    test_health.py
    test_missions_api.py
    test_agent_api.py
```

---

## 3. Configuration (`config.py`)

### 3.1 AppSettings

Use `BaseSettings` from `segrada_commons`.

```python
# src/backend/config.py
from segrada_commons import BaseSettings
from segrada_commons.config.db import DatabaseConfig
from segrada_commons.config.telemetry import TelemetryConfig
from segrada_commons.config.openai import OpenAIConfig


class AppSettings(BaseSettings):
    env: str = "dev"

    db: DatabaseConfig
    telemetry: TelemetryConfig = TelemetryConfig()
    openai: OpenAIConfig

    # Auth / security
    auth_required: bool = True
    jwt_issuer: str | None = None
    jwt_audience: str | None = None
    jwks_url: str | None = None

    class Config:
        env_prefix = "BACKEND_"
        env_nested_delimiter = "__"
```

### 3.2 Settings factory

```python
from functools import lru_cache

@lru_cache
def get_settings() -> AppSettings:
    return AppSettings()  # reads from env / .env
```

---

## 4. Database & Models (`models.py`, `services/db.py`)

### 4.1 ORM models

Use SQLAlchemy 2.0 style, but keep domain schema aligned with `segrada_agents.schemas`.

Key tables:

- `users` (minimal for now)
- `missions`
- `blocks`
- `episodes`
- `user_profiles`

Example (simplified):

```python
# src/backend/models.py
from datetime import datetime, date
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship
from sqlalchemy import ForeignKey, Enum, String, Boolean, Integer, DateTime, Date
from segrada_agents.schemas.core import MissionKind, MissionStatus, MissionPriority


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    display_name: Mapped[str | None]


class MissionModel(Base):
    __tablename__ = "missions"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)

    title: Mapped[str]
    description: Mapped[str | None]

    kind: Mapped[MissionKind] = mapped_column(Enum(MissionKind))
    status: Mapped[MissionStatus] = mapped_column(Enum(MissionStatus))
    priority: Mapped[MissionPriority] = mapped_column(Enum(MissionPriority))

    created_at: Mapped[datetime]
    updated_at: Mapped[datetime]

    planned_start_date: Mapped[date | None]
    deadline_date: Mapped[date | None]

    estimated_total_minutes: Mapped[int | None]
    tags: Mapped[str]  # comma-separated or JSONB

    # graph_links, constraints, preferences, etc. can be JSONB
    graph_links: Mapped[dict | None]
    constraints: Mapped[dict | None]
    preferences: Mapped[dict | None]

    archived: Mapped[bool] = mapped_column(Boolean, default=False)

    blocks: Mapped[list["BlockModel"]] = relationship("BlockModel", back_populates="mission")
```

Blocks, Episodes, and UserProfile follow similarly, with JSONB for structured metadata that maps to Pydantic models.

### 4.2 DB session & engine (`services/db.py`)

Use `segrada_commons.infra.db` helpers.

```python
# src/backend/services/db.py
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker
from segrada_commons.infra.db import create_async_engine_from_config
from backend.config import get_settings

_engine = create_async_engine_from_config(get_settings().db)
SessionLocal: async_sessionmaker[AsyncSession] = async_sessionmaker(
    _engine, expire_on_commit=False
)


async def get_db_session() -> AsyncSession:
    async with SessionLocal() as session:
        yield session
```

---

## 5. Integration with `segrada_agents` (`services/agent_adapter.py`)

### 5.1 GlyphAgentService

Assume `segrada_agents` exposes:

```python
from segrada_agents import GlyphAgentService, AgentSettings
```

Adapter responsibilities:

- Create a single `GlyphAgentService` instance during startup.
- Wire DB-backed repositories into it.
- Provide a FastAPI dependency to endpoints.

```python
# src/backend/services/agent_adapter.py
from functools import lru_cache
from sqlalchemy.ext.asyncio import AsyncSession
from segrada_commons import get_logger
from segrada_commons.config.openai import OpenAIConfig
from segrada_agents import GlyphAgentService, AgentSettings

logger = get_logger(__name__)


@lru_cache
def get_agent_settings(openai_cfg: OpenAIConfig) -> AgentSettings:
    # Map commons OpenAIConfig → agents AgentSettings
    return AgentSettings(
        openai=openai_cfg,
        # other knobs...
    )


@lru_cache
def get_agent_service(app_settings) -> GlyphAgentService:
    settings = get_agent_settings(app_settings.openai)
    # repositories wired inside AgentService init, or passed in separately
    return GlyphAgentService(settings=settings)


def get_agent_service_dep(
    app_settings = None,  # FastAPI dependency on get_settings()
) -> GlyphAgentService:
    return get_agent_service(app_settings or get_settings())
```

For DB access, you can either:

- Let `GlyphAgentService` use repositories constructed with a session factory, or
- Keep agent pure and use backend services to load/persist missions/episodes before/after agent calls.

For v1, keep the agent stateless w.r.t. DB and let backend services handle DB operations.

---

## 6. FastAPI app wiring (`main.py`, `deps.py`)

### 6.1 App factory

```python
# src/backend/main.py
from fastapi import FastAPI
from segrada_commons.telemetry.logging import configure_logging
from backend.config import get_settings
from backend.endpoints import health, missions, blocks, episodes, agent, admin

def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging(settings.telemetry)

    app = FastAPI(
        title="Segrada Agent Backend",
        version="0.1.0",
    )

    # Routers
    app.include_router(health.router, prefix="/health", tags=["health"])
    app.include_router(missions.router, prefix="/missions", tags=["missions"])
    app.include_router(blocks.router, prefix="/blocks", tags=["blocks"])
    app.include_router(episodes.router, prefix="/episodes", tags=["episodes"])
    app.include_router(agent.router, prefix="/agent", tags=["agent"])
    app.include_router(admin.router, prefix="/admin", tags=["admin"])

    return app

app = create_app()
```

### 6.2 Common dependencies (`deps.py`)

- `get_settings()`
- `get_db_session()`
- `get_current_user()` (auth)
- `get_agent_service_dep()`

```python
# src/backend/deps.py
from fastapi import Depends, HTTPException, status
from segrada_commons.telemetry.context import set_user_id
from backend.config import get_settings, AppSettings
from backend.services.db import get_db_session
from backend.services.agent_adapter import get_agent_service_dep
from sqlalchemy.ext.asyncio import AsyncSession
from segrada_commons.schema.errors import ErrorPayload, ServiceError

async def get_app_settings() -> AppSettings:
    return get_settings()

async def get_current_user(settings: AppSettings = Depends(get_app_settings)):
    # MVP: stub user from header; later: JWT processing
    user_id = "dev-user"
    set_user_id(user_id)
    return user_id
```

---

## 7. API Endpoints Spec

### 7.1 Health (`endpoints/health.py`)

**Endpoints**

- `GET /health/live`
  - Response: `{"status": "ok"}`
  - No DB / agent calls.

- `GET /health/ready`
  - Checks:
    - DB connectivity (simple `SELECT 1`).

  - Response: `{ "status": "ok" }` if good, `503` otherwise.

### 7.2 Missions (`endpoints/missions.py`)

**Schemas (import from `segrada_agents.schemas.api` where possible)**

For the backend, you may wrap them:

```python
# or just use segrada_agents.schemas.api directly
from segrada_agents.schemas.api import (
    CreateMissionRequest,
    MissionResponse,
    ListMissionsResponse,
)
```

**Endpoints**

1. `POST /missions`
   - Body: `CreateMissionRequest`
     - Optionally contains `auto_plan: bool` and free-text description.

   - Flow:
     1. Create mission row in DB via `missions_service`.
     2. If `auto_plan`:
        - Call `GlyphAgentService.plan_mission` with new mission context.
        - Persist any blocks returned.

     3. Return `MissionResponse`.

2. `GET /missions`
   - Query params: `status`, `limit`, `offset`, `search` (optional).
   - Flow:
     - Use `missions_service.list_missions(user_id, filters)` to fetch from DB.

   - Response: `ListMissionsResponse` with `items: list[Mission]`, `total: int`.

3. `GET /missions/{mission_id}`
   - Path param: `mission_id`
   - Flow:
     - `missions_service.get_mission(user_id, mission_id)`

   - Response: `MissionResponse` or `404` (mapped from `ServiceError`).

4. `PATCH /missions/{mission_id}`
   - Body: `UpdateMissionRequest`
   - Flow:
     - Validate ownership (`user_id` matches).
     - Update mission fields; optionally update blocks if schedule changed.

   - Response: updated `MissionResponse`.

---

### 7.3 Blocks (`endpoints/blocks.py`)

**Key operations**

1. `GET /blocks`
   - Query: `mission_id`, `day`, `status` etc.
   - Response: `ListBlocksResponse`.

2. `POST /blocks/{block_id}/start`
   - Body: optional `StartBlockRequest` (surface, device, location).
   - Flow:
     - Mark block `IN_PROGRESS` and set `actual_start`.
     - Optionally call `GlyphAgentService.run_session` in “start-only” mode to get a session brief.

   - Response: `StartBlockResponse` with brief (what to do this block).

3. `POST /blocks/{block_id}/end`
   - Body: `EndBlockRequest` (optional user notes, self-rated scores).
   - Flow:
     1. Mark block `COMPLETED` / `CANCELLED`.
     2. Build a `SessionEpisode` object from block + user input.
     3. Call `GlyphAgentService.reflect_session(...)` (or part of `run_session`) to get summary & tags.
     4. Persist `EpisodeModel`.

   - Response: `EndBlockResponse` containing episode summary and updated block.

---

### 7.4 Episodes (`endpoints/episodes.py`)

**Endpoints**

1. `GET /episodes`
   - Query: `limit`, `offset`, `kind`, `mission_id`, `from`, `to`.
   - Flow:
     - Query DB for user’s episodes (sorted descending).

   - Response: `ListEpisodesResponse`.

2. `GET /episodes/{episode_id}`
   - Response: `EpisodeResponse`.

No mutation endpoints for MVP (episodes mainly created through agent flows).

---

### 7.5 Agent endpoints (`endpoints/agent.py`)

These are thin wrappers over `GlyphAgentService`.

1. `POST /agent/chat`
   - Body: `AgentChatRequest`:
     - `message: str`
     - `surface: SurfaceType`
     - `session_id: str | None`

   - Flow:
     - Call `agent_service.chat(user_id, request)`.

   - Response: `AgentChatResponse`:
     - `reply: str`
     - `metadata` (tokens, references, etc.)

2. `POST /agent/plan-mission`
   - Body: `PlanMissionRequest` (from `segrada_agents.schemas.api`).
   - Flow:
     - Option 1: purely agent-level planning, mission persisted by backend.
     - Option 2: mission already exists; agent only shapes blocks & notes.

   - Response: `PlanMissionResponse`.

3. `POST /agent/run-session`
   - Body: `RunSessionRequest` (includes mission_id, optional block_id, duration, surface).
   - Flow:
     - Delegate to `agent_service.run_session(...)`.
     - The service can either:
       - Fully orchestrate DB writes via repos, or
       - Return structured objects that backend persists.

   - Response: `RunSessionResponse` (brief + reflection, maybe updated mission info).

4. `POST /agent/reflect`
   - Body: `ReflectPeriodRequest` (date range / mission_id).
   - Response: `ReflectPeriodResponse` with insights & suggestions.

---

### 7.6 Admin endpoints (`endpoints/admin.py`)

MVP:

- `GET /admin/db-health`
  - Runs simple DB query, returns status.

- `GET /admin/config`
  - Limited sanitized output of current settings (no secrets).

---

## 8. Services Layer (`services/*.py`)

### 8.1 Missions service

Interface:

```python
class MissionsService:
    async def create_mission(self, user_id: str, req: CreateMissionRequest) -> Mission: ...
    async def list_missions(self, user_id: str, filters: MissionFilters) -> Pagination[Mission]: ...
    async def get_mission(self, user_id: str, mission_id: str) -> Mission: ...
    async def update_mission(self, user_id: str, mission_id: str, req: UpdateMissionRequest) -> Mission: ...
```

Responsibilities:

- Map between ORM models & Pydantic `Mission` model from `segrada_agents.schemas`.
- Enforce user ownership.
- Wrap DB errors into `ServiceError`.

### 8.2 Blocks & Episodes services

Similarly:

```python
class BlocksService:
    async def list_blocks(self, user_id: str, filters: BlockFilters) -> Pagination[Block]: ...
    async def mark_started(...): ...
    async def mark_ended(...): ...
```

```python
class EpisodesService:
    async def list_episodes(...): ...
    async def get_episode(...): ...
```

### 8.3 Agent adapter

`AgentAdapter` (or just direct use of `GlyphAgentService`) handles:

- Constructing agent request objects from HTTP & DB data.
- Mapping agent responses into domain models & DB writes (if you choose to let agent service stay pure).

---

## 9. Error Handling

### 9.1 Mapping `ServiceError` → HTTP

Create a global exception handler:

```python
from fastapi import Request
from fastapi.responses import JSONResponse
from segrada_commons import ServiceError, ErrorPayload

@app.exception_handler(ServiceError)
async def service_error_handler(request: Request, exc: ServiceError):
    payload = exc.to_payload(request_id=request.state.request_id)
    status_code = {
        ErrorCode.NOT_FOUND: 404,
        ErrorCode.VALIDATION_ERROR: 422,
        ErrorCode.PERMISSION_DENIED: 403,
        ErrorCode.UNAUTHENTICATED: 401,
        ErrorCode.RATE_LIMITED: 429,
    }.get(exc.code, 500)

    return JSONResponse(
        status_code=status_code,
        content=payload.to_dict(),
    )
```

Non-`ServiceError` exceptions are logged and mapped to `ErrorCode.INTERNAL_ERROR`.

---

## 10. Middleware

### 10.1 Correlation ID & logging

Middleware that:

- Reads `X-Request-ID` header if present, else generates one (`new_id` from commons).
- Stores in `request.state.request_id` and `telemetry.context.set_correlation_id`.
- Ensures logs include correlation ID.

### 10.2 Auth (MVP)

- For now: stub `get_current_user()` that always returns a fixed user id or header.
- Later:
  - JWT validation: decode token, verify issuer/audience, extract `sub` as `user_id`.

---

## 11. Testing

### 11.1 Unit tests

- Services: test `MissionsService`, `BlocksService`, etc. with in-memory / test DB (transaction rollbacks).
- Config: `AppSettings` loads from env and validates.

### 11.2 Integration tests

- Use `TestClient` (FastAPI) with dependency overrides:
  - In-memory sqlite/pg container.
  - Stubbed `GlyphAgentService` that returns deterministic outputs.

Tests to cover:

- Mission CRUD + basic validation.
- Agent endpoints calling the stubbed agent service.
- Error mapping for `ServiceError`.

---

## 12. Non-functional Requirements

- **Performance**:
  - P99 latencies for non-agent endpoints < 100ms (excluding network).
  - Agent endpoints dominated by LLM time; backend overhead minimal.

- **Security**:
  - TLS termination handled by ingress/gateway.
  - Strict CORS config only allowing expected frontends.
  - Auth required for all endpoints except `/health/*`.

- **Observability**:
  - Logging: structured, consistent with `segrada_commons`.
  - Tracing (if OTEL enabled): spans for major flows.
