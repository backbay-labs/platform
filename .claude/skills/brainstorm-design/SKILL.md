---
name: brainstorm-design
description: |
  Socratic multi-turn design refinement before implementation.
  Inspired by obra/superpowers brainstorming skill.
  
  Process:
  1. UNDERSTAND - Clarify requirements and constraints
  2. EXPLORE - Generate multiple design options
  3. CRITIQUE - Challenge each option with questions
  4. SYNTHESIZE - Combine best elements into final design
  
  Use this BEFORE implementing complex features to avoid false starts.
  Progressive disclosure: Start simple, reveal complexity as design matures.
  
  Use when working on development tasks.
metadata:
  version: "1.0.0"
  category: "development"
  priority: "high"
---

# Brainstorm Design

Socratic multi-turn design refinement before implementation.

## Inputs

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `problem_statement` | string | Yes | - | What problem are we solving? |
| `constraints` | array | No | - | Technical or business constraints |
| `existing_patterns` | array | No | - | Patterns already used in codebase (auto-injected) |
| `anti_patterns` | array | No | - | Anti-patterns to avoid (from memory) |
| `disclosure_level` | integer | No | 2 | Disclosure level (1-3). Default: 2 |
| `time_budget` | string | No | moderate | Time budget hint (quick/moderate/thorough) |

## Outputs

| Field | Type | Description |
|-------|------|-------------|
| `understanding` | object | Clarified requirements and constraints |
| `design_options` | array | Generated design options |
| `critique_log` | array | Questions and challenges for each option |
| `final_design` | object | Synthesized final design |
| `implementation_plan` | array | Ordered steps to implement the design |
| `decision_rationale` | string | Why this design was chosen |

## Usage

```bash
python scripts/main.py [arguments]
```

## Examples

### Adding a caching layer (level 2)

**Inputs:**
```yaml
constraints:
- Must be invalidated on data changes
- Cannot use Redis (no infra)
disclosure_level: 2
problem_statement: API responses are slow due to repeated DB queries
```

**Outputs:**
```yaml
critique_log:
- answers:
  - Need to tune TTL per query type
  - Add jitter to prevent stampede
  option: Simple TTL cache
  questions:
  - What if TTL is too long/short?
  - How to handle cache stampede?
design_options:
- approach: functools.lru_cache with time-based expiry
  complexity: low
  name: Simple TTL cache
  trade_offs: Simple but stale data possible
- approach: In-memory cache with pub/sub invalidation
  complexity: medium
  name: Event-driven invalidation
  trade_offs: Fresh data but more complex
- approach: Cache with version numbers, check on read
  complexity: high
  name: Read-through with versioning
  trade_offs: Always fresh but performance overhead
final_design:
  approach: Simple TTL cache with per-query TTL
  rationale: Lowest complexity, good enough for current scale
implementation_plan:
- Add cache decorator with TTL parameter
- Apply to slowest queries first
- Add metrics to monitor hit rate
- Tune TTLs based on metrics
understanding:
  constraints:
  - In-process cache only
  - Invalidation required
  problem: Need to cache query results while keeping them fresh
```

### Async task system (level 3, complex)

**Inputs:**
```yaml
constraints:
- Must survive process restarts
- Must handle failures gracefully
- No external queue systems
disclosure_level: 3
problem_statement: Need to run background jobs without blocking requests
```

**Outputs:**
```yaml
design_options:
- approach: Jobs as rows, workers poll
  name: SQLite-backed queue
- approach: Jobs as files, workers watch directory
  name: File-based queue
- approach: In-memory queue with write-ahead log
  name: In-memory with WAL
- approach: Jobs retry on next request if not done
  name: 'Radical: No queue, idempotent retry'
final_design:
  approach: SQLite-backed queue with polling
  rationale: '- Survives restarts (SQLite persistence)

    - Battle-tested (SQLite reliability)

    - Simple mental model (jobs are rows)

    - Rejected file-based: too many edge cases

    - Rejected WAL: complexity not justified

    '
```

---

*Generated from [`skills/development/brainstorm-design.yaml`](../../skills/development/brainstorm-design.yaml)*
