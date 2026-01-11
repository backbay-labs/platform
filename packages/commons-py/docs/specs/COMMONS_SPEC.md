# `segrada_commons` – Package Spec

> **Goal:** Provide a small, stable, framework-neutral toolkit of shared types, config, errors, logging/telemetry, and basic infra helpers for all Python apps in the Segrada / Out-of-Scope monorepo.

---

## 1. Scope & Responsibilities

### 1.1. What this package provides

- **Core primitives**
  - Shared IDs, enums, and type aliases.
  - Base Pydantic model (`BaseSchema`).

- **Error & response contracts**
  - Standard error codes and an internal `ServiceError` exception.
  - A canonical API error payload model.

- **Configuration patterns**
  - `BaseSettings` for env-based config.
  - Reusable config fragments for LLMs, DBs, telemetry.

- **Logging & telemetry**
  - Opinionated logger setup (`get_logger`).
  - Simple tracing helpers and correlation IDs.

- **Time/date helpers**
  - Unified UTC handling and common range utilities.

- **Lightweight infra helpers**
  - DB engine/session factory.
  - Redis pool factory.

- **Shared event/message contracts**
  - Base `EventEnvelope`.
  - Foundational focus-related events used across services.

### 1.2. What it explicitly does _not_ provide

- No FastAPI routers, dependency injection, or HTTP-specific code.
- No LangGraph graphs or agent/workflow logic.
- No ORM models or repository implementations tied to a single service.
- No Glyph-specific domain models (Missions, Blocks, Episodes, etc.)—those live in `segrada_agents` unless they later need to be shared verbatim.

### 1.3. Dependency rules

- `segrada_commons` **depends on**:
  - Python stdlib
  - `pydantic` / `pydantic-settings`
  - `typing_extensions`
  - `sqlalchemy` (for engine creation only)
  - Optional: `redis`/`redis.asyncio` for Redis helper
  - Optional: `opentelemetry-api` for tracing helpers

- `segrada_commons` **must not depend on**:
  - Any app/package in the monorepo (`segrada_agents`, `backend`, etc.).
  - FastAPI, LangGraph, or other heavy frameworks.

---

## 2. Directory Structure

Under `commons-py/src/segrada_commons`:

```text
segrada_commons/
  __init__.py

  core/
    __init__.py
    ids.py
    types.py

  schema/
    __init__.py
    base.py
    errors.py

  config/
    __init__.py
    base.py
    openai.py
    db.py
    telemetry.py

  telemetry/
    __init__.py
    logging.py
    tracing.py
    context.py

  time/
    __init__.py
    utils.py

  infra/
    __init__.py
    db.py
    redis.py
    tasks.py

  events/
    __init__.py
    base.py
    focus_events.py
```

### 2.1. `segrada_commons/__init__.py`

Re-export the “obvious” public API:

```python
from .schema.base import BaseSchema
from .schema.errors import ErrorCode, ServiceError, ErrorPayload
from .config.base import BaseSettings
from .telemetry.logging import get_logger
from .time.utils import now_utc
from .core.ids import new_id
from .core.types import SurfaceType
```

This allows consumer code to do:

```python
from segrada_commons import BaseSchema, BaseSettings, get_logger, new_id
```

---

## 3. Module Specs

### 3.1. `core/ids.py`

**Purpose:** Central place for ID semantics & helpers (ULID/UUID etc.).

**Exports:**

- `IdStr = NewType("IdStr", str)` (optional)
- `new_id() -> str`
  - Returns a globally unique string ID (ULID preferred for sorting).

- `parse_id(value: str) -> str`
  - Validates and normalizes ID (raises `ValueError` if invalid).

**Design notes:**

- Implementation can use `ulid-py` or custom ULID; spec just assumes lexicographically sortable IDs.
- All services should use `new_id()` unless they truly need a different scheme.

---

### 3.2. `core/types.py`

**Purpose:** Shared enums and simple types usable across packages.

**Exports:**

- `class SurfaceType(str, Enum)`
  - Values: `"focus_dock"`, `"outora_library"`, `"sideglyph"`, `"mobile"`, `"other"`.

- Any other _truly global_ enums (add sparingly).

These types are intentionally minimal to avoid locking you in too early.

---

### 3.3. `schema/base.py`

**Purpose:** Common base class for all Pydantic models in the monorepo.

**Exports:**

- `class BaseSchema(BaseModel)`
  - v2 config equivalent:
    - `model_config = ConfigDict(extra="ignore", populate_by_name=True, validate_assignment=True)`

  - Convenience methods:
    - `def to_dict(self, **kwargs) -> dict` → thin wrapper around `model_dump`.
    - `def to_json(self, **kwargs) -> str` → wrapper around `model_dump_json`.

Usage in other packages:

```python
from segrada_commons import BaseSchema

class Mission(BaseSchema):
    id: str
    title: str
    ...
```

---

### 3.4. `schema/errors.py`

**Purpose:** Standardize how services represent and propagate errors.

**Exports:**

- `class ErrorCode(str, Enum)`
  - Examples:
    - `VALIDATION_ERROR`
    - `NOT_FOUND`
    - `CONFLICT`
    - `PERMISSION_DENIED`
    - `UNAUTHENTICATED`
    - `INTERNAL_ERROR`
    - `RATE_LIMITED`
    - `DEPENDENCY_FAILURE`

- `class ErrorPayload(BaseSchema)`
  - Fields:
    - `code: ErrorCode`
    - `message: str`
    - `details: dict[str, Any] | None = None`
    - `request_id: str | None = None`

- `class ServiceError(Exception)`
  - Fields:
    - `code: ErrorCode`
    - `message: str`
    - `details: dict[str, Any] | None = None`

  - Method:
    - `to_payload(request_id: str | None = None) -> ErrorPayload`

**Intended usage:**

- Internal code raises `ServiceError(code=ErrorCode.NOT_FOUND, message="...")`.
- API layer catches it, converts to `ErrorPayload`, and returns JSON with appropriate HTTP status.
- Unknown exceptions are wrapped as `INTERNAL_ERROR`.

---

### 3.5. `config/base.py`

**Purpose:** Single pattern for environment-driven configuration.

**Dependencies:** `pydantic-settings`.

**Exports:**

- `class BaseSettings(BaseSettings)`
  - Common configuration:
    - `model_config` with `env_file` support (optional).

  - Perhaps a `@classmethod def from_env(cls, **overrides)` convenience constructor.

Design: Each app defines its own `AppSettings(BaseSettings)` that composes fragments from other configs.

---

### 3.6. `config/openai.py`

**Purpose:** Shared config shape for LLM / OpenAI-style models.

**Exports:**

- `class LLMDeployment(BaseSchema)`
  - `model: str`
  - `base_url: str | None = None`
  - `api_key: str | None = None` (env alias recommended)
  - `temperature: float = 0.4`
  - `max_tokens: int | None = None`

- `class OpenAIConfig(BaseSchema)`
  - `default: LLMDeployment`
  - `planner: LLMDeployment | None`
  - `coach: LLMDeployment | None`
  - etc. (optional, but gives a home for per-role configs)

Apps can embed this inside their `AppSettings`.

---

### 3.7. `config/db.py`

**Purpose:** Shared DB config shape.

**Exports:**

- `class DatabaseConfig(BaseSchema)`
  - `dsn: str` (full URL)
  - `echo: bool = False`
  - `pool_size: int = 5`
  - `max_overflow: int = 10`
  - `pool_timeout: int = 30`

This is generic enough for any service to use.

---

### 3.8. `config/telemetry.py`

**Purpose:** Telemetry + logging config shape.

**Exports:**

- `class TelemetryConfig(BaseSchema)`
  - `log_level: str = "INFO"`
  - `structured_logging: bool = True`
  - `otel_endpoint: str | None = None`
  - `service_name: str | None = None`

---

### 3.9. `telemetry/logging.py`

**Purpose:** Standard logging configuration and logger acquisition.

**Exports:**

- `def configure_logging(config: TelemetryConfig) -> None`
  - Sets root logger, formatters (JSON vs human-readable), log level.
  - Integrates correlation ID & request ID into log records if available.

- `def get_logger(name: str | None = None) -> logging.Logger`
  - Wraps `logging.getLogger` with default configuration.
  - Intended to be called by all packages/apps.

Logging format (high-level):

- Fields: `ts`, `level`, `logger`, `msg`, `request_id`, `user_id`, `trace_id`, etc.

---

### 3.10. `telemetry/context.py`

**Purpose:** Correlation ID and user context across async boundaries.

**Exports:**

- `correlation_id_var: ContextVar[str | None]`
- `user_id_var: ContextVar[str | None]`
- `def set_correlation_id(value: str | None) -> None`
- `def get_correlation_id() -> str | None`
- `def new_correlation_id() -> str`
- `def set_user_id(user_id: str | None) -> None`
- `def get_user_id() -> str | None`

Other libraries (backend, agents) can set these so logs from different layers correlate.

---

### 3.11. `telemetry/tracing.py`

**Purpose:** Thin wrappers for starting spans / tracing operations.

**Exports (if you enable OTEL):**

- `def start_span(name: str, attributes: dict[str, Any] | None = None):`
  - Context manager that starts a span (no-op if OTEL disabled).

- `def set_span_attribute(key: str, value: Any) -> None`

Apps that don’t care about tracing can just ignore this; it should degrade gracefully.

---

### 3.12. `time/utils.py`

**Purpose:** Centralized time handling helpers.

**Exports:**

- `def now_utc() -> datetime`
  - Returns timezone-aware UTC `datetime`.

- `def to_utc(dt: datetime, tz: str | None = None) -> datetime`
  - Converts a naive or local dt to UTC.

- `def to_local(dt: datetime, tz: str) -> datetime`
  - Converts UTC dt to given IANA TZ.

- `def start_of_day(dt: datetime, tz: str) -> datetime`
- `def start_of_week(dt: datetime, tz: str, week_start: int = 0) -> datetime`
  - `week_start`: 0=Monday.

- `def parse_iso8601(value: str) -> datetime`

Implementation can use `zoneinfo` from stdlib.

---

### 3.13. `infra/db.py`

**Purpose:** Generic DB engine/session helpers (no models).

**Dependencies:** `sqlalchemy` (and `sqlalchemy.ext.asyncio` as needed).

**Exports:**

- `def create_async_engine_from_config(config: DatabaseConfig) -> AsyncEngine`
- `def create_session_factory(engine: AsyncEngine) -> async_sessionmaker[AsyncSession]`

These helpers are used by `backend` and any worker that talks to the same DB style, but do not encode any DB schema.

---

### 3.14. `infra/redis.py`

**Purpose:** Shared Redis client factory.

**Exports:**

- `class RedisConfig(BaseSchema)`
  - `url: str`
  - `db: int = 0`
  - `password: str | None = None`

- `def create_redis_pool(config: RedisConfig) -> "Redis[Any]"`
  (actual type depends on client lib)

---

### 3.15. `infra/tasks.py`

**Purpose:** Very thin background-task helper abstraction.

**Exports:**

- `def fire_and_forget(coro: Awaitable[Any]) -> None`
  - Schedules an async task to run in the background (e.g. `asyncio.create_task`).
  - Implementation must ensure exceptions are logged.

- Optional higher-level helpers later (e.g. an adapter for a job queue), but keep this minimal.

---

### 3.16. `events/base.py`

**Purpose:** Standard structure for events emitted across the system.

**Exports:**

- `class EventEnvelope(BaseSchema)`
  - `id: str` (use `new_id()`)
  - `type: str` (e.g. `"mission.created"`, `"block.completed"`)
  - `created_at: datetime`
  - `source: str` (service name, e.g. `"backend"`)
  - `payload: dict[str, Any]`
  - `version: str = "v1"`

- `type EventType = str` (simple alias if you want)

This gives you a stable envelope even if payloads evolve.

---

### 3.17. `events/focus_events.py`

**Purpose:** Shared event payload models for focus-related actions.

**Exports:**

- `class MissionCreatedEvent(BaseSchema)`
  - `mission_id: str`
  - `user_id: str`
  - `created_at: datetime`

- `class BlockCompletedEvent(BaseSchema)`
  - `block_id: str`
  - `mission_id: str`
  - `user_id: str`
  - `completed_at: datetime`
  - `focused_minutes: int | None`

- `class EpisodeWrittenEvent(BaseSchema)`
  - `episode_id: str`
  - `user_id: str`
  - `kind: str`
  - `created_at: datetime`

These models are used as `payload` inside `EventEnvelope`:

```python
EventEnvelope(
  id=new_id(),
  type="block.completed",
  source="backend",
  created_at=now_utc(),
  payload=BlockCompletedEvent(...).to_dict(),
)
```

---

## 4. Testing Strategy

- Tests live in `commons-py/test/` mirroring the module structure:
  - `test_ids.py`, `test_errors.py`, `test_time_utils.py`, etc.

- Each helper should have:
  - Happy path tests.
  - At least one negative/edge-case test (e.g. invalid ID, invalid time string).

- No external services in tests; everything should be self-contained and fast.

---

## 5. Versioning & Change Policy

- `segrada_commons` should be treated as a **library** with semantic-ish versioning even inside the monorepo:
  - Backwards-incompatible changes in shared types (e.g. removing fields) should be rare and deliberate.

- When adding new fields/models:
  - Prefer optional fields with sane defaults to avoid breaking older consumers.

- Consider exposing a `__version__` constant in `segrada_commons/__init__.py`.
