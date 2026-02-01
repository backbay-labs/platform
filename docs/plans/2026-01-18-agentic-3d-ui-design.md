# Agentic 3D UI System Design

**Date:** 2026-01-18
**Status:** Draft
**Scope:** `packages/ag-ui-ext`, `packages/backbay-contract`, deprecate `packages/oos-contract`

## Overview

A comprehensive 3D visualization and interaction system for Backbay's verified autonomy platform. Three layers work together to create ambient awareness, spatial navigation, and focused agent interaction.

### Goals

1. **Consolidate contracts** - Merge OOS patterns into `@backbay/contract`, retire `@oos/contract`
2. **Revive archived 3D code** - Bring back QuantumField, GlyphConsole, ScopeBox patterns
3. **Build layered agentic UI** - Ambient field + spatial workspace + agent console
4. **Visualize all Backbay entities** - Jobs, receipts, nodes, marketplace, trust tiers, disputes

### Non-Goals

- Mobile-first design (desktop/tablet focus)
- VR/AR support (future consideration)
- Real-time multiplayer cursors (v2)

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         BACKBAY CLIENT APP                               │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌────────────────────────────────────────────────────────────────────┐ │
│  │  Layer 3: AGENT CONSOLE                              [z: modal]    │ │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────┐ │ │
│  │  │ GlyphAvatar  │  │ ConsoleChat  │  │ QuickActions / Palette   │ │ │
│  │  └──────────────┘  └──────────────┘  └──────────────────────────┘ │ │
│  └────────────────────────────────────────────────────────────────────┘ │
│                                    ▲                                     │
│  ┌────────────────────────────────────────────────────────────────────┐ │
│  │  Layer 2: SPATIAL WORKSPACE                          [z: content]  │ │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌───────────┐ │ │
│  │  │ JobCluster  │  │ NodeGraph   │  │ ReceiptOrbit│  │ TrustRings│ │ │
│  │  └─────────────┘  └─────────────┘  └─────────────┘  └───────────┘ │ │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────────┐ │ │
│  │  │ MarketFlow  │  │ DisputeZone │  │ SelectionPanel (Html)       │ │ │
│  │  └─────────────┘  └─────────────┘  └─────────────────────────────┘ │ │
│  └────────────────────────────────────────────────────────────────────┘ │
│                                    ▲                                     │
│  ┌────────────────────────────────────────────────────────────────────┐ │
│  │  Layer 1: AMBIENT FIELD                              [z: bg]       │ │
│  │  ┌──────────────────────────────────────────────────────────────┐ │ │
│  │  │ QuantumField (shader plane)                                   │ │ │
│  │  │ - Impulses (job events)                                       │ │ │
│  │  │ - Anchors (persistent entities)                               │ │ │
│  │  │ - Tethers (relationships)                                     │ │ │
│  │  │ - Ripples (alerts/disputes)                                   │ │ │
│  │  └──────────────────────────────────────────────────────────────┘ │ │
│  └────────────────────────────────────────────────────────────────────┘ │
│                                                                          │
├─────────────────────────────────────────────────────────────────────────┤
│  EVENT BUS: BackbayFieldBus                                              │
│  Subscribes to: WebSocket /live, REST polling, local state changes       │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Layer 1: Ambient Field

The ambient field is a **reactive shader substrate** that visualizes system activity as emergent visual patterns. Users develop intuition for system health through peripheral awareness.

### Visual Language

| Domain Event | Visual Effect | Color | Duration |
|--------------|---------------|-------|----------|
| Job queued | Soft pulse at random UV | `cyan` | 500ms |
| Job running | Pulsing anchor with orbit | `cyan` | persistent |
| Job completed | Anchor solidifies + ring burst | `emerald` | 1.5s |
| Job blocked | Anchor flickers + crackle | `amber` | persistent |
| Job quarantine | Anchor pulses warning | `rose` | persistent |
| Receipt pending | Faint anchor appears | `cyan/30` | persistent |
| Receipt passed | Expanding ring + anchor glow | `emerald` | 2s |
| Receipt failed | Magenta burst + interference | `magenta` | 2s |
| Dispute opened | Red ripple from anchor | `rose` | 3s + persistent |
| Dispute resolved | Anchor returns to normal | `emerald` | 1s |
| Node online | Emerald glow fades in | `emerald` | 1s |
| Node degraded | Amber flicker pattern | `amber` | persistent |
| Node offline | Anchor fades out | `muted` | 2s |
| Offer created | Connection line appears | `cyan/50` | 1s |
| Task claimed | Line solidifies | `cyan` | 500ms |
| Trust tier up | Golden pulse wave | `gold` | 2s |

### Style Modes

Three visual styles from archived `QuantumField`:

1. **Constellation** (`constellation`)
   - Twinkling star points
   - Soft connection lines
   - Ethereal, calm aesthetic
   - Best for: monitoring, ambient awareness

2. **PCB** (`pcb`)
   - Circuit trace patterns
   - Sharp geometric lines
   - Technical, precise aesthetic
   - Best for: debugging, detailed inspection

3. **Water** (`water`)
   - Fluid simulation
   - Organic ripple patterns
   - Flowing, dynamic aesthetic
   - Best for: high-activity periods

### Component: `<AmbientField />`

```typescript
interface AmbientFieldProps {
  style: 'constellation' | 'pcb' | 'water';
  intensity?: number; // 0-1, affects particle density
  reactivity?: number; // 0-1, affects response to events
  colorScheme?: 'default' | 'monochrome' | 'high-contrast';
  disabled?: boolean;
  className?: string;
}

// Usage
<AmbientField
  style="constellation"
  intensity={0.7}
  reactivity={1.0}
/>
```

### Event Bus: `BackbayFieldBus`

```typescript
interface FieldEvent {
  id: string;
  type: 'impulse' | 'anchor_create' | 'anchor_update' | 'anchor_remove' | 'tether' | 'ripple';
  source: 'job' | 'receipt' | 'node' | 'market' | 'dispute' | 'trust';
  entityId: string;
  entityType: keyof typeof BackbayEntities;
  position?: { x: number; y: number }; // UV coords (0-1)
  intensity: number;
  color: 'cyan' | 'magenta' | 'emerald' | 'amber' | 'rose' | 'gold';
  duration?: number; // ms, for transient effects
  metadata?: Record<string, unknown>;
}

interface BackbayFieldBus {
  // Event emission
  emit(event: FieldEvent): void;

  // Subscriptions
  subscribe(callback: (event: FieldEvent) => void): () => void;

  // State access
  getAnchors(): Map<string, Anchor>;
  getTethers(): Map<string, Tether>;

  // Lifecycle
  tick(deltaMs: number, timestamp: number): void;
  processPendingWithUv(computeUv: (x: number, y: number) => UV | null): void;

  // Configuration
  setConfig(config: Partial<FieldConfig>): void;
}
```

### Shader Uniforms

```glsl
// Core uniforms for the field plane
uniform float uTime;
uniform vec4 uHover; // xy = uv, z = intent, w = active
uniform vec4 uImpulses[32]; // xy = uv, z = radius, w = amplitude
uniform float uImpulsesAge[32]; // normalized age (0-1)
uniform int uImpulseCount;
uniform vec4 uAnchors[16]; // xy = uv, z = strength, w = phase
uniform vec4 uAnchorColors[16]; // rgb = color, a = style
uniform int uAnchorCount;
uniform vec4 uTethers[32]; // xy = start uv, zw = end uv
uniform int uTetherCount;
```

---

## Layer 2: Spatial Workspace

The spatial workspace is a **3D scene** where Backbay entities exist as interactive objects. Users navigate through jobs, nodes, receipts, and marketplace activity in a spatial metaphor.

### Entity Visualizations

#### Jobs (`<JobCluster />`)

Jobs are visualized as **orbital clusters** grouped by status:

```
         ╭─────────────────────────────╮
         │      RUNNING (center)       │
         │    ◉ ◉ ◉  (pulsing cyan)    │
         ╰─────────────────────────────╯
              ↗︎         ↑         ↖︎
    ╭──────────────╮         ╭──────────────╮
    │   QUEUED     │         │  COMPLETED   │
    │  ○ ○ ○ ○ ○   │         │  ● ● ● ● ●   │
    │  (dim cyan)  │         │  (emerald)   │
    ╰──────────────╯         ╰──────────────╯
              ↙︎         ↓         ↘︎
    ╭──────────────╮         ╭──────────────╮
    │   BLOCKED    │         │  QUARANTINE  │
    │  ◐ ◐ ◐       │         │  ⊗ ⊗         │
    │  (amber)     │         │  (rose)      │
    ╰──────────────╯         ╰──────────────╯
```

```typescript
interface JobNodeProps {
  job: Job;
  position: THREE.Vector3;
  isSelected: boolean;
  isHovered: boolean;
  onClick: () => void;
}

// Visual mapping
const JOB_STATUS_VISUALS: Record<JobStatus, NodeVisual> = {
  queued: { color: 'cyan', opacity: 0.4, pulse: false, icon: 'circle-dashed' },
  running: { color: 'cyan', opacity: 1.0, pulse: true, icon: 'loader' },
  completed: { color: 'emerald', opacity: 0.8, pulse: false, icon: 'check' },
  blocked: { color: 'amber', opacity: 0.9, pulse: true, icon: 'alert-triangle' },
  quarantine: { color: 'rose', opacity: 1.0, pulse: true, icon: 'shield-x' },
};
```

#### Nodes (`<NodeGraph />`)

Operator, fab, verifier, and relay nodes form a **network graph**:

```typescript
interface NodeVisualization {
  node: Node;
  position: THREE.Vector3;
  connections: string[]; // other node IDs
}

const NODE_TYPE_VISUALS: Record<NodeType, { shape: string; size: number }> = {
  operator: { shape: 'octahedron', size: 0.4 },
  fab: { shape: 'box', size: 0.35 },
  verifier: { shape: 'icosahedron', size: 0.3 },
  relay: { shape: 'torus', size: 0.25 },
};

const TRUST_TIER_MATERIALS: Record<TrustTier, MaterialProps> = {
  bronze: { color: '#cd7f32', metalness: 0.6, roughness: 0.4 },
  silver: { color: '#c0c0c0', metalness: 0.8, roughness: 0.2 },
  gold: { color: '#ffd700', metalness: 0.9, roughness: 0.1 },
};
```

#### Receipts (`<ReceiptOrbit />`)

Receipts orbit around their associated jobs as **verification badges**:

```
        ┌─────────────────────┐
        │    JOB (center)     │
        │        ◉            │
        └─────────────────────┘
                 │
    ╭───────────────────────────╮
    │   RECEIPTS (orbit ring)   │
    │  ✓  ✓  ✓  ⋯  ✗           │
    │  passed    pending failed │
    ╰───────────────────────────╯
```

```typescript
interface ReceiptBadgeProps {
  receipt: Receipt;
  parentJobPosition: THREE.Vector3;
  orbitIndex: number;
  orbitTotal: number;
}

// Clicking a receipt expands gate outcomes
interface ExpandedReceiptView {
  receipt: Receipt;
  gates: GateOutcome[];
  anchors: Anchor[];
  hashes: ReceiptHashes;
}
```

#### Trust Tiers (`<TrustRings />`)

Concentric rings representing the three trust tiers:

```
        ╭─────────────────────────────────╮
        │           GOLD (outer)          │
        │    ╭───────────────────────╮    │
        │    │     SILVER (mid)      │    │
        │    │   ╭───────────────╮   │    │
        │    │   │ BRONZE (inner)│   │    │
        │    │   │   (you are    │   │    │
        │    │   │    here)      │   │    │
        │    │   ╰───────────────╯   │    │
        │    ╰───────────────────────╯    │
        ╰─────────────────────────────────╯
```

User's current tier is highlighted. Upgrade requirements shown on hover.

#### Marketplace (`<MarketFlow />`)

Offers and tasks visualized as **flowing particles** between nodes:

```typescript
interface MarketParticle {
  id: string;
  type: 'offer' | 'task';
  fromNodeId: string;
  toNodeId: string | null; // null = open offer
  status: OfferStatus | TaskStatus;
  progress: number; // 0-1 along path
}
```

#### Disputes (`<DisputeZone />`)

Disputes appear as **warning beacons** attached to their receipts:

```typescript
interface DisputeBeacon {
  dispute: Dispute;
  receiptPosition: THREE.Vector3;
  severity: 'low' | 'medium' | 'high';
  pulseIntensity: number;
}
```

### Navigation & Interaction

**Camera Controls:**
- Orbit: drag to rotate around focal point
- Zoom: scroll to zoom in/out
- Pan: shift+drag to pan
- Focus: double-click entity to focus camera
- Reset: escape to reset to default view

**Selection:**
- Click: select single entity
- Cmd+click: add to selection
- Drag box: multi-select
- Escape: clear selection

**Filtering:**
- Status filters (jobs, receipts)
- Type filters (nodes)
- Trust tier filters
- Time range filters

### Component: `<SpatialWorkspace />`

```typescript
interface SpatialWorkspaceProps {
  // Data
  jobs: Job[];
  nodes: Node[];
  receipts: Receipt[];
  disputes: Dispute[];
  offers: Offer[];
  tasks: Task[];
  userTrustTier: TrustTier;

  // Interaction
  selectedIds: string[];
  onSelect: (ids: string[]) => void;
  onEntityClick: (type: string, id: string) => void;
  onEntityHover: (type: string | null, id: string | null) => void;

  // View
  focusedEntityId?: string;
  filters: WorkspaceFilters;

  // Layout
  layout: 'clustered' | 'force-directed' | 'hierarchical';

  // Customization
  showTrustRings?: boolean;
  showMarketFlow?: boolean;
  showDisputeBeacons?: boolean;
}
```

---

## Layer 3: Agent Console

The agent console is a **focused interaction mode** for conversational AI interaction. It floats above the workspace and can be summoned from anywhere.

### Components

#### `<GlyphAvatar />`

Animated agent avatar based on archived `GlyphObject`:

```typescript
interface GlyphAvatarProps {
  state: 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';
  mood?: 'neutral' | 'positive' | 'concerned' | 'alert';
  size?: 'sm' | 'md' | 'lg';
}
```

States map to visual behaviors:
- `idle`: gentle breathing animation
- `listening`: ears perk up, attention focused
- `thinking`: particles swirl, processing indicator
- `speaking`: mouth animation, text generation
- `error`: warning coloration, shake

#### `<ConsoleChat />`

Conversational interface with message history:

```typescript
interface ConsoleChatProps {
  messages: ChatMessage[];
  isTyping: boolean;
  onSend: (content: string) => void;
  suggestions?: string[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  metadata?: {
    toolCalls?: ToolCall[];
    recommendations?: Recommendation[];
  };
}
```

#### `<QuickActions />`

Context-aware action palette:

```typescript
interface QuickActionsProps {
  context: {
    selectedEntities: SelectedEntity[];
    currentView: string;
    userCapabilities: string[];
  };
  onAction: (action: string, params?: Record<string, unknown>) => void;
}

// Actions adapt to context
const CONTEXTUAL_ACTIONS = {
  job_selected: ['view_logs', 'cancel_job', 'retry_job', 'view_receipt'],
  receipt_selected: ['verify_receipt', 'view_gates', 'open_dispute', 'view_anchors'],
  node_selected: ['view_offers', 'ping_node', 'view_history'],
  dispute_selected: ['add_evidence', 'resolve_dispute', 'escalate'],
};
```

#### `<FocusConstellation />`

Ring of contextual nodes around the console (from archived code):

```typescript
interface FocusConstellationProps {
  nodes: ConstellationNode[];
  onNodeClick: (id: string) => void;
}

interface ConstellationNode {
  id: string;
  label: string;
  icon: string;
  color: string;
  relevance: number; // affects size/brightness
}
```

### Console Modes

1. **Ambient** - Console minimized, glyph avatar visible in corner
2. **Quick** - Command palette overlay (Cmd+K)
3. **Full** - Full console with chat history and constellation
4. **Focused** - Console + workspace dimmed, single entity focus

### Component: `<AgentConsole />`

```typescript
interface AgentConsoleProps {
  mode: 'ambient' | 'quick' | 'full' | 'focused';
  onModeChange: (mode: ConsoleMode) => void;

  // Chat
  messages: ChatMessage[];
  isTyping: boolean;
  onSend: (content: string) => void;

  // Context
  focusedEntity?: { type: string; id: string; data: unknown };
  constellation: ConstellationNode[];

  // Agent state
  agentState: 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';

  // Callbacks
  onQuickAction: (action: string, params?: Record<string, unknown>) => void;
  onConstellationClick: (id: string) => void;
}
```

---

## Contract Consolidation

### Deprecate `@oos/contract`

The OOS contract package will be deprecated. Useful patterns will be merged into `@backbay/contract`.

#### Patterns to Port

| OOS Pattern | Backbay Equivalent | Notes |
|-------------|-------------------|-------|
| `Conversation` | `AgentSession` | Rename, add trust context |
| `Message` | `AgentMessage` | Add verification metadata |
| `LLMCall` | `AgentCall` | Add receipt linkage |
| `Recommendation` | `AgentRecommendation` | Add marketplace integration |
| `ConversationIntent` | `SessionIntent` | Expand for Backbay domain |

#### New `@backbay/contract` Structure

```
packages/backbay-contract/src/
├── index.ts              # Main exports
├── common.ts             # Response wrappers, pagination
├── entities.ts           # Core domain entities (existing)
├── system.ts             # Health, ready, me responses
├── events.ts             # Real-time event contracts
├── marketplace.ts        # Aegis marketplace types
├── agent.ts              # NEW: Agent/conversation contracts
│   ├── AgentSession
│   ├── AgentMessage
│   ├── AgentCall
│   ├── AgentRecommendation
│   └── SessionIntent
└── ui.ts                 # NEW: UI component contracts
    ├── FieldEvent
    ├── WorkspaceFilter
    ├── ConstellationNode
    └── QuickAction
```

### Deprecate `@oos/api-client`

Merge into `@backbay/api-client` with new agent endpoints:

```typescript
// New agent API surface
api.agent.sessions.list()
api.agent.sessions.create(intent: SessionIntent)
api.agent.sessions.get(id: string)
api.agent.messages.list(sessionId: string)
api.agent.messages.send(sessionId: string, content: string)
api.agent.recommendations.list(sessionId: string)
api.agent.recommendations.accept(id: string)
api.agent.recommendations.reject(id: string)
api.agent.calls.list(sessionId: string)
```

---

## Component Structure

### Package: `@oos/ag-ui-ext`

Reorganized structure after revival:

```
packages/ag-ui-ext/src/
├── index.ts
├── components/
│   ├── atoms/
│   │   ├── GlowButton/
│   │   ├── GlowInput/           # REVIVE from _archive
│   │   ├── StatBadge/           # REVIVE from _archive
│   │   ├── GlitchText/
│   │   ├── HUDProgressRing/
│   │   ├── IconPulse/           # REVIVE from _archive
│   │   └── ...
│   ├── molecules/
│   │   ├── KPIStat/
│   │   ├── NeonToast/
│   │   ├── ThreeDCard/
│   │   └── ...
│   ├── organisms/
│   │   ├── CommandPalette/
│   │   ├── BentoGrid/
│   │   └── ...
│   ├── three/                   # 3D components
│   │   ├── AmbientField/        # NEW (from QuantumField)
│   │   │   ├── AmbientField.tsx
│   │   │   ├── FieldBus.ts
│   │   │   ├── ConstellationStyle.tsx
│   │   │   ├── PcbStyle.tsx
│   │   │   ├── WaterStyle.tsx
│   │   │   └── shaders/
│   │   ├── SpatialWorkspace/    # NEW
│   │   │   ├── SpatialWorkspace.tsx
│   │   │   ├── JobCluster.tsx
│   │   │   ├── NodeGraph.tsx
│   │   │   ├── ReceiptOrbit.tsx
│   │   │   ├── TrustRings.tsx
│   │   │   ├── MarketFlow.tsx
│   │   │   ├── DisputeZone.tsx
│   │   │   └── SelectionPanel.tsx
│   │   ├── AgentConsole/        # NEW (from GlyphConsole)
│   │   │   ├── AgentConsole.tsx
│   │   │   ├── GlyphAvatar.tsx
│   │   │   ├── ConsoleChat.tsx
│   │   │   ├── QuickActions.tsx
│   │   │   ├── FocusConstellation.tsx
│   │   │   └── DripPlane.tsx
│   │   ├── Graph3D/             # existing
│   │   ├── ParticleField/       # existing
│   │   └── ScopeBox/            # REVIVE from _archive
│   ├── ambient/                 # REVIVE from _archive
│   │   ├── NebulaStarsLayer.tsx
│   │   ├── DustMotesLayer.tsx
│   │   └── ThemedAmbientLayer.tsx
│   └── ui/                      # Radix primitives
├── workspace/
│   └── WorkspaceRenderer.tsx
├── registry/
│   └── ...
├── theme/
│   └── UiThemeProvider.tsx
└── lib/
    └── utils.ts
```

### Components to Revive

From `_archive/` to active:

| Archived Path | New Path | Changes Needed |
|---------------|----------|----------------|
| `_archive/atoms/StatBadge/` | `atoms/StatBadge/` | Update imports |
| `_archive/atoms/GlowInput/` | `atoms/GlowInput/` | Update imports |
| `_archive/atoms/IconPulse/` | `atoms/IconPulse/` | Update imports |
| `_archive/atoms/CalmModeToggle/` | `atoms/CalmModeToggle/` | Update imports |
| `_archive/atoms/ThemePicker/` | `atoms/ThemePicker/` | Update imports |
| `_archive/ambient/` | `ambient/` | Update theme imports |
| `_archive/three/QuantumField/` | `three/AmbientField/` | Refactor for Backbay |
| `_archive/three/GlyphConsole/` | `three/AgentConsole/` | Refactor for Backbay |
| `_archive/three/ScopeBox/` | `three/ScopeBox/` | Update, make generic |
| `_archive/three/GraphLens/` | Merge into `SpatialWorkspace` | Extract patterns |

### Components to Delete from Archive

After revival, remove from `_archive/`:
- OOS-specific learning UI (PracticeQuestionPanel, ObjectiveStepperPanel, etc.)
- Superseded components (old versions of revived ones)
- Broken/incomplete experiments

---

## Implementation Phases

### Phase 1: Contract Consolidation (Week 1)

1. Add agent contracts to `@backbay/contract`
2. Add UI contracts to `@backbay/contract`
3. Update `@backbay/api-client` with agent endpoints
4. Deprecate `@oos/contract` and `@oos/api-client` (mark deprecated, don't delete)

### Phase 2: Component Revival (Week 1-2)

1. Revive atoms: StatBadge, GlowInput, IconPulse, CalmModeToggle, ThemePicker
2. Revive ambient: NebulaStarsLayer, DustMotesLayer, ThemedAmbientLayer
3. Update imports and exports
4. Add Storybook stories for all revived components

### Phase 3: Ambient Field (Week 2-3)

1. Port QuantumField to AmbientField
2. Implement BackbayFieldBus
3. Create style variants (constellation, pcb, water)
4. Connect to Backbay live events
5. Storybook stories and visual tests

### Phase 4: Spatial Workspace (Week 3-4)

1. Build JobCluster component
2. Build NodeGraph component
3. Build ReceiptOrbit component
4. Build TrustRings component
5. Build MarketFlow component
6. Build DisputeZone component
7. Integrate into SpatialWorkspace container
8. Camera controls and navigation
9. Selection and filtering

### Phase 5: Agent Console (Week 4-5)

1. Port GlyphAvatar from archive
2. Build ConsoleChat component
3. Build QuickActions component
4. Port FocusConstellation from archive
5. Build AgentConsole container
6. Console modes and transitions

### Phase 6: Integration (Week 5-6)

1. Wire up to Backbay BFF
2. Real-time event streaming
3. End-to-end testing
4. Performance optimization
5. Accessibility audit

---

## Technical Decisions

### React Three Fiber

All 3D components use `@react-three/fiber` with `@react-three/drei` helpers:
- Canvas management
- Camera controls (OrbitControls)
- Html overlays (for labels, panels)
- Performance (Suspense, lazy loading)

### State Management

- **Field state:** Custom event bus (BackbayFieldBus)
- **Workspace state:** React context + Zustand store
- **Console state:** React context
- **Server state:** TanStack Query with Backbay API client

### Styling

- Tailwind CSS for HTML elements
- CSS custom properties for theming
- GLSL shaders for 3D effects
- Framer Motion for transitions

### Performance Targets

- 60fps on M1 MacBook Air
- < 100ms interaction latency
- < 5MB bundle size for 3D components
- Graceful degradation without WebGL

---

## Open Questions

1. **Accessibility:** How to make 3D workspace accessible? Screen reader announcements for state changes?
2. **Mobile:** Touch controls for spatial workspace? Simplified mobile view?
3. **Persistence:** Save workspace camera position/filters per user?
4. **Collaboration:** Future multi-user cursors/presence?

---

## Appendix: Color Tokens

```typescript
const BACKBAY_COLORS = {
  // Primary actions
  cyan: '#00f0ff',

  // Success/verification
  emerald: '#00ff88',

  // Warnings/attention
  amber: '#ffaa00',

  // Errors/disputes
  rose: '#ff0055',
  magenta: '#ff00aa',

  // Trust tiers
  bronze: '#cd7f32',
  silver: '#c0c0c0',
  gold: '#ffd700',

  // Neutral
  muted: '#666666',
};
```

## Appendix: Shader Reference

Key shader functions from archived QuantumField:

```glsl
// Grid pattern
float grid(vec2 uv, float spacing) {
  vec2 g = abs(fract(uv * spacing - 0.5) - 0.5) / fwidth(uv * spacing);
  return 1.0 - min(min(g.x, g.y), 1.0);
}

// Smooth circle
float circle(vec2 uv, vec2 center, float radius, float softness) {
  float d = length(uv - center);
  return 1.0 - smoothstep(radius - softness, radius + softness, d);
}

// Ring shape
float ring(vec2 uv, vec2 center, float radius, float thickness, float softness) {
  float d = length(uv - center);
  float inner = smoothstep(radius - thickness - softness, radius - thickness, d);
  float outer = 1.0 - smoothstep(radius, radius + softness, d);
  return inner * outer;
}
```
