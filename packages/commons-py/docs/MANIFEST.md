# `segrada_commons` Manifest

_(Common spine for Segrada / Out-of-Scope Python services)_

## 0. One-sentence identity

> **`segrada_commons` is the small, boring, rock-solid toolkit that every Python app in the mono-repo can depend on: shared types, config, errors, logging, and infra helpers — but no app-specific brain.**

---

## 1. Role in the monorepo

### 1.1 What it’s for

`segrada_commons` exists to:

- Give **apps** (`apps/backend`, future workers) and **packages** (`packages/agents`, etc.) a **shared foundation**.
- Avoid copy-pasting:
  - base Pydantic models
  - config patterns
  - error shapes
  - logging / telemetry setup
  - simple time / id / infra helpers

- Keep this stuff **decoupled from any single service** so you can evolve backend & agents independently.

### 1.2 Who depends on it

Intended consumers:

- `packages/agents` (Glyph/other agents)
- `apps/backend` (FastAPI)
- Future:
  - async workers
  - CLI utilities
  - analytics / batch jobs

Everything else can _import from commons_, but commons **never imports from them.**

---

## 2. Design principles

1. **Cross-cutting only**
   If it isn’t used (or clearly going to be used) by **multiple** packages/apps, it doesn’t live here.

2. **Framework-neutral**
   No FastAPI, no LangGraph, no SQLAlchemy models tied to a single DB schema. Commons describes patterns and primitives, not whole services.

3. **Stable contracts, slow change**
   Types and helpers here should be the ones you’re comfortable locking in for a while (IDs, error envelopes, config shapes).

4. **Thin layers, no business logic**
   It provides glue (base models, helpers), not behavior like “plan a mission” or “run a session.”

5. **No junk drawer**
   If something feels like “misc util,” it probably belongs in the local app until it graduates.

---

## 3. What belongs in `segrada_commons`

### 3.1. Core types & identifiers

- Global IDs and type aliases:
  - `UserId`, `MissionId`, `EpisodeId`, etc. as simple wrappers or aliases.
  - ID generation helpers (ULID/UUID) so all services use the same pattern.

- Global enums that are truly shared:
  - `SurfaceType` (`FOCUS_DOCK`, `OUTORA_LIBRARY`, `SIDEGLYPH`)
  - Any other cross-app “universe constants.”

**Why here?** So agents, backend, and workers all speak the same language.

---

### 3.2. Base models & error contracts

- `BaseSchema`: Pydantic base with your standard config:
  - strictness, json encoders, `.model_dump()` defaults, etc.

- Error primitives:
  - `ErrorCode` enum (e.g. `VALIDATION_ERROR`, `NOT_FOUND`, `PERMISSION_DENIED`, `RATE_LIMITED`, …)
  - `ServiceError` exception for internal use.
  - `ErrorPayload` model for API responses.

**Why here?** Every service should expose errors in the same shape and handle them the same way.

---

### 3.3. Config & environment loading

- `BaseSettings` / `AppSettings` pattern:
  - env var loading, `.env` handling, prefixing, type-safe config.

- Shared config fragments:
  - `OpenAIConfig` / `LLMConfig`
  - `DatabaseConfig`
  - `TelemetryConfig` (logs + tracing)

- Small helpers for building configs in tests (e.g. `build_test_settings()`).

**Why here?** So `backend` and `agents` can agree on how to configure LLMs, DBs, etc., without importing each other.

---

### 3.4. Logging & telemetry primitives

- `get_logger(name)` with:
  - structured logging (JSON or consistent format),
  - standard fields (request id, user id, trace id).

- Thin wrappers around tracing:
  - e.g. `start_span("glyph.plan_mission", attrs={...})`

- Context utils:
  - correlation IDs in `contextvars` (so logs from agents & backend line up).

**Why here?** You want consistent logs/traces across every process.

---

### 3.5. Time & date utilities

- `now_utc()`, `parse_iso()`, `to_user_timezone(dt, tz)`.
- Helpers common to missions/blocks but not Glyph-specific:
  - `day_range_for(dt, tz)`,
  - `week_start(dt, tz)`, etc.

**Why here?** Time math is error-prone; better to standardize once.

---

### 3.6. Lightweight infra helpers

Only the generic stuff:

- DB/Redis clients factories (no models/migrations):
  - `create_async_engine(config: DatabaseConfig)`
  - `create_redis_pool(config: RedisConfig)`

- Background task helper (if you standardize on any pattern).

**Why here?** To keep each app from reinventing boilerplate connection code.

---

### 3.7. Shared event/message contracts (optional but useful)

If you’re going to have async workers / event pipelines:

- Base event envelope:
  - `EventEnvelope` (id, type, created_at, payload).

- Common events used across systems:
  - `MissionCreatedEvent`
  - `BlockCompletedEvent`
  - `EpisodeWrittenEvent`

**Why here?** Producers (backend/agents) and consumers (workers/analytics) need to share the same schemas.

---

## 4. What does _not_ belong

To keep things clean:

- **No Glyph/Out-of-Scope domain models** (Missions, Blocks, Episodes, etc.) _for now_
  → they live in `segrada_agents.schemas`. If later multiple services use them verbatim, you can promote them.

- **No service-specific repo or ORM code**
  → SQLAlchemy models and repos stay in their respective services.

- **No framework objects**:
  - No FastAPI `APIRouter`, no LangGraph `StateGraph` here.
  - commons can export helpers that those frameworks use, but not the frameworks themselves.

- **No “only one caller” utilities**
  → leave those in `backend` or `agents` until they clearly need to be shared.

---

## 5. Dependency & layering rules

- `segrada_commons` **may not** depend on:
  - `segrada_agents`
  - `backend`
  - Any other app/package in the monorepo

- It **may** depend on:
  - standard library
  - Pydantic / pydantic-settings
  - logging, typing, etc.
  - minimal infra libs if truly generic (e.g. SQLAlchemy engine creation, Redis client)

Everything else should sit “above” commons and import downward.

---

## 6. Evolution plan

### Phase 1 – “Core spine”

- Implement:
  - `BaseSchema`, `ServiceError`, basic `ErrorCode`
  - `BaseSettings` + `OpenAIConfig` / `DatabaseConfig`
  - `get_logger`, `now_utc`, ID helper

- Wire both `backend` and `segrada_agents` to use these.

### Phase 2 – “Shared events & infra”

- Define event envelopes & a small set of foundational events.
- Add DB/Redis client helpers.
- Move any clearly duplicated time/config/error code from existing apps into commons.

### Phase 3 – “Promotion of stable domain types”

- Once some domain models are **clearly used by multiple projects**, promote selectively:
  - e.g., a generic `StudySurface`, `SurfaceType`, or cross-project `UserContext`.

- Keep the rule: promote only when you want to commit to them as cross-system contracts.
