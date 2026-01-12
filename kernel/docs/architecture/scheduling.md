# Scheduling Algorithm

## Overview

The scheduling loop is split into two phases:

1. **SchedulingSignalsBuilder** (runner-side) builds a read-only snapshot of runtime
   signals (running tasks, memory/dynamics patterns, controller decisions).
2. **Scheduler** (pure core) consumes the snapshot and returns a **SchedulePlan**
   describing exactly what to run (including speculate parallelism and budgets).

This keeps the scheduling decision deterministic and makes dispatch a direct
execution of the plan.

The runner may cap `signals.speculate_parallelism` based on planner guidance and
available toolchains before scheduling, so the plan reflects the parallelism that
will actually execute.

## Signals + Plan Split

```python
signals = SchedulingSignalsBuilder(...).build(graph, running_task_ids)
plan = Scheduler(config).schedule(graph, signals)
```

### SchedulingSignals (snapshot)

```python
@dataclass(frozen=True)
class SchedulingSignals:
    cycle_started_at: datetime
    running_task_ids: set[str]
    priority_ranks: dict[str, int]
    speculate_parallelism: dict[str, int]
    trap_state_ids: set[str]
    anti_patterns: list[dict[str, Any]]
    success_patterns: list[dict[str, Any]]
    priority_weights: dict[str, float]
```

### SchedulePlan (output)

```python
@dataclass(frozen=True)
class IssuePlan:
    issue_id: str
    run_mode: RunMode  # "single" | "speculate"
    parallelism: int
    estimated_tokens: int
    priority_score: float
    base_priority: int
    adjusted_priority: int
    is_critical_path: bool
    admission_reason: str
    skip_reason: str | None = None

@dataclass(frozen=True)
class SchedulePlan:
    ready_issue_ids: list[str]
    critical_path_ids: list[str]
    scheduled: list[IssuePlan]
    skipped: list[IssuePlan]
    budgets: dict[str, int]
    priority_adjustments: list[PriorityAdjustment]
```

Note: `ready_issue_ids` follows the same ordering used for lane packing (critical
path first, then adjusted priority/rank/risk).

## Ready Set Computation

An issue is ready if:

1. Status is `open` or `ready`
2. All blocking dependencies have status `done`
3. Not currently running in any workcell
4. Attempts < max_attempts

```python
def compute_ready_set(graph: BeadsGraph, running_task_ids: set[str]) -> List[Issue]:
    ready = []

    for issue in graph.issues:
        if issue.status not in ('open', 'ready'):
            continue
        if issue.id in running_task_ids:
            continue
        if issue.dk_attempts >= issue.dk_max_attempts:
            continue

        blockers = graph.get_blocking_deps(issue.id)
        if all(b.status == 'done' for b in blockers):
            ready.append(issue)

    return ready
```

## Critical Path Computation

The critical path is the longest chain through the dependency graph, weighted by estimated effort.

```python
def compute_critical_path(graph: BeadsGraph) -> List[Issue]:
    """
    Critical path = longest chain through the dependency graph
    weighted by estimated effort (dk_size → hours mapping)

    Uses topological sort + dynamic programming
    """
    SIZE_TO_HOURS = {'XS': 1, 'S': 2, 'M': 4, 'L': 8, 'XL': 16}

    eligible = [i for i in graph.issues if i.status in ("open", "ready", "running")]
    eligible_ids = {i.id for i in eligible}

    # Build adjacency list (A blocks B means edge A→B)
    adj = defaultdict(list)
    in_degree = defaultdict(int)

    for dep in graph.deps:
        if dep.dep_type != "blocks":
            continue
        if dep.from_id in eligible_ids and dep.to_id in eligible_ids:
            adj[dep.from_id].append(dep.to_id)
            in_degree[dep.to_id] += 1

    # Topological sort
    queue = deque([i for i in eligible if in_degree[i.id] == 0])
    topo_order = []
    while queue:
        node = queue.popleft()
        topo_order.append(node)
        for neighbor_id in adj[node.id]:
            in_degree[neighbor_id] -= 1
            if in_degree[neighbor_id] == 0:
                queue.append(graph.get_issue(neighbor_id))

    # DP: longest path ending at each node
    dist = {i.id: SIZE_TO_HOURS.get(i.dk_size, 4) for i in eligible}
    parent = {i.id: None for i in eligible}

    for node in topo_order:
        for neighbor_id in adj[node.id]:
            new_dist = dist[node.id] + SIZE_TO_HOURS.get(
                graph.get_issue(neighbor_id).dk_size, 4
            )
            if new_dist > dist[neighbor_id]:
                dist[neighbor_id] = new_dist
                parent[neighbor_id] = node.id

    # Backtrack from max
    end_id = max(dist, key=dist.get)
    path = []
    while end_id:
        path.append(graph.get_issue(end_id))
        end_id = parent[end_id]

    return list(reversed(path))
```

### Critical Path Example

Given this dependency graph:

```
#1 [M] ──blocks──► #2 [S] ──blocks──► #5 [S]
                       │
                       └──blocks──► #6 [XS]

#3 [L] ──blocks──► #4 [M]

#7 [S] (no deps)
```

Size mapping: XS=1h, S=2h, M=4h, L=8h, XL=16h

**Critical paths:**

- Path A: #1(4h) → #2(2h) → #5(2h) = 8h
- Path B: #1(4h) → #2(2h) → #6(1h) = 7h
- Path C: #3(8h) → #4(4h) = 12h ← **Critical path**
- Path D: #7(2h) = 2h

**Scheduling decision:**

1. #3 and #1 and #7 are all ready (no blockers)
2. #3 is on critical path → highest priority
3. #1 unblocks most downstream → second priority
4. #7 is independent → can run in parallel if capacity

## Lane Packing Algorithm

```python
def pack_lanes(
    ready_set: List[Issue],
    critical_path: List[Issue],
    signals: SchedulingSignals,
    config: KernelConfig,
) -> Tuple[List[IssuePlan], List[IssuePlan], dict]:
    """
    Pack ready issues into parallel lanes respecting:
    - max_concurrent_workcells
    - max_concurrent_llm_calls (token budget)
    - Critical path priority (always include CP items first)
    """
    lanes = []
    skipped = []
    remaining_slots = config.max_concurrent_workcells
    remaining_tokens = config.max_concurrent_tokens

    # Priority 1: Critical path items that are ready
    cp_ids = {i.id for i in critical_path}
    cp_ready = [i for i in ready_set if i.id in cp_ids]

    # Priority 2: High priority items
    high_pri = sorted(
        [i for i in ready_set if i.id not in cp_ids],
        key=lambda x: (x.dk_priority, -{"low": 0, "medium": 1, "high": 2}.get(x.dk_risk, 1))
    )

    # Pack into lanes
    for issue in cp_ready + high_pri:
        est_tokens = issue.dk_estimated_tokens or 50000

        # Decide run mode and planned parallelism
        run_mode = "speculate" if should_speculate(issue, critical_path) else "single"
        parallelism = 1
        if run_mode == "speculate":
            desired = signals.speculate_parallelism.get(issue.id, 1)
            parallelism = min(desired, remaining_slots, remaining_tokens // est_tokens)

        if remaining_slots >= parallelism and remaining_tokens >= est_tokens * parallelism:
            lanes.append(IssuePlan(
                issue_id=issue.id,
                run_mode=run_mode,
                parallelism=parallelism,
                estimated_tokens=est_tokens,
                # other fields omitted for brevity
            ))
            remaining_slots -= parallelism
            remaining_tokens -= est_tokens * parallelism
        else:
            skipped.append(IssuePlan(
                issue_id=issue.id,
                run_mode=run_mode,
                parallelism=parallelism,
                estimated_tokens=est_tokens,
                # other fields omitted for brevity
            ))

    return lanes, skipped, {"used_slots": used_slots, "used_tokens": used_tokens}
```

## Speculate + Vote Triggering

```python
def should_speculate(issue: Issue, config: KernelConfig) -> bool:
    """
    Speculate mode is triggered when:
    1. Issue has dk_speculate: true
    2. Issue is on critical path AND has dk_risk >= 'high'
    3. Config has force_speculate enabled
    4. SchedulePlan can allocate parallelism within remaining capacity
    """
    return (
        issue.dk_speculate or
        (issue.dk_risk in ('high', 'critical') and
         issue in compute_critical_path(graph)) or
        config.force_speculate
    )

def dispatch_speculate(issue: Issue, plan: IssuePlan) -> List[Workcell]:
    """
    Spawn multiple workcells for same task with different toolchains.
    Parallelism is taken from the IssuePlan.
    """
    toolchains = ['codex', 'claude', 'opencode']
    workcells = []

    for i, tool in enumerate(toolchains[:plan.parallelism]):
        wc = create_workcell(
            issue=issue,
            toolchain=tool,
            speculate_tag=f"speculate:{['primary', 'alt1', 'alt2'][i]}"
        )
        workcells.append(wc)

    return workcells
```

## Starvation Prevention

```python
def prevent_starvation(ready_set: List[Issue], now: datetime) -> List[Issue]:
    """
    Boost priority of issues that have been ready but unscheduled for too long
    """
    now = datetime.utcnow()

    for issue in ready_set:
        ready_since = issue.ready_since
        if ready_since:
            wait_hours = (now - ready_since).total_seconds() / 3600

            # After 4 hours waiting, boost priority
            if wait_hours > 4 and issue.dk_priority.startswith("P"):
                issue.dk_priority = f"P{max(0, int(issue.dk_priority[1]) - 1)}"

            # After 24 hours, force to front
            if wait_hours > 24:
                issue.dk_priority = 'P0'
                issue.dk_starved = True

    return sorted(ready_set, key=lambda x: (x.dk_priority, x.dk_starved))
```

## Configuration Options

```yaml
scheduling:
  max_concurrent_workcells: 4 # Max parallel workcells
  max_concurrent_tokens: 500000 # Token budget across all concurrent calls
  scheduling_interval_seconds: 30 # How often to re-evaluate ready set
  starvation_threshold_hours: 4 # When to start boosting priority

speculation:
  enabled: true
  default_parallelism: 2 # How many parallel implementations
  max_parallelism: 3
  auto_trigger_on_critical_path: true
  auto_trigger_risk_levels: ["high", "critical"]
```
