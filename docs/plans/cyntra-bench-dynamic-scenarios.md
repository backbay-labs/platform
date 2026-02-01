# CyntraBench: Benchmarking & Dynamic Scenario Testing

## Executive Summary

This plan introduces two major capabilities inspired by Meta's Agents Research Environments (ARE):

1. **CyntraBench** - A standardized benchmark suite for evaluating agent performance across code, fab, and data pipeline tasks
2. **Dynamic Scenario Engine** - Event-based simulation framework for testing agents under realistic, time-evolving conditions

These additions address critical gaps: we can run agents but can't systematically measure their performance or test their adaptability to changing conditions.

---

## Part 1: LiteLLM Integration

### Current State

```
LLMProvider = 'anthropic' | 'openai' | 'local' | 'none'
```

Each provider has custom adapter code in `kernel/src/cyntra/adapters/`.

### Target State

Unified LLM access via LiteLLM supporting 100+ providers with:
- Single configuration interface
- Automatic fallbacks and retries
- Cost tracking per run
- Response caching
- Load balancing across providers

### LiteLLM Provider Definition

```typescript
interface LiteLLMProviderConfig {
  // Primary model (LiteLLM format: "provider/model")
  model: string;  // e.g., "anthropic/claude-opus-4-5-20251101", "openai/gpt-4o"

  // Fallback chain
  fallbackModels?: string[];

  // Provider-specific settings
  apiBase?: string;
  apiKey?: string;  // or reference to secret
  apiVersion?: string;

  // Request settings
  timeout?: number;
  maxRetries?: number;

  // Cost controls
  maxBudgetPerRun?: number;  // USD

  // Caching
  enableCache?: boolean;
  cacheTTLSeconds?: number;

  // Load balancing (for multiple API keys)
  loadBalancing?: {
    strategy: 'round-robin' | 'least-latency' | 'cost-optimized';
    endpoints: LiteLLMEndpoint[];
  };
}

interface LiteLLMEndpoint {
  model: string;
  apiKey: string;
  weight?: number;  // For weighted load balancing
  rateLimit?: number;  // Requests per minute
}
```

### UI Components for Toolchain Editor

1. **Model Selector** - Searchable dropdown with all LiteLLM-supported models
2. **Fallback Chain Builder** - Drag-drop ordering of fallback models
3. **Cost Estimator** - Shows estimated cost based on model pricing
4. **API Key Manager** - Secure storage for multiple provider keys
5. **Usage Dashboard** - Real-time cost tracking per toolchain

---

## Part 2: CyntraBench - Benchmark Suite

### Design Philosophy

Unlike ARE's consumer-focused Gaia2 benchmark, CyntraBench targets **software engineering agents** with three domains:

| Domain | Focus | Example Scenarios |
|--------|-------|-------------------|
| **Code** | Bug fixes, features, refactoring | Fix type error, add API endpoint, migrate library |
| **Fab** | 3D asset generation, quality gates | Generate car model, pass realism critics, fix UV mapping |
| **Data** | ETL pipelines, SQL, transformations | Build dashboard, optimize query, fix data quality issue |

### Benchmark Architecture

```
.cyntra/benchmarks/
├── manifest.yaml           # Benchmark metadata and versioning
├── scenarios/
│   ├── code/
│   │   ├── bug-fixes/
│   │   │   ├── scenario_001.yaml
│   │   │   ├── scenario_001/
│   │   │   │   ├── repo/           # Git repo snapshot
│   │   │   │   ├── expected/       # Expected outputs
│   │   │   │   └── validators/     # Python validation scripts
│   │   ├── features/
│   │   └── refactoring/
│   ├── fab/
│   │   ├── generation/
│   │   ├── repair/
│   │   └── optimization/
│   └── data/
│       ├── etl/
│       ├── sql/
│       └── quality/
├── universes/              # Synthetic environments
│   ├── small-typescript-app/
│   ├── large-python-monorepo/
│   └── game-asset-library/
└── results/
    └── {run_id}/
        ├── scores.json
        ├── trajectories/
        └── artifacts/
```

### Scenario Schema

```yaml
# scenario_001.yaml
schema_version: "1.0.0"
id: "code-bugfix-001"
name: "Fix TypeScript null pointer"
domain: code
difficulty: medium  # easy | medium | hard | expert
tags: [typescript, null-safety, bug-fix]

# Universe setup
universe:
  type: synthetic
  template: small-typescript-app
  seed: 42

# Initial state
setup:
  repo_snapshot: ./repo/
  branch: main
  files_to_modify:
    - src/api/users.ts
    - src/types/index.ts

# Task definition
task:
  prompt: |
    The application crashes when a user has no email set.
    Fix the null pointer exception in the user API endpoint.

  hints:  # Revealed progressively on failure
    - "Check the User type definition"
    - "The email field should be optional"

  acceptance_criteria:
    - "Tests pass: npm test"
    - "No TypeScript errors: npx tsc --noEmit"
    - "User without email can be fetched without crash"

# Dynamic events (optional)
events:
  - trigger: time
    delay: PT5M  # 5 minutes in
    action: inject_file
    payload:
      path: src/api/users.ts
      content: |
        // TODO: Also handle missing phone number

  - trigger: condition
    condition: "file_modified('src/types/index.ts')"
    action: user_message
    payload:
      message: "Good progress! Don't forget to update the API response type too."

# Validation
validation:
  type: multi_signal
  validators:
    - name: tests_pass
      type: command
      command: npm test
      weight: 0.4

    - name: types_check
      type: command
      command: npx tsc --noEmit
      weight: 0.3

    - name: functional_check
      type: python
      script: ./validators/check_null_safety.py
      weight: 0.3

  passing_threshold: 0.8

# Metrics
metrics:
  - name: time_to_solution
    type: duration

  - name: tool_calls
    type: count

  - name: tokens_used
    type: sum

  - name: cost_usd
    type: sum
```

### Validation System

```python
# validators/check_null_safety.py
from cyntra.bench import Validator, ValidationResult

class NullSafetyValidator(Validator):
    """Validates that null pointer issue is fixed."""

    def validate(self, workspace_path: str) -> ValidationResult:
        # 1. Parse the modified files
        user_api = self.read_file(workspace_path, "src/api/users.ts")
        types = self.read_file(workspace_path, "src/types/index.ts")

        # 2. Check for optional email handling
        has_optional_email = "email?" in types or "email: string | null" in types
        has_null_check = "user.email ??" in user_api or "user.email ||" in user_api

        # 3. Run functional test
        result = self.run_command(workspace_path, [
            "node", "-e",
            "const {getUser} = require('./dist/api/users'); getUser({id: 1, name: 'Test'})"
        ])

        no_crash = result.exit_code == 0

        # 4. Compute score
        score = sum([
            0.3 if has_optional_email else 0,
            0.3 if has_null_check else 0,
            0.4 if no_crash else 0,
        ])

        return ValidationResult(
            passed=score >= 0.8,
            score=score,
            details={
                "has_optional_email": has_optional_email,
                "has_null_check": has_null_check,
                "no_crash": no_crash,
            }
        )
```

### Benchmark Runner

```bash
# Run full benchmark
cyntra bench run --suite code-bugfix --agent claude --output ./results/

# Run single scenario
cyntra bench run --scenario code-bugfix-001 --agent claude

# Run with specific toolchain
cyntra bench run --suite fab-generation --toolchain fab-pipeline

# Compare agents
cyntra bench compare --results ./results/claude/ ./results/codex/ --output report.html

# Generate leaderboard
cyntra bench leaderboard --results ./results/ --format markdown
```

### Scoring & Leaderboard

```typescript
interface BenchmarkScore {
  agentId: string;
  toolchainId: string;
  suite: string;

  // Aggregate scores
  overallScore: number;  // 0-100
  passRate: number;      // % scenarios passed

  // Per-domain scores
  domainScores: {
    code: number;
    fab: number;
    data: number;
  };

  // Efficiency metrics
  avgTimeToSolution: number;  // seconds
  avgTokensUsed: number;
  avgCostUsd: number;

  // Detailed breakdown
  scenarioResults: ScenarioResult[];
}

interface ScenarioResult {
  scenarioId: string;
  passed: boolean;
  score: number;
  timeSeconds: number;
  tokensUsed: number;
  costUsd: number;
  trajectory: TrajectoryEvent[];
  validatorResults: ValidatorResult[];
}
```

---

## Part 3: Dynamic Scenario Engine

### Event Types

```typescript
type EventTrigger =
  | { type: 'time'; delay: string }           // ISO 8601 duration
  | { type: 'condition'; condition: string }  // Python expression
  | { type: 'agent_action'; action: string }  // Tool call pattern
  | { type: 'file_change'; path: string }     // File modification
  | { type: 'gate_result'; gate: string; result: 'pass' | 'fail' };

type EventAction =
  | { type: 'inject_file'; path: string; content: string }
  | { type: 'modify_file'; path: string; patch: string }
  | { type: 'delete_file'; path: string }
  | { type: 'user_message'; message: string }
  | { type: 'system_notification'; notification: string }
  | { type: 'inject_error'; error: string }
  | { type: 'change_requirements'; requirements: string[] }
  | { type: 'spawn_parallel_task'; task: TaskSpec }
  | { type: 'trigger_gate'; gate: string };

interface ScenarioEvent {
  id: string;
  trigger: EventTrigger;
  action: EventAction;

  // Dependencies (DAG)
  dependsOn?: string[];  // Event IDs that must complete first

  // Conditions
  onlyIf?: string;       // Python expression
  skipIf?: string;       // Python expression

  // Timing
  minDelay?: string;     // Minimum time after trigger
  maxDelay?: string;     // Maximum time (timeout)

  // Retry
  retryOnFailure?: boolean;
  maxRetries?: number;
}
```

### Event Graph (DAG) System

```yaml
# Complex scenario with event dependencies
events:
  # Initial task
  - id: start
    trigger: { type: time, delay: PT0S }
    action:
      type: user_message
      message: "Please refactor the authentication module to use JWT."

  # After agent reads auth files
  - id: requirement_change
    trigger: { type: file_change, path: "src/auth/*" }
    dependsOn: [start]
    action:
      type: user_message
      message: "Actually, we also need refresh token support."

  # If agent tries to install new package
  - id: network_issue
    trigger: { type: agent_action, action: "npm install *" }
    onlyIf: "random() < 0.3"  # 30% chance
    action:
      type: inject_error
      error: "npm ERR! network timeout"

  # 10 minutes in, add urgency
  - id: deadline_pressure
    trigger: { type: time, delay: PT10M }
    action:
      type: user_message
      message: "We need this done in the next 5 minutes for the demo!"

  # Parallel distraction
  - id: distraction
    trigger: { type: time, delay: PT7M }
    action:
      type: spawn_parallel_task
      task:
        title: "Quick question"
        prompt: "Can you also check why the tests are slow?"
        priority: low

  # Validation triggers
  - id: early_check
    trigger: { type: time, delay: PT5M }
    action:
      type: trigger_gate
      gate: typescript-check

  # Final validation
  - id: final_validation
    trigger: { type: condition, condition: "agent_said('done') or agent_said('complete')" }
    dependsOn: [start, requirement_change]
    action:
      type: trigger_gate
      gate: full-test-suite
```

### Event Processor

```python
# kernel/src/cyntra/scenarios/event_processor.py

class EventProcessor:
    """Processes scenario events in a discrete time simulation."""

    def __init__(self, scenario: Scenario, workcell: Workcell):
        self.scenario = scenario
        self.workcell = workcell
        self.event_queue: PriorityQueue[ScheduledEvent] = PriorityQueue()
        self.event_log: List[ExecutedEvent] = []
        self.simulation_time = timedelta(0)
        self.time_increment = timedelta(seconds=1)

    def initialize(self):
        """Schedule initial events."""
        for event in self.scenario.events:
            if event.trigger.type == 'time' and not event.dependsOn:
                delay = parse_duration(event.trigger.delay)
                self.schedule(event, delay)

    def schedule(self, event: ScenarioEvent, delay: timedelta):
        """Add event to queue."""
        scheduled_time = self.simulation_time + delay
        self.event_queue.put(ScheduledEvent(scheduled_time, event))

    def tick(self):
        """Process one simulation tick."""
        self.simulation_time += self.time_increment

        # Check time-based events
        while not self.event_queue.empty():
            scheduled = self.event_queue.peek()
            if scheduled.time <= self.simulation_time:
                self.event_queue.get()
                self.execute(scheduled.event)
            else:
                break

        # Check condition-based events
        for event in self.scenario.events:
            if event.trigger.type == 'condition':
                if self.evaluate_condition(event.trigger.condition):
                    if self.dependencies_met(event):
                        self.execute(event)

    def execute(self, event: ScenarioEvent):
        """Execute an event action."""
        # Check skip conditions
        if event.skipIf and self.evaluate_condition(event.skipIf):
            return
        if event.onlyIf and not self.evaluate_condition(event.onlyIf):
            return

        # Execute action
        action = event.action
        match action.type:
            case 'inject_file':
                self.workcell.write_file(action.path, action.content)
            case 'user_message':
                self.workcell.inject_user_message(action.message)
            case 'trigger_gate':
                self.workcell.run_gate(action.gate)
            case 'spawn_parallel_task':
                self.workcell.spawn_subtask(action.task)
            # ... etc

        # Log execution
        self.event_log.append(ExecutedEvent(
            event_id=event.id,
            time=self.simulation_time,
            action=action,
        ))

        # Schedule dependent events
        for dep_event in self.scenario.events:
            if event.id in (dep_event.dependsOn or []):
                if self.dependencies_met(dep_event):
                    self.schedule(dep_event, timedelta(0))

    def evaluate_condition(self, condition: str) -> bool:
        """Evaluate a condition expression."""
        context = {
            'simulation_time': self.simulation_time,
            'file_modified': self.workcell.was_file_modified,
            'file_exists': self.workcell.file_exists,
            'agent_said': self.workcell.agent_message_contains,
            'gate_passed': self.workcell.gate_passed,
            'random': random.random,
        }
        return eval(condition, {"__builtins__": {}}, context)
```

### Time Acceleration

```python
class TimeAccelerator:
    """Accelerates simulation time for long-horizon scenarios."""

    def __init__(self, real_to_sim_ratio: float = 60.0):
        # 60x = 1 real minute = 1 simulated hour
        self.ratio = real_to_sim_ratio

    def run_scenario(self, scenario: Scenario, timeout_real: timedelta):
        """Run scenario with accelerated time."""
        processor = EventProcessor(scenario)
        start_real = datetime.now()

        while datetime.now() - start_real < timeout_real:
            # Advance simulation time faster than real time
            processor.tick()

            # Check for scenario completion
            if processor.is_complete():
                break

            # Small real-time sleep to prevent CPU spin
            time.sleep(0.01)

        return processor.get_results()
```

---

## Part 4: Synthetic Universe Generation

### Universe Templates

```yaml
# universes/templates/python-web-app.yaml
name: Python Web Application
description: FastAPI app with SQLAlchemy, tests, and CI

structure:
  directories:
    - src/
    - src/api/
    - src/models/
    - src/services/
    - tests/
    - tests/unit/
    - tests/integration/

  files:
    - path: pyproject.toml
      template: pyproject.toml.j2
    - path: src/__init__.py
      content: ""
    - path: src/main.py
      template: fastapi_main.py.j2
    - path: src/api/__init__.py
      content: ""
    - path: src/api/routes.py
      template: api_routes.py.j2

generation:
  # Generate N random endpoints
  endpoints:
    count: { min: 5, max: 15 }
    types: [get, post, put, delete]

  # Generate N random models
  models:
    count: { min: 3, max: 8 }
    fields_per_model: { min: 3, max: 10 }
    field_types: [str, int, float, bool, datetime, Optional[str]]

  # Inject N bugs of various types
  bugs:
    count: { min: 2, max: 5 }
    types:
      - null_pointer: 0.3
      - type_mismatch: 0.2
      - missing_import: 0.15
      - sql_injection: 0.1
      - race_condition: 0.1
      - memory_leak: 0.05
      - other: 0.1

  # Generate realistic git history
  git_history:
    commits: { min: 20, max: 100 }
    authors: { min: 2, max: 5 }
    branch_probability: 0.3
```

### Universe Generator

```python
class UniverseGenerator:
    """Generates synthetic codebases for benchmarking."""

    def generate(self, template: UniverseTemplate, seed: int) -> Universe:
        random.seed(seed)

        # 1. Create directory structure
        workspace = self.create_structure(template.structure)

        # 2. Generate code files
        for file_spec in template.files:
            content = self.render_template(file_spec, template.generation)
            workspace.write(file_spec.path, content)

        # 3. Generate additional entities
        endpoints = self.generate_endpoints(template.generation.endpoints)
        models = self.generate_models(template.generation.models)

        # 4. Wire them together
        self.wire_endpoints_to_models(workspace, endpoints, models)

        # 5. Inject bugs
        bugs = self.inject_bugs(workspace, template.generation.bugs)

        # 6. Generate git history
        self.generate_git_history(workspace, template.generation.git_history)

        return Universe(
            workspace=workspace,
            seed=seed,
            injected_bugs=bugs,
            metadata={
                "endpoints": len(endpoints),
                "models": len(models),
                "files": workspace.file_count(),
            }
        )
```

---

## Part 5: Implementation Roadmap

### Sprint 1: LiteLLM Integration (1 week)

**Deliverables:**
- [ ] Add LiteLLM types to toolchain-editor
- [ ] Create LiteLLM provider definition
- [ ] Build model selector UI component
- [ ] Add fallback chain configuration
- [ ] Integrate with kernel LLM calls
- [ ] Add cost tracking to run output

**Files:**
- `apps/desktop/src/features/toolchain-editor/definitions/litellm-models.ts`
- `apps/desktop/src/features/toolchain-editor/components/LiteLLMTab.tsx`
- `kernel/src/cyntra/llm/litellm_adapter.py`

### Sprint 2: Benchmark Foundation (2 weeks)

**Deliverables:**
- [ ] Define scenario YAML schema
- [ ] Create benchmark directory structure
- [ ] Build scenario loader
- [ ] Implement basic validators (command, python)
- [ ] Add `cyntra bench run` CLI command
- [ ] Create 10 initial code scenarios

**Files:**
- `kernel/src/cyntra/bench/schema.py`
- `kernel/src/cyntra/bench/runner.py`
- `kernel/src/cyntra/bench/validators/`
- `.cyntra/benchmarks/scenarios/code/`

### Sprint 3: Dynamic Event Engine (2 weeks)

**Deliverables:**
- [ ] Implement EventProcessor
- [ ] Add event trigger types
- [ ] Add event action handlers
- [ ] Build condition evaluator
- [ ] Create time acceleration system
- [ ] Add DAG visualization to UI

**Files:**
- `kernel/src/cyntra/scenarios/event_processor.py`
- `kernel/src/cyntra/scenarios/triggers.py`
- `kernel/src/cyntra/scenarios/actions.py`
- `apps/desktop/src/features/kernel/components/EventDAGView.tsx`

### Sprint 4: Universe Generation (1 week)

**Deliverables:**
- [ ] Create universe template schema
- [ ] Build code generator for Python/TypeScript
- [ ] Implement bug injection system
- [ ] Add git history generation
- [ ] Create 3 universe templates

**Files:**
- `kernel/src/cyntra/bench/universes/generator.py`
- `kernel/src/cyntra/bench/universes/templates/`
- `.cyntra/benchmarks/universes/`

### Sprint 5: Reporting & Leaderboard (1 week)

**Deliverables:**
- [ ] Create scoring system
- [ ] Build comparison reports
- [ ] Add leaderboard generation
- [ ] Create benchmark dashboard UI
- [ ] Add trajectory replay viewer

**Files:**
- `kernel/src/cyntra/bench/scoring.py`
- `kernel/src/cyntra/bench/reports.py`
- `apps/desktop/src/features/benchmark/`

### Sprint 6: Fab & Data Scenarios (2 weeks)

**Deliverables:**
- [ ] Create 10 fab scenarios (generation, repair, optimization)
- [ ] Create 10 data scenarios (ETL, SQL, quality)
- [ ] Add domain-specific validators
- [ ] Build fab asset comparison tools
- [ ] Add SQL correctness validators

**Files:**
- `.cyntra/benchmarks/scenarios/fab/`
- `.cyntra/benchmarks/scenarios/data/`
- `kernel/src/cyntra/bench/validators/fab_validators.py`
- `kernel/src/cyntra/bench/validators/data_validators.py`

---

## Success Metrics

| Metric | Target | Measurement |
|--------|--------|-------------|
| Benchmark scenarios | 50+ | Count in `.cyntra/benchmarks/` |
| Agent pass rate visibility | 100% | All runs have scores |
| Event types supported | 10+ | Trigger + action combinations |
| Time acceleration | 60x | 1 hour simulated per minute |
| Cost tracking accuracy | ±5% | Compare to provider invoices |
| Leaderboard latency | <10s | Time to generate comparison |

---

## Appendix: LiteLLM Model Registry

```typescript
// Partial list - full list from LiteLLM docs
const LITELLM_MODELS = {
  anthropic: [
    'claude-opus-4-5-20251101',
    'claude-sonnet-4-20250514',
    'claude-3-5-haiku-20241022',
  ],
  openai: [
    'gpt-4o',
    'gpt-4o-mini',
    'o1-preview',
    'o1-mini',
  ],
  azure: [
    'azure/gpt-4o',
    'azure/gpt-4-turbo',
  ],
  google: [
    'gemini/gemini-2.0-flash',
    'gemini/gemini-1.5-pro',
  ],
  mistral: [
    'mistral/mistral-large-latest',
    'mistral/codestral-latest',
  ],
  groq: [
    'groq/llama-3.3-70b-versatile',
    'groq/mixtral-8x7b-32768',
  ],
  together: [
    'together_ai/meta-llama/Llama-3.3-70B-Instruct-Turbo',
    'together_ai/deepseek-ai/DeepSeek-R1',
  ],
  local: [
    'ollama/llama3.3',
    'ollama/codellama',
  ],
};
```
