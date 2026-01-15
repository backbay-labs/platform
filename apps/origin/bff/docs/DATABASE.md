# Database Schema Documentation

## Overview

Segrada Medica API uses Supabase Postgres with Prisma as the ORM. The schema is organized into logical layers:

- **User Layer** – User accounts and preferences
- **Content Layer** – Domains, topics, objectives, questions, resources, tags
- **Mission & Planning Layer** – Study plans (missions), items, scheduled blocks
- **Practice Layer** – Sessions, answers
- **Activity & Progress Layer** – Events, progress entries, streaks, milestones
- **AI & Tutor Layer** – Conversations, messages, LLM calls, recommendations
- **System Layer** – Audit logs

## Schema Version

**Current:** v2 (2024-12)

## Entity Relationship Summary

```
User
├── StudyPlan (missions)
│   ├── PlanDomain → StudyDomain
│   ├── PlanObjective → LearningObjective
│   ├── MissionItem
│   └── ScheduledBlock
├── PracticeSession
│   └── Answer → Question
├── ProgressEntry
├── Streak
├── UserMilestone → Milestone
├── TutorConversation
│   ├── TutorMessage
│   └── LLMCall
├── AIRecommendation
└── Event

StudyDomain
├── Topic
│   └── LearningObjective
│       ├── Question
│       └── Resource
└── Tag (many-to-many)
```

## Models

### User Layer

| Model  | Description                                                             |
| ------ | ----------------------------------------------------------------------- |
| `User` | User account extending Supabase auth. Contains profile and preferences. |

### Content Layer

| Model               | Description                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------ |
| `StudyDomain`       | Top-level subject areas (e.g., Cardiology, Pharmacology)                                   |
| `Topic`             | Knowledge graph nodes within a domain, supports hierarchy                                  |
| `LearningObjective` | Specific goals within a domain/topic                                                       |
| `Question`          | Practice questions with types: MULTIPLE_CHOICE, TRUE_FALSE, SHORT_ANSWER, ESSAY, CASE_STEP |
| `Resource`          | Learning objects: FLASHCARD, CASE, READING, VIDEO, IMAGE, LINK                             |
| `Tag`               | Cross-cutting labels for filtering                                                         |

### Mission & Planning Layer

| Model            | Description                                                                              |
| ---------------- | ---------------------------------------------------------------------------------------- |
| `StudyPlan`      | Mission/study plan with mode, season, priority                                           |
| `PlanDomain`     | Normalized link between plan and domain                                                  |
| `PlanObjective`  | Normalized link between plan and objective                                               |
| `MissionItem`    | Ordered steps in a mission: PRACTICE_BLOCK, REVIEW, READING, EXAM_SIMULATION, REFLECTION |
| `ScheduledBlock` | Planned study time blocks                                                                |

### Practice Layer

| Model             | Description                           |
| ----------------- | ------------------------------------- |
| `PracticeSession` | Study session with score and duration |
| `Answer`          | User answer to a question             |

### Activity & Progress Layer

| Model           | Description                             |
| --------------- | --------------------------------------- |
| `Event`         | Unified activity timeline for analytics |
| `ProgressEntry` | Aggregated metrics per day/week         |
| `Streak`        | Study streak tracking                   |
| `Milestone`     | Achievement definitions                 |
| `UserMilestone` | User achievement records                |

### AI & Tutor Layer

| Model               | Description                            |
| ------------------- | -------------------------------------- |
| `TutorConversation` | AI chat thread with intent and context |
| `TutorMessage`      | Individual chat messages               |
| `LLMCall`           | Granular LLM usage tracking            |
| `AIRecommendation`  | AI-generated suggestions               |

### System Layer

| Model      | Description        |
| ---------- | ------------------ |
| `AuditLog` | API usage tracking |

## Event Types

The `Event` model tracks these activity types:

- `SESSION_STARTED`, `SESSION_COMPLETED`, `SESSION_ABANDONED`
- `QUESTION_ANSWERED`, `HINT_USED`
- `OBJECTIVE_MASTERED`, `DOMAIN_MILESTONE_REACHED`
- `TUTOR_MESSAGE_SENT`, `TUTOR_MESSAGE_RECEIVED`
- `RECOMMENDATION_ACCEPTED`, `RECOMMENDATION_REJECTED`
- `STREAK_EXTENDED`, `STREAK_BROKEN`

## Migrations

Migrations are managed by Prisma. To create a new migration:

```bash
cd apps/api
bunx prisma migrate dev --name <migration_name>
```

To apply migrations in production:

```bash
bunx prisma migrate deploy
```

## Connection

The API connects to Supabase Postgres using:

- `DATABASE_URL` – Pooler URL for runtime queries
- `DIRECT_DATABASE_URL` – Direct URL for migrations
