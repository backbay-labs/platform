# Out-of-Scope / Segrada Medica

## Data Model v2 – Conceptual Spec & Implementation Plan

**Status:** Draft
**Owner:** Connor
**Applies to:** Supabase Postgres + Prisma
**Scope:** Out-of-Scope / Segrada Medica backend API

---

## 1. Goals & Non-Goals

### 1.1. Goals

1. **Evolve from “flat study app” → “mission-based learning OS”**
   - Support structured missions, steps, and time blocks.
   - Make it trivial to drive the Out-of-Scope UI metaphors (rings, pods, lobbies, etc.).

2. **Turn content into a navigable knowledge graph**
   - Domains → topics → objectives → questions/resources.
   - Reuse content across plans, seasons, and modes.

3. **Capture a rich event stream for analytics and UX**
   - Everything important is an event: sessions, answers, AI calls, milestones.
   - Progress entries and streaks can be derived or incrementally updated.

4. **Make AI and planning first-class**
   - Explicitly model tutor conversations, model usage, tool calls, and AI recommendations.
   - Give the product a clean bridge between “chat” and “structured plan changes”.

5. **Prepare for social & pods without committing yet**
   - Basic primitives for groups, shared missions, and leaderboards.

### 1.2. Non-Goals (for v2)

- Replacing Supabase auth or auth-related tables.
- Implementing every social feature (pods, factions, etc.) at once.
- Real-time/data infra design (e.g., event streaming tech) — this spec is purely relational.

---

## 2. Current State (v1) – Short Summary

Current schema (v1) has:

- **User** with basic profile and preferences.
- **StudyDomain** and **LearningObjective** as the main content hierarchy.
- **Question** for practice items.
- **StudyPlan**, **PracticeSession**, **Answer** as planning & execution.
- **ProgressEntry** for metrics.
- **TutorConversation** and **TutorMessage** for AI chat.
- **AuditLog** for API usage.

Limitations:

- Plans are “bags of IDs” (`domainIds`, `objectiveIds` arrays) with no structure or per-link metadata.
- No notion of **topics** or reusable **resources** beyond questions.
- Progress is tracked as discrete entries but not as a coherent **event stream**.
- AI behavior is tracked only as conversation messages with free-form metadata.
- No natural way to support “missions”, “seasons”, “pods”, or shared activity.

---

## 3. Target Architecture Overview (v2)

At a high level, v2 introduces:

1. **Content Layer**
   - Domains, topics, objectives, questions, resources, tags, content provenance.

2. **Planning & Missions Layer**
   - Missions (study plans), mission items (steps), normalized links to domains/objectives, scheduled blocks, and sessions.

3. **Activity & Progress Layer**
   - Event stream, progress rollups, streaks, milestones.

4. **AI & Tutor Layer**
   - Enriched tutor conversations and messages, LLM calls, AI recommendations.

5. **Social & Collaboration Layer (opt-in)**
   - Groups/pods, group membership, group sessions, group metrics.

6. **System Layer**
   - Audit log (existing), feature flags, experiments, integrations, notifications (optional v2.5+).

---

## 4. Content Layer v2

### 4.1. Study Domains (existing)

**Conceptual role:** Top-level tracks or “lanes” (e.g., Cardiology, Step 1, Board Review).

- Keep `StudyDomain` as the root “lane”.
- Continue to store:
  - `name`, `description`, `color`, `icon`
  - `createdAt`, `updatedAt`

- v2 change: Treat domains primarily as:
  - **Containers** for topics.
  - High-level grouping for analytics.

**Notes:**

- Add indexes if needed on `name` and `createdAt`.
- Optionally add `isArchived` / `archivedAt` to retire domains without deleting them.

---

### 4.2. Topics

**Purpose:** Represent the structured **knowledge graph nodes** inside a domain.

Each Topic:

- Belongs to one `StudyDomain`.
- May have a parent topic (tree-like hierarchy).
- Can be associated with multiple learning objectives and resources.

Core properties (conceptual):

- `id`
- `domainId`
- `title`
- `description` (optional)
- `parentTopicId` (optional, for hierarchy)
- UI hints: `color`, `icon`, `slug` (optional)
- Timestamps: `createdAt`, `updatedAt`
- Lifecycle: `isArchived`, `archivedAt` (optional)

Relations:

- Domain 1 → N Topics.
- Topic 1 → N LearningObjectives.
- Topic 1 → N Resources.
- Topic N ↔ N Tags (see Tags).

**Usage:**

- Use Topics as the main anchor for navigation and filtering (e.g., “show all content for ‘Arrhythmias → Atrial Fibrillation’”).
- Let missions and AI often target topics rather than raw objectives when appropriate.

---

### 4.3. Learning Objectives (existing, refined)

**Purpose:** “Things you can master” hanging off Topics.

Changes for v2:

- Link objectives to Topics directly (instead of only domains).
- Clarify difficulty and expected time.

Core properties additions/refinements:

- `topicId` (instead of / in addition to `domainId`).
- `difficulty` → use an enum conceptually (`BEGINNER`, `INTERMEDIATE`, `ADVANCED`).
- `estimatedHours` (may keep as integer hours or refine later).
- Lifecycle: `isArchived`, `archivedAt` (optional).

Relations:

- Topic 1 → N LearningObjectives.
- Objective 1 → N Questions.
- Objective can still be associated to Domain indirectly through Topic.

---

### 4.4. Question (existing, refined)

**Purpose:** Core practice items (vignettes, MCQs, etc).

v2 adjustments:

- Maintain `objectiveId` link.
- Clarify `type` and `difficulty` as conceptual enums:
  - `type`: `MULTIPLE_CHOICE`, `TRUE_FALSE`, `SHORT_ANSWER`, `ESSAY`, `CASE_STEP`, etc.
  - `difficulty`: `EASY`, `MEDIUM`, `HARD`.

- Keep `options`, `correctAnswer`, `explanation`, `tags`.
- Add a link to topic(s) **indirectly** via Objectives, but optionally also:
  - A direct `primaryTopicId` for quicker filtering.

Provenance & versioning (see 4.7).

---

### 4.5. Resource

**Purpose:** Generalized learning objects beyond questions.

A Resource can be:

- Reading (article, guideline, textbook chapter).
- Flashcard (front/back).
- Clinical case / vignette.
- Video / audio.
- External link.

Core properties:

- `id`
- `type` (conceptual enum: `QUESTION`, `FLASHCARD`, `CASE`, `READING`, `VIDEO`, `IMAGE`, `LINK`, etc.)
- `title`
- `description` (short summary)
- `uri` or `contentRef` (where the content lives: internal content, URL, or reference id)
- `metadata` (for format-specific details — page ranges, sections, etc.)
- `createdAt`, `updatedAt`
- `sourceType` (e.g. `AI_GENERATED`, `HUMAN_CURATED`, `IMPORTED`)
- `authorUserId` (optional; can be null for system/AI)

Relations:

- Topic N ↔ N Resources.
- LearningObjective N ↔ N Resources.
- Question may either:
  - Be a separate model linked into Resource, or
  - Be represented as a Resource of type `QUESTION` (implementation choice kept open).

---

### 4.6. Tags

**Purpose:** Cross-cutting labels for filtering, recommendations, and analytics.

Core properties:

- `id`
- `name`
- `description` (optional)
- `slug` (optional for URLs)
- `createdAt`

Relations:

- Many-to-many between Tag and:
  - Topic
  - LearningObjective
  - Resource
  - Question (if kept separate)

Usage examples:

- `cardiomyopathy`, `ekg`, `ethics`, `pharm`, `renal`.

---

### 4.7. Content Versioning & Provenance (optional v2.5+)

**Purpose:** Track evolution of questions/resources and their origins.

Conceptual model:

- `ContentItem` – stable identity for semantically “the same” question/resource.
- `ContentVersion` – specific version with fields like `questionText`, `options`, `explanation`, etc.
- Questions/Resources refer to `ContentItem` and current `ContentVersion`.

Alternatively (simpler):

- Keep Questions/Resources as-is and:
  - Add a `version` number.
  - Add an optional `previousVersionId` field for “back-links”.
  - Use `metadata` for provenance.

---

## 5. Missions & Planning Layer

### 5.1. Study Plan → Mission

**Conceptual rename:** Treat `StudyPlan` as a **Mission**, even if model name stays `StudyPlan` for compatibility.

**Purpose:** A structured mission the user undertakes (e.g., “Crush Cardio in 4 weeks”).

Enhancements:

- Remove / deprecate `domainIds` and `objectiveIds` arrays.
- Replace with normalized links:
  - `PlanDomain` (Plan ↔ Domain).
  - `PlanObjective` (Plan ↔ LearningObjective).

Additional mission properties:

- `mode` (e.g., exam prep, foundational, maintenance).
- `season` (e.g., `STUDY`, `SHIP`, `RECOVER`).
- `priority` or `intensity` (light, normal, heavy).
- `targetOutcomes` or `successCriteria` (optional structured JSON).

---

### 5.2. Mission Items / Plan Steps

**Purpose:** Ordered or grouped steps that make up a mission.

Each Mission Item (Plan Item):

- Belongs to a single mission (StudyPlan).
- Optionally targets one or more:
  - Domain
  - Topic
  - LearningObjective
  - Resource

- Has a type (enum conceptually):
  - `PRACTICE_BLOCK`, `REVIEW`, `READING`, `EXAM_SIMULATION`, `REFLECTION`, etc.

- Has structural metadata:
  - `orderIndex` or `phase` (for mission ring phases).
  - `estimatedMinutes`.
  - `required` vs `optional`.
  - `unlockConditions` (optional, as JSON or separate model).

- Has lifecycle:
  - `status`: `PENDING`, `IN_PROGRESS`, `COMPLETED`, `SKIPPED`.
  - `completedAt`.

Relations:

- Mission 1 → N MissionItems.
- MissionItem N ↔ N LearningObjectives (through join table, if needed).
- MissionItem N ↔ N Resources.

---

### 5.3. Scheduled Blocks (Planned Time)

**Purpose:** Represent “intended” study blocks, as distinct from actual sessions.

Each ScheduledBlock:

- Belongs to a user.
- Optionally linked to:
  - A mission (StudyPlan).
  - A mission item (PlanItem).

- Has:
  - `startTime`, `endTime` (planned).
  - `title` / `description` (e.g., “Renal questions block”).
  - `status` (`PLANNED`, `SKIPPED`, `COMPLETED`).

- May have hints:
  - `location` or `context` (home, library, etc).
  - `priority` or `flexibility` (hard vs soft commitment).

---

### 5.4. Practice Sessions (Actual)

**Purpose:** Real sessions executed by the user.

Existing `PracticeSession` remains, with clarifications:

- `userId` (required).
- `startingScheduledBlockId` (optional; reference to ScheduledBlock).
- `studyPlanId` (mission).
- `status` as conceptual enum: `IN_PROGRESS`, `COMPLETED`, `ABANDONED`.
- `duration` is derived or stored explicitly (seconds).
- `score` and other performance metrics (accuracy, etc.) can be tracked here or via aggregated events.

Relations:

- A session can be tied to a Mission and/or Mission Item.
- Answers, events, and tutor interactions can reference this session.

---

## 6. Activity & Progress Layer

### 6.1. Event Stream

**Purpose:** Unified timeline of user activity for analytics and UX.

Each Event:

- Has:
  - `id`
  - `userId`
  - `type` (conceptual enum; see below)
  - `occurredAt`
  - `metadata` (JSON) to capture flexible payloads.

- References:
  - `practiceSessionId` (optional)
  - `studyPlanId` (optional)
  - `missionItemId` (optional)
  - `questionId` (optional)
  - `resourceId` (optional)
  - `tutorConversationId` (optional)

- Example event types:
  - `SESSION_STARTED`, `SESSION_COMPLETED`, `SESSION_ABANDONED`
  - `QUESTION_ANSWERED`, `HINT_USED`
  - `OBJECTIVE_MASTERED`, `DOMAIN_MILESTONE_REACHED`
  - `TUTOR_MESSAGE_SENT`, `TUTOR_MESSAGE_RECEIVED`
  - `RECOMMENDATION_ACCEPTED`, `RECOMMENDATION_REJECTED`
  - `STREAK_EXTENDED`, `STREAK_BROKEN`

**Usage:**

- Drive dashboards, streaks, progress graphs.
- Support late changes in metric definitions (recompute from events).

---

### 6.2. Progress Entries (existing, repurposed)

**Purpose:** Store metrics and rollups, possibly derived from Events.

Keep `ProgressEntry` but clarify:

- It represents **aggregated metrics** (daily or per-objective/domain).
- `metric` becomes an enum conceptually: `MASTERY_LEVEL`, `QUESTIONS_ANSWERED`, `TIME_SPENT`, `ACCURACY`, etc.
- Use `recordedAt` as the _aggregation period_ (e.g., day-level).
- Optionally add:
  - `aggregationWindow` (e.g., `DAY`, `WEEK`).

Implementation note:

- Application/pipeline code can periodically compute or update ProgressEntries from Events.

---

### 6.3. Streaks

**Purpose:** First-class modeling of streaks for UX and analytics.

Each Streak:

- Belongs to a user.
- Has:
  - `metric` (e.g., `DAILY_STUDY`, `QUESTIONS_PER_DAY`, etc.)
  - `currentLength`
  - `bestLength`
  - `isActive` (boolean)
  - `startedAt`, `lastUpdatedAt`, `endedAt` (if inactive)

Derived from Events (e.g., days with at least one `SESSION_COMPLETED`).

---

### 6.4. Milestones

**Purpose:** Track bigger, discrete achievements.

Two conceptual models:

- `Milestone` (definition):
  - Name, description, criteria (in JSON or structured).

- `UserMilestone` (achievement):
  - User, milestone, achievedAt, metadata.

Examples:

- “Mastery ≥ 80% for all renal objectives”
- “Completed 1000 questions in Cardiology”

---

## 7. AI & Tutor Layer v2

### 7.1. Tutor Conversations (existing, enriched)

**Purpose:** Structured “threads” of AI interaction.

Enhancements:

- Add high-level fields:
  - `intent` (e.g., `EXPLAIN_CONCEPT`, `GENERATE_QUIZ`, `REVIEW_SESSION`, `PLAN_WEEK`)
  - `mode` (e.g., `SOCratic`, `DIRECT`, `EXAM_SIM`)
  - `topicId`, `objectiveId`, `studyPlanId`, `practiceSessionId` (optional context pointers).

**Behavior:**

- Use `intent` + linked entities to reconstruct why a conversation happened and what it should change in the plan or progress.

---

### 7.2. Tutor Messages (existing)

**Purpose:** Individual turns in the conversation.

Keep current shape but:

- Encourage consistent `role` values: `USER`, `ASSISTANT`, `SYSTEM`.
- Use `metadata` to store:
  - `modelName`
  - `tokenUsage`
  - `latencyMs`
  - `toolsUsed` (array of string identifiers or references)

---

### 7.3. LLM Calls / Tool Invocations

**Purpose:** Granular tracking of AI calls, independent of messages.

Each LLMCall:

- References:
  - `tutorMessageId` or `tutorConversationId` (optional)
  - `userId`

- Includes:
  - `modelName`
  - `promptType` (e.g., `TUTOR`, `RECOMMENDER`, `RAG_QUERY`)
  - `inputTokens`, `outputTokens`, `totalTokens`
  - `latencyMs`
  - `toolInvocations` (JSON array: type, arguments, success/failure)

This gives you cost and performance insight per user and per feature.

---

### 7.4. AI Recommendations

**Purpose:** Bridge from “AI suggestion” → “structured plan change”.

Each AIRecommendation:

- Belongs to a user.
- Optionally linked to:
  - `studyPlanId`, `missionItemId`, `topicId`, `objectiveId`.

- Has:
  - `type` (e.g., `ADD_MISSION`, `ADD_MISSION_ITEM`, `SCHEDULE_BLOCK`, `ADJUST_DIFFICULTY`, `REVIEW_TOPIC`)
  - `payload` (JSON with proposed structure)
  - `status`: `PENDING`, `ACCEPTED`, `MODIFIED`, `REJECTED`, `EXPIRED`
  - `createdAt`, `resolvedAt`

- May link back to:
  - `llmCallId` for provenance.

When accepted:

- Backend converts recommendation into concrete Mission / MissionItems / ScheduledBlocks.

---

## 8. Social & Collaboration Layer (Optional v2+)

### 8.1. Groups / Pods

**Purpose:** Shared study pods, cohorts, or micro-communities.

Each Group:

- Has:
  - `id`
  - `name`
  - `description`
  - `type` (`POD`, `COHORT`, `CLASS`, `FRIENDS`)
  - `createdAt`, `updatedAt`

- Optional context:
  - `domainId`, `topicId` focus.

GroupMembership:

- Linking users to groups with a role:
  - `role` (`OWNER`, `MODERATOR`, `MEMBER`).
  - `joinedAt`.
  - `status` (`ACTIVE`, `LEFT`, `BANNED`).

---

### 8.2. Group Sessions & Metrics

GroupSession:

- Represents a shared session:
  - `groupId`
  - `startTime`, `endTime`
  - `title`, `description`
  - `status`

- Links to:
  - `studyPlanId` or shared mission template.

GroupMetric / Leaderboard:

- Precomputed metrics per user per group:
  - `questionsAnswered`, `timeSpent`, `streaks`, etc.

---

## 9. System Layer & Cross-Cutting Concerns

These are mostly optional but good to plan for:

- **FeatureFlag** – toggling parts of v2 features for subsets of users.
- **Experiment** & **ExperimentAssignment** – A/B testing missions or AI strategies.
- **Integration** & **UserIntegration** – linking external services (calendar, note tools, browser extensions).
- **Notification** & **NotificationChannel/Device** – storing notifications, delivery state, read receipts.

AuditLog can stay largely as-is, capturing API access, but can be aligned with Event semantics where helpful.

---

## 10. Implementation & Migration Plan

### 10.1. Phase 0 – Prep

- [ ] Inventory all current usage of:
  - `StudyPlan.domainIds`, `StudyPlan.objectiveIds`.
  - Direct queries on `LearningObjective.domainId`, `Question.tags`.
  - `ProgressEntry` writes/reads.
  - `TutorConversation` and `TutorMessage` metadata.

- [ ] Decide on naming conventions for:
  - New models (e.g., `Topic`, `MissionItem` vs `PlanItem`).
  - Enum-like strings (consistent casing, etc.).

- [ ] Add feature flag(s) for:
  - “Missions v2” (structured steps).
  - “Events v2”.
  - “AI Recommendations”.

---

### 10.2. Phase 1 – Additive Schema (No Breaking Changes)

Introduce new tables/entities **without** removing old fields:

- [ ] Create:
  - `Topic`
  - `Tag` (+ junction tables to relevant content)
  - `PlanDomain` and `PlanObjective` join tables
  - `MissionItem` / `PlanItem`
  - `ScheduledBlock`
  - `Event`
  - `Streak`
  - `Milestone` + `UserMilestone`
  - `LLMCall`
  - `AIRecommendation`
  - (Optional) `Group`, `GroupMembership`

- [ ] Extend existing:
  - `LearningObjective` with `topicId` and lifecycle flags.
  - `StudyPlan` with mission-specific properties (`mode`, `season`, etc.).
  - `PracticeSession` with link to `ScheduledBlock`.
  - `TutorConversation` with `intent`, `mode`, and context IDs.
  - `TutorMessage.metadata` structure guidelines.

**Key principle:** All current v1 flows continue to work unchanged.

---

### 10.3. Phase 2 – Backfill & Dual-Write

- [ ] Backfill Topics:
  - Create initial Topics for existing Domains.
  - Link each LearningObjective to a Topic (initially 1:1 with domain-level topics).

- [ ] Backfill PlanDomain and PlanObjective:
  - For each existing StudyPlan:
    - Create corresponding PlanDomain entries from `domainIds`.
    - Create PlanObjective entries from `objectiveIds`.

- [ ] Begin dual-write:
  - When creating/updating StudyPlans:
    - Continue populating `domainIds`/`objectiveIds`.
    - Also populate `PlanDomain`/`PlanObjective`.

- [ ] Start emitting Events:
  - Hook into existing flows to write Events alongside current behavior (e.g., session start/end, answers).

---

### 10.4. Phase 3 – Shift Reads to v2 Structures

- [ ] Update backend read paths:
  - For study plan details, read from PlanDomain/PlanObjective instead of arrays.
  - For analytics, prefer Events + ProgressEntries for metrics.

- [ ] Introduce Missions & Steps in UI:
  - Use MissionItems to drive “mission ring” UI.
  - Start showing scheduled blocks vs actual sessions.

- [ ] Migrate AI flows:
  - Tie TutorConversations to Missions, Topics, and Sessions where context is known.
  - Start logging LLMCalls and AIRecommendations for tutor and planner features.

**At the end of this phase:**

- Old fields are still present but no longer authoritative for new code.

---

### 10.5. Phase 4 – Cleanup & Deprecation

- [ ] Mark `StudyPlan.domainIds` and `StudyPlan.objectiveIds` as deprecated:
  - Stop writing to them in new code.
  - Keep them for compatibility until you’re sure they’re unused.

- [ ] Decide on whether to:
  - Migrate all v1 ProgressEntries to the new semantic.
  - Or freeze old data and treat new entries as v2-only.

- [ ] Optionally:
  - Introduce soft-delete fields where needed.
  - Normalize any string-typed enums to constrained enums at DB/prisma level (if desired).

---

### 10.6. Phase 5 – Social & Advanced AI (Optional)

- [ ] Implement basic Group/POD support:
  - Group creation, membership, simple leaderboards.

- [ ] Implement AIRecommendation-backed flows:
  - “Generate mission for this week” → AIRecommendation → user accept → Mission & MissionItems created.

- [ ] Experiment with different tutor intents and modes, tracked via LLMCall & Event streams.

---

## 11. Open Questions & Design Decisions

You can resolve these as you implement:

1. **Question vs Resource**
   - Do you:
     - Keep `Question` as a separate model and optionally create a `Resource` wrapper when needed?
     - Or unify under `Resource` with `type = QUESTION`?

   - Impact: complexity vs consistency.

2. **Enum implementation strategy**
   - For now, use string unions at the Prisma level and keep DB types as text?
   - Or introduce Postgres enum types?

3. **Topic granularity**
   - How deep should the Topic hierarchy initially go?
   - Start with domain-level “fake topics” vs more granular structure?

4. **Event volume & storage**
   - Do you plan any retention policy (e.g., old events archived to cheaper storage)?
   - Or is everything kept indefinitely for now?

5. **Versioning depth**
   - Do you need full historical versions of questions/resources in v2?
   - Or can you start with `version` + `metadata` and implement proper versioned history later?

6. **Mission semantics**
   - Are Missions always user-specific?
   - Or will you also model “mission templates” that can be instantiated per user or per group?
