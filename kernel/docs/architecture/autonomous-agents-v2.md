# Autonomous Agent Architecture v2 - Additional Safeguards

> Extended mechanisms beyond the core architecture to prevent agent drift and ensure reliable execution.

## Additional Mechanisms

### 1. Browser Automation with agent-browser

The canary test runner now uses [agent-browser](https://github.com/vercel-labs/agent-browser) for real browser automation:

```bash
# Install
npm install -g agent-browser
agent-browser install  # Download Chromium
```

**Workflow:**
```yaml
steps:
  - action: navigate
    url: "http://localhost:3000"
  - action: snapshot  # Get accessibility tree with refs
  - action: click
    ref: "@e2"        # Use refs from snapshot
  - action: assert_visible
    selector: "[data-testid='epoch-indicator']"
  - action: screenshot
    name: "final-state"
```

### 2. Pre-Flight Checklist Gate

Before an agent starts working on a spec, validate the spec itself:

```python
class PreFlightChecker:
    """Validates spec before execution begins."""

    def check(self, spec: dict) -> list[str]:
        errors = []

        # Must have outcomes
        if not spec.get("outcomes"):
            errors.append("Missing outcomes - add user-observable goals")

        # Must have integration workstream
        workstreams = spec.get("workstreams", [])
        has_integration = any(w.get("type") == "integration" for w in workstreams)
        if not has_integration:
            errors.append("Missing integration workstream - add wiring tasks")

        # Must have explicit integration points
        if not spec.get("integrations"):
            errors.append("Missing integration points - add export→target mappings")

        # Must have L3+ acceptance
        acceptance = spec.get("acceptance", {})
        if not acceptance.get("L3_integrated"):
            errors.append("Missing L3 acceptance - add integration criteria")

        return errors
```

### 3. Dependency Graph Validation

Ensure new code is reachable from entry points:

```python
class DependencyGraphValidator:
    """Validates new code is reachable from entry points."""

    def validate_reachability(
        self,
        entry_points: list[Path],
        new_files: list[Path],
    ) -> list[str]:
        """Trace imports from entry points to verify new files are imported."""
        unreachable = []

        graph = self._build_import_graph(entry_points)
        reachable = self._compute_reachable(graph, entry_points)

        for new_file in new_files:
            if new_file not in reachable:
                unreachable.append(
                    f"{new_file} is not reachable from any entry point"
                )

        return unreachable
```

### 4. Outcome Verification Agent

A dedicated agent that runs after implementation to verify outcomes:

```yaml
# .claude/prompts/outcome-verifier.md
name: outcome-verifier
role: verification

prompt: |
  You are an outcome verification agent. Your job is to verify that
  user-observable outcomes are actually achieved.

  For each outcome in the spec:
  1. Attempt to observe the outcome as a user would
  2. Take a screenshot or capture evidence
  3. Report PASS/FAIL with evidence

  You have access to:
  - agent-browser for UI verification
  - Terminal for running the app
  - File system for checking exports

  Be skeptical. An outcome is only PASS if you can see it yourself.
```

### 5. Rollback Points

Create checkpoints that can be rolled back if verification fails:

```python
class RollbackManager:
    """Manages rollback points during implementation."""

    def create_checkpoint(self, name: str) -> str:
        """Create a git stash checkpoint."""
        subprocess.run(["git", "stash", "push", "-m", f"checkpoint:{name}"])
        return subprocess.check_output(
            ["git", "stash", "list", "--format=%H", "-n", "1"]
        ).decode().strip()

    def rollback_to(self, checkpoint_id: str) -> None:
        """Rollback to a checkpoint."""
        subprocess.run(["git", "stash", "apply", checkpoint_id])
```

### 6. Incremental Verification

Verify after each workstream, not just at the end:

```yaml
workstreams:
  - id: "1A"
    name: "Library"
    type: "library"
    verify_after:  # Runs immediately after workstream
      - "rg 'export.*EpochIndicator' src/"
      - "bun typecheck"

  - id: "1B"
    name: "Integration"
    type: "integration"
    verify_after:
      - "rg 'import.*EpochIndicator.*from' components/"
      - "rg '<EpochIndicator' components/"
```

### 7. Semantic Diff Analysis

Analyze what the agent actually changed vs what was requested:

```python
class SemanticDiffAnalyzer:
    """Analyzes semantic meaning of changes."""

    def analyze(
        self,
        spec_tasks: list[dict],
        git_diff: str,
    ) -> dict:
        """Compare requested tasks to actual changes."""
        return {
            "tasks_completed": self._find_completed_tasks(spec_tasks, git_diff),
            "tasks_missing": self._find_missing_tasks(spec_tasks, git_diff),
            "unexpected_changes": self._find_unexpected_changes(spec_tasks, git_diff),
        }
```

### 8. Multi-Model Consensus

For critical decisions, get consensus from multiple models:

```python
class ConsensusGate:
    """Gets consensus from multiple models before proceeding."""

    async def get_consensus(
        self,
        question: str,
        context: str,
        models: list[str] = ["claude-opus-4", "gpt-4o", "gemini-1.5-pro"],
    ) -> dict:
        responses = await asyncio.gather(*[
            self._query_model(model, question, context)
            for model in models
        ])

        # Require majority agreement
        votes = [r.get("answer") for r in responses]
        consensus = max(set(votes), key=votes.count)
        agreement = votes.count(consensus) / len(votes)

        return {
            "consensus": consensus,
            "agreement_ratio": agreement,
            "responses": responses,
        }
```

### 9. Intent Preservation

Track intent through the execution chain:

```yaml
# Preserved in every subagent context
intent_chain:
  original_goal: "User sees epoch in Baia UI"
  current_task: "Create EpochIndicator component"
  integration_target: "Baia.tsx"
  verification: "Screenshot shows epoch-indicator element"
```

### 10. Escape Hatch Detection

Detect when agents are rationalizing skipping requirements:

```python
ESCAPE_HATCH_PATTERNS = [
    r"this (can|could|should|will) be added later",
    r"out of scope for (this|current) task",
    r"leaving for (future|follow-up)",
    r"(optional|nice-to-have) for now",
    r"skipping (for now|temporarily)",
    r"TODO:.*later",
]

def detect_escape_hatches(agent_output: str) -> list[str]:
    """Detect when agent is rationalizing skipping work."""
    import re

    found = []
    for pattern in ESCAPE_HATCH_PATTERNS:
        matches = re.findall(pattern, agent_output, re.IGNORECASE)
        if matches:
            found.append(f"Escape hatch detected: {pattern}")

    return found
```

## Architecture Diagram (Extended)

```
┌─────────────────────────────────────────────────────────────────┐
│                    PRE-FLIGHT VALIDATION                        │
│  - Spec schema validation                                       │
│  - Outcomes present check                                       │
│  - Integration workstream check                                 │
│  - Integration points check                                     │
└────────────────────────┬────────────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────────────┐
│                   IMPLEMENTATION LOOP                           │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Per Workstream:                                          │   │
│  │   1. Create checkpoint                                   │   │
│  │   2. Execute tasks                                       │   │
│  │   3. Run verify_after checks                             │   │
│  │   4. If fail → rollback to checkpoint                    │   │
│  └─────────────────────────────────────────────────────────┘   │
└────────────────────────┬────────────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────────────┐
│                    CODE REVIEW (3 perspectives)                 │
│  ├── Spec Reviewer (matches requirements?)                      │
│  ├── Integration Reviewer (is it wired up?)                     │
│  └── Adversarial Reviewer (what's broken?)                      │
└────────────────────────┬────────────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────────────┐
│                    INVARIANT GATES                              │
│  ├── exports-have-importers                                     │
│  ├── components-are-rendered                                    │
│  ├── hooks-are-called                                           │
│  ├── dependency-graph-reachable (NEW)                           │
│  └── escape-hatch-detection (NEW)                               │
└────────────────────────┬────────────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────────────┐
│                  SEMANTIC DIFF ANALYSIS                         │
│  Compare requested tasks to actual changes                      │
│  Flag missing tasks or unexpected changes                       │
└────────────────────────┬────────────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────────────┐
│               OUTCOME VERIFICATION AGENT                        │
│  For each outcome:                                              │
│    1. Run app with agent-browser                                │
│    2. Navigate to feature                                       │
│    3. Verify visibility/functionality                           │
│    4. Capture screenshot evidence                               │
└────────────────────────┬────────────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────────────┐
│                   CANARY TESTS                                  │
│  agent-browser automation:                                      │
│    - navigate, snapshot, click @refs                            │
│    - assert_visible, assert_no_console_errors                   │
│    - screenshot for evidence                                    │
└────────────────────────┬────────────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────────────┐
│                      DONE                                       │
│  L4+ Acceptance complete with visual evidence                   │
└─────────────────────────────────────────────────────────────────┘
```

## Implementation Priority

| Mechanism | Effort | Impact | Priority |
|-----------|--------|--------|----------|
| agent-browser integration | Low | High | ✅ Done |
| Pre-flight checklist | Low | High | P0 |
| Escape hatch detection | Low | Medium | P0 |
| Incremental verification | Medium | High | P1 |
| Dependency graph validation | Medium | High | P1 |
| Semantic diff analysis | High | Medium | P2 |
| Multi-model consensus | Medium | Medium | P2 |
| Rollback points | Medium | Medium | P2 |

## Usage

### Install agent-browser

```bash
npm install -g agent-browser
agent-browser install
```

### Run Pre-Flight Check

```bash
cyntra spec validate path/to/spec.yaml
```

### Run Canary with Browser Automation

```bash
cyntra canary run baia-epoch --headed  # Show browser window
cyntra canary run baia-epoch           # Headless
```

### Check for Escape Hatches

```bash
cyntra gates escape-hatch --run-log .cyntra/runs/latest/log.jsonl
```
