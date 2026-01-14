# Cyntra "Execution Everywhere" Integration Architecture

**Version:** 1.0.0
**Date:** 2026-01-12
**Status:** Draft Proposal

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Provider Landscape Matrix](#2-provider-landscape-matrix)
3. [Recommended MVP Scope (Phase 1)](#3-recommended-mvp-scope-phase-1)
4. [Architecture Proposal](#4-architecture-proposal)
5. [Implementation Plan](#5-implementation-plan)
6. [Reference Workflows](#6-reference-workflows)
7. [Helm Chart Plan](#7-helm-chart-plan)
8. [Risks & Open Questions](#8-risks--open-questions)
9. [Appendix: Documentation Sources](#9-appendix-documentation-sources)

---

## 1. Executive Summary

### What We're Building

A unified **Execution Provider** abstraction that enables Cyntra to run toolchains and jobs across any execution environment while maintaining consistent:

- **Provenance** - Every step produces traceable, verifiable ledger events
- **Security** - Secrets isolation, sandboxing, least-privilege execution
- **Observability** - Unified logs/metrics/traces correlated by run_id
- **Reproducibility** - Same toolchain runs identically anywhere

### Why This Matters

Cyntra currently executes work in local workcells (git worktrees). This limits:
- Scalability (bounded by local machine resources)
- Isolation (workcells share filesystem/network)
- GPU access (no native GPU workcells)
- Integration (can't leverage existing orchestrators)

With Execution Everywhere, Cyntra becomes the **orchestration layer** that dispatches to the best execution environment for each task.

### What Ships First (Phase 1)

1. **Local Provider** - Enhanced local workcell execution (baseline)
2. **E2B Provider** - Cloud sandboxes for isolated execution
3. **Modal Provider** - Serverless GPU/CPU for compute-heavy work
4. **MCP Provider** - Tool server discovery and invocation

These four providers unlock 80% of use cases while establishing patterns for Phase 2 (Dagster, Airflow, K8s/Ray, n8n) and Phase 3 (Devin, Cursor, agent frameworks).

---

## 2. Provider Landscape Matrix

| Provider | Type | GPU | Isolation | Cost Model | Cold Start | Integration Complexity | Best For |
|----------|------|-----|-----------|------------|------------|------------------------|----------|
| **Local** | Workcell | Host | Git worktree | Free | 0ms | Low | Development, testing |
| **E2B** | Sandbox | No | Full VM | Per-second | ~150ms | Medium | Untrusted code, evals |
| **Modal** | Serverless | Yes | Container | Per-second | ~1-5s | Medium | GPU inference, batch |
| **Runpod** | GPU Cloud | Yes | Container/VM | Per-second | 5-30s | Medium | Training, long GPU |
| **Ray** | Cluster | Yes | Process | Self-hosted | 0ms (warm) | High | Distributed compute |
| **Dagster** | Orchestrator | Via jobs | Job-level | Self-hosted | N/A | Medium | Data pipelines |
| **Airflow** | Orchestrator | Via tasks | Task-level | Self-hosted | N/A | Medium | DAG workflows |
| **n8n** | Automation | No | Workflow | Self-hosted | N/A | Low | No-code integration |
| **MCP** | Tool Protocol | No | Server-level | N/A | N/A | Medium | Tool discovery |
| **Devin** | Agent | Yes | Full VM | Per-session | ~5s | Medium | Complex eng tasks |
| **Cursor** | IDE Agent | Host | None | N/A | N/A | Low | Local dev assist |

### Provider Details

#### E2B (Sandbox Execution)
- **Capabilities**: Full VM isolation, ~150ms startup, Python/JS SDKs, filesystem persistence via snapshots
- **Limitations**: No GPU, 24hr max runtime (Pro), 1hr (Base), 500k inode limit
- **API Surface**: `Sandbox.create()`, `sandbox.filesystem`, `sandbox.commands`, `sandbox.setTimeout()`, `sandbox.kill()`
- **Auth**: API key
- **Best Patterns**: Execute untrusted code, run evals, prototype agent environments

#### Modal (Serverless Functions)
- **Capabilities**: GPU (H100/A100), auto-scaling, Volumes for persistence, Secrets management, 16MB→TiB file support
- **Limitations**: Best for stateless jobs, explicit commit/reload for volumes
- **API Surface**: `@app.function()`, `modal.Volume`, `modal.Secret`, `modal volume` CLI
- **Auth**: API token via dashboard/CLI
- **Best Patterns**: GPU inference, batch processing, model training checkpoints

#### Runpod (GPU Cloud)
- **Capabilities**: Persistent pods, serverless endpoints, network volumes, wide GPU selection
- **Limitations**: More suited for persistent workloads than ephemeral
- **API Surface**: REST API for pods, serverless endpoints, templates
- **Auth**: API key
- **Best Patterns**: Long-running training, dedicated GPU instances

#### Ray (Distributed Compute)
- **Capabilities**: Jobs API, Serve for inference, native K8s integration, distributed actors
- **Limitations**: Requires cluster management, learning curve
- **API Surface**: `ray job submit`, REST API, Python SDK
- **Auth**: Ray Dashboard token
- **Best Patterns**: Parallel step execution, distributed inference, speculate+vote at scale

#### Dagster (Data Orchestrator)
- **Capabilities**: Assets, sensors, schedules, GraphQL API, rich metadata
- **Limitations**: Designed for data pipelines, not general compute
- **API Surface**: `@sensor`, `RunRequest`, GraphQL mutations
- **Auth**: Dagster Cloud or self-hosted
- **Best Patterns**: Trigger Cyntra from data events, run data ETL from Cyntra

#### Airflow (DAG Orchestrator)
- **Capabilities**: DAG triggering, REST API v2, extensive operator ecosystem
- **Limitations**: Heavy infrastructure, designed for batch DAGs
- **API Surface**: REST API `/dags/{dag_id}/dagRuns`
- **Auth**: API token
- **Best Patterns**: Trigger existing DAGs from Cyntra, schedule recurring jobs

#### n8n (Workflow Automation)
- **Capabilities**: Webhook nodes, 400+ integrations, visual workflow builder
- **Limitations**: Not designed for compute-heavy work
- **API Surface**: Webhook triggers (test/production URLs), HTTP response nodes
- **Auth**: Basic auth, header auth, JWT
- **Best Patterns**: Trigger Cyntra from external events, post-run notifications

#### MCP (Model Context Protocol)
- **Capabilities**: Tool server discovery, OAuth 2.1 auth, standardized tool invocation
- **Limitations**: Still evolving spec, implementation varies by server
- **API Surface**: Resource metadata, tool calls, function outputs
- **Auth**: OAuth 2.1 with PKCE, dynamic client registration
- **Best Patterns**: Discover and invoke tools across servers, extend agent capabilities

#### Devin (AI Engineer)
- **Capabilities**: Autonomous coding, full dev environment, PR reviews via API
- **Limitations**: Expensive, best for larger tasks
- **API Surface**: REST API for session creation, webhooks for events
- **Auth**: API key
- **Best Patterns**: Complex multi-file changes, PR reviews, code migration

---

## 3. Recommended MVP Scope (Phase 1)

### Phase 1 Goals
1. Establish `ExecutionProvider` interface compatible with existing `ToolchainAdapter`
2. Ship 4 providers: Local, E2B, Modal, MCP
3. Prove portability: same toolchain manifest runs on all providers
4. Unified telemetry pipeline

### Phase 1 Deliverables

```
kernel/src/cyntra/
├── providers/                    # NEW: Execution providers
│   ├── __init__.py
│   ├── base.py                   # ExecutionProvider ABC
│   ├── capabilities.py           # Capability model
│   ├── registry.py               # Provider discovery/factory
│   ├── local/
│   │   └── provider.py           # Enhanced local workcell
│   ├── e2b/
│   │   └── provider.py           # E2B sandbox provider
│   ├── modal/
│   │   └── provider.py           # Modal serverless provider
│   └── mcp/
│       └── provider.py           # MCP tool server provider
├── manifests/                    # NEW: Portable toolchain specs
│   ├── __init__.py
│   ├── schema.py                 # Manifest dataclasses
│   └── validator.py              # Schema validation
└── ledger/                       # NEW: Unified event stream
    ├── __init__.py
    ├── events.py                 # Event types
    └── writer.py                 # Multi-sink writer
```

### Phase 1 Timeline (No estimates, just sequence)

1. Define interfaces (`ExecutionProvider`, `Manifest`, `LedgerEvent`)
2. Implement Local provider (refactor from current workcell)
3. Implement E2B provider
4. Implement Modal provider
5. Implement MCP provider
6. Integration tests with real services
7. Documentation and examples

---

## 4. Architecture Proposal

### 4.1 Core Abstractions

#### ExecutionProvider Interface

```python
from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path
from typing import AsyncIterator
from datetime import timedelta

@dataclass
class ExecutionCapabilities:
    """Declares what an execution environment supports."""
    gpu: bool = False
    gpu_types: list[str] = field(default_factory=list)  # ["A100", "H100"]
    docker_in_docker: bool = False
    network_egress: bool = True
    persistent_volume: bool = False
    max_runtime: timedelta | None = None
    max_memory_gb: float | None = None
    max_cpu_cores: int | None = None
    secrets_injection: bool = True
    filesystem_snapshot: bool = False
    mcp_support: bool = False

@dataclass
class ExecutionContext:
    """Runtime context passed to provider."""
    run_id: str
    step_id: str
    manifest: "ToolchainManifest"
    secrets: dict[str, str]  # Already resolved, provider just injects
    artifact_store: "ArtifactStore"
    event_bus: "EventBus"
    timeout: timedelta

@dataclass
class ExecutionResult:
    """Standardized result from any provider."""
    status: Literal["success", "partial", "failed", "timeout", "error"]
    exit_code: int
    artifacts: dict[str, Path | bytes]  # name -> local path or content
    logs: str
    metrics: dict[str, float]  # duration_ms, tokens_used, etc.
    proof: dict | None  # Provider-specific proof data

class ExecutionProvider(ABC):
    """Base class for all execution providers."""

    name: str
    capabilities: ExecutionCapabilities

    @abstractmethod
    async def execute(self, ctx: ExecutionContext) -> ExecutionResult:
        """Execute a step and return result."""
        ...

    @abstractmethod
    async def stream_logs(self, ctx: ExecutionContext) -> AsyncIterator[str]:
        """Stream logs in real-time during execution."""
        ...

    @abstractmethod
    async def cancel(self, ctx: ExecutionContext) -> bool:
        """Cancel a running execution."""
        ...

    @abstractmethod
    async def health_check(self) -> bool:
        """Verify provider is operational."""
        ...

    def matches_requirements(self, requirements: ExecutionCapabilities) -> bool:
        """Check if provider can satisfy requirements."""
        if requirements.gpu and not self.capabilities.gpu:
            return False
        if requirements.docker_in_docker and not self.capabilities.docker_in_docker:
            return False
        # ... additional checks
        return True
```

#### SandboxProvider (Specialization)

```python
class SandboxProvider(ExecutionProvider):
    """Specialized provider for sandboxed execution (E2B, etc.)."""

    @abstractmethod
    async def create_snapshot(self, ctx: ExecutionContext) -> str:
        """Create filesystem snapshot, return snapshot_id."""
        ...

    @abstractmethod
    async def restore_snapshot(self, ctx: ExecutionContext, snapshot_id: str) -> None:
        """Restore from snapshot."""
        ...

    @abstractmethod
    async def install_packages(self, ctx: ExecutionContext, packages: list[str]) -> None:
        """Install packages in sandbox."""
        ...
```

#### OrchestratorProvider (Specialization)

```python
class OrchestratorProvider(ExecutionProvider):
    """Provider for workflow orchestrators (Dagster, Airflow)."""

    @abstractmethod
    async def register_job(self, job_spec: dict) -> str:
        """Register a job definition, return job_id."""
        ...

    @abstractmethod
    async def trigger_run(self, job_id: str, config: dict) -> str:
        """Trigger a run, return run_id."""
        ...

    @abstractmethod
    async def get_run_status(self, run_id: str) -> dict:
        """Get run status and metadata."""
        ...
```

#### AgentProvider (Specialization)

```python
class AgentProvider(ExecutionProvider):
    """Provider for autonomous agents (Devin, Cursor)."""

    @abstractmethod
    async def create_session(self, ctx: ExecutionContext) -> str:
        """Create agent session, return session_id."""
        ...

    @abstractmethod
    async def send_message(self, session_id: str, message: str) -> None:
        """Send follow-up message to agent."""
        ...

    @abstractmethod
    async def get_artifacts(self, session_id: str) -> dict[str, bytes]:
        """Retrieve artifacts from agent session."""
        ...
```

#### ToolServerProvider (MCP)

```python
class ToolServerProvider(ExecutionProvider):
    """Provider for MCP tool servers."""

    @abstractmethod
    async def discover_servers(self) -> list[dict]:
        """Discover available MCP servers."""
        ...

    @abstractmethod
    async def list_tools(self, server_url: str) -> list[dict]:
        """List tools available on a server."""
        ...

    @abstractmethod
    async def call_tool(
        self,
        server_url: str,
        tool_name: str,
        arguments: dict
    ) -> dict:
        """Call a tool and return result."""
        ...
```

### 4.2 Toolchain Manifest Spec

The manifest is the portable specification that can run on any provider.

```python
@dataclass
class ToolchainManifest:
    """Portable toolchain specification."""

    # Identity
    schema_version: str = "2.0.0"
    manifest_id: str = field(default_factory=lambda: str(uuid4()))

    # Execution target
    toolchain: str  # "claude", "codex", "crush", etc.
    provider_hint: str | None = None  # Force specific provider

    # Task definition
    task: TaskSpec

    # Requirements
    requirements: ExecutionCapabilities = field(default_factory=ExecutionCapabilities)

    # Runtime configuration
    runtime: RuntimeConfig = field(default_factory=RuntimeConfig)

    # Quality gates
    gates: list[GateSpec] = field(default_factory=list)

    # Context injection
    context: ContextSpec | None = None


@dataclass
class TaskSpec:
    """What to execute."""

    # Issue reference
    issue_id: str
    title: str
    description: str
    acceptance_criteria: list[str] = field(default_factory=list)

    # Code context
    repo_url: str | None = None
    branch: str = "main"
    context_files: list[str] = field(default_factory=list)
    forbidden_paths: list[str] = field(default_factory=list)

    # Job type
    job_type: Literal["code", "fab-world", "data", "custom"] = "code"

    # Custom entrypoint (for non-code jobs)
    entrypoint: str | None = None  # e.g., "python scripts/run.py"


@dataclass
class RuntimeConfig:
    """How to execute."""

    # Model configuration
    model: str | None = None
    prompt_genome_id: str | None = None
    sampling: dict = field(default_factory=lambda: {"temperature": 0.7})

    # Execution limits
    timeout: timedelta = field(default_factory=lambda: timedelta(minutes=30))
    max_tokens: int | None = None
    max_retries: int = 3

    # Environment
    env_vars: dict[str, str] = field(default_factory=dict)
    secrets: list[str] = field(default_factory=list)  # Secret names to inject

    # Container (if applicable)
    image: str | None = None
    dockerfile: str | None = None


@dataclass
class GateSpec:
    """Quality gate definition."""

    name: str  # "pytest", "mypy", "ruff", "fab-realism"
    command: str  # "pytest -v", "mypy ."
    blocking: bool = True
    timeout: timedelta = field(default_factory=lambda: timedelta(minutes=5))


@dataclass
class ContextSpec:
    """Injected context for the toolchain."""

    memory_context: dict | None = None  # Learned patterns
    strategy: dict | None = None  # Strategy directives
    planner: dict | None = None  # Swarm planner decisions
    control: dict | None = None  # Exploration control signals
```

#### Example Manifest (YAML)

```yaml
schema_version: "2.0.0"
toolchain: claude
provider_hint: e2b  # Run in E2B sandbox

task:
  issue_id: "issue-123"
  title: "Add user authentication endpoint"
  description: |
    Implement a /auth/login endpoint that:
    - Accepts email/password
    - Returns JWT token
    - Handles invalid credentials gracefully
  acceptance_criteria:
    - Endpoint returns 200 with valid JWT on success
    - Endpoint returns 401 on invalid credentials
    - JWT expires after 24 hours
  repo_url: "https://github.com/org/repo"
  branch: "main"
  context_files:
    - "src/api/routes.py"
    - "src/auth/jwt.py"
  forbidden_paths:
    - ".env"
    - "secrets/"
  job_type: code

requirements:
  network_egress: true
  max_runtime: PT30M
  secrets_injection: true

runtime:
  model: "claude-opus-4-5-20251101"
  sampling:
    temperature: 0.7
    top_p: 0.95
  timeout: PT30M
  secrets:
    - "GITHUB_TOKEN"
    - "DATABASE_URL"

gates:
  - name: pytest
    command: "pytest tests/test_auth.py -v"
    blocking: true
  - name: mypy
    command: "mypy src/auth/"
    blocking: true
  - name: ruff
    command: "ruff check src/auth/"
    blocking: false

context:
  memory_context:
    patterns:
      - "Always use bcrypt for password hashing"
      - "JWT secrets should come from environment"
    warnings:
      - "Avoid storing passwords in plain text"
```

### 4.3 Execution Routing

```
┌─────────────────────────────────────────────────────────────────┐
│                    Cyntra Kernel (Scheduler)                     │
│                                                                  │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐       │
│  │   Beads      │    │   Router     │    │   Ledger     │       │
│  │   Graph      │───▶│   Engine     │───▶│   Writer     │       │
│  │              │    │              │    │              │       │
│  └──────────────┘    └──────┬───────┘    └──────────────┘       │
│                             │                                    │
└─────────────────────────────┼────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Provider Registry                             │
│                                                                  │
│  ┌────────┐  ┌────────┐  ┌────────┐  ┌────────┐  ┌────────┐    │
│  │ Local  │  │  E2B   │  │ Modal  │  │  MCP   │  │ Dagster│    │
│  └────┬───┘  └────┬───┘  └────┬───┘  └────┬───┘  └────┬───┘    │
│       │           │           │           │           │         │
└───────┼───────────┼───────────┼───────────┼───────────┼─────────┘
        │           │           │           │           │
        ▼           ▼           ▼           ▼           ▼
   ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐
   │ Workcell│ │ Sandbox │ │Container│ │  Tool   │ │  Job    │
   │ (git)   │ │  (VM)   │ │ (K8s)   │ │ Server  │ │ (Asset) │
   └─────────┘ └─────────┘ └─────────┘ └─────────┘ └─────────┘
```

#### Routing Decision Logic

```python
@dataclass
class RoutingDecision:
    provider: str
    reason: str
    alternatives: list[str]
    estimated_cost: float
    confidence: float

class Router:
    def __init__(self, providers: dict[str, ExecutionProvider]):
        self.providers = providers

    def route(self, manifest: ToolchainManifest) -> RoutingDecision:
        # 1. Explicit provider hint (highest priority)
        if manifest.provider_hint:
            if manifest.provider_hint in self.providers:
                return RoutingDecision(
                    provider=manifest.provider_hint,
                    reason="explicit_hint",
                    alternatives=[],
                    estimated_cost=0,
                    confidence=1.0
                )

        # 2. Filter by capability requirements
        candidates = [
            (name, provider)
            for name, provider in self.providers.items()
            if provider.matches_requirements(manifest.requirements)
        ]

        if not candidates:
            raise NoCapableProviderError(manifest.requirements)

        # 3. Score candidates
        scored = []
        for name, provider in candidates:
            score = self._score_provider(name, provider, manifest)
            scored.append((name, score))

        scored.sort(key=lambda x: x[1], reverse=True)

        winner, score = scored[0]
        alternatives = [name for name, _ in scored[1:3]]

        return RoutingDecision(
            provider=winner,
            reason=self._explain_choice(winner, manifest),
            alternatives=alternatives,
            estimated_cost=self._estimate_cost(winner, manifest),
            confidence=score
        )

    def _score_provider(
        self,
        name: str,
        provider: ExecutionProvider,
        manifest: ToolchainManifest
    ) -> float:
        score = 0.0

        # Cost efficiency (lower is better, inverted)
        cost = self._estimate_cost(name, manifest)
        score += max(0, 20 - cost * 2)  # 0-20 points

        # Capability match bonus
        if manifest.requirements.gpu and provider.capabilities.gpu:
            score += 15
        if manifest.requirements.persistent_volume and provider.capabilities.persistent_volume:
            score += 10

        # Historical success rate for this toolchain
        success_rate = self._get_historical_success(name, manifest.toolchain)
        score += success_rate * 20  # 0-20 points

        # Latency preference (local is faster for small tasks)
        if name == "local" and self._is_small_task(manifest):
            score += 10

        # Provider priority from config
        priority_bonus = self._get_priority_bonus(name)
        score += priority_bonus  # 0-10 points

        return score
```

#### Fallback Strategy

```python
class FallbackExecutor:
    """Handles provider failures with fallback."""

    def __init__(self, router: Router, providers: dict[str, ExecutionProvider]):
        self.router = router
        self.providers = providers

    async def execute_with_fallback(
        self,
        ctx: ExecutionContext,
        max_attempts: int = 3
    ) -> ExecutionResult:
        decision = self.router.route(ctx.manifest)

        providers_to_try = [decision.provider] + decision.alternatives
        providers_to_try = providers_to_try[:max_attempts]

        last_error = None
        for provider_name in providers_to_try:
            provider = self.providers[provider_name]

            try:
                # Emit routing event
                ctx.event_bus.emit(LedgerEvent(
                    type="provider_selected",
                    run_id=ctx.run_id,
                    step_id=ctx.step_id,
                    data={"provider": provider_name, "reason": decision.reason}
                ))

                result = await provider.execute(ctx)

                if result.status in ("success", "partial"):
                    return result

            except ProviderError as e:
                last_error = e
                ctx.event_bus.emit(LedgerEvent(
                    type="provider_failed",
                    run_id=ctx.run_id,
                    step_id=ctx.step_id,
                    data={"provider": provider_name, "error": str(e)}
                ))
                continue

        raise AllProvidersFailed(providers_to_try, last_error)
```

### 4.4 Ledger Event System

```python
from enum import Enum
from datetime import datetime

class EventType(str, Enum):
    # Run lifecycle
    RUN_STARTED = "run_started"
    RUN_COMPLETED = "run_completed"

    # Step lifecycle
    STEP_STARTED = "step_started"
    STEP_COMPLETED = "step_completed"

    # Execution
    PROVIDER_SELECTED = "provider_selected"
    PROVIDER_FAILED = "provider_failed"
    PROMPT_SENT = "prompt_sent"
    RESPONSE_CHUNK = "response_chunk"
    RESPONSE_COMPLETE = "response_complete"

    # Tools
    TOOL_CALL = "tool_call"
    TOOL_RESULT = "tool_result"
    MCP_TOOL_DISCOVERED = "mcp_tool_discovered"
    MCP_TOOL_INVOKED = "mcp_tool_invoked"

    # Artifacts
    ARTIFACT_WRITTEN = "artifact_written"
    FILE_READ = "file_read"
    FILE_WRITE = "file_write"

    # Commands
    BASH_COMMAND = "bash_command"
    BASH_OUTPUT = "bash_output"

    # Gates
    GATE_STARTED = "gate_started"
    GATE_PASSED = "gate_passed"
    GATE_FAILED = "gate_failed"

    # Verdict
    VERDICT = "verdict"

    # Errors
    ERROR = "error"


@dataclass
class LedgerEvent:
    type: EventType
    run_id: str
    step_id: str | None = None
    timestamp: datetime = field(default_factory=datetime.utcnow)
    data: dict = field(default_factory=dict)

    # Provenance
    provider: str | None = None
    trace_id: str | None = None
    span_id: str | None = None


class LedgerWriter:
    """Multi-sink event writer with correlation."""

    def __init__(self, sinks: list["LedgerSink"]):
        self.sinks = sinks

    async def emit(self, event: LedgerEvent) -> None:
        for sink in self.sinks:
            try:
                await sink.write(event)
            except Exception as e:
                # Log but don't fail - ledger is observability, not blocking
                logger.warning(f"Ledger sink {sink.name} failed: {e}")


class JSONLSink(LedgerSink):
    """Write events to JSONL file."""

    def __init__(self, path: Path):
        self.path = path

    async def write(self, event: LedgerEvent) -> None:
        async with aiofiles.open(self.path, "a") as f:
            await f.write(json.dumps(asdict(event)) + "\n")


class ClickHouseSink(LedgerSink):
    """Write events to ClickHouse for analytics."""

    def __init__(self, client: ClickHouseClient):
        self.client = client

    async def write(self, event: LedgerEvent) -> None:
        await self.client.insert("cyntra_events", [asdict(event)])


class WebSocketSink(LedgerSink):
    """Stream events to desktop app via WebSocket."""

    def __init__(self, ws_manager: WebSocketManager):
        self.ws_manager = ws_manager

    async def write(self, event: LedgerEvent) -> None:
        await self.ws_manager.broadcast(
            channel=f"run:{event.run_id}",
            data=asdict(event)
        )
```

---

## 5. Implementation Plan

### Phase 1: Foundation (MVP)

#### Milestone 1.1: Interfaces & Local Provider
- Define `ExecutionProvider`, `ToolchainManifest`, `LedgerEvent` interfaces
- Refactor current workcell execution into `LocalProvider`
- Implement `LedgerWriter` with JSONL sink
- Integration with existing `ToolchainAdapter`

#### Milestone 1.2: E2B Provider
- Implement `E2BSandboxProvider`
- Sandbox lifecycle management (create, timeout, kill)
- Filesystem operations (upload context, download artifacts)
- Command execution and log streaming
- Snapshot support for caching

#### Milestone 1.3: Modal Provider
- Implement `ModalServerlessProvider`
- Function definition and deployment
- Volume management for artifacts
- Secrets injection
- GPU workload support

#### Milestone 1.4: MCP Provider
- Implement `MCPToolServerProvider`
- Server discovery via Protected Resource Metadata
- OAuth 2.1 authorization flow
- Tool listing and invocation
- Response parsing and provenance

#### Milestone 1.5: Integration & Testing
- Router with fallback logic
- Contract tests for each provider
- End-to-end tests with real services
- Documentation and examples

### Phase 2: Orchestrators

#### Milestone 2.1: Dagster Integration
- `DagsterOrchestratorProvider`
- Bidirectional: Cyntra→Dagster jobs, Dagster sensors→Cyntra
- Asset materialization as Cyntra runs

#### Milestone 2.2: Airflow Integration
- `AirflowOrchestratorProvider`
- DAG triggering via REST API
- Log collection and metadata sync

#### Milestone 2.3: n8n Integration
- `N8NAutomationProvider`
- Webhook triggers for external events
- Workflow execution as Cyntra steps

#### Milestone 2.4: K8s + Ray
- Helm chart for Cyntra kernel
- `RayClusterProvider` for distributed execution
- Horizontal pod autoscaling

### Phase 3: Agent Frameworks

#### Milestone 3.1: Devin Integration
- `DevinAgentProvider`
- Session management via API
- PR review automation
- Artifact retrieval

#### Milestone 3.2: OpenAI/ChatGPT Tools
- Function calling integration
- Responses API for tool use
- Structured output handling

### Repo Layout

```
kernel/
├── src/cyntra/
│   ├── providers/
│   │   ├── __init__.py
│   │   ├── base.py              # ExecutionProvider ABC
│   │   ├── capabilities.py       # Capability model
│   │   ├── registry.py          # Provider discovery
│   │   ├── router.py            # Routing logic
│   │   ├── fallback.py          # Fallback executor
│   │   ├── local/
│   │   │   ├── __init__.py
│   │   │   └── provider.py
│   │   ├── e2b/
│   │   │   ├── __init__.py
│   │   │   ├── provider.py
│   │   │   └── sandbox.py       # Sandbox lifecycle
│   │   ├── modal/
│   │   │   ├── __init__.py
│   │   │   ├── provider.py
│   │   │   └── functions.py     # Function definitions
│   │   ├── mcp/
│   │   │   ├── __init__.py
│   │   │   ├── provider.py
│   │   │   ├── discovery.py     # Server discovery
│   │   │   └── auth.py          # OAuth 2.1 flow
│   │   ├── orchestrators/
│   │   │   ├── dagster.py
│   │   │   ├── airflow.py
│   │   │   └── n8n.py
│   │   └── agents/
│   │       ├── devin.py
│   │       └── cursor.py
│   ├── manifests/
│   │   ├── __init__.py
│   │   ├── schema.py            # Manifest dataclasses
│   │   ├── validator.py         # Schema validation
│   │   └── loader.py            # YAML/JSON loading
│   ├── ledger/
│   │   ├── __init__.py
│   │   ├── events.py            # Event types
│   │   ├── writer.py            # Multi-sink writer
│   │   └── sinks/
│   │       ├── jsonl.py
│   │       ├── clickhouse.py
│   │       └── websocket.py
│   └── adapters/
│       └── ... (existing)
├── tests/
│   ├── providers/
│   │   ├── test_local.py
│   │   ├── test_e2b.py
│   │   ├── test_modal.py
│   │   └── test_mcp.py
│   ├── manifests/
│   │   └── test_validator.py
│   └── integration/
│       └── test_routing.py
└── helm/
    └── cyntra/
        ├── Chart.yaml
        ├── values.yaml
        └── templates/
```

### Testing Strategy

#### Contract Tests
Each provider must pass a standard contract test suite:

```python
class ProviderContractTests:
    """Contract tests every provider must pass."""

    @pytest.fixture
    def provider(self) -> ExecutionProvider:
        raise NotImplementedError

    async def test_health_check(self, provider):
        assert await provider.health_check() is True

    async def test_execute_simple_task(self, provider):
        ctx = make_simple_context()
        result = await provider.execute(ctx)
        assert result.status in ("success", "partial", "failed")
        assert result.exit_code is not None

    async def test_execute_emits_events(self, provider):
        events = []
        ctx = make_context_with_event_capture(events)
        await provider.execute(ctx)

        event_types = [e.type for e in events]
        assert EventType.STEP_STARTED in event_types
        assert EventType.STEP_COMPLETED in event_types

    async def test_cancel(self, provider):
        ctx = make_long_running_context()
        task = asyncio.create_task(provider.execute(ctx))
        await asyncio.sleep(0.5)

        cancelled = await provider.cancel(ctx)
        assert cancelled is True

    async def test_timeout(self, provider):
        ctx = make_context_with_short_timeout()
        result = await provider.execute(ctx)
        assert result.status == "timeout"
```

---

## 6. Reference Workflows

### 6.1 E2B: Run Step in Sandbox

```
┌──────────────────────────────────────────────────────────────────┐
│  Cyntra Kernel                                                   │
│                                                                  │
│  1. Router selects E2B provider                                  │
│  2. Build ExecutionContext from manifest                         │
│  3. Call e2b_provider.execute(ctx)                               │
└─────────────────────────────┬────────────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────────────┐
│  E2B Provider                                                    │
│                                                                  │
│  4. Create sandbox: Sandbox.create(timeout=ctx.timeout)          │
│  5. Upload context files: sandbox.filesystem.write()             │
│  6. Install packages if needed                                   │
│  7. Execute toolchain: sandbox.commands.run()                    │
│  8. Stream logs → LedgerWriter                                   │
│  9. Download artifacts: sandbox.filesystem.read()                │
│  10. Kill sandbox: sandbox.kill()                                │
│  11. Return ExecutionResult                                      │
└─────────────────────────────┬────────────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────────────┐
│  Ledger Events Emitted                                           │
│                                                                  │
│  - step_started (provider=e2b, sandbox_id=xxx)                   │
│  - bash_command (cmd="claude-code --prompt ...")                 │
│  - response_chunk (content="...", streaming)                     │
│  - file_write (path="src/auth.py")                               │
│  - artifact_written (name="patch.diff")                          │
│  - step_completed (status=success, duration_ms=45000)            │
└──────────────────────────────────────────────────────────────────┘
```

**Code Example:**

```python
class E2BSandboxProvider(SandboxProvider):
    name = "e2b"
    capabilities = ExecutionCapabilities(
        network_egress=True,
        filesystem_snapshot=True,
        max_runtime=timedelta(hours=24),
        secrets_injection=True,
    )

    async def execute(self, ctx: ExecutionContext) -> ExecutionResult:
        from e2b_code_interpreter import Sandbox

        sandbox = None
        try:
            # Create sandbox
            sandbox = await Sandbox.create(
                timeout_ms=int(ctx.timeout.total_seconds() * 1000)
            )

            await ctx.event_bus.emit(LedgerEvent(
                type=EventType.STEP_STARTED,
                run_id=ctx.run_id,
                step_id=ctx.step_id,
                provider=self.name,
                data={"sandbox_id": sandbox.id}
            ))

            # Upload context files
            for file_path in ctx.manifest.task.context_files:
                content = await ctx.artifact_store.read(file_path)
                await sandbox.filesystem.write(file_path, content)

            # Inject secrets as env vars
            env_script = "\n".join(
                f'export {k}="{v}"'
                for k, v in ctx.secrets.items()
            )
            await sandbox.commands.run(f"bash -c '{env_script}'")

            # Execute toolchain
            toolchain_cmd = self._build_toolchain_command(ctx.manifest)
            result = await sandbox.commands.run(toolchain_cmd)

            # Stream logs
            async for line in result.stdout:
                await ctx.event_bus.emit(LedgerEvent(
                    type=EventType.BASH_OUTPUT,
                    run_id=ctx.run_id,
                    step_id=ctx.step_id,
                    data={"line": line}
                ))

            # Download artifacts
            artifacts = {}
            for artifact_name in ["proof.json", "patch.diff"]:
                try:
                    content = await sandbox.filesystem.read(f"/workspace/{artifact_name}")
                    artifacts[artifact_name] = content
                except FileNotFoundError:
                    pass

            return ExecutionResult(
                status="success" if result.exit_code == 0 else "failed",
                exit_code=result.exit_code,
                artifacts=artifacts,
                logs=result.stderr,
                metrics={"duration_ms": result.duration_ms}
            )

        finally:
            if sandbox:
                await sandbox.kill()
```

### 6.2 MCP: Discover Tools and Invoke

```
┌──────────────────────────────────────────────────────────────────┐
│  Cyntra Kernel                                                   │
│                                                                  │
│  1. Manifest specifies MCP servers to use                        │
│  2. Call mcp_provider.discover_servers()                         │
│  3. For each server, call mcp_provider.list_tools()              │
│  4. Inject tool definitions into toolchain prompt                │
│  5. When toolchain requests tool call, invoke via MCP            │
└─────────────────────────────┬────────────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────────────┐
│  MCP Provider                                                    │
│                                                                  │
│  6. GET /.well-known/oauth-protected-resource (RFC 9728)         │
│  7. Extract authorization_servers URL                            │
│  8. GET /.well-known/oauth-authorization-server (RFC 8414)       │
│  9. Dynamic client registration if needed (RFC 7591)             │
│  10. OAuth 2.1 authorization flow with PKCE                      │
│  11. Call tool with Bearer token                                 │
│  12. Parse response, emit to ledger                              │
└─────────────────────────────┬────────────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────────────┐
│  Ledger Events Emitted                                           │
│                                                                  │
│  - mcp_tool_discovered (server=xxx, tools=[...])                 │
│  - tool_call (tool=get_weather, args={location: "Paris"})        │
│  - mcp_tool_invoked (server=xxx, tool=get_weather)               │
│  - tool_result (result={temperature: 15, unit: "C"})             │
└──────────────────────────────────────────────────────────────────┘
```

**Code Example:**

```python
class MCPToolServerProvider(ToolServerProvider):
    name = "mcp"
    capabilities = ExecutionCapabilities(mcp_support=True)

    async def discover_servers(self) -> list[dict]:
        """Discover MCP servers from configuration."""
        servers = []
        for server_url in self.config.mcp_servers:
            try:
                metadata = await self._fetch_resource_metadata(server_url)
                servers.append({
                    "url": server_url,
                    "authorization_servers": metadata.get("authorization_servers", []),
                    "scopes": metadata.get("scopes_supported", [])
                })
            except Exception as e:
                logger.warning(f"Failed to discover MCP server {server_url}: {e}")
        return servers

    async def list_tools(self, server_url: str) -> list[dict]:
        """List tools available on an MCP server."""
        token = await self._get_access_token(server_url)

        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{server_url}/tools",
                headers={"Authorization": f"Bearer {token}"}
            )
            response.raise_for_status()
            return response.json()["tools"]

    async def call_tool(
        self,
        server_url: str,
        tool_name: str,
        arguments: dict
    ) -> dict:
        """Invoke a tool on an MCP server."""
        token = await self._get_access_token(server_url)

        await self.event_bus.emit(LedgerEvent(
            type=EventType.MCP_TOOL_INVOKED,
            run_id=self.current_run_id,
            data={"server": server_url, "tool": tool_name, "args": arguments}
        ))

        async with httpx.AsyncClient() as client:
            response = await client.post(
                f"{server_url}/tools/{tool_name}",
                headers={"Authorization": f"Bearer {token}"},
                json={"arguments": arguments}
            )
            response.raise_for_status()
            result = response.json()

        await self.event_bus.emit(LedgerEvent(
            type=EventType.TOOL_RESULT,
            run_id=self.current_run_id,
            data={"tool": tool_name, "result": result}
        ))

        return result

    async def _get_access_token(self, server_url: str) -> str:
        """Get OAuth 2.1 access token for MCP server."""
        # Check cache
        if server_url in self._token_cache:
            token, expiry = self._token_cache[server_url]
            if expiry > datetime.utcnow():
                return token

        # Discover authorization server
        resource_meta = await self._fetch_resource_metadata(server_url)
        auth_server = resource_meta["authorization_servers"][0]

        # Get auth server metadata
        auth_meta = await self._fetch_auth_metadata(auth_server)

        # OAuth 2.1 flow with PKCE
        code_verifier = secrets.token_urlsafe(32)
        code_challenge = base64.urlsafe_b64encode(
            hashlib.sha256(code_verifier.encode()).digest()
        ).decode().rstrip("=")

        # ... authorization flow ...

        return access_token
```

### 6.3 Modal: Submit Function/Job

```
┌──────────────────────────────────────────────────────────────────┐
│  Cyntra Kernel                                                   │
│                                                                  │
│  1. Router selects Modal for GPU workload                        │
│  2. Build ExecutionContext with GPU requirements                 │
│  3. Call modal_provider.execute(ctx)                             │
└─────────────────────────────┬────────────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────────────┐
│  Modal Provider                                                  │
│                                                                  │
│  4. Define Modal function with @app.function(gpu="A100")         │
│  5. Create/attach Volume for artifacts                           │
│  6. Inject secrets from Modal dashboard                          │
│  7. Submit function execution                                    │
│  8. Poll for completion / stream logs                            │
│  9. Download artifacts from Volume                               │
│  10. Return ExecutionResult                                      │
└─────────────────────────────┬────────────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────────────┐
│  Ledger Events Emitted                                           │
│                                                                  │
│  - step_started (provider=modal, function_id=xxx)                │
│  - artifact_written (name="model.pt", size=1.2GB)                │
│  - step_completed (status=success, gpu_seconds=120)              │
└──────────────────────────────────────────────────────────────────┘
```

### 6.4 Local Workcell

```
┌──────────────────────────────────────────────────────────────────┐
│  Cyntra Kernel                                                   │
│                                                                  │
│  1. Router selects Local for fast/small task                     │
│  2. Call local_provider.execute(ctx)                             │
└─────────────────────────────┬────────────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────────────┐
│  Local Provider                                                  │
│                                                                  │
│  3. Create git worktree: workcell_manager.create()               │
│  4. Write manifest.json to workcell                              │
│  5. Inject secrets as env vars                                   │
│  6. Execute toolchain adapter: adapter.execute()                 │
│  7. Stream telemetry to logs/telemetry.jsonl                     │
│  8. Collect proof.json                                           │
│  9. Archive workcell logs                                        │
│  10. Return ExecutionResult                                      │
└──────────────────────────────────────────────────────────────────┘
```

### 6.5 K8s + Ray

```
┌──────────────────────────────────────────────────────────────────┐
│  Cyntra Kernel (Pod)                                             │
│                                                                  │
│  1. Router selects Ray for distributed/parallel step             │
│  2. Call ray_provider.execute(ctx)                               │
└─────────────────────────────┬────────────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────────────┐
│  Ray Provider                                                    │
│                                                                  │
│  3. Submit Ray Job via Jobs API                                  │
│  4. Runtime environment from manifest                            │
│  5. Monitor job status via REST API                              │
│  6. Retrieve logs from Ray Dashboard                             │
│  7. Download artifacts from shared storage                       │
└─────────────────────────────┬────────────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────────────┐
│  Ray Cluster (KubeRay)                                           │
│                                                                  │
│  Head Node ◄──────────────► Worker Nodes (autoscaled)            │
│     │                              │                              │
│     └──────────────────────────────┘                              │
│                    │                                              │
│           Shared Storage (PVC)                                    │
└──────────────────────────────────────────────────────────────────┘
```

### 6.6 Dagster Integration

```
┌──────────────────────────────────────────────────────────────────┐
│  Bidirectional Integration                                       │
│                                                                  │
│  Cyntra → Dagster:                                               │
│  1. Cyntra manifest specifies Dagster job                        │
│  2. DagsterProvider triggers job via GraphQL                     │
│  3. Polls for completion, collects metadata                      │
│  4. Emits ledger events with Dagster run_id                      │
│                                                                  │
│  Dagster → Cyntra:                                               │
│  1. Dagster sensor detects asset materialization                 │
│  2. Sensor triggers Cyntra webhook                               │
│  3. Cyntra creates Beads issue from event                        │
│  4. Normal Cyntra execution flow                                 │
└──────────────────────────────────────────────────────────────────┘
```

### 6.7 Airflow Integration

```
┌──────────────────────────────────────────────────────────────────┐
│  Airflow Provider                                                │
│                                                                  │
│  1. POST /api/v2/dags/{dag_id}/dagRuns                           │
│  2. Poll GET /api/v2/dags/{dag_id}/dagRuns/{dag_run_id}          │
│  3. Retrieve logs via GET /api/v2/dags/.../logs                  │
│  4. Collect XCom values as artifacts                             │
└──────────────────────────────────────────────────────────────────┘
```

### 6.8 n8n Integration

```
┌──────────────────────────────────────────────────────────────────┐
│  n8n → Cyntra (Webhook Trigger)                                  │
│                                                                  │
│  1. n8n workflow triggered by external event                     │
│  2. n8n calls Cyntra webhook: POST /api/v1/runs                  │
│  3. Cyntra creates Beads issue, starts execution                 │
│  4. Cyntra calls n8n webhook on completion                       │
│                                                                  │
│  Cyntra → n8n (Workflow Execution)                               │
│                                                                  │
│  1. Manifest specifies n8n workflow to trigger                   │
│  2. N8NProvider POSTs to workflow webhook URL                    │
│  3. Waits for workflow completion                                │
│  4. Collects response as artifacts                               │
└──────────────────────────────────────────────────────────────────┘
```

### 6.9 ClickHouse / DB Functions

```
┌──────────────────────────────────────────────────────────────────┐
│  Database Provider                                               │
│                                                                  │
│  1. Manifest specifies database query/ETL job                    │
│  2. Provider validates query against allow-list                  │
│  3. Injects secrets (connection string) securely                 │
│  4. Executes query with timeout                                  │
│  5. Streams results to artifact store                            │
│  6. Emits ledger events with row counts, timing                  │
│                                                                  │
│  Security:                                                       │
│  - Read-only connections by default                              │
│  - Query allow-list (no DROP, TRUNCATE, etc.)                    │
│  - Connection pooling with limits                                │
│  - Audit log of all queries                                      │
└──────────────────────────────────────────────────────────────────┘
```

---

## 7. Helm Chart Plan

### 7.1 Chart Structure

```
helm/cyntra/
├── Chart.yaml
├── values.yaml
├── values-minimal.yaml
├── values-standard.yaml
├── values-ray.yaml
├── templates/
│   ├── _helpers.tpl
│   ├── deployment.yaml          # Kernel deployment
│   ├── service.yaml             # API service
│   ├── ingress.yaml             # Optional ingress
│   ├── configmap.yaml           # Kernel config
│   ├── secret.yaml              # Secrets (or external-secrets)
│   ├── serviceaccount.yaml      # RBAC
│   ├── hpa.yaml                 # Horizontal pod autoscaler
│   ├── pvc.yaml                 # Persistent volume claims
│   ├── jobs/
│   │   └── migrations.yaml      # Database migrations
│   └── optional/
│       ├── clickhouse.yaml      # ClickHouse StatefulSet
│       ├── redis.yaml           # Redis deployment
│       ├── ray-cluster.yaml     # KubeRay cluster
│       └── dagster.yaml         # Dagster integration
└── charts/                      # Subcharts
    ├── redis/
    └── clickhouse/
```

### 7.2 Profiles

#### Minimal Profile
```yaml
# values-minimal.yaml
# Single kernel pod, no external dependencies

replicaCount: 1

kernel:
  image: cyntra/kernel:latest
  resources:
    requests:
      memory: "512Mi"
      cpu: "500m"
    limits:
      memory: "2Gi"
      cpu: "2"

providers:
  local:
    enabled: true
  e2b:
    enabled: false
  modal:
    enabled: false
  mcp:
    enabled: false

persistence:
  enabled: false

ingress:
  enabled: false

redis:
  enabled: false

clickhouse:
  enabled: false
```

#### Standard Profile
```yaml
# values-standard.yaml
# Production-ready with queue and persistence

replicaCount: 3

kernel:
  image: cyntra/kernel:latest
  resources:
    requests:
      memory: "2Gi"
      cpu: "2"
    limits:
      memory: "8Gi"
      cpu: "4"

providers:
  local:
    enabled: true
  e2b:
    enabled: true
    apiKey:
      secretName: cyntra-secrets
      secretKey: E2B_API_KEY
  modal:
    enabled: true
    tokenId:
      secretName: cyntra-secrets
      secretKey: MODAL_TOKEN_ID
    tokenSecret:
      secretName: cyntra-secrets
      secretKey: MODAL_TOKEN_SECRET
  mcp:
    enabled: true
    servers:
      - https://mcp.example.com

persistence:
  enabled: true
  storageClass: "standard"
  size: "100Gi"

ingress:
  enabled: true
  className: "nginx"
  hosts:
    - host: cyntra.example.com
      paths:
        - path: /
          pathType: Prefix
  tls:
    - secretName: cyntra-tls
      hosts:
        - cyntra.example.com

redis:
  enabled: true
  architecture: standalone
  auth:
    enabled: true
    existingSecret: cyntra-secrets
    existingSecretPasswordKey: REDIS_PASSWORD

clickhouse:
  enabled: true
  shards: 1
  replicaCount: 1
  persistence:
    size: "50Gi"

autoscaling:
  enabled: true
  minReplicas: 2
  maxReplicas: 10
  targetCPUUtilizationPercentage: 70
```

#### Ray Profile
```yaml
# values-ray.yaml
# With Ray cluster for distributed execution

# Includes all of standard profile, plus:

ray:
  enabled: true
  head:
    resources:
      requests:
        memory: "4Gi"
        cpu: "2"
      limits:
        memory: "8Gi"
        cpu: "4"
  worker:
    replicas: 3
    minReplicas: 1
    maxReplicas: 10
    resources:
      requests:
        memory: "8Gi"
        cpu: "4"
        nvidia.com/gpu: "1"
      limits:
        memory: "16Gi"
        cpu: "8"
        nvidia.com/gpu: "1"
    tolerations:
      - key: "nvidia.com/gpu"
        operator: "Exists"
        effect: "NoSchedule"
```

### 7.3 Values Schema

```yaml
# values.yaml (full schema)

# -- Number of kernel replicas
replicaCount: 1

# -- Kernel configuration
kernel:
  image: cyntra/kernel:latest
  imagePullPolicy: IfNotPresent

  # -- Resource requests and limits
  resources:
    requests:
      memory: "1Gi"
      cpu: "1"
    limits:
      memory: "4Gi"
      cpu: "2"

  # -- Environment variables
  env: []

  # -- Additional volumes
  extraVolumes: []

  # -- Additional volume mounts
  extraVolumeMounts: []

# -- Provider configuration
providers:
  local:
    enabled: true
    workcellsPath: /data/workcells
    archivesPath: /data/archives

  e2b:
    enabled: false
    apiKey:
      # -- Use existing secret
      secretName: ""
      secretKey: ""
      # -- Or provide directly (not recommended)
      value: ""

  modal:
    enabled: false
    tokenId:
      secretName: ""
      secretKey: ""
    tokenSecret:
      secretName: ""
      secretKey: ""

  mcp:
    enabled: false
    servers: []
    oauth:
      clientId: ""
      clientSecret:
        secretName: ""
        secretKey: ""

# -- Persistence configuration
persistence:
  enabled: true
  storageClass: ""
  accessModes:
    - ReadWriteOnce
  size: "50Gi"
  annotations: {}

# -- Ingress configuration
ingress:
  enabled: false
  className: ""
  annotations: {}
  hosts: []
  tls: []

# -- Service account
serviceAccount:
  create: true
  annotations: {}
  name: ""

# -- Pod security context
podSecurityContext:
  fsGroup: 1000

# -- Container security context
securityContext:
  runAsNonRoot: true
  runAsUser: 1000
  readOnlyRootFilesystem: true

# -- Autoscaling
autoscaling:
  enabled: false
  minReplicas: 1
  maxReplicas: 10
  targetCPUUtilizationPercentage: 80

# -- Redis subchart
redis:
  enabled: false
  # See bitnami/redis chart for options

# -- ClickHouse subchart
clickhouse:
  enabled: false
  # See bitnami/clickhouse chart for options

# -- Ray cluster
ray:
  enabled: false
  head:
    resources: {}
  worker:
    replicas: 2
    minReplicas: 1
    maxReplicas: 10
    resources: {}

# -- Secrets management
secrets:
  # -- Use external-secrets operator
  externalSecrets:
    enabled: false
    secretStoreRef:
      name: ""
      kind: ClusterSecretStore

  # -- Use sealed-secrets
  sealedSecrets:
    enabled: false

  # -- Use SOPS
  sops:
    enabled: false
```

### 7.4 RBAC

```yaml
# templates/serviceaccount.yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: {{ include "cyntra.serviceAccountName" . }}
  labels:
    {{- include "cyntra.labels" . | nindent 4 }}
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: {{ include "cyntra.fullname" . }}
  labels:
    {{- include "cyntra.labels" . | nindent 4 }}
rules:
  # Minimal permissions for workcell management
  - apiGroups: [""]
    resources: ["pods"]
    verbs: ["get", "list", "watch"]
  - apiGroups: [""]
    resources: ["pods/log"]
    verbs: ["get"]
  # For Ray integration
  {{- if .Values.ray.enabled }}
  - apiGroups: ["ray.io"]
    resources: ["rayjobs", "rayclusters"]
    verbs: ["get", "list", "watch", "create", "update", "delete"]
  {{- end }}
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: {{ include "cyntra.fullname" . }}
  labels:
    {{- include "cyntra.labels" . | nindent 4 }}
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: Role
  name: {{ include "cyntra.fullname" . }}
subjects:
  - kind: ServiceAccount
    name: {{ include "cyntra.serviceAccountName" . }}
    namespace: {{ .Release.Namespace }}
```

---

## 8. Risks & Open Questions

### 8.1 Risks

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|------------|
| E2B API changes | Medium | Low | Pin SDK version, contract tests |
| Modal pricing changes | Medium | Medium | Cost estimation, alerts |
| MCP spec evolution | High | Medium | Abstract via interface, version pinning |
| Provider unavailability | High | Medium | Fallback routing, retries |
| Secret leakage | Critical | Low | Isolated secrets per provider, audit logging |
| Runaway costs | High | Medium | Budget limits, usage alerts, approval gates |
| Inconsistent ledger events | Medium | Medium | Contract tests, schema validation |

### 8.2 Open Questions

1. **Speculate+Vote across providers**: Should we support running the same task on multiple providers (e.g., E2B + Modal) and voting on results? This could improve reliability but adds complexity.

2. **Artifact storage strategy**: Should providers upload artifacts to a central store (S3/GCS) or return them directly? Central store simplifies large artifacts but adds latency.

3. **MCP server registry**: How do we discover and trust MCP servers? Manual configuration? DNS-based discovery? Registry service?

4. **Cost allocation**: How do we attribute provider costs to specific runs/issues for billing and optimization?

5. **Provider credentials rotation**: How do we handle credential rotation for providers without downtime?

6. **Multi-region execution**: Should providers support region hints for latency/compliance?

7. **Devin session reuse**: Can we reuse Devin sessions across related tasks to reduce setup overhead?

8. **Cursor integration depth**: Is local CLI hook sufficient, or do we need deeper IDE integration?

### 8.3 Assumptions Made

1. **E2B persistence**: Assuming snapshots can be used to cache common environments (Python deps, etc.)

2. **Modal volumes**: Assuming Volumes v2 for artifact storage with concurrent writes from multiple functions

3. **MCP auth**: Assuming OAuth 2.1 with PKCE as described in spec; may need fallback for servers with custom auth

4. **Devin API stability**: Assuming current External API remains stable; may need adapter layer

5. **Ray Jobs API**: Assuming REST API available; may need to fall back to Python SDK

---

## 9. Appendix: Documentation Sources

### Execution Environments

| Provider | Documentation URL | Last Accessed |
|----------|------------------|---------------|
| E2B | https://e2b.dev/docs | 2026-01-12 |
| E2B Sandbox Lifecycle | https://e2b.dev/docs/sandbox | 2026-01-12 |
| Modal | https://modal.com/docs | 2026-01-12 |
| Modal Volumes | https://modal.com/docs/guide/volumes | 2026-01-12 |
| Modal Secrets | https://modal.com/docs/guide/secrets | 2026-01-12 |
| Runpod | https://docs.runpod.io/api-reference/overview | 2026-01-12 |
| Ray Jobs | https://docs.ray.io/en/latest/cluster/running-applications/job-submission/index.html | 2026-01-12 |
| Ray Serve K8s | https://docs.ray.io/en/latest/serve/production-guide/kubernetes.html | 2026-01-12 |

### Orchestrators

| Provider | Documentation URL | Last Accessed |
|----------|------------------|---------------|
| Dagster Sensors | https://docs.dagster.io/guides/automate/sensors | 2026-01-12 |
| Dagster Asset Sensors | https://docs.dagster.io/guides/automate/asset-sensors | 2026-01-12 |
| Airflow REST API | https://airflow.apache.org/docs/apache-airflow/stable/stable-rest-api-ref.html | 2026-01-12 |
| n8n Webhook | https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/ | 2026-01-12 |

### Agent & Tool Protocols

| Provider | Documentation URL | Last Accessed |
|----------|------------------|---------------|
| MCP Authorization | https://modelcontextprotocol.io/specification/2025-06-18/basic/authorization | 2026-01-12 |
| Devin Agents 101 | https://devin.ai/agents101 | 2026-01-12 |
| Devin API (PR Reviews) | https://cognition.ai/blog/devin-101-automatic-pr-reviews-with-the-devin-api | 2026-01-12 |
| OpenAI Function Calling | https://platform.openai.com/docs/guides/function-calling | 2026-01-12 |

### Standards

| Standard | URL |
|----------|-----|
| OAuth 2.1 Draft | https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1-13 |
| RFC 8414 (AS Metadata) | https://datatracker.ietf.org/doc/html/rfc8414 |
| RFC 7591 (Dynamic Client Reg) | https://datatracker.ietf.org/doc/html/rfc7591 |
| RFC 9728 (Protected Resource Metadata) | https://datatracker.ietf.org/doc/html/rfc9728 |
| RFC 8707 (Resource Indicators) | https://www.rfc-editor.org/rfc/rfc8707.html |

---

## Conclusion

This architecture enables Cyntra to become a universal orchestration layer that can dispatch work to any execution environment while maintaining consistent provenance, security, and observability. The phased approach allows us to ship value quickly (Phase 1: Local, E2B, Modal, MCP) while building toward comprehensive coverage of the execution landscape.

The key design decisions are:
1. **Interface-first**: `ExecutionProvider` abstraction enables plug-and-play providers
2. **Manifest portability**: Same toolchain spec runs anywhere
3. **Unified ledger**: Consistent event stream regardless of provider
4. **Smart routing**: Capability-based routing with fallback
5. **Security by default**: Isolated secrets, sandboxing, audit logging

Next steps: Review this proposal, gather feedback, and begin implementation of Phase 1 interfaces.
