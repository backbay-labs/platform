# Agent Backend Manifest

_(FastAPI API for Segrada Agents & Glyph-like features)_

## 0. One-sentence identity

> **The Agent Backend is the FastAPI service that exposes Segrada’s agent brain (`segrada_agents`) over HTTP/WebSockets, manages persistence (Postgres), and glues together users, missions, blocks, and episodes for every frontend surface.**

---

## 1. Role in the system

### 1.1 What this service is for

The Agent Backend is the **single HTTP/API front door** for:

- Out-of-Scope / Segrada frontends:
  - Focus Dock desktop app
  - Outora Library / 3D realm
  - Sideglyph browser extension
  - Mobile clients (later)

- Internal tools (ops panels, analytics) that need:
  - Missions / blocks / episodes data
  - Agent-driven planning & coaching

Concretely, it:

1. **Hosts the agent API**
   - Wraps `segrada_agents` (`Glyph`/agent orchestration) behind REST/WebSocket endpoints.
   - Handles auth, request validation, rate limiting, and error shaping.

2. **Owns the operational database**
   - Stores **users, missions, blocks, episodes, user profiles**, and any backend-specific tables.
   - Runs alembic migrations and exposes a clean repository layer.

3. **Coordinates cross-cutting concerns**
   - Logging & telemetry via `segrada_commons`.
   - Event emission (e.g., mission created, block completed) to queues/logs.
   - Health checks and readiness endpoints for infra.

### 1.2 What this service is _not_

- Not the place for core agent logic, prompts, or LangGraph flows
  → those live in `packages/segrada_agents`.

- Not a monolithic “everything” backend:
  - No heavy batch analytics or long-running workers—those should be separate services subscribed to events.
  - No front-end static asset serving beyond small admin/status UIs (if any).

---

## 2. Boundaries & dependencies

### 2.1 Depends on

- **`segrada_commons`**
  - BaseSchema, BaseSettings
  - ErrorCode/ServiceError/ErrorPayload
  - logging / telemetry helpers
  - DB config helpers

- **`segrada_agents`**
  - `SegradaAgentService` (equivalent to `GlyphAgentService`)
  - Domain schemas for Mission/Block/Episode/UserProfile
  - Agent entrypoints:
    - `chat`
    - `plan_mission`
    - `run_session`
    - `reflect_period`

- **Infrastructure**
  - Postgres (main DB)
  - Redis (optional for caching/session)
  - OTEL endpoint (optional)

### 2.2 Exposes

- **REST (and possibly WebSocket) APIs** to:
  - Frontend apps (Next.js, desktop, extensions).
  - Internal tools.

- **Events** (Kafka/SNS/SQS/logs) describing:
  - Mission and block lifecycle.
  - Episode creation.
  - Major agent actions (optional).

---

## 3. Core responsibilities

### 3.1 API surface

High-level groups (names are conceptual, not final):

1. **Health & meta**
   - `GET /health/live`
   - `GET /health/ready`
   - `GET /meta/version`

2. **Auth & user context** (MVP can be stubbed or delegated)
   - Accept and validate user identity (JWT/session, or dev stub).
   - Inject `user_id` into request context and logs.

3. **Missions**
   - `POST /missions` → create or “agent-plan” a mission.
   - `GET /missions` → list user missions.
   - `GET /missions/{id}` → mission details.
   - `PATCH /missions/{id}` → update status, metadata.
   - These endpoints:
     - Use `segrada_agents` schemas.
     - Optionally call the agent to auto-plan blocks.

4. **Blocks (focus sessions)**
   - `GET /missions/{id}/blocks` → list planned blocks.
   - `POST /blocks/{id}/start` → mark start and kick off `run_session`.
   - `POST /blocks/{id}/end` → finalize block, log episode.

5. **Episodes & reflections**
   - `GET /episodes` → timeline of recent episodes (for UI history).
   - `GET /episodes/{id}` → full details (for deep dives).
   - Possibly: `POST /episodes/{id}/reflection` to append user text.

6. **Agent operations**
   - `POST /agent/chat`
     “Free-form chat with Glyph-like agent” (backed by `segrada_agents.chat`).
   - `POST /agent/plan-mission`
     “Higher-level planning entrypoint.”
   - `POST /agent/run-session`
     “Agent-guided focus block (if not tied to a single pre-planned block).”
   - `POST /agent/reflect`
     Summarize a period and update insights.

   These endpoints are thin wrappers:
   - Validate input → build request models → call `SegradaAgentService` → map result to HTTP response.

7. **Internal/admin**
   - `GET /admin/db-health`
   - `GET /admin/config` (limited introspection)
   - `POST /admin/trigger-migration` (maybe via CLI instead)

### 3.2 Persistence & domain

The backend is responsible for:

- DB schema (via `models.py` + Alembic):
  - `users` (or user references, if auth is external).
  - `missions`, `blocks`, `episodes`, `user_profiles` tables.

- Database lifecycle:
  - Alembic migrations in `/migrations`.
  - Connection pooling & transaction management.

- A clean **service/repository layer**:
  - `services/*.py` provide use-case oriented methods for endpoints and agents to call.
  - Repositories (inline or separate) hide raw ORM queries.

### 3.3 Integration with `segrada_agents`

- On startup, the backend:
  - Builds `AgentSettings` (from environment, using `BaseSettings` & `OpenAIConfig`).
  - Instantiates a `SegradaAgentService` with:
    - DB-backed repositories (passed in as dependencies).
    - Cognee/semantic memory pointer (if used).
    - Telemetry/logging hooks.

- Endpoints never touch LangGraph / LLMs directly; they always call into `SegradaAgentService`.

---

## 4. Design principles

1. **Thin controller, fat services / agents**
   - FastAPI endpoints are primarily serialization, auth, and glue.
   - Business logic lives either in:
     - backend service modules (for purely data-side flows), or
     - `segrada_agents` (for agent-driven flows).

2. **Agent-as-a-service**
   - The backend treats the agent layer like a dependency, not like a framework.
   - HTTP ⇄ `SegradaAgentService` boundaries are explicit and type-safe.

3. **Consistent contracts**
   - All request/response models are based on `BaseSchema` from `segrada_commons`.
   - Errors are standardized via `ServiceError` → `ErrorPayload`.

4. **Contextful logging**
   - Every request has a correlation ID & user ID in context.
   - Logs from backend and agents can be correlated.

5. **Secure by default**
   - Auth required for all user-facing endpoints (MVP can stub).
   - Rate-limits around agent-heavy endpoints to protect LLM spend.

6. **Migrations & evolvability**
   - DB revisions via Alembic.
   - Versioned APIs (e.g. `/v1/agent/*`) once the surface starts stabilizing.

---

## 5. Directory layout (desired state)

Based on your screenshot:

```text
apps/backend/
  pyproject.toml
  alembic.ini
  Dockerfile
  .env
  docs/
    BACKEND_MANIFEST.md      # this document
    API_SPEC.md              # later
  migrations/
    versions/...
  src/backend/
    __init__.py
    config.py                # AppSettings, wiring to commons config
    main.py                  # FastAPI app, startup/shutdown hooks
    models.py                # SQLAlchemy models (or package)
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
      db.py                  # session management, repository factories
      missions_service.py
      blocks_service.py
      episodes_service.py
      agent_service_adapter.py  # thin wrapper to SegradaAgentService
      events.py              # event emission helpers
  test/
    test_health.py
    test_missions_api.py
    test_agent_api.py
```

---

## 6. Config & startup

### 6.1 App settings

`src/backend/config.py` defines:

- `class AppSettings(BaseSettings)` (from `segrada_commons`):
  - `env: str = "dev"`
  - DB config (DatabaseConfig)
  - Redis config (optional)
  - TelemetryConfig
  - OpenAI/LLM config for agents (OpenAIConfig)
  - Any auth-related settings (issuer, JWKS URL, etc.)

### 6.2 Startup process

On app startup:

1. Load `AppSettings` from env.
2. Configure logging via `configure_logging(settings.telemetry)`.
3. Initialize DB engine & session factory via `infra/db.py`.
4. Initialize `SegradaAgentService` from `segrada_agents` using:
   - DB repos
   - OpenAIConfig
   - Telemetry hooks

5. Attach these objects to FastAPI `app.state` or dependency injection.

On shutdown:

- Dispose DB engine.
- Gracefully close any agent-related resources (if needed).

---

## 7. Observability & events

### 7.1 Logging

- Use `get_logger(__name__)` everywhere.
- Include:
  - correlation_id
  - user_id
  - endpoint name
  - agent entrypoint(s) called
  - latency & token usage (if available) for agent calls.

### 7.2 Tracing

- If OTEL is enabled:
  - Wrap major flows:
    - `plan_mission`
    - `run_session`
    - `reflect_period`

  - Tag spans with mission_id, user_id, surface.

### 7.3 Events

Expose a small internal interface (in `services/events.py`) that builds `EventEnvelope`s using `segrada_commons.events` and sends them to:

- A queue / bus (future), or
- Logs (MVP).

Events to emit:

- `mission.created`
- `mission.status_changed`
- `block.started`
- `block.completed`
- `episode.written`

---

## 8. Evolution roadmap

### Phase 1 – MVP

- Health endpoints.
- Basic user identity stub.
- Mission/Block/Episode CRUD.
- `/agent/plan-mission`, `/agent/run-session`, `/agent/chat` endpoints backed by `segrada_agents`.
- Postgres with simple schema + Alembic.

### Phase 2 – Productionize

- Real auth (JWT or provider integration).
- Redis caching for session/agent state (if needed).
- OTEL tracing & richer logging.
- Rate-limiting and better error surfaces.

### Phase 3 – Multi-surface and social

- Surfaced-specific tuning (Focus Dock vs Sideglyph vs Library).
- Event-driven analytics & dashboards.
- Squad/pod features in missions, with corresponding APIs.
