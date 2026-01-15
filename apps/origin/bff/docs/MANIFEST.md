Here’s an updated manifest you can drop in (replaces your current `MANIFEST.md`). I’ve:

- Removed “tutor” and “study” terminology.
- Renamed those domains to **agent** and **practice**.
- Updated the route map and examples to match the new module layout we sketched.

---

# Segrada Medica — **API Manifest** (Bun + Elysia + Supabase + Prisma)

**Owner:** Platform/API
**Status:** Draft v0.2 (agent + practice naming, module-first layout)
**Runtime:** Bun (latest stable), TypeScript
**Framework:** Elysia
**DB:** Supabase Postgres (via Prisma ORM)

---

## 1) Purpose

A fast, typed, streaming-first HTTP API that powers agents, missions, practice, auth, and progress—built on Bun’s high-performance runtime and Elysia’s type-safe routing. Prisma talks to Supabase Postgres with safe pooling for scale.

The API is **domain-first**:

- **content** – domains, topics, objectives, questions, resources
- **mission** – missions (study plans), mission items, scheduled blocks
- **practice** – practice sessions, answers, learning events
- **progress** – metrics, streaks, milestones
- **agent** – conversations, LLM calls, recommendations
- plus **user, auth, system** (health, websockets, proxy, etc.)

---

## 2) Repo Shape (current + planned)

```txt
api/
  src/
    app/
      index.ts        # createApp(): build Elysia instance
      plugins.ts      # global plugins & middleware
      routes.ts       # mounts all module routers under /api/v1
    core/
      db.ts           # Prisma client + DB helpers
      logger.ts       # logging
      auth.ts         # JWT/JWKS, current-user extraction
      errors.ts       # domain errors → HTTP
      types.ts        # shared types (UserContext, etc.)
    lib/
      env.ts          # zod/TypeBox-validated config
      http.ts         # HTTP helpers (responses, SSE helpers)
      middleware.ts   # legacy helpers (gradually migrate into app/plugins)
      middleware-stack.ts
    modules/
      user/
        user.routes.ts
        user.service.ts
        user.repository.ts
        user.dto.ts
      content/        # domains, topics, objectives, questions, resources
        content.routes.ts
        content.service.ts
        content.repository.ts
        content.dto.ts
      mission/        # missions (study plans), mission items, schedule blocks
        mission.routes.ts
        mission.service.ts
        mission.repository.ts
        mission.dto.ts
      practice/       # practice sessions, answers, events
        practice.routes.ts
        practice.service.ts
        practice.repository.ts
        practice.dto.ts
      progress/       # progress entries, streaks, milestones
        progress.routes.ts
        progress.service.ts
        progress.repository.ts
        progress.dto.ts
      agent/          # conversations, messages, LLM calls, recommendations
        agent.routes.ts
        agent.service.ts
        agent.repository.ts
        agent.dto.ts
      auth/
        auth.routes.ts
        auth.service.ts
        auth.dto.ts
      system/         # health, websocket, proxy, admin
        health.routes.ts
        websocket.routes.ts
        proxy.routes.ts
        system.dto.ts
    server.ts         # boot (imports app/index.ts)

  prisma/
    schema.prisma
    migrations/
      ...

  Dockerfile
  Dockerfile.dev
  tsconfig.json
  package.json
  moon.yml
```

> **Note:** Older flat routes like `study.ts` and `tutor.ts` are being migrated into the `modules/` structure. The naming there is now **practice** (not “study”) and **agent** (not “tutor”).

---

## 3) Core Stack & Key Libraries

- **Elysia** – HTTP framework with TypeBox-based validation (`t`) and E2E typing.
- **Eden Treaty** – type-safe client for internal calls & tests.
- **Swagger/OpenAPI** – `@elysiajs/swagger` for live docs.
- **CORS** – `@elysiajs/cors`.
- **WebSockets** – `@elysiajs/websocket` for realtime.
- **Streaming** – native generator/`ReadableStream` & `sse()` style helpers for token streams.
- **Metrics** – Prometheus middleware (`elysia-prometheus-metrics`).
- **Logging** – Pino-based logger plugin (`@bogeychan/elysia-logger`) or custom adapter.
- **Rate limiting** – `elysia-rate-limit` (lightweight).
- **Compression** – `elysia-compress` (br/gzip/deflate).
- **OpenTelemetry** – official Elysia OTel plugin (optional).
- **Prisma + Supabase Postgres** – ORM with pooled connections.
- **JWT verification** – `jose` with Supabase JWKS (asymmetric JWTs).

(Links and references can stay the same as original doc; omitted here for brevity.)

---

## 4) Database & Connections (Supabase + Prisma)

- Use **Supabase pooler** (Supavisor) for the API.
  - Runtime connection (via pooler, no prepared statements):
    - `DATABASE_URL=postgres://...:6543/postgres?pgbouncer=true`

  - Direct connection for migrations/generate:
    - `DIRECT_DATABASE_URL=postgres://...:5432/postgres`

- Prisma works with Bun; some CLI bits may still use Node for tooling.
- Optional: **Prisma Accelerate** if cross-region scale is needed later.

---

## 5) Auth Strategy (Supabase)

- Clients send `Authorization: Bearer <jwt>`.
- API verifies via **JOSE** against Supabase **JWKS** (`/auth/v1/.well-known/jwks.json`).
- Extract claims needed for:
  - `userId` (`sub`)
  - roles (`role`), etc.

- Attach a `user` / `userContext` object to each request in Elysia.

---

## 6) Elysia App Composition

### 6.1. Plugins enabled at boot

In `src/app/plugins.ts` / `src/app/index.ts`:

- `swagger()` with project name and auth header example.
- `cors({...})` with strict allowlist.
- Logger middleware (pino) with request id & duration.
- Rate limiter (IP + user id buckets).
- Prometheus metrics (`/metrics`).
- (Optional) `@elysiajs/static` for public assets.
- (Optional) OpenTelemetry spans for handlers & Prisma.

### 6.2. Validation & Types

- Use `t.*` schemas on `params/query/body/headers/response`:
  - Single source of truth for runtime validation, TS types, and OpenAPI.

- Each module has `*.dto.ts`:
  - Request DTOs: `CreateMissionInput`, `StartSessionInput`, etc.
  - Response DTOs: `MissionDetailResponse`, `PracticeSessionSummary`, etc.

### 6.3. Streaming

- For agent token streaming, return SSE responses:
  - Use a helper (e.g. `sse()`/generator wrapper) that sets `text/event-stream`.
  - Stream tokens as they arrive from the LLM.

### 6.4. WebSockets

- `app.ws('/ws', { open, message, close })` for:
  - Agent streaming (optional alt to SSE).
  - Future presence/pod signaling and real-time dashboards.

---

## 7) Example Boot (abridged)

```ts
// src/server.ts
import { Elysia } from "elysia";
import { swagger } from "@elysiajs/swagger";
import { cors } from "@elysiajs/cors";
import { logger } from "@bogeychan/elysia-logger";
import metrics from "elysia-prometheus-metrics";
import { rateLimit } from "elysia-rate-limit";
import { buildAuth } from "./core/auth";
import { registerRoutes } from "./app/routes";

export const app = new Elysia()
  .use(swagger({ path: "/docs" }))
  .use(
    cors({
      origin: ["https://app.segrada.ai"],
      credentials: true,
    })
  )
  .use(logger())
  .use(metrics())
  .use(
    rateLimit({
      points: 60,
      duration: 60,
    })
  )
  .use(buildAuth()) // sets ctx.user from JOSE/JWKS
  .use(registerRoutes) // mounts /api/v1/* and system routes
  .listen(process.env.PORT ?? 3001);
```

---

## 8) Agent Streaming Example (SSE)

```ts
// src/modules/agent/agent.routes.ts
import { Elysia, t } from "elysia";
// assume sse helper in lib/http or similar

export const agentRoutes = new Elysia({ prefix: "/agent" }).post(
  "/stream",
  ({ body, user, set }) => {
    set.headers["Content-Type"] = "text/event-stream";
    set.headers["Cache-Control"] = "no-cache";
    set.headers["Connection"] = "keep-alive";

    return new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();

        // initial event
        controller.enqueue(
          encoder.encode(`event: ready\ndata: {"ok":true}\n\n`)
        );

        // Here you'd call agent.service to get an async token iterator
        for await (const token of someTokenGenerator(body.prompt, user)) {
          const line = `event: token\ndata: ${JSON.stringify(token)}\n\n`;
          controller.enqueue(encoder.encode(line));
        }

        controller.enqueue(encoder.encode(`event: done\ndata: null\n\n`));
        controller.close();
      },
    });
  },
  {
    body: t.Object({
      prompt: t.String(),
      conversationId: t.Optional(t.String()),
      intent: t.Optional(t.String()),
    }),
  }
);
```

(You can swap this to a helper `sse(handler)` pattern if you prefer.)

---

## 9) Routes & Responsibilities (v2)

All “business” routes live under `/api/v1/*`. System routes (health, metrics, websockets) can live at root or `/internal/*`.

### 9.1. System

- `GET /health` – liveness/readiness, DB ping.
- `GET /metrics` – Prometheus metrics (guarded by env).
- `GET /docs` – Swagger UI (dev, optionally gated in prod).
- `GET /ws` – WebSocket entry (agent streams, presence, etc.).

### 9.2. Auth

- `GET /api/v1/auth/session` – validate token and return current user’s basic info.
- `POST /api/v1/auth/exchange` – (optional) helper flows if needed (e.g., Supabase magic link handoff).
- Most auth logic is in middleware; this surface is mostly introspection & DX.

### 9.3. User

- `GET /api/v1/me` – current user profile.
- `PATCH /api/v1/me` – update profile fields.
- `GET /api/v1/me/preferences` – fetch study/UI preferences.
- `PATCH /api/v1/me/preferences` – update preferences (timezone, study mode, etc.).

### 9.4. Content

- `GET /api/v1/content/domains`
- `GET /api/v1/content/topics` – filter by `domainId`.
- `GET /api/v1/content/topics/:id`
- `GET /api/v1/content/objectives` – filter by `topicId` / `domainId`.
- `GET /api/v1/content/questions` – filter by `objectiveId`, `difficulty`, `tags`.
- `GET /api/v1/content/resources` – filter by `topicId`, `objectiveId`, `type`.

(Write/admin routes are future: `POST/PATCH` for content tools, not MVP.)

### 9.5. Mission (Study Plans + Mission Items + Schedule)

- Missions:
  - `GET /api/v1/missions`
  - `POST /api/v1/missions`
  - `GET /api/v1/missions/:id`
  - `PATCH /api/v1/missions/:id`
  - `POST /api/v1/missions/:id/duplicate`
  - (Optional) `POST /api/v1/missions/:id/archive`

- Mission items:
  - `GET /api/v1/missions/:id/items`
  - `POST /api/v1/missions/:id/items`
  - `PATCH /api/v1/mission-items/:itemId`
  - (Optional) `DELETE /api/v1/mission-items/:itemId`

- Scheduled blocks:
  - `GET /api/v1/schedule/blocks`
  - `POST /api/v1/schedule/blocks`
  - `PATCH /api/v1/schedule/blocks/:id`
  - `DELETE /api/v1/schedule/blocks/:id`

### 9.6. Practice (Sessions + Answers + Events)

- Sessions:
  - `POST /api/v1/practice/sessions` – start new session.
  - `GET /api/v1/practice/sessions/:id`
  - `PATCH /api/v1/practice/sessions/:id/complete`
  - `PATCH /api/v1/practice/sessions/:id/abandon`
  - `GET /api/v1/practice/sessions` – list recent sessions for current user.

- Answers:
  - `POST /api/v1/practice/sessions/:id/answers`
  - `GET /api/v1/practice/sessions/:id/answers`

- (Events mostly written internally via services; no public routes initially.)

### 9.7. Progress (Metrics + Streaks + Milestones)

- `GET /api/v1/progress/overview`
  – top-level stats (questions answered, time, accuracy, streaks).

- `GET /api/v1/progress/domains`
  – per-domain mastery, questions, time.

- `GET /api/v1/progress/objectives`
  – per-objective metrics (filter by `domainId` / `topicId`).

- `GET /api/v1/progress/streaks`

- `GET /api/v1/progress/milestones`

(Future: POST/PUT for admin-defined milestones.)

### 9.8. Agent (Conversations + Messages + Recommendations)

- Conversations:
  - `GET /api/v1/agent/conversations`
  - `POST /api/v1/agent/conversations`
    – start new agent conversation with `intent` + optional context (`missionId`, `topicId`, etc.).
  - `GET /api/v1/agent/conversations/:id`
  - `PATCH /api/v1/agent/conversations/:id`
    – rename, change status (active/archived), adjust intent.

- Messages:
  - `GET /api/v1/agent/conversations/:id/messages`
  - `POST /api/v1/agent/conversations/:id/messages`
    - Accepts user message.
    - Triggers LLM call + returns assistant message.
    - Optionally uses SSE/WS for token streaming.

- Recommendations:
  - `GET /api/v1/agent/recommendations`
  - `POST /api/v1/agent/recommendations/:id/accept`
    - Applies plan changes via mission service.

  - `POST /api/v1/agent/recommendations/:id/reject`

### 9.9. Proxy

- `/api/v1/proxy/*` – optional layer for controlled outbound calls to model providers or tools.
  - Everything proxied is audited and rate-limited.
  - Could be used by `agent.service` internally instead of client-side calls.

---

## 10) Performance & Reliability

- **Bun-native streaming** for SSE and large responses.
- **Compression**: auto-compress JSON/text/stream when client advertises `br/gzip`.
- **Connection pooling**: Supabase pooler + `pgbouncer=true`.
- **Metrics**: Prometheus histograms for request duration and per-route counts.
- **Backpressure**: SSE generators should `await` token sources; WS send queues should be bounded.
- **Rate limiting**: per-IP + per-user buckets; health/docs/metrics are treated specially.

---

## 11) Security

- JWT verify via JWKS (JOSE) with cache; never trust claims blindly.
- CORS allowlist for app domains; minimal wildcard usage.
- Validation on all incoming payloads (`t.*` schemas).
- No secrets in logs; scrub tokens and PII.
- Swagger gated in non-dev environments if necessary.
