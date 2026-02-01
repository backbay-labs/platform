# API Architecture v2 – Naming Update (Agent + Practice)

## 1. Updated Module Map

We keep the same domain-first structure, just with better names:

```txt
src
├── app
│   ├── index.ts
│   ├── plugins.ts
│   └── routes.ts
│
├── core
│   ├── db.ts
│   ├── logger.ts
│   ├── auth.ts
│   ├── errors.ts
│   └── types.ts
│
├── modules
│   ├── user
│   │   ├── user.routes.ts
│   │   ├── user.service.ts
│   │   ├── user.repository.ts
│   │   └── user.dto.ts
│   │
│   ├── content           // domains, topics, objectives, questions, resources
│   │   ├── content.routes.ts
│   │   ├── content.service.ts
│   │   ├── content.repository.ts
│   │   └── content.dto.ts
│   │
│   ├── mission           // study plans, mission items, scheduled blocks
│   │   ├── mission.routes.ts
│   │   ├── mission.service.ts
│   │   ├── mission.repository.ts
│   │   └── mission.dto.ts
│   │
│   ├── practice          // practice sessions, answers, events
│   │   ├── practice.routes.ts
│   │   ├── practice.service.ts
│   │   ├── practice.repository.ts
│   │   └── practice.dto.ts
│   │
│   ├── progress          // progress entries, streaks, milestones
│   │   ├── progress.routes.ts
│   │   ├── progress.service.ts
│   │   ├── progress.repository.ts
│   │   └── progress.dto.ts
│   │
│   ├── agent             // conversations, messages, LLM calls, recommendations
│   │   ├── agent.routes.ts
│   │   ├── agent.service.ts
│   │   ├── agent.repository.ts
│   │   └── agent.dto.ts
│   │
│   ├── auth
│   │   ├── auth.routes.ts
│   │   ├── auth.service.ts
│   │   └── auth.dto.ts
│   │
│   └── system            // health, proxy, websockets, admin
│       ├── health.routes.ts
│       ├── websocket.routes.ts
│       ├── proxy.routes.ts
│       └── system.dto.ts
│
├── lib
│   ├── env.ts
│   ├── http.ts
│   ├── middleware.ts
│   └── middleware-stack.ts
│
└── server.ts
```

Mapping from old naming:

- `tutor.ts` → `modules/agent/agent.routes.ts`
- `study.ts` + current `practice.ts` → merged into `modules/practice/*`

---

## 2. Practice Module (was Study)

**Concept:** The **practice engine** — starting/ending sessions, answering questions, emitting learning events.

### Responsibilities

- Start/complete/abandon **practice sessions**.
- Attach sessions to missions/mission items/scheduled blocks.
- Record **answers** (correctness, time spent, hints used).
- Emit **Events** for downstream analytics & progress.

### Route Surface

All under `/api/v1/practice`:

- Sessions:
  - `POST   /api/v1/practice/sessions`
    - Start a new session (optional missionId, missionItemId, scheduledBlockId).

  - `GET    /api/v1/practice/sessions/:id`
  - `PATCH  /api/v1/practice/sessions/:id/complete`
  - `PATCH  /api/v1/practice/sessions/:id/abandon`

- Answers:
  - `POST   /api/v1/practice/sessions/:id/answers`
    - Payload includes questionId, userAnswer, timeSpent, hintsUsed.

  - `GET    /api/v1/practice/sessions/:id/answers`

- Optional (for debugging/admin):
  - `GET    /api/v1/practice/sessions` (list recent sessions for user)

### Implementation Notes

- `practice.repository.ts`
  - Thin Prisma wrappers for `PracticeSession`, `Answer`, `Event`.

- `practice.service.ts`
  - Core logic:
    - Starting sessions (with context).
    - Computing correctness & session aggregates (score, accuracy).
    - Emitting Events: `SESSION_STARTED`, `QUESTION_ANSWERED`, `SESSION_COMPLETED`, etc.

- `practice.routes.ts`
  - Elysia route handlers:
    - Validate body/query params.
    - Use auth context (userId).
    - Call `practice.service` and return DTOs.

---

## 3. Agent Module (was Tutor)

**Concept:** The **agent interface** — chat, planning, explaining, recommending. All LLM/“tutor” behavior is now just “agents”.

### Responsibilities

- Manage **agent conversations** and messages.
- Call LLMs/tools, log **LLM calls**.
- Generate and surface **AI recommendations** (missions, mission items, schedules).
- Bridge from conversational intent → structured changes (via `mission` / `practice` services).

### Route Surface

All under `/api/v1/agent`:

- Conversations:
  - `GET    /api/v1/agent/conversations`
  - `POST   /api/v1/agent/conversations`
    - Start conversation with `intent`, optional `missionId`, `topicId`, etc.

  - `GET    /api/v1/agent/conversations/:id`
  - `PATCH  /api/v1/agent/conversations/:id` (rename, archive, update intent)

- Messages:
  - `GET    /api/v1/agent/conversations/:id/messages`
  - `POST   /api/v1/agent/conversations/:id/messages`
    - User sends a message; backend:
      - Stores user message.
      - Calls LLM/tools.
      - Stores assistant message + LLMCall(s).
      - Returns assistant message (optionally streamed via WS/SSE).

- Recommendations:
  - `GET    /api/v1/agent/recommendations`
    - List pending recommendations for current user.

  - `POST   /api/v1/agent/recommendations/:id/accept`
    - Applies to missions/schedule via `mission.service`.

  - `POST   /api/v1/agent/recommendations/:id/reject`

(If you want plural naming you could go `/api/v1/agents/...`, but this spec assumes singular “agent” as the umbrella.)

### Implementation Notes

- `agent.repository.ts`
  - Prisma access for:
    - Conversations, messages, LLMCall, AIRecommendation.

- `agent.service.ts`
  - Orchestration layer:
    - Start conversations with context (mission, topic, etc.).
    - Append messages, call LLM client, store results.
    - Create AIRecommendation entities when the agent proposes structured actions.

- `agent.routes.ts`
  - HTTP layer:
    - Auth → `userId`.
    - DTO validation.
    - Calls `agent.service`.

  - For streaming (LiveKit/WebSocket/etc), delegate to `modules/system/websocket.routes.ts` but call into `agent.service` for message handling.

---

## 4. Quick “rename map” for existing routes/files

When you refactor:

- Files:
  - `src/routes/tutor.ts` → `src/modules/agent/agent.routes.ts`
  - `src/routes/study.ts` → merge into `src/modules/practice/practice.routes.ts`
  - Keep `src/routes/practice.ts` logic but move it into `modules/practice`.

- Route prefixes:
  - Old: `/api/v1/tutor/...` → New: `/api/v1/agent/...`
  - Old: `/api/v1/study/...` (and `/api/v1/practice/...`) → New unified: `/api/v1/practice/...`

- Prisma / DB:
  - Model names (`TutorConversation`, `TutorMessage`) can be renamed later to `AgentConversation`, `AgentMessage`, but the API surface can change first without breaking DB.
