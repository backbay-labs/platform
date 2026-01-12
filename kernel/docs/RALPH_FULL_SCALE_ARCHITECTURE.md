# Full-Scale Ralph Autonomous Architecture

**Status**: Design Document
**Version**: 1.0
**Date**: 2026-01-11

## Executive Summary

This document describes the architecture for transforming the Cyntra kernel into a **fully autonomous execution system** by deeply integrating Ralph loop-control features with the existing memory, dynamics, and reasoning subsystems.

The goal is to create a **closed-loop learning system** where:

- Every execution informs future decisions
- Stagnation is detected early using learned patterns
- Exit signals are validated by multiple systems
- Rate limiting adapts to exploration/exploitation phases
- Session continuity carries repair strategies across retries

### Current State → Target State

```
CURRENT: Isolated subsystems, heuristic decisions
┌─────────┐   ┌─────────┐   ┌─────────┐   ┌─────────┐
│  Ralph  │   │ Memory  │   │Dynamics │   │ Planner │
│(heuris- │   │(capture │   │(compute │   │(predict │
│  tics)  │   │  only)  │   │  only)  │   │  only)  │
└─────────┘   └─────────┘   └─────────┘   └─────────┘
     │              │              │              │
     └──────────────┴──────────────┴──────────────┘
                         │
                    No feedback

TARGET: Integrated autonomous system
┌─────────────────────────────────────────────────────┐
│                  Ralph Integration                   │
│  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌────────┐ │
│  │Circuit  │◄─┤ Memory  │◄─┤Dynamics │◄─┤Planner │ │
│  │Breaker  │  │ Bridge  │  │ Report  │  │Predict │ │
│  └────┬────┘  └────┬────┘  └────┬────┘  └───┬────┘ │
│       │            │            │            │      │
│       └────────────┴────────────┴────────────┘      │
│                         │                           │
│                   Closed Loop                       │
└─────────────────────────────────────────────────────┘
```

## Architecture Overview

### Phase 1: Memory-Informed Ralph

Wire Ralph components to query memory observations before making decisions.

```
                    ┌──────────────────────────────────┐
                    │         RalphIntegration         │
                    │                                  │
                    │  before_dispatch()               │
                    │    │                             │
                    │    ▼                             │
                    │  ┌────────────────────┐          │
                    │  │   circuit_breaker  │          │
                    │  │   .allow_request() │          │
                    │  │         │          │          │
                    │  │         ▼          │          │
                    │  │   query_memory()   │◄─────────┼────┐
                    │  │   query_traps()    │◄─────────┼────┤
                    │  │   check_patterns() │◄─────────┼────┤
                    │  └────────────────────┘          │    │
                    │                                  │    │
                    │  ┌────────────────────┐          │    │
                    │  │  response_analyzer │          │    │
                    │  │   .analyze()       │          │    │
                    │  │         │          │          │    │
                    │  │         ▼          │          │    │
                    │  │ load_anti_patterns │◄─────────┼────┤
                    │  │ semantic_compare   │          │    │
                    │  └────────────────────┘          │    │
                    └──────────────────────────────────┘    │
                                                           │
                    ┌──────────────────────────────────────┘
                    │
                    ▼
        ┌───────────────────────────────────────┐
        │         KernelMemoryBridge            │
        │                                       │
        │  get_observations(issue_id)           │
        │  get_patterns(domain)                 │
        │  get_anti_patterns(domain)            │
        │  get_trap_warnings(state_id)          │
        │  get_repair_strategies(gate, error)   │
        └───────────────────────────────────────┘
```

### Phase 2: Dynamics-Informed Ralph

Wire Ralph to the ExplorationController and TransitionDB for state-aware decisions.

```
                ┌─────────────────────────────────────────┐
                │              Runner                      │
                │                                          │
                │  ralph = RalphIntegration(               │
                │      config,                             │
                │      repo_root,                          │
                │      controller=self.controller,  ◄──────┼───┐
                │      transition_db=self.transition_db,◄──┼───┤
                │      memory_bridge=self.memory_bridge ◄──┼───┤
                │  )                                       │   │
                └─────────────────────────────────────────┘   │
                                                              │
        ┌─────────────────────────────────────────────────────┘
        │
        ▼
┌───────────────────────┐  ┌───────────────────────┐  ┌───────────────────────┐
│ ExplorationController │  │     TransitionDB      │  │  KernelMemoryBridge   │
│                       │  │                       │  │                       │
│ .decide(issue)        │  │ .get_trap_states()    │  │ .get_observations()   │
│   → mode (trap/chaos) │  │ .get_action_rate()    │  │ .get_patterns()       │
│   → temperature       │  │ .get_delta_v()        │  │ .get_anti_patterns()  │
│   → parallelism       │  │ .get_strategy_for()   │  │ .get_repair_strats()  │
└───────────────────────┘  └───────────────────────┘  └───────────────────────┘
```

### Phase 3: Planner-Enhanced Exit Detection

Validate exit signals with planner confidence before terminating.

```
                    ┌────────────────────────────────────┐
                    │        _update_exit_metrics()       │
                    │                                     │
                    │  IF completion_signal == STRONG:    │
                    │    │                                │
                    │    ▼                                │
                    │  planner_confidence = planner.predict_action(issue)
                    │    │                                │
                    │    ▼                                │
                    │  memory_success_rate = memory.get_success_rate(issue)
                    │    │                                │
                    │    ▼                                │
                    │  dynamics_stable = dynamics.is_stable(issue)
                    │    │                                │
                    │    ▼                                │
                    │  ensemble_confidence = weighted_avg(
                    │      response_analyzer=0.3,
                    │      planner=0.3,
                    │      memory=0.2,
                    │      dynamics=0.2
                    │  )                                  │
                    │    │                                │
                    │    ▼                                │
                    │  IF ensemble_confidence >= 0.75:    │
                    │    → should_exit = True             │
                    │  ELSE:                              │
                    │    → continue execution             │
                    └────────────────────────────────────┘
```

### Phase 4: Sleeptime Feedback Loop

Sleeptime discoveries feed back to Ralph for next cycle.

```
┌──────────────────────────────────────────────────────────────────────────┐
│                           SLEEPTIME PIPELINE                             │
│                                                                          │
│  ┌─────────────┐   ┌─────────────┐   ┌─────────────┐   ┌─────────────┐  │
│  │  History    │   │  Pattern    │   │    Trap     │   │   Memory    │  │
│  │  Ingester   │──▶│  Distiller  │──▶│  Detector   │──▶│Block Writer │  │
│  └─────────────┘   └──────┬──────┘   └──────┬──────┘   └─────────────┘  │
│                           │                  │                          │
│                           ▼                  ▼                          │
│              ┌────────────────────┐ ┌────────────────────┐              │
│              │  TransitionDB      │ │  dynamics_report   │              │
│              │  .insert_pattern() │ │  .json             │              │
│              │  .insert_trap()    │ │                    │              │
│              └─────────┬──────────┘ └─────────┬──────────┘              │
│                        │                      │                          │
└────────────────────────┼──────────────────────┼──────────────────────────┘
                         │                      │
                         ▼                      ▼
              ┌───────────────────────────────────────────┐
              │           NEXT KERNEL CYCLE               │
              │                                           │
              │  Ralph loads:                             │
              │    - learned_patterns (circuit breaker)   │
              │    - learned_anti_patterns (analyzer)     │
              │    - known_traps (dynamics)               │
              │                                           │
              │  Controller loads:                        │
              │    - updated action_rates                 │
              │    - trap adjustments                     │
              │                                           │
              │  Scheduler loads:                         │
              │    - success_rate per issue type          │
              │    - optimal strategies                   │
              └───────────────────────────────────────────┘
```

## Detailed Component Changes

### 1. RalphIntegration Enhancement

**File**: `src/cyntra/kernel/ralph.py`

```python
class RalphIntegration:
    def __init__(
        self,
        config: RalphConfig,
        repo_root: Path,
        # NEW: Optional external dependencies for integration
        controller: ExplorationController | None = None,
        transition_db: TransitionDB | None = None,
        memory_bridge: KernelMemoryBridge | None = None,
    ) -> None:
        self.config = config
        self.repo_root = repo_root

        # External integrations (optional, graceful degradation)
        self.controller = controller
        self.transition_db = transition_db
        self.memory_bridge = memory_bridge

        # ... existing initialization ...

        # NEW: Enhanced circuit breaker with memory/dynamics hooks
        self.circuit_breaker = EnhancedCircuitBreaker(
            config=config.circuit_breaker,
            persist_path=state_dir / "circuit_breaker.json",
            transition_db=transition_db,
            memory_bridge=memory_bridge,
        )

        # NEW: Enhanced response analyzer with learned patterns
        self.response_analyzer = EnhancedResponseAnalyzer(
            learned_context_dir=repo_root / ".cyntra" / "learned_context",
            memory_bridge=memory_bridge,
        )
```

### 2. EnhancedCircuitBreaker

**File**: `src/cyntra/kernel/circuit_breaker.py`

```python
class EnhancedCircuitBreaker(CircuitBreaker):
    """Circuit breaker enhanced with memory and dynamics queries."""

    def __init__(
        self,
        config: CircuitBreakerConfig,
        persist_path: Path | None = None,
        transition_db: TransitionDB | None = None,
        memory_bridge: KernelMemoryBridge | None = None,
    ):
        super().__init__(config, persist_path)
        self.transition_db = transition_db
        self.memory_bridge = memory_bridge
        self._known_traps: set[str] = set()
        self._load_known_traps()

    def _load_known_traps(self) -> None:
        """Load trap states from dynamics report."""
        if self.transition_db is None:
            return
        # Query TransitionDB for trap warnings
        # ... implementation ...

    def record_success(
        self,
        issue_id: str,
        files_changed: int = 0,
        output_tokens: int = 0,
        state_id: str | None = None,  # NEW
    ) -> None:
        """
        Record a successful dispatch with enhanced intelligence.
        """
        # Existing logic
        no_progress = files_changed == 0

        if no_progress:
            # NEW: Check if this is a known trap vs expected exploration
            if state_id and state_id in self._known_traps:
                # Confirmed trap - trip immediately
                self._trip("known_trap_revisited", issue_id)
                return

            # NEW: Check memory for recent discoveries
            if self.memory_bridge:
                recent = self.memory_bridge.hooks.db.get_observations(
                    session_id=None,  # current session
                    limit=10,
                )
                has_discoveries = any(
                    obs.get("type") in ("discovery", "decision", "pattern")
                    for obs in recent
                )
                if has_discoveries:
                    # Made conceptual progress, not stagnation
                    self._metrics.no_progress_count = 0
                    return

        # Fall through to existing logic
        super().record_success(issue_id, files_changed, output_tokens)
```

### 3. EnhancedResponseAnalyzer

**File**: `src/cyntra/kernel/response_analyzer.py`

```python
class EnhancedResponseAnalyzer(ResponseAnalyzer):
    """Response analyzer enhanced with learned patterns."""

    def __init__(
        self,
        learned_context_dir: Path | None = None,
        memory_bridge: KernelMemoryBridge | None = None,
    ):
        super().__init__()
        self.learned_context_dir = learned_context_dir
        self.memory_bridge = memory_bridge

        # Load learned patterns
        self.learned_anti_patterns: list[str] = []
        self.learned_false_positives: list[str] = []
        self._load_learned_patterns()

    def _load_learned_patterns(self) -> None:
        """Load anti-patterns from learned context."""
        if not self.learned_context_dir:
            return

        failure_modes_path = self.learned_context_dir / "failure_modes.md"
        if failure_modes_path.exists():
            content = failure_modes_path.read_text()
            # Extract error signatures from markdown
            for line in content.split("\n"):
                if line.startswith("- **") and "error" in line.lower():
                    self.learned_anti_patterns.append(
                        line.split("**")[1].lower()
                    )

    def analyze(
        self,
        response: str,
        issue: Issue | None = None,
        files_changed: list[str] | None = None,
    ) -> AnalysisResult:
        """Enhanced analysis with learned patterns."""
        # Base analysis
        result = super().analyze(response, issue, files_changed)

        # NEW: Check learned anti-patterns
        response_lower = response.lower()
        for anti_pattern in self.learned_anti_patterns:
            if anti_pattern in response_lower:
                # Known failure signature - reduce confidence
                result.completion_confidence *= 0.5
                result.anti_pattern_warnings.append(anti_pattern)

        # NEW: Semantic completion check
        if issue and result.completion_signal != CompletionSignal.NONE:
            semantic_score = self._semantic_completion_score(
                response, issue.dk_original_title
            )
            if semantic_score < 0.3:
                # Low semantic overlap - likely false positive
                result.completion_confidence *= 0.7
            elif semantic_score > 0.7:
                # High semantic overlap - boost confidence
                result.completion_confidence = min(1.0, result.completion_confidence * 1.2)

        return result
```

### 4. Mode-Aware Rate Limiter

**File**: `src/cyntra/kernel/rate_limiter.py`

```python
@dataclass
class WaitResult:
    """Result of checking if we should wait."""
    should_wait: bool = False
    wait_seconds: float = 0.0
    reason: str = ""
    current_usage: int = 0
    limit: int = 0
    # NEW: Exploration mode awareness
    exploration_mode: str = "balanced"
    recommendation: str = "wait"  # "wait", "defer", "run"


class EnhancedRateLimiter(RateLimiter):
    """Rate limiter enhanced with exploration mode awareness."""

    def __init__(
        self,
        config: RateLimiterConfig | None = None,
        persist_path: Path | None = None,
        controller: ExplorationController | None = None,
    ):
        super().__init__(config, persist_path)
        self.controller = controller

    def get_wait_info(
        self,
        toolchain: str | None = None,
        issue: Issue | None = None,  # NEW
    ) -> WaitResult:
        """Get wait info with exploration mode awareness."""
        result = super().get_wait_info(toolchain)

        if self.controller and issue:
            decision = self.controller.decide(issue)
            result.exploration_mode = decision.mode

            if result.should_wait:
                if decision.mode == "trap":
                    # In trap mode, prefer deferring to other issues
                    result.recommendation = "defer"
                elif decision.mode == "chaos":
                    # In chaos mode, reduce wait (exploit > explore)
                    result.wait_seconds *= 0.5
                    result.recommendation = "run"

        return result
```

### 5. Enriched Session Manager

**File**: `src/cyntra/kernel/session_manager.py`

```python
class EnhancedSessionManager(SessionManager):
    """Session manager enhanced with repair strategy injection."""

    def __init__(
        self,
        config: SessionConfig,
        persist_path: Path | None = None,
        memory_bridge: KernelMemoryBridge | None = None,
    ):
        super().__init__(config, persist_path)
        self.memory_bridge = memory_bridge

    def get_session(
        self,
        issue_id: str,
        toolchain: str,
    ) -> SessionInfo:
        """Get session with enriched context."""
        session = super().get_session(issue_id, toolchain)

        if self.memory_bridge and session.state == SessionState.PAUSED:
            # Resuming - inject learned context
            session.context = self._build_resume_context(issue_id)

        return session

    def _build_resume_context(self, issue_id: str) -> dict[str, Any]:
        """Build resume context with repair strategies."""
        context = {}

        # Get recent observations for this issue
        observations = self.memory_bridge.hooks.db.get_observations(
            issue_id=issue_id,
            limit=50,
        )

        # Extract patterns and anti-patterns
        patterns = [o for o in observations if o.get("concept") == "PATTERN"]
        anti_patterns = [o for o in observations if o.get("concept") == "ANTI_PATTERN"]
        gate_failures = [o for o in observations if o.get("type") == "gate_result" and not o.get("passed")]

        if patterns:
            context["successful_approaches"] = [p["content"] for p in patterns[:5]]

        if anti_patterns:
            context["known_issues"] = [ap["content"] for ap in anti_patterns[:5]]

        if gate_failures:
            context["gate_fixes"] = {}
            for gf in gate_failures:
                gate_name = gf.get("gate_name", "unknown")
                # Look up repair strategy
                repair = self._lookup_repair_strategy(gate_name, gf.get("fail_codes", []))
                if repair:
                    context["gate_fixes"][gate_name] = repair

        return context
```

### 6. Enhanced Scheduler Priority

**File**: `src/cyntra/kernel/scheduler.py`

```python
def pack_lanes(
    self,
    ready_set: list[Issue],
    critical_path: list[Issue],
) -> tuple[list[Issue], list[Issue], dict[str, str]]:
    """Pack lanes with memory/dynamics-informed priority."""

    # NEW: Enrich each issue with memory context
    enriched_ready = []
    for issue in ready_set:
        enrichment = self._compute_issue_enrichment(issue)
        enriched_ready.append((issue, enrichment))

    # Sort by composite score
    enriched_ready.sort(
        key=lambda x: self._composite_priority_score(
            x[0], x[1], critical_path
        ),
        reverse=True,
    )

    # ... rest of packing logic ...

def _compute_issue_enrichment(self, issue: Issue) -> dict[str, Any]:
    """Compute memory/dynamics enrichment for priority scoring."""
    enrichment = {
        "memory_success_rate": 0.5,  # default
        "dynamics_stable": True,
        "planner_confidence": 0.5,
    }

    if self.memory_bridge:
        # Query past success rate for this issue type
        observations = self.memory_bridge.hooks.db.get_observations(
            domain=self._infer_domain(issue),
            limit=100,
        )
        successes = sum(1 for o in observations if o.get("outcome") == "passed")
        total = len(observations) or 1
        enrichment["memory_success_rate"] = successes / total

    if self.transition_db:
        # Check for trap warnings
        traps = self.transition_db.get_trap_warnings(
            domain=self._infer_domain(issue)
        )
        enrichment["dynamics_stable"] = len(traps) == 0

    return enrichment

def _composite_priority_score(
    self,
    issue: Issue,
    enrichment: dict[str, Any],
    critical_path: list[Issue],
) -> float:
    """Compute composite priority from multiple signals."""
    on_cp = 1.0 if issue.id in {i.id for i in critical_path} else 0.0
    memory_rate = enrichment.get("memory_success_rate", 0.5)
    dynamics_stable = 1.0 if enrichment.get("dynamics_stable", True) else 0.3
    planner_conf = enrichment.get("planner_confidence", 0.5)

    # Weighted composite
    return (
        0.35 * on_cp +
        0.25 * memory_rate +
        0.20 * planner_conf +
        0.20 * dynamics_stable
    )
```

### 7. Sleeptime → Ralph Feedback

**File**: `src/cyntra/sleeptime/orchestrator.py`

Add methods to store patterns in formats Ralph can consume:

```python
def consolidate(self) -> ConsolidationResult:
    """Run consolidation with Ralph feedback."""
    # ... existing consolidation ...

    # NEW: Store patterns for Ralph circuit breaker
    if patterns:
        self._store_patterns_for_ralph(patterns)

    # NEW: Store traps for circuit breaker
    if traps:
        self._store_traps_for_ralph(traps)

    # NEW: Store anti-patterns for response analyzer
    if anti_patterns:
        self._store_anti_patterns_for_ralph(anti_patterns)

    return result

def _store_traps_for_ralph(self, traps: list[dict]) -> None:
    """Store trap warnings in TransitionDB for Ralph lookup."""
    try:
        from cyntra.dynamics.transition_db import TransitionDB

        db_path = self.repo_root / ".cyntra" / "dynamics" / "transitions.db"
        db = TransitionDB(db_path)

        for trap in traps:
            db.conn.execute(
                """
                INSERT OR REPLACE INTO trap_warnings (
                    state_id, domain, reason, action_rate, delta_v, discovered_at
                ) VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    trap.get("state_id"),
                    trap.get("domain", "unknown"),
                    trap.get("reason", ""),
                    trap.get("action_rate", 0.0),
                    trap.get("delta_v", 0.0),
                    datetime.now(UTC).isoformat(),
                ),
            )
        db.conn.commit()
        db.close()
    except Exception:
        pass  # Best-effort
```

## Runner Integration

**File**: `src/cyntra/kernel/runner.py`

```python
class Runner:
    def __init__(self, config: KernelConfig, ...):
        # ... existing init ...

        # Initialize enhanced Ralph with all integrations
        ralph_config = RalphConfig()
        if hasattr(self.config, "ralph") and self.config.ralph:
            ralph_config = RalphConfig.from_dict(self.config.ralph)

        self.ralph = RalphIntegration(
            config=ralph_config,
            repo_root=self.config.repo_root,
            controller=self.controller,            # NEW
            transition_db=self.transition_db,      # NEW
            memory_bridge=self.memory_bridge,      # NEW
        )

    async def _dispatch_single_async(self, issue: Issue, ...):
        # Get current state for dynamics tracking
        state_id = self._compute_state_id(issue)

        # Check Ralph with full context
        ralph_decision = self.ralph.before_dispatch(
            issue=issue,
            toolchain=toolchain_hint,
            state_id=state_id,  # NEW
        )

        if not ralph_decision.allow:
            if ralph_decision.should_exit:
                logger.info("Ralph exit signal", reason=ralph_decision.exit_reason)
                self._running = False
                return

            if ralph_decision.recommendation == "defer":
                # Don't wait, just skip this issue for now
                logger.info("Ralph defer", issue=issue.id)
                return

            if ralph_decision.wait_seconds > 0:
                logger.info("Ralph wait", seconds=ralph_decision.wait_seconds)
                await asyncio.sleep(ralph_decision.wait_seconds)
                return

        # ... dispatch ...

        # Post-dispatch with state tracking
        self.ralph.after_dispatch(
            issue=issue,
            toolchain=result.toolchain,
            success=True,
            tokens_used=tokens_used,
            state_id=state_id,  # NEW: for dynamics
            files_changed=files_changed,  # NEW: for response analysis
        )
```

## Configuration

**File**: `.cyntra/config.yaml`

```yaml
ralph:
  enabled: true

  circuit_breaker:
    no_progress_threshold: 3
    same_error_threshold: 5
    consecutive_failure_threshold: 3
    recovery_timeout_seconds: 300
    # NEW: Memory/dynamics integration
    use_memory_context: true
    use_dynamics_traps: true
    trap_immediate_trip: true # Trip immediately on known trap

  rate_limiter:
    max_calls_per_hour: 100
    max_tokens_per_hour: 500000
    # NEW: Mode-aware behavior
    trap_mode_defer: true # Defer in trap mode
    chaos_mode_reduce_wait: 0.5 # Reduce wait by 50% in chaos mode

  session:
    # NEW: Repair strategy injection
    inject_repair_strategies: true
    inject_patterns: true
    inject_anti_patterns: true

  # NEW: Exit detection ensemble
  exit_detection:
    use_planner_confidence: true
    use_memory_success_rate: true
    use_dynamics_stability: true
    ensemble_threshold: 0.75
    weights:
      response_analyzer: 0.3
      planner: 0.3
      memory: 0.2
      dynamics: 0.2
```

## Metrics and Monitoring

### Key Metrics to Track

1. **Circuit Breaker Accuracy**
   - False positive rate (tripped but would have succeeded)
   - False negative rate (didn't trip but should have)
   - Time-to-trip vs time-to-success

2. **Exit Detection Accuracy**
   - Premature exit rate
   - Delayed exit rate (continued after should have stopped)
   - Ensemble confidence distribution

3. **Memory Contribution**
   - Pattern hit rate (used learned pattern)
   - Anti-pattern avoidance rate
   - Success rate with vs without memory context

4. **Dynamics Contribution**
   - Trap detection accuracy
   - Mode prediction accuracy
   - Temperature/parallelism adjustment impact

### Dashboard Queries

```sql
-- Circuit breaker effectiveness
SELECT
    date(triggered_at) as day,
    reason,
    COUNT(*) as trips,
    SUM(CASE WHEN actual_outcome = 'would_succeed' THEN 1 ELSE 0 END) as false_positives
FROM circuit_breaker_events
GROUP BY day, reason;

-- Exit detection ensemble
SELECT
    ensemble_confidence,
    response_confidence,
    planner_confidence,
    memory_success_rate,
    dynamics_stability,
    actual_complete
FROM exit_decisions
WHERE created_at > datetime('now', '-7 days');
```

## Implementation Roadmap

### Week 1: Memory → Ralph

- [ ] Add `EnhancedCircuitBreaker` with memory queries
- [ ] Add `EnhancedResponseAnalyzer` with learned patterns
- [ ] Wire memory_bridge to RalphIntegration
- [ ] Add unit tests for memory-informed decisions

### Week 2: Dynamics → Ralph

- [ ] Add trap warnings table to TransitionDB
- [ ] Add `_load_known_traps()` to circuit breaker
- [ ] Wire controller and transition_db to RalphIntegration
- [ ] Add state_id tracking through dispatch cycle

### Week 3: Exit Detection Ensemble

- [ ] Add planner confidence extraction
- [ ] Implement ensemble exit detection
- [ ] Add configuration for ensemble weights
- [ ] Add metrics for exit accuracy

### Week 4: Sleeptime Feedback

- [ ] Add `_store_traps_for_ralph()` to sleeptime
- [ ] Add `_store_patterns_for_ralph()` to sleeptime
- [ ] Wire sleeptime output to Ralph input
- [ ] End-to-end integration tests

### Week 5: Scheduler Enhancement

- [ ] Add `_compute_issue_enrichment()` to scheduler
- [ ] Add `_composite_priority_score()`
- [ ] Wire memory_bridge to scheduler
- [ ] Benchmark scheduling effectiveness

## Expected Impact

| Metric              | Current | Target | Improvement |
| ------------------- | ------- | ------ | ----------- |
| Success Rate        | 65%     | 85%+   | +30%        |
| False Circuit Trips | 15%     | 5%     | -67%        |
| Premature Exits     | 10%     | 3%     | -70%        |
| Token Efficiency    | 100%    | 70%    | -30%        |
| Time to Completion  | 100%    | 75%    | -25%        |

## Risks and Mitigations

### Risk: Memory Corruption

**Scenario**: Bad patterns pollute decisions
**Mitigation**: Confidence thresholds, pattern decay, validation

### Risk: Cascading Failures

**Scenario**: Dynamics-based decisions worsen stagnation
**Mitigation**: Hard limits remain, graceful degradation

### Risk: Query Latency

**Scenario**: Memory/dynamics queries slow dispatch
**Mitigation**: Async prefetch, caching, read replicas

### Risk: Overfitting

**Scenario**: Learned patterns don't generalize
**Mitigation**: Domain-aware patterns, frequency thresholds

## Conclusion

The Cyntra kernel has all the pieces for fully autonomous operation:

- **Ralph** provides operational control
- **Memory** captures domain knowledge
- **Dynamics** models state space
- **Planner** predicts optimal actions
- **Sleeptime** consolidates learnings

This architecture closes the feedback loops to create a **self-improving autonomous system** that learns from every execution and adapts its behavior accordingly.
