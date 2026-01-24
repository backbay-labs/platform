# Autonomous Agent Architecture

> How Cyntra prevents the "built but not wired" failure mode and achieves reliable fully-autonomous execution.

## The Problem

Agents optimize for **task completion**, not **goal achievement**. They interpret specs literally:

- "Create EpochThemeProvider" → Component file exists ✅
- But "User sees epoch in Baia" was the actual goal ❌

This leads to the **"built but not wired"** failure mode where:
- Libraries are created but not imported
- Components exist but aren't rendered
- Hooks are exported but never called
- Features exist in code but users can't access them

## The Solution

### 1. Outcome-Based Specs

Specs must define **observable outcomes**, not just tasks:

```yaml
# BAD (Task-based)
tasks:
  - Create EpochThemeProvider
  - Create useEpoch hook

# GOOD (Outcome-based)
outcomes:
  - id: epoch-visible
    description: "User sees epoch name and day in Baia UI"
    verification: screenshot
```

Schema: `kernel/schemas/cyntra/autonomous-spec.schema.json`

### 2. Mandatory Integration Workstreams

Every spec must include an integration workstream that wires new code into existing code:

```yaml
workstreams:
  - id: "1A"
    name: "Library"
    type: "library"  # Build the parts

  - id: "1B"
    name: "Integration"
    type: "integration"  # Wire them together (REQUIRED)
    tasks:
      - description: "Import EpochThemeProvider in Baia.tsx"
        verification: "grep 'import.*EpochThemeProvider' Baia.tsx"
```

### 3. Explicit Integration Points

New exports must declare their integration target:

```yaml
integrations:
  - new_export: "EpochThemeProvider"
    source_file: "lib/epoch/EpochThemeProvider.tsx"
    target_file: "components/apps/Baia/Baia.tsx"
    usage: "Wrap Container with <EpochThemeProvider>"
    required: true
```

### 4. Invariant Gates

Automatic gates that cannot be skipped:

| Gate | Description | Catches |
|------|-------------|---------|
| `exports-have-importers` | Every new export is imported somewhere | Orphaned libraries |
| `components-are-rendered` | Every new component is in JSX somewhere | Unused components |
| `hooks-are-called` | Every new hook is called somewhere | Dead hooks |

Implementation: `kernel/src/cyntra/core/gates/integration.py`

### 5. Multi-Perspective Review

Three review agents with different focuses:

```
Implementation Agent
        ↓
┌───────┴───────────────┐
│                       │
▼                       ▼
Spec Reviewer     Integration Reviewer
"Does code        "Is code actually
match spec?"      used in the app?"
        │               │
        └───────┬───────┘
                ▼
        Adversarial Agent
        "What's broken?
         Try to break it."
```

Prompts:
- `/.claude/prompts/integration-reviewer.md`
- `/.claude/prompts/adversarial-reviewer.md`

### 6. Canary Tests

Smoke tests that actually run the app and verify features work:

```yaml
# .cyntra/canaries/baia-epoch.yaml
steps:
  - action: navigate
    url: "http://localhost:3000"
  - action: assert_visible
    selector: "[data-testid='epoch-indicator']"
  - action: click
    selector: "[data-testid='atmosphere-play']"
  - action: assert_no_console_errors
```

Implementation: `kernel/src/cyntra/core/gates/canary.py`

### 7. Hierarchical Completion Levels

Specs aren't "done" until L4 (Functional):

| Level | Name | Criteria |
|-------|------|----------|
| L1 | Compiles | No syntax/type errors, build succeeds |
| L2 | Tested | Unit tests pass, coverage met |
| L3 | Integrated | New exports have importers, components rendered |
| L4 | Functional | App starts, feature accessible, no errors |
| L5 | Accepted | Matches all outcomes, user can complete flow |

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    SPEC VALIDATION                          │
│  - Schema enforcement (outcomes, integrations required)     │
│  - At least one integration workstream                      │
│  - Verification steps defined                               │
└────────────────────────┬────────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────────┐
│                   IMPLEMENTATION                            │
│  Subagent per workstream with TDD                           │
└────────────────────────┬────────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────────┐
│                    CODE REVIEW                              │
│  ├── Spec Reviewer (matches requirements?)                  │
│  ├── Integration Reviewer (is it wired up?)                 │
│  └── Adversarial Reviewer (what's broken?)                  │
└────────────────────────┬────────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────────┐
│                 INVARIANT GATES                             │
│  ├── exports-have-importers                                 │
│  ├── components-are-rendered                                │
│  └── hooks-are-called                                       │
│  (Automatic, cannot be skipped)                             │
└────────────────────────┬────────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────────┐
│                   CANARY TESTS                              │
│  Actually run the app and verify feature works              │
└────────────────────────┬────────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────────┐
│                      DONE                                   │
│  L4+ Acceptance complete                                    │
└─────────────────────────────────────────────────────────────┘
```

## File Locations

| Component | Path |
|-----------|------|
| Autonomous spec schema | `kernel/schemas/cyntra/autonomous-spec.schema.json` |
| Canary test schema | `kernel/schemas/cyntra/canary-test.schema.json` |
| Integration gates | `kernel/src/cyntra/core/gates/integration.py` |
| Canary runner | `kernel/src/cyntra/core/gates/canary.py` |
| Gate registry | `kernel/src/cyntra/core/gates/registry.py` |
| Integration reviewer prompt | `.claude/prompts/integration-reviewer.md` |
| Adversarial reviewer prompt | `.claude/prompts/adversarial-reviewer.md` |
| Skill template | `.claude/skills/templates/autonomous-feature/skill.md` |
| Example canary | `.cyntra/canaries/baia-epoch.yaml` |
| Example spec | `docs/plans/examples/autonomous-spec-example.yaml` |

## Usage

### Creating a New Spec

1. Use the autonomous spec schema
2. Define observable outcomes (not just tasks)
3. Include an integration workstream
4. Declare explicit integration points
5. Define verification steps and canary config

### Running Gates

```bash
# Run integration gates on changed files
cyntra gates integration --changed-files $(git diff --name-only)

# Run a specific canary test
cyntra canary run baia-epoch

# Run all triggered canaries
cyntra canary run-triggered --changed-files $(git diff --name-only)
```

### Review Flow

1. Implementation agent completes workstreams
2. Spec reviewer verifies requirements met
3. Integration reviewer verifies wiring complete
4. (Optional) Adversarial reviewer tries to break it
5. Invariant gates run automatically
6. Canary tests verify end-to-end

## Anti-Patterns

| Anti-Pattern | Problem | Solution |
|--------------|---------|----------|
| Task-based specs | "Create X" doesn't ensure usability | Outcome-based: "User can see X" |
| Library-only workstreams | Code exists but isn't connected | Mandatory integration workstream |
| Test-only verification | Tests pass ≠ feature works | Canary tests run actual app |
| Single-perspective review | Blindspots in review | Multi-agent review |
| Skippable gates | Agents rationalize skipping | Invariant gates cannot be skipped |
