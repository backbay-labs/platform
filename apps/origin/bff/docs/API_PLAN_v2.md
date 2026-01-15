# API v2 – Implementation Plan (Bun/Elysia + Prisma)

**Status:** Draft  
**Owner:** Platform/API  
**Scope:** `apps/api` BFF – Bun/Elysia service backed by Supabase Postgres (Prisma)  
**Inputs:** `DATA_MODEL_v2.md`, `API_ARCH_v2.md`, `MANIFEST.md`

This plan translates the v2 data model and architecture into concrete implementation phases for the API. It assumes:

- Supabase Postgres remains the source of truth for auth + data.
- Prisma is the ORM layer for `apps/api`.
- The Out-of-Scope app and future clients talk to this service over `/api/v1/*`.
- We migrate incrementally without breaking existing v1 consumers.

---

## 1. Goals & Non‑Goals

### 1.1 Goals

- Align the API codebase with the **module-first** architecture:
  - `modules/{content, mission, practice, progress, agent, auth, system, user}`.
  - Shared `app/` and `core/` layers for routing, auth, logging, and DB.
- Implement the **v2 data model**:
  - Topics, tags, missions + mission items, scheduled blocks.
  - Event stream, streaks, milestones.
  - Agent conversations, LLM calls, AI recommendations.
- Provide **clean, versioned HTTP surfaces**:
  - `/api/v1/content`, `/api/v1/missions`, `/api/v1/practice`, `/api/v1/progress`, `/api/v1/agent`, etc.
- Support v1 behavior during migration:
  - Existing routes keep working while new module routes come online.
  - Dual‑write/dual‑read where necessary until v1 fields can be deprecated.

### 1.2 Non‑Goals (for this plan)

- Designing real-time streaming infra beyond Elysia SSE/WS (LiveKit, etc.).
- Implementing all admin/content‑authoring CRUD in v2.
- Implementing every social/group feature (pods, leaderboards) up front.
- Changing Supabase auth; we only consume its JWTs/JWKS.

---

## 2. Current State vs Target

### 2.1 Current (v1)

- Flat routes under `src/routes`:
  - `tutor.ts`, `study.ts`, `practice.ts`, `progress.ts`, `study-plan.ts`, `auth.ts`, `health.ts`, `proxy.ts`, `websocket.ts`.
- No `app/` or `core/` directories yet; middleware and env live under `src/lib`.
- Prisma schema reflects the v1 data model:
  - `StudyPlan` with `domainIds` / `objectiveIds`.
  - Existing `LearningObjective`, `Question`, `PracticeSession`, `Answer`, `ProgressEntry`, `TutorConversation`, `TutorMessage`, etc.
- Out-of-Scope and other clients call v1 routes directly (e.g., `/api/v1/study/*`, `/api/v1/tutor/*`, `/api/v1/practice/*`).

### 2.2 Target (v2)

Per `API_ARCH_v2.md` and `MANIFEST.md`:

- Code layout:
  - `src/app/*` – bootstraps Elysia, global plugins, and mounts module routers.
  - `src/core/*` – db, logger, auth, errors, shared types.
  - `src/modules/*` – domain modules (`content`, `mission`, `practice`, `progress`, `agent`, `auth`, `user`, `system`).
  - `src/lib/*` – env + HTTP/middleware helpers (thin layer).
- Data model:
  - New entities: `Topic`, `Tag`, `PlanDomain`, `PlanObjective`, `MissionItem`, `ScheduledBlock`, `Event`, `Streak`, `Milestone` + `UserMilestone`, `LLMCall`, `AIRecommendation`, optional `Group`/`GroupMembership`.
  - Extended entities: `LearningObjective.topicId`, richer `StudyPlan`/mission fields, `PracticeSession` links, enriched `TutorConversation` context.
- Route surface (all under `/api/v1`):
  - Content: `GET /content/*` (domains, topics, objectives, questions, resources).
  - Mission: `GET/POST/PATCH /missions`, mission items, `/schedule/blocks`.
  - Practice: sessions, answers (as in `API_ARCH_v2.md`).
  - Progress: overview, domain/objective metrics, streaks, milestones.
  - Agent: conversations, messages (with SSE/WS optional), recommendations.

---

## 3. Cross‑Cutting Work

These tasks support all phases and should be started early.

### 3.1 Auth & Request Context

- Implement `core/auth.ts`:
  - Verify Supabase JWT using `jose` + Supabase JWKS.
  - Attach a typed `userContext` (`userId`, roles, tenant info if any) to each request.
- Ensure all module routes rely on this shared context instead of ad‑hoc user parsing.

### 3.2 Core Infrastructure

- Add `src/app/index.ts`, `plugins.ts`, `routes.ts`:
  - Create Elysia app.
  - Register common plugins: swagger, cors, logger, metrics, rate limit, auth.
  - Mount module routers under `/api/v1`.
- Add `src/core/db.ts` (Prisma client), `logger.ts`, `errors.ts`, `types.ts`.
- Keep `src/lib/env.ts`, `http.ts`, `middleware.ts`, `middleware-stack.ts` as thin helpers, gradually migrating logic into `app/` and `core/`.

### 3.3 Testing & Tooling

- Define a test harness for routes/services (e.g., Bun test or Vitest) with:
  - In‑memory DB or isolated Postgres schema.
  - Fixture loaders for core models (user, domain, topic, objective, question).
- Ensure smoke tests exist for:
  - Health (`/health`), basic auth flow, a small subset of module routes.

---

## 4. Phased Implementation Plan

Each phase can be split into multiple PRs; checklists are approximate and should be updated as we implement.

### Phase 0 – Inventory & Module Scaffolding

**Goal:** Lay the groundwork for the v2 architecture without changing behavior.

- Inventory existing v1 routes and usage:
  - Identify all consumers of `/api/v1/study/*`, `/api/v1/tutor/*`, `/api/v1/practice/*`, `/api/v1/progress/*`, `/api/v1/study-plan/*`.
  - Map each handler to one of the new modules (`content`, `mission`, `practice`, `progress`, `agent`).
- Create `app/` and `core/`:
  - `src/app/index.ts`, `plugins.ts`, `routes.ts`.
  - `src/core/{db.ts, logger.ts, auth.ts, errors.ts, types.ts}`.
- Introduce `modules/` directories:
  - `modules/user`, `modules/content`, `modules/mission`, `modules/practice`, `modules/progress`, `modules/agent`, `modules/auth`, `modules/system`.
  - Add stub `*.routes.ts`, `*.service.ts`, `*.repository.ts`, `*.dto.ts` for each.
- Wire `server.ts` to use `app/index.ts`:
  - Ensure existing `src/routes/index.ts` is still mounted for now.
  - Optionally route `/health`, `/docs`, `/metrics`, `/ws` via `modules/system`.

**Exit:** The app boots via `app/index.ts` and exposes the same v1 route behavior, plus a skeleton module layout ready for v2 work.

---

### Phase 1 – Additive Schema (Data Model v2 Phase 1)

**Goal:** Introduce v2 tables/columns via Prisma without breaking v1 flows.

- Update `prisma/schema.prisma` to add:
  - `Topic`, `Tag` (+ junction tables to Topic/Objective/Question/Resource as needed).
  - `PlanDomain`, `PlanObjective`.
  - `MissionItem` (or `PlanItem`) and `ScheduledBlock`.
  - `Event`, `Streak`, `Milestone`, `UserMilestone`.
  - `LLMCall`, `AIRecommendation`.
  - (Optional) `Group`, `GroupMembership` for pods/cohorts.
- Extend existing models:
  - `LearningObjective` → add `topicId`, lifecycle flags (`isArchived`, etc.).
  - `StudyPlan` → mission fields (`mode`, `season`, intensity/priority, target outcomes).
  - `PracticeSession` → link to `ScheduledBlock` and mission/mission item.
  - `TutorConversation` → `intent`, `mode`, and optional context IDs (`topicId`, `objectiveId`, `studyPlanId`, `practiceSessionId`).
- Migrations:
  - Generate and apply Prisma migrations against Supabase via pooler.
  - Update `DATABASE.md` with new models and relationships.

**Exit:** v2 schema objects exist alongside v1 fields; no read paths or business logic depend on them yet.

---

### Phase 2 – Content & Mission Module Surfaces

**Goal:** Expose read‑only content and missions via the new module structure while keeping v1 routes alive.

#### 2.1 Content module

- Implement `modules/content/content.repository.ts` using Prisma:
  - Domain, Topic, LearningObjective, Question, Resource, Tag.
- Implement `modules/content/content.service.ts`:
  - Fetch domains with basic metadata.
  - Fetch topics by `domainId`.
  - Fetch objectives by `topicId`/`domainId`.
  - Fetch questions/resources filtered by objective/topic/difficulty/tags.
- Implement `modules/content/content.dto.ts` with `t.*` schemas for:
  - List/filter params.
  - Response shapes (domain/topic/objective summaries).
- Implement `modules/content/content.routes.ts`:
  - `GET /api/v1/content/domains`
  - `GET /api/v1/content/topics`
  - `GET /api/v1/content/topics/:id`
  - `GET /api/v1/content/objectives`
  - `GET /api/v1/content/questions`
  - `GET /api/v1/content/resources`
- Keep any v1 content endpoints temporarily:
  - If `study.ts` exposes content, keep it as a passthrough to the new service.

#### 2.2 Mission module

- Implement `modules/mission/mission.repository.ts`:
  - `StudyPlan` as mission, `PlanDomain`, `PlanObjective`, `MissionItem`, `ScheduledBlock`.
- Implement `modules/mission/mission.service.ts`:
  - CRUD for missions for the current user.
  - Attach/detach domains/objectives via join tables.
  - CRUD for mission items and scheduled blocks.
- Implement `modules/mission/mission.dto.ts` and `mission.routes.ts`:
  - Missions:
    - `GET/POST /api/v1/missions`
    - `GET/PATCH /api/v1/missions/:id`
    - (Optional) duplicate/archive endpoints.
  - Mission items:
    - `GET /api/v1/missions/:id/items`
    - `POST /api/v1/missions/:id/items`
    - `PATCH /api/v1/mission-items/:itemId`
  - Scheduled blocks:
    - `GET/POST/PATCH/DELETE /api/v1/schedule/blocks`
- Adapter layer:
  - Update existing `study-plan.ts` / `study.ts` routes to call `mission.service` internally, maintaining v1 payloads where necessary.

**Exit:** v2 `/content` and `/missions` surfaces are live and backed by the new schema, while v1 routes continue to function via adapter layers.

---

### Phase 3 – Practice Module + Event Stream

**Goal:** Centralize practice logic in the `practice` module and start emitting Events.

- Implement `modules/practice/practice.repository.ts`:
  - Prisma access for `PracticeSession`, `Answer`, `Event`.
- Implement `modules/practice/practice.service.ts`:
  - Start/complete/abandon sessions.
  - Attach sessions to missions, mission items, and scheduled blocks when IDs are present.
  - Record answers (correctness, time spent, hints used).
  - Emit `Event` records for:
    - `SESSION_STARTED`, `SESSION_COMPLETED`, `SESSION_ABANDONED`.
    - `QUESTION_ANSWERED`, `HINT_USED`, etc.
- Implement `modules/practice/practice.dto.ts` and `practice.routes.ts` as per `API_ARCH_v2.md`:
  - `POST /api/v1/practice/sessions`
  - `GET /api/v1/practice/sessions/:id`
  - `PATCH /api/v1/practice/sessions/:id/complete`
  - `PATCH /api/v1/practice/sessions/:id/abandon`
  - `POST /api/v1/practice/sessions/:id/answers`
  - `GET /api/v1/practice/sessions/:id/answers`
- Wire existing `routes/practice.ts` and any `study.ts` practice flows:
  - Make them thin wrappers around `practice.service`.
  - Ensure no duplicated logic remains in route files.

**Exit:** Practice logic lives in `modules/practice`, events are written for key actions, and v1 practice surfaces remain stable.

---

### Phase 4 – Progress Module (Metrics, Streaks, Milestones)

**Goal:** Build read‑only progress surfaces on top of Events + ProgressEntries + Streaks + Milestones.

- Implement `modules/progress/progress.repository.ts`:
  - Read `ProgressEntry`, `Streak`, `Milestone`, `UserMilestone`, and optionally `Event` for on‑the‑fly aggregations.
- Implement `modules/progress/progress.service.ts`:
  - Compute overview metrics (questions answered, time, accuracy, streak summaries).
  - Per‑domain and per‑objective views.
  - List streaks and milestones for a user.
- Implement `modules/progress/progress.dto.ts` and `progress.routes.ts`:
  - `GET /api/v1/progress/overview`
  - `GET /api/v1/progress/domains`
  - `GET /api/v1/progress/objectives`
  - `GET /api/v1/progress/streaks`
  - `GET /api/v1/progress/milestones`
- Optionally deprecate or adapt existing `routes/progress.ts`:
  - Replace internal logic with calls into `progress.service`.

**Exit:** v2 progress endpoints are available and backed by the event stream + progress tables, ready to power dashboards and HUD views.

---

### Phase 5 – Agent Module (Tutor → Agent)

note: it looks like this rename as already been addressed. so we can proceed with the full agent module in this phase

**Goal:** Migrate from `tutor` terminology to `agent`, add LLMCall and AIRecommendation, and expose v2 agent surfaces.

- Implement `modules/agent/agent.repository.ts`:
  - `TutorConversation`/`TutorMessage` models (later renamed via Prisma).
  - `LLMCall`, `AIRecommendation`.
- Implement `modules/agent/agent.service.ts`:
  - Start conversations with intent + context (mission, topic, session).
  - Append messages; orchestrate LLM calls and tool invocations.
  - Persist LLM calls (tokens, latency, tools) to `LLMCall`.
  - Create `AIRecommendation` records when structured actions are proposed (missions, items, schedules).
- Implement `modules/agent/agent.dto.ts` and `agent.routes.ts`:
  - Conversations: `GET/POST/GET/:id/PATCH` under `/api/v1/agent/conversations`.
  - Messages: `GET/POST /api/v1/agent/conversations/:id/messages` with optional SSE/WS streaming.
  - Recommendations: `GET /api/v1/agent/recommendations`, `POST /api/v1/agent/recommendations/:id/accept`, `POST /api/v1/agent/recommendations/:id/reject`.
- Integrate with `mission.service` and `practice.service`:
  - Accepting a recommendation calls mission/practice services to apply changes.
- Adapt existing `routes/tutor.ts`:
  - Either:
    - Re‑implement as thin wrappers around `agent.routes.ts` (preserving legacy paths for a transition period), or
    - Deprecate and remove once clients are migrated to `/api/v1/agent/*`.

**Exit:** Agent flows use the v2 models and routes; tutor terminology is removed from the HTTP surface (and later from models).

---

### Phase 6 – Cleanup, Deprecation & Hardening

**Goal:** Retire v1 fields/routes, tighten types, and solidify observability.

- Schema cleanup:
  - Stop writing to `StudyPlan.domainIds` / `StudyPlan.objectiveIds` once all reads use `PlanDomain`/`PlanObjective`.
  - Optionally drop or soft‑deprecate old columns after verifying no remaining usage.
  - Normalize string enums (where safe) at Prisma/DB level for high‑value fields (e.g., mission mode/season, event type).
- Route cleanup:
  - Remove legacy `routes/study.ts`, `routes/tutor.ts`, and duplicate practice/progress endpoints once clients are migrated.
  - Ensure `routes/index.ts` mounts only module routers via `app/routes.ts`.
- Observability:
  - Add structured logging for:
    - Practice events (session start/complete, answer errors).
    - Agent flows (LLM failures, recommendation creation).
  - Expand Prometheus metrics:
    - Per‑module request counts and latencies.
    - Error rates.
- Performance:
  - Enable compression for JSON/SSE responses.
  - Review Event volume and consider retention/archival strategy if needed.

**Exit:** v2 architecture and data model are the default; v1 code paths and fields are either removed or clearly deprecated.

---

### Phase 7 – Optional: Social & Advanced AI

**Goal:** Layer in group/pod features and richer AI flows once the core v2 stack is stable.

- Social:
  - Implement `Group` and `GroupMembership` as per `DATA_MODEL_v2.md`.
  - Add minimal group APIs (create/join/list, basic metrics).
  - Tie group sessions into `PracticeSession` and `Event`.
- Advanced AI:
  - Use `AIRecommendation` to power “generate a mission for this week” flows end‑to‑end.
  - Experiment with different agent intents/modes and evaluate via `LLMCall` + `Event` metrics.

**Exit:** API is ready for pods/cohorts and more sophisticated agent‑driven experiences, built on top of the solid v2 foundation.

---

## 5. Coordination & Rollout Notes

- **Feature flags:** Use simple flags (env or DB‑backed) to gate:
  - Missions v2 (mission items, schedule).
  - Agent v2 routes.
  - Progress v2 dashboards.
- **Client migration:** For the Out-of-Scope app and other clients:
  - Introduce new SDK helpers or `lib/api` wrappers that target v2 endpoints.
  - Migrate one surface at a time (practice → missions → progress → agent).
- **Backwards compatibility:** Keep legacy routes alive and backed by v2 services for at least one release cycle before removal.

This plan should evolve alongside implementation; update checklists and phase descriptions in this file as we land PRs and refine the design.
