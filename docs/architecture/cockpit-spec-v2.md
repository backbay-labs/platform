# Cockpit Specification v2

## Vision

A **cockpit** is a fully customizable, testable, shareable development environment that defines:
- What the agent **sees** (filesystem scope)
- What the agent **can do** (skill network)
- What the agent **knows** (knowledge base)
- How the agent **behaves** (routing, personality)
- How the user **interacts** (UI surface)

Cockpits are the primary unit of modularity in Cyntra. Users should feel compelled to:
- **Build** their own cockpits for their workflows
- **Fork** existing cockpits and customize them
- **Test** cockpits against benchmark scenarios
- **Share** cockpits with the community

---

## Core Principles

### 1. Composition over Configuration
Cockpits are built from composable primitives:
- **Templates** define filesystem scope
- **Skill bundles** define capabilities
- **Knowledge packs** define context
- **Routing profiles** define behavior

### 2. Progressive Disclosure
- Start with a curated default
- Reveal complexity as users need it
- Every setting has a sensible default

### 3. Testability First
- Every cockpit has smoke tests
- Skill availability is verified
- Benchmark scenarios validate capability

### 4. Local-First, Share-Optional
- Cockpits live in your repo
- Publishing to a registry is opt-in
- Forking creates a local copy

---

## Schema Definition

### Cockpit Manifest (`cockpit.yaml`)

```yaml
# Identity
id: my-cockpit                    # Unique identifier (kebab-case)
name: "My Custom Cockpit"         # Human-readable name
description: |                    # Multi-line description
  What this cockpit is for and when to use it.
version: "1.0.0"                  # Semantic version
icon: "🚀"                        # Emoji or icon path

# Inheritance
extends: fab-studio               # Parent cockpit to inherit from
overrides:                        # What to override from parent
  skills: merge                   # merge | replace | extend
  knowledge: extend               # merge | replace | extend
  routing: replace                # merge | replace

# Filesystem Scope
scope:
  mode: sparse                    # sparse | full | virtual

  # Sparse checkout patterns (git sparse-checkout syntax)
  include:
    - kernel/src/cyntra/
    - docs/*.md
    - fab/gates/

  # Patterns to exclude (even if included above)
  exclude:
    - "**/__pycache__/"
    - "**/*.pyc"
    - "**/node_modules/"

  # Symlinks for large/shared directories (read-only)
  symlinks:
    - path: fab/outora-library
      target: ${REPO_ROOT}/fab/outora-library
      mode: readonly              # readonly | readwrite

  # Virtual files (generated at runtime)
  virtual:
    - path: .cockpit/context.md
      generator: context-summary
    - path: .cockpit/skills.md
      generator: skill-inventory

# Skills
skills:
  # Core skills always available
  core:
    - id: fab-gate-evaluator
      config:
        default_gate: godot_integration_v001
    - id: blender-deterministic-render
    - id: systematic-debugging

  # Optional skills (user can enable/disable)
  optional:
    - id: sverchok-scaffold-generator
      enabled: false              # Default state
    - id: web-research
      enabled: true

  # Skill bundles (groups of related skills)
  bundles:
    - id: fab-core
      description: "Essential fab pipeline skills"
      skills:
        - fab-gate-evaluator
        - blender-deterministic-render
        - godot-integration-validator

    - id: debugging
      description: "Debugging and analysis"
      skills:
        - systematic-debugging
        - explain-failure
        - analyze-diff

  # Custom skills defined in this cockpit
  custom:
    - path: skills/my-custom-skill.yaml

# Knowledge
knowledge:
  # Static knowledge files (always injected)
  static:
    - path: docs/fab-godot-marker-contract.md
      priority: 100               # Higher = injected first
      max_tokens: 2000            # Token budget for this file
    - path: CLAUDE.md
      priority: 90

  # Dynamic knowledge sources
  dynamic:
    - source: learned_context
      paths:
        - .cyntra/learned_context/fab/
        - .cyntra/learned_context/kernel/
      max_tokens: 3000
      recency_weight: 0.7         # Prefer recent learnings

    - source: codebase_index
      query_budget: 5             # Max retrieval queries
      max_tokens: 2000

  # Knowledge generation (computed at session start)
  generated:
    - id: project-summary
      generator: project-analyzer
      cache_ttl: 3600             # Cache for 1 hour

    - id: recent-changes
      generator: git-diff-summary
      args:
        since: "3 days ago"

  # Total token budget for knowledge injection
  total_budget: 8000

  # Injection strategy
  strategy: priority_then_recency  # priority_then_recency | round_robin | semantic

# Routing
routing:
  # Default toolchain for tasks
  default_toolchain: claude

  # Model preferences
  models:
    default: claude-sonnet-4-20250514
    complex: claude-opus-4-20250514
    fast: claude-haiku-3-5-20250620

  # Task-specific routing
  task_routing:
    - match:
        tags: [test, pytest]
      toolchain: codex
      model: fast

    - match:
        domain: fab
        risk: high
      toolchain: claude
      model: complex
      speculate: true

    - match:
        tags: [refactor]
      toolchain: claude
      speculate: true
      speculate_count: 2

  # Speculation settings
  speculation:
    enabled: true
    threshold: medium             # low | medium | high | always | never
    max_parallel: 3
    vote_strategy: best_passing   # best_passing | consensus | fastest

  # Rate limiting
  limits:
    max_concurrent_workcells: 2
    max_api_calls_per_hour: 100
    max_tokens_per_task: 50000

# Personality (agent behavior tuning)
personality:
  # Communication style
  style: professional             # professional | casual | terse | verbose

  # Risk tolerance
  risk_tolerance: moderate        # conservative | moderate | aggressive

  # Autonomy level
  autonomy: high                  # low | medium | high | full

  # Custom system prompt additions
  system_prompt_additions: |
    You are working in a fab asset pipeline cockpit.
    Always verify marker naming conventions before committing.
    Prefer deterministic operations when possible.

  # Behaviors
  behaviors:
    auto_commit: false            # Auto-commit passing changes
    auto_test: true               # Run tests after code changes
    ask_before_delete: true       # Confirm before deleting files
    prefer_edit_over_write: true  # Edit existing files vs create new

# Environment
environment:
  # Required tools (verified at cockpit start)
  required_tools:
    - name: python
      version: ">=3.11"
    - name: blender
      version: ">=4.0"
      optional: true
    - name: godot
      version: ">=4.2"
      optional: true

  # Setup commands (run once on cockpit creation)
  setup:
    - pip install -e kernel/[fab] --quiet
    - mise trust && mise install

  # Activation commands (run on each session start)
  activate:
    - source .venv/bin/activate

  # Environment variables (non-secret)
  variables:
    BLENDER_CPU_ONLY: "1"
    FAB_DETERMINISTIC: "1"

# Secrets
secrets:
  # Secret sources in priority order
  sources:
    - type: env                   # Environment variables
    - type: keychain              # System keychain (macOS)
    - type: file                  # .env file
      path: .cyntra/secrets.env
      encrypted: true

  # Required secrets
  required:
    - ANTHROPIC_API_KEY

  # Optional secrets (features degrade gracefully without)
  optional:
    - REPLICATE_API_TOKEN
    - RUNPOD_API_KEY
    - COMFYUI_API_KEY

  # Secret injection policy
  policy:
    inject_to_env: true           # Inject as env vars
    inject_to_files: false        # Never write to files
    audit_access: true            # Log secret access

# UI
ui:
  # UI type
  type: terminal                  # terminal | web | tauri | none

  # For web/tauri: entry point
  entry_point: null

  # Terminal UI settings
  terminal:
    theme: dark
    show_progress: true
    show_token_usage: true
    show_cost: true

  # Keybindings
  keybindings:
    cancel: ctrl+c
    approve: enter
    reject: escape
    toggle_verbose: ctrl+v

# Testing
testing:
  # Smoke tests (run on cockpit validation)
  smoke:
    - name: skills_available
      type: skill_check
      skills:
        - fab-gate-evaluator
        - blender-deterministic-render

    - name: tools_installed
      type: command
      command: python --version && blender --version

    - name: secrets_available
      type: secret_check
      secrets:
        - ANTHROPIC_API_KEY

  # Benchmark scenarios for this cockpit
  benchmarks:
    scenarios:
      - .cyntra/benchmarks/scenarios/fab/godot/contract-compliance-001.yaml
      - .cyntra/benchmarks/scenarios/fab/blender/sverchok-procedural-city-001.yaml

    # Minimum pass rate to consider cockpit valid
    min_pass_rate: 0.7

    # Maximum time for benchmark suite
    timeout_minutes: 60

# Metadata
metadata:
  author: "Connor"
  repository: "https://github.com/example/my-cockpit"
  license: "MIT"
  tags:
    - fab
    - blender
    - godot
    - 3d

  # Changelog
  changelog:
    - version: "1.0.0"
      date: "2025-01-12"
      changes:
        - Initial release
```

---

## Cockpit Lifecycle

### 1. Discovery
```
cockpits/                        # Built-in cockpits
  fab-studio/
    cockpit.yaml
    skills/
    learned_context/
  kernel-dev/
    cockpit.yaml

.cyntra/cockpits/               # User cockpits
  my-custom/
    cockpit.yaml
```

### 2. Validation
When a cockpit is loaded:
1. Parse and validate YAML schema
2. Resolve inheritance chain
3. Verify required tools are installed
4. Check required secrets are available
5. Run smoke tests
6. Generate validation report

### 3. Activation
When entering a cockpit:
1. Create workcell with sparse checkout
2. Apply symlinks
3. Inject secrets to environment
4. Run setup/activate commands
5. Generate dynamic knowledge
6. Initialize skill network
7. Start session

### 4. Execution
During a session:
1. Route tasks based on routing rules
2. Inject knowledge based on strategy
3. Enforce skill boundaries
4. Track metrics and telemetry
5. Apply personality settings

### 5. Deactivation
When exiting a cockpit:
1. Archive logs and artifacts
2. Clean up workcell
3. Update learned context
4. Generate session summary

---

## Skill Network

### Skill Definition
```yaml
# skills/my-skill.yaml
id: my-custom-skill
name: "My Custom Skill"
description: "What this skill does"
version: "1.0.0"

# Skill type
type: prompt                      # prompt | tool | agent | composite

# For prompt skills: the prompt template
prompt: |
  You are an expert at...

  Given: {{input}}

  Do: {{task}}

# For tool skills: the tool definition
tool:
  type: bash                      # bash | python | http
  command: my-tool --input {{input}}

# For agent skills: the agent configuration
agent:
  type: Task
  subagent_type: Explore
  model: haiku

# For composite skills: sub-skills to orchestrate
composite:
  steps:
    - skill: analyze
      output: analysis
    - skill: generate
      input: "{{analysis}}"
      output: result

# Inputs and outputs
inputs:
  - name: input
    type: string
    required: true
  - name: options
    type: object
    default: {}

outputs:
  - name: result
    type: string

# Dependencies
dependencies:
  skills:
    - prerequisite-skill
  tools:
    - python
  secrets:
    - API_KEY

# Metrics
metrics:
  track_latency: true
  track_tokens: true
  track_success_rate: true
```

### Skill Bundles
```yaml
# bundles/fab-complete.yaml
id: fab-complete
name: "Complete Fab Pipeline"
description: "All skills for end-to-end asset creation"

skills:
  # Asset generation
  - sverchok-scaffold-generator
  - material-library-sampler

  # Quality gates
  - fab-gate-evaluator
  - multi-signal-critic

  # Rendering
  - blender-deterministic-render
  - lookdev-render-harness

  # Integration
  - godot-integration-validator
  - asset-proof-packager

  # Repair
  - asset-repair-playbook
  - systematic-debugging

# Bundle-level configuration
config:
  default_gate: godot_integration_v001
  render_resolution: [1024, 1024]
```

---

## Knowledge System

### Knowledge Sources

1. **Static Files**
   - Markdown docs injected at session start
   - Prioritized by importance
   - Token-budgeted

2. **Learned Context**
   - Patterns extracted from past runs
   - Recency-weighted
   - Automatically consolidated

3. **Codebase Index**
   - Semantic search over codebase
   - Query-budgeted
   - Retrieved on-demand

4. **Generated Context**
   - Computed at session start
   - Cached with TTL
   - Project summaries, recent changes, etc.

### Injection Strategy

```python
def inject_knowledge(cockpit: Cockpit, task: Task) -> str:
    """
    Inject knowledge into agent context.

    Strategy: priority_then_recency
    1. Sort by priority (higher first)
    2. Within same priority, sort by recency
    3. Fill token budget greedily
    4. Reserve 20% for dynamic retrieval
    """
    budget = cockpit.knowledge.total_budget
    reserved = int(budget * 0.2)
    available = budget - reserved

    context_parts = []

    # Static knowledge (highest priority)
    for static in sorted(cockpit.knowledge.static, key=lambda x: -x.priority):
        if available <= 0:
            break
        content = load_and_truncate(static.path, min(available, static.max_tokens))
        context_parts.append(content)
        available -= count_tokens(content)

    # Learned context (recency-weighted)
    for dynamic in cockpit.knowledge.dynamic:
        if dynamic.source == "learned_context":
            memories = load_memories(
                paths=dynamic.paths,
                max_tokens=min(available, dynamic.max_tokens),
                recency_weight=dynamic.recency_weight,
            )
            context_parts.extend(memories)
            available -= sum(count_tokens(m) for m in memories)

    return "\n\n".join(context_parts)
```

---

## UI Integration

### Cockpit Builder (Web UI)

```
┌─────────────────────────────────────────────────────────────────┐
│  Cockpit Builder                                    [Save] [Test]│
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────┐  ┌────────────────────────────────────────┐│
│  │ Scope           │  │ Preview                                ││
│  │ ───────────────│  │ ────────────────────────────────────── ││
│  │ ☑ kernel/      │  │ Files visible to agent:                ││
│  │ ☑ fab/gates/   │  │                                        ││
│  │ ☑ docs/*.md    │  │ kernel/                                ││
│  │ ☐ apps/        │  │ ├── src/cyntra/                        ││
│  │ ☐ crates/      │  │ │   ├── fab/                           ││
│  │                │  │ │   └── bench/                         ││
│  │ [+ Add Path]   │  │ fab/                                   ││
│  └─────────────────┘  │ ├── gates/                            ││
│                       │ └── lookdev/                          ││
│  ┌─────────────────┐  │ docs/                                 ││
│  │ Skills          │  │ └── *.md                              ││
│  │ ───────────────│  │                                        ││
│  │ Core:          │  │ Token estimate: ~45,000                ││
│  │ ☑ fab-gate     │  └────────────────────────────────────────┘│
│  │ ☑ blender-rend │                                            │
│  │ ☑ godot-valid  │  ┌────────────────────────────────────────┐│
│  │                │  │ Test Results                           ││
│  │ Optional:      │  │ ────────────────────────────────────── ││
│  │ ☐ sverchok     │  │ ✓ Skills available (5/5)              ││
│  │ ☐ web-research │  │ ✓ Tools installed (python, blender)   ││
│  │                │  │ ✓ Secrets available (1/1 required)    ││
│  │ [+ Add Skill]  │  │ ⏳ Running benchmarks... (2/5)         ││
│  └─────────────────┘  └────────────────────────────────────────┘│
│                                                                 │
│  ┌─────────────────┐  ┌────────────────────────────────────────┐│
│  │ Knowledge       │  │ Routing                                ││
│  │ ───────────────│  │ ────────────────────────────────────── ││
│  │ Static:        │  │ Default toolchain: [claude ▼]          ││
│  │ • CLAUDE.md    │  │                                        ││
│  │ • fab-contract │  │ Speculation: [●] Enabled               ││
│  │                │  │ Threshold:   [medium ▼]                ││
│  │ Learned:       │  │ Max parallel: [2]                      ││
│  │ • fab/         │  │                                        ││
│  │                │  │ Task routing:                          ││
│  │ Budget: 8000   │  │ • tests → codex (fast)                ││
│  │ [Configure]    │  │ • fab/high-risk → claude (complex)    ││
│  └─────────────────┘  └────────────────────────────────────────┘│
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Cockpit Testing UI

```
┌─────────────────────────────────────────────────────────────────┐
│  Test Cockpit: fab-studio                          [Run All]    │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Smoke Tests                                                    │
│  ─────────────────────────────────────────────────────────────  │
│  ✓ skills_available      5/5 skills loaded           0.2s      │
│  ✓ tools_installed       python 3.12, blender 4.2    0.5s      │
│  ✓ secrets_available     ANTHROPIC_API_KEY present   0.1s      │
│  ✓ scope_valid           23 files, 45K tokens        0.3s      │
│                                                                 │
│  Benchmark Scenarios                                            │
│  ─────────────────────────────────────────────────────────────  │
│  ✓ contract-compliance-001    PASSED    Score: 0.92   2m 15s   │
│  ✓ sverchok-city-001         PASSED    Score: 0.85   5m 32s   │
│  ⏳ world-building-001        RUNNING   Step 3/5      8m 41s   │
│  ○ playtest-nitrogen-001     PENDING                           │
│  ○ runpod-orchestration-001  PENDING                           │
│                                                                 │
│  ─────────────────────────────────────────────────────────────  │
│  Overall: 2/5 passed | 1 running | 2 pending                   │
│  Pass rate: 40% (target: 70%)                                  │
│                                                                 │
│  [View Logs] [Export Report] [Stop]                            │
└─────────────────────────────────────────────────────────────────┘
```

### Live Preview

```
┌─────────────────────────────────────────────────────────────────┐
│  Live Preview: fab-studio                                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Agent Context Preview                                          │
│  ─────────────────────────────────────────────────────────────  │
│  ┌───────────────────────────────────────────────────────────┐ │
│  │ # Injected Knowledge                                      │ │
│  │                                                           │ │
│  │ ## CLAUDE.md (priority: 90)                               │ │
│  │ This file provides guidance to Claude Code...             │ │
│  │ [truncated: 1,200 tokens]                                 │ │
│  │                                                           │ │
│  │ ## fab-godot-marker-contract.md (priority: 100)           │ │
│  │ Marker naming conventions for Blender → Godot...          │ │
│  │ [truncated: 800 tokens]                                   │ │
│  │                                                           │ │
│  │ ## Learned Context (fab/)                                 │ │
│  │ - Pattern: Always verify SPAWN_PLAYER exists              │ │
│  │ - Warning: Avoid >10 materials per asset                  │ │
│  │ [3 more items, 500 tokens]                                │ │
│  │                                                           │ │
│  │ Total: 2,500 / 8,000 tokens                               │ │
│  └───────────────────────────────────────────────────────────┘ │
│                                                                 │
│  Available Skills                                               │
│  ─────────────────────────────────────────────────────────────  │
│  Core (5):                                                      │
│  • fab-gate-evaluator - Run quality gates on assets            │
│  • blender-deterministic-render - CPU-only Blender rendering   │
│  • godot-integration-validator - Check Godot marker compliance │
│  • lookdev-render-harness - Multi-view lookdev renders         │
│  • asset-proof-packager - Bundle asset proofs                  │
│                                                                 │
│  Optional (4):                                                  │
│  • sverchok-scaffold-generator [disabled]                      │
│  • material-library-sampler [disabled]                         │
│  • multi-signal-critic [enabled]                               │
│  • asset-repair-playbook [enabled]                             │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## Cockpit Registry (Sharing)

### Local Registry
```
.cyntra/
  cockpits/
    my-cockpit/
      cockpit.yaml
      skills/
      learned_context/
  cockpit-index.json            # Local index
```

### Remote Registry (Future)
```yaml
# .cyntra/cockpit-sources.yaml
sources:
  - name: official
    url: https://cockpits.cyntra.dev
    trust: verified

  - name: community
    url: https://github.com/cyntra-community/cockpits
    trust: review

  - name: private
    url: https://my-company.com/cockpits
    auth: token
```

### Publishing
```bash
# Validate before publishing
cyntra cockpit validate my-cockpit

# Publish to registry
cyntra cockpit publish my-cockpit --registry community

# Install from registry
cyntra cockpit install community/awesome-cockpit
```

---

## Implementation Phases

### Phase 1: Core Schema (Week 1)
- [x] Basic CockpitConfig dataclass
- [x] YAML loading/saving
- [x] Inheritance resolution
- [ ] Full schema validation (JSON Schema)
- [ ] Migration from v1 to v2 schema

### Phase 2: Scope System (Week 2)
- [x] Sparse checkout integration
- [x] Symlink management
- [ ] Virtual file generation
- [ ] Scope preview/estimation

### Phase 3: Skill Network (Week 2-3)
- [ ] Skill bundle loading
- [ ] Custom skill definition
- [ ] Skill dependency resolution
- [ ] Skill availability verification

### Phase 4: Knowledge System (Week 3)
- [ ] Static knowledge injection
- [ ] Learned context integration
- [ ] Dynamic knowledge generation
- [ ] Token budget management

### Phase 5: Routing & Personality (Week 4)
- [ ] Task routing rules
- [ ] Speculation configuration
- [ ] Personality settings
- [ ] Rate limiting

### Phase 6: Testing Framework (Week 4-5)
- [ ] Smoke test runner
- [ ] Benchmark integration
- [ ] Test result reporting
- [ ] CI/CD integration

### Phase 7: UI Integration (Week 5-6)
- [ ] Cockpit builder web UI
- [ ] Live preview
- [ ] Test runner UI
- [ ] Fork/publish workflow

### Phase 8: Registry & Sharing (Week 6+)
- [ ] Local registry
- [ ] Remote registry protocol
- [ ] Publishing workflow
- [ ] Discovery/search

---

## Migration Path

### From v1 Cockpits
```python
def migrate_v1_to_v2(v1_path: Path) -> CockpitConfig:
    """Migrate v1 cockpit to v2 schema."""
    v1 = load_v1_cockpit(v1_path)

    return CockpitConfig(
        id=v1.config.id,
        name=v1.config.name,
        description=v1.config.description,
        version="2.0.0",

        # Map old workcell_template to new scope
        scope=ScopeConfig(
            mode="sparse",
            include=TEMPLATE_TO_SCOPE[v1.config.workcell_template],
        ),

        # Map old skills to new structure
        skills=SkillsConfig(
            core=[SkillRef(id=s) for s in v1.config.skills.core],
            optional=[SkillRef(id=s) for s in v1.config.skills.optional],
        ),

        # ... rest of migration
    )
```

---

## Open Questions

1. **Skill Sandboxing**: Should skills run in isolated environments?
2. **Knowledge Freshness**: How to handle stale learned context?
3. **Cross-Cockpit Dependencies**: Can cockpits depend on each other?
4. **Versioning**: How to handle breaking changes in cockpit schema?
5. **Telemetry**: What metrics should cockpits report?
