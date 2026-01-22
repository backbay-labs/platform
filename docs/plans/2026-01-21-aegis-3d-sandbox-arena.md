# Aegis 3D Sandbox Arena Design

## Overview

Refactor the Agent Sandbox page to use a 3D React Three Fiber scene, visualizing each sandbox run as a SecurityShield dome from bb-ui. The design provides a comprehensive security command center with real-time monitoring.

## Layout

```
┌─────────────────────────────────────────────────────────────────┐
│  TOOLBAR: [Sandbox] [Transparency Log]          [+ New Run]     │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│                    3D SHIELD ARENA (r3f Canvas)                 │
│                         ~40% height                             │
│      ┌─────┐        ┌─────┐        ┌─────┐                     │
│      │  🛡️  │        │  🛡️  │        │  🛡️  │   ← SecurityShields │
│      │cyan │        │orange│        │gray │     (one per run)  │
│      └─────┘        └─────┘        └─────┘                     │
│      claude-code    npm build      (stopped)                    │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│                  DETAILS PANEL (selected run)                   │
│                         ~50% height                             │
│  ┌──────────────┬──────────────┬──────────────┬──────────────┐ │
│  │ Run Identity │ Permission   │ Event Stream │ Threat       │ │
│  │ & Status     │ Matrix (3D)  │              │ Metrics +    │ │
│  │              │              │              │ Resources    │ │
│  └──────────────┴──────────────┴──────────────┴──────────────┘ │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│  STATUS BAR: 2 active runs │ 847 events │ 3 violations │ full  │
└─────────────────────────────────────────────────────────────────┘
```

## Shield Arena

### Status Mapping

| Run State | Shield Status | Color | Effects |
|-----------|--------------|-------|---------|
| Running, no violations | `active` | Cyan | Scan line, steady pulse |
| Running, has violations | `warning` | Orange | Warning cones, faster pulse |
| Running, many violations (>5) | `breach` | Red | Flicker, rapid pulse |
| Stopped/exited | `offline` | Gray | Wireframe only, no animation |

### Shield Properties

```typescript
// Map ShellRunStatus → SecurityShieldProps
{
  level: run.running ? Math.max(0.1, 1 - run.violationCount / 10) : 0,
  status: mapRunToStatus(run),
  threatsBlocked: run.violationCount,
  radius: 1.5,
  position: [index * 4 - offset, 0, 0],
}
```

### Interaction Model

- **Hover shield** → Cyan outline glow, details panel shows preview
- **Click shield** → Selection ring at base, details panel locks to this run
- **Click "+ New Run"** → Opens run configuration form

### Empty State

- Single large `offline` shield in center
- Html overlay: "No active runs. Start one to sandbox an AI agent."
- Subtle breathing glow animation

### Camera

- Fixed position: `[0, 3, 10]` looking at `[0, 0, 0]`
- OrbitControls disabled or limited
- Shields auto-center based on count

## Details Panel

Five sections displayed horizontally when a run is selected/hovered:

### Section 1: Run Identity & Status (~20% width)

- Command name (large heading)
- Status badge (Running/Stopped)
- Mode (wasm/local/microvm)
- Proxy level (dns-only/full-proxy/logging-only)
- Run ID (truncated)
- PID
- Working directory
- Uptime

### Section 2: Permission Matrix (~25% width)

- 3D PermissionMatrix from bb-ui in embedded Canvas
- Groups:
  - "Sandbox": wasmSandbox, policyGuards, receipts
  - "Network": dnsFiltering, httpProxy, tlsInterception
- Cells tall if enabled, short if disabled
- Interactive click for details

### Section 3: Event Stream (~25% width)

- Auto-scrolling log, newest at top
- Color-coded by type:
  - Green: allowed actions
  - Red: blocked/violations
  - Gray: info
- Format: `HH:MM:SS EVENT_TYPE` + details line

### Section 4: Threat Metrics (~15% width)

- Mini ThreatRadar component (optional) or simple stats display
- Metrics:
  - Total events count
  - Violations count
  - Threats blocked

### Section 5: Resource Usage (~15% width)

- Progress bars for CPU and Memory
- Network I/O rates (↓ download, ↑ upload)
- Real-time updates

## Component Structure

```
src/features/aegis/components/
├── SandboxArena/
│   ├── SandboxArena.tsx        # Main r3f Canvas with shields
│   ├── SandboxArena.css
│   ├── RunShield.tsx           # SecurityShield wrapper per run
│   └── EmptyArena.tsx          # Empty state
│
├── RunDetailsPanel/
│   ├── RunDetailsPanel.tsx     # Container for all 5 sections
│   ├── RunDetailsPanel.css
│   ├── RunIdentity.tsx         # Section 1
│   ├── RunPermissions.tsx      # Section 2 (embedded PermissionMatrix)
│   ├── EventStream.tsx         # Section 3
│   ├── ThreatMetrics.tsx       # Section 4
│   └── ResourceUsage.tsx       # Section 5
```

## Dependencies

From `@backbay/bb-ui`:
- `SecurityShield` - 3D dome visualization
- `PermissionMatrix` - 3D permission grid
- `ThreatRadar` - Optional radar display

## State Management

```typescript
const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
const [hoveredRunId, setHoveredRunId] = useState<string | null>(null);

// Active run for details panel (hover preview or locked selection)
const activeRun = hoveredRunId
  ? runs.find(r => r.runId === hoveredRunId)
  : runs.find(r => r.runId === selectedRunId);
```

## Implementation Phases

### Phase 1: Shield Arena + Basic Details
- Shield arena with SecurityShield per run
- Run identity section
- Permission matrix section
- Uses existing data from `listShellRuns()`

### Phase 2: Event Stream
- Backend work to stream sandbox events
- Real-time event log component

### Phase 3: Resource Metrics
- Backend instrumentation for CPU/MEM
- Network I/O tracking
- Resource usage component

## Mock Data (Phase 1)

For initial implementation before backend support:
- Event stream: static sample events
- Resources: randomized animated values
