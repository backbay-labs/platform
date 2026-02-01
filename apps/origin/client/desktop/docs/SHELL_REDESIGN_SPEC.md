# Cyntra Shell Redesign Specification

**Version:** 1.0
**Status:** Draft
**Author:** Design System
**Date:** 2026-01-11

---

## Executive Summary

This specification defines a comprehensive redesign of the Cyntra desktop shell from a 14-icon sidebar with fragmented experiences to a focused 3-mode architecture with intelligent capsules. The goal is to transform Cyntra from a collection of tools into a coherent **AI Creative Mission Control**.

### Core Value Proposition

> "Watch AI agents build your worlds. Catch issues early. Iterate fast."

Three questions drive the UI:
1. **Dashboard**: "What's happening right now?"
2. **Workshop**: "What am I building?"
3. **Library**: "What have I built?"

---

## Table of Contents

1. [Design Principles](#1-design-principles)
2. [Information Architecture](#2-information-architecture)
3. [Phase 1: Navigation Consolidation](#3-phase-1-navigation-consolidation)
4. [Phase 2: Dashboard](#4-phase-2-dashboard)
5. [Phase 3: Workshop](#5-phase-3-workshop)
6. [Phase 4: Library](#6-phase-4-library)
7. [Phase 5: Capsule System](#7-phase-5-capsule-system)
8. [Visual Design System](#8-visual-design-system)
9. [Motion & Animation](#9-motion--animation)
10. [Migration Strategy](#10-migration-strategy)
11. [Technical Architecture](#11-technical-architecture)
12. [Success Metrics](#12-success-metrics)

---

## 1. Design Principles

### 1.1 Show, Don't Navigate
The interface should provide value immediately without requiring navigation. Dashboard shows live state; Workshop shows current work; Library shows searchable history.

### 1.2 Context Over Structure
Tools appear when relevant, not in permanent lists. A terminal opens when there's output. An inspector opens when you select something. Structure serves content.

### 1.3 Activity as Interface
The AI's work IS the content. Progress indicators, agent activity, generated outputs—these aren't decorations, they're the primary interface elements.

### 1.4 Progressive Disclosure
Simple surface, depth on demand. Three modes handle 90% of needs. Capsules and command palette handle the rest.

### 1.5 Respect Attention
Every element competes for attention. Earn that attention by being useful. No decorative chrome, no redundant affordances.

---

## 2. Information Architecture

### 2.1 Current State (14 Plugins)

```
projects ──────► Generic project management
universe ──────► World/scene building
stage ─────────► 3D scene view
gallery ───────► Asset gallery
evolution ─────► Prompt optimization
gameplay ──────► Playtest runner
memory ────────► Knowledge base
search ────────► Find things
workflows ─────► Automation
viewer ────────► 3D preview
immersa ───────► Immersive view
runs ──────────► Task execution logs
terminals ─────► Command line
kernel ────────► Agent orchestration
```

### 2.2 Proposed State (3 Modes + Capsules)

```
DASHBOARD ─────┬─ Overview (hero: active agents)
               ├─ Attention Queue (needs review)
               ├─ Activity Stream (recent events)
               └─ System Health (kernel status)

WORKSHOP ──────┬─ Build (universe/world creation)
               ├─ Stage (3D scene composition)
               ├─ Evolve (prompt/config iteration)
               ├─ Test (gameplay/playtest)
               └─ Review (gallery/outputs)

LIBRARY ───────┬─ Assets (all generated outputs)
               ├─ Projects (organizational units)
               └─ Knowledge (memory/patterns)

CAPSULES ──────┬─ Terminal (⌘T)
               ├─ Output (auto-opens on activity)
               ├─ Inspector (selection context)
               └─ Chat (AI assistant)
```

### 2.3 Plugin → Mode Mapping

| Old Plugin | New Location | Access Method |
|------------|--------------|---------------|
| kernel | Dashboard → Overview | Primary view |
| runs | Dashboard → Activity | Tab/filter |
| workflows | Dashboard → Automation | Tool panel |
| universe | Workshop → Build | Primary view |
| stage | Workshop → Stage | Sub-mode |
| evolution | Workshop → Evolve | Sub-mode |
| gallery | Workshop → Review | Sub-mode |
| gameplay | Workshop → Test | Sub-mode |
| viewer | Workshop (inline) | Canvas mode |
| immersa | Workshop (inline) | Canvas mode |
| memory | Library → Knowledge | Tab |
| search | Library (primary) | Search bar |
| projects | Library → Projects | Tab |
| terminals | Capsule | ⌘T or click |

---

## 3. Phase 1: Navigation Consolidation

### 3.1 Objectives
- Reduce cognitive load from 14 choices to 3
- Establish clear mode-switching paradigm
- Preserve access to all functionality
- Enable keyboard-first navigation

### 3.2 Primary Rail Design

```
┌────────┐
│   ◉    │  Dashboard (active indicator: glow)
├────────┤
│   ◈    │  Workshop
├────────┤
│   ⬡    │  Library
├────────┤
│        │  (spacer)
│        │
├────────┤
│   ⚙    │  Settings
└────────┘
```

**Dimensions:**
- Rail width: 64px (unchanged)
- Icon size: 24px
- Active indicator: 3px left border, gold (#D4A574)
- Hover: Subtle background highlight

### 3.3 Icon Specifications

| Mode | Sigil | Unicode | Meaning |
|------|-------|---------|---------|
| Dashboard | ◉ | U+25C9 | Fisheye (monitoring/observation) |
| Workshop | ◈ | U+25C8 | Diamond in square (creation/making) |
| Library | ⬡ | U+2B21 | Hexagon (storage/collection) |
| Settings | ⚙ | U+2699 | Gear (configuration) |

Or use custom SVG sigils from the existing design system:
- Dashboard: `hexcore` sigil (represents kernel/orchestration)
- Workshop: `cosmograph` sigil (represents universe/creation)
- Library: `aperture` sigil (represents search/discovery)

### 3.4 Keyboard Navigation

| Shortcut | Action |
|----------|--------|
| ⌘1 | Switch to Dashboard |
| ⌘2 | Switch to Workshop |
| ⌘3 | Switch to Library |
| ⌘, | Open Settings |
| ⌘K | Command Palette |
| ⌘T | Toggle Terminal Capsule |

### 3.5 Routing Structure

```typescript
// New route structure
const routes = {
  '/': redirect('/dashboard'),
  '/dashboard': DashboardView,
  '/dashboard/:tab': DashboardView,  // overview|activity|health
  '/workshop': WorkshopView,
  '/workshop/:mode': WorkshopView,   // build|stage|evolve|test|review
  '/workshop/:mode/:projectId': WorkshopView,
  '/library': LibraryView,
  '/library/:tab': LibraryView,      // assets|projects|knowledge
  '/library/:tab/:itemId': LibraryView,
  '/settings': SettingsView,
};
```

### 3.6 Session Drawer Transformation

The session drawer becomes a **context drawer** that adapts to current mode:

| Mode | Drawer Content |
|------|----------------|
| Dashboard | Pinned items, quick actions, saved views |
| Workshop | Project/world selector, recent sessions, tool presets |
| Library | Collections, saved searches, filters |

### 3.7 Implementation Checklist

- [ ] Create new `ModeRail` component (replaces `PrimaryRail`)
- [ ] Update router configuration for 3-mode structure
- [ ] Create `ContextDrawer` component (adapts to mode)
- [ ] Add keyboard shortcut handlers
- [ ] Create mode transition animations
- [ ] Update command palette with mode switching
- [ ] Deprecate old plugin-based navigation
- [ ] Add feature flag for gradual rollout

---

## 4. Phase 2: Dashboard

### 4.1 Objectives
- Immediate visibility into system state
- Surface items needing attention
- Enable quick interventions
- Replace Kernel + Runs + Workflows views

### 4.2 Layout Structure

```
┌──────────────────────────────────────────────────────────────────┐
│  DASHBOARD                                        [◉ ◌ ◌] tabs   │
├──────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │                     ACTIVE AGENTS                           │ │
│  │  ┌───────┐ ┌───────┐ ┌───────┐ ┌───────┐                   │ │
│  │  │ ○───○ │ │ ○───○ │ │ ○───○ │ │  ···  │  + 3 idle        │ │
│  │  │Claude │ │ Codex │ │OpenCode│ │       │                   │ │
│  │  │ task  │ │ task  │ │ task  │ │       │                   │ │
│  │  └───────┘ └───────┘ └───────┘ └───────┘                   │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                  │
│  ┌───────────────────────────┐ ┌──────────────────────────────┐ │
│  │    NEEDS ATTENTION (3)    │ │      RECENT ACTIVITY         │ │
│  │ ┌─────────────────────┐   │ │ ┌────────────────────────┐   │ │
│  │ │ ⚠ Build failed      │   │ │ │ ✓ Asset generated      │   │ │
│  │ │   dark_dungeon      │   │ │ │   2 min ago            │   │ │
│  │ └─────────────────────┘   │ │ ├────────────────────────┤   │ │
│  │ ┌─────────────────────┐   │ │ │ ✓ Gate passed          │   │ │
│  │ │ 👁 Review ready     │   │ │ │   5 min ago            │   │ │
│  │ │   forest_assets     │   │ │ ├────────────────────────┤   │ │
│  │ └─────────────────────┘   │ │ │ ○ Task started         │   │ │
│  │ ┌─────────────────────┐   │ │ │   8 min ago            │   │ │
│  │ │ ⚡ Action required   │   │ │ └────────────────────────┘   │ │
│  │ │   merge_conflict    │   │ │                              │ │
│  │ └─────────────────────┘   │ │         View all →           │ │
│  └───────────────────────────┘ └──────────────────────────────┘ │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────────┐│
│  │  SYSTEM HEALTH                                               ││
│  │  Kernel: ● Online    Workcells: 4/8    Queue: 12 tasks      ││
│  └──────────────────────────────────────────────────────────────┘│
└──────────────────────────────────────────────────────────────────┘
```

### 4.3 Component Breakdown

#### 4.3.1 Active Agents Widget
Shows workcells with active tasks.

```typescript
interface AgentCardProps {
  workcellId: string;
  agent: 'claude' | 'codex' | 'opencode' | 'crush';
  task: {
    id: string;
    title: string;
    progress: number;  // 0-100
    startedAt: Date;
  } | null;
  status: 'working' | 'idle' | 'error';
}
```

**Visual States:**
- **Working**: Pulsing border, progress ring, task description
- **Idle**: Dimmed, dashed border, "Ready" label
- **Error**: Red accent, error icon, click to inspect

**Interactions:**
- Click → Opens Output capsule for that workcell
- Right-click → Context menu (stop, restart, inspect)

#### 4.3.2 Attention Queue
Items requiring human intervention, sorted by urgency.

```typescript
interface AttentionItem {
  id: string;
  type: 'error' | 'review' | 'decision' | 'blocked';
  title: string;
  context: string;
  urgency: 'high' | 'medium' | 'low';
  actions: Action[];
  createdAt: Date;
}
```

**Visual Priority:**
- High: Red left border, prominent position
- Medium: Amber left border
- Low: Gray left border

**Interactions:**
- Click → Navigates to relevant context (Workshop for builds, etc.)
- Inline actions for quick resolution

#### 4.3.3 Activity Stream
Chronological feed of system events.

```typescript
interface ActivityEvent {
  id: string;
  type: 'task_complete' | 'task_start' | 'gate_pass' | 'gate_fail' | 'asset_generated' | 'error';
  title: string;
  detail?: string;
  timestamp: Date;
  link?: { mode: string; path: string };
}
```

**Features:**
- Virtualized list for performance
- Filter by event type
- Click to navigate to source
- "View all" opens full activity view

#### 4.3.4 System Health Bar
Compact status indicators.

```typescript
interface SystemHealth {
  kernel: 'online' | 'offline' | 'degraded';
  workcells: { active: number; total: number };
  queue: { pending: number; processing: number };
  errors: number;
}
```

### 4.4 Dashboard Tabs

| Tab | Content |
|-----|---------|
| Overview | Default composite view (above layout) |
| Agents | Full-screen workcell grid with details |
| Activity | Full activity stream with filters |
| Workflows | Automation rules and scheduled tasks |

### 4.5 Data Sources

```typescript
// Dashboard uses existing context/services
import { useKernel } from '@/context/KernelContext';
import { useRuns } from '@/hooks/useRuns';
import { useKernelEvents } from '@/hooks/useKernelEvents';

function useDashboardData() {
  const kernel = useKernel();
  const runs = useRuns({ limit: 50 });
  const events = useKernelEvents({ subscribe: true });

  return {
    agents: kernel.workcells,
    attention: deriveAttentionItems(runs, events),
    activity: events.recent,
    health: kernel.health,
  };
}
```

### 4.6 Implementation Checklist

- [ ] Create `DashboardView` component
- [ ] Create `AgentCard` component with states
- [ ] Create `AttentionQueue` component
- [ ] Create `ActivityStream` component
- [ ] Create `SystemHealthBar` component
- [ ] Wire up kernel context data
- [ ] Add real-time event subscription
- [ ] Implement tab navigation
- [ ] Add keyboard shortcuts for common actions
- [ ] Create empty state designs

---

## 5. Phase 3: Workshop

### 5.1 Objectives
- Unified creative workspace
- Context-aware tool panels
- Seamless mode switching (Build → Test → Review)
- Replace Universe + Stage + Evolution + Gallery + Gameplay + Viewer

### 5.2 Layout Structure

```
┌──────────────────────────────────────────────────────────────────┐
│  WORKSHOP    [Build] [Stage] [Evolve] [Test] [Review]           │
├──────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────────────────────────────────────────────────────┐│
│  │                                                              ││
│  │                                                              ││
│  │                       CANVAS AREA                            ││
│  │                                                              ││
│  │         (3D view / Asset preview / Evolution grid /          ││
│  │          Playtest viewport / Gallery grid)                   ││
│  │                                                              ││
│  │                                                              ││
│  │                                                              ││
│  └──────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ┌──────────────────────────────────────────────────────────────┐│
│  │  TOOLBAR: [Generate ▾] [Test ▸] [Export] [Share]   Progress ││
│  └──────────────────────────────────────────────────────────────┘│
└──────────────────────────────────────────────────────────────────┘

With tool panel open:
┌──────────────────────────────────────────────────────┬───────────┐
│                                                      │   TOOLS   │
│                                                      │           │
│                   CANVAS AREA                        │  Panel    │
│                   (smaller)                          │  content  │
│                                                      │  here     │
│                                                      │           │
├──────────────────────────────────────────────────────┴───────────┤
│  TOOLBAR                                                         │
└──────────────────────────────────────────────────────────────────┘
```

### 5.3 Sub-Modes

#### 5.3.1 Build Mode
Primary creation interface for worlds/universes.

**Canvas:** World configuration UI, asset selection, scene graph
**Tools Panel:**
- World settings (theme, style, constraints)
- Asset palette (drag to add)
- Generation parameters

**Actions:**
- Generate → Triggers fab pipeline
- Save → Persists configuration
- Preview → Opens inline viewer

#### 5.3.2 Stage Mode
3D scene composition and camera work.

**Canvas:** Interactive 3D viewport (existing Stage component)
**Tools Panel:**
- Camera controls
- Lighting adjustments
- Object properties
- Export settings

**Actions:**
- Render → Captures frame
- Animate → Opens timeline
- Export → GLB/USD output

#### 5.3.3 Evolve Mode
Prompt and configuration optimization.

**Canvas:** Generation grid showing variants (existing Evolution component)
**Tools Panel:**
- Mutation controls
- Fitness criteria
- Generation history
- Pareto frontier

**Actions:**
- Mutate → Generate variants
- Select → Mark as parent
- Apply → Use winning config

#### 5.3.4 Test Mode
Gameplay and playtest execution.

**Canvas:** Game viewport with playtest controls (existing Gameplay component)
**Tools Panel:**
- Test scenarios
- Playtest logs
- Coverage metrics
- Issue reporting

**Actions:**
- Play → Start playtest
- Record → Capture session
- Report → Flag issues

#### 5.3.5 Review Mode
Asset gallery and approval workflow.

**Canvas:** Asset grid with filters (existing Gallery component)
**Tools Panel:**
- Filter controls
- Batch actions
- Comparison view
- Export options

**Actions:**
- Approve → Mark as accepted
- Reject → Flag for regen
- Export → Download selected

### 5.4 Context Drawer (Workshop)

When in Workshop mode, the context drawer shows:

```
┌─────────────────────────┐
│  PROJECTS              │
│  ┌─────────────────┐    │
│  │ 🌍 Dark Dungeon │ ◄──│── Active project
│  └─────────────────┘    │
│  ┌─────────────────┐    │
│  │    Forest World │    │
│  └─────────────────┘    │
│  ┌─────────────────┐    │
│  │    Sci-Fi Base  │    │
│  └─────────────────┘    │
│                         │
│  + New Project          │
├─────────────────────────┤
│  RECENT SESSIONS        │
│  • Config v3 - 2hr ago  │
│  • Test run - yesterday │
├─────────────────────────┤
│  TOOL PRESETS           │
│  • High quality render  │
│  • Quick iteration      │
└─────────────────────────┘
```

### 5.5 Tool Panel System

Tool panels slide in from the right edge.

```typescript
interface ToolPanel {
  id: string;
  title: string;
  icon: string;
  width: 'narrow' | 'medium' | 'wide';  // 280px | 360px | 480px
  component: React.ComponentType<ToolPanelProps>;
  modes: WorkshopMode[];  // Which modes this panel is available in
}

interface ToolPanelProps {
  projectId: string;
  onClose: () => void;
  // Mode-specific props passed through
}
```

**Panel Animation:**
- Slide in from right (200ms ease-out)
- Canvas area shrinks to accommodate
- Multiple panels can stack

### 5.6 Workshop Toolbar

Consistent toolbar across all sub-modes:

```typescript
interface ToolbarConfig {
  primaryAction: {
    label: string;
    icon: string;
    onClick: () => void;
    dropdown?: ToolbarAction[];
  };
  secondaryActions: ToolbarAction[];
  progress?: {
    label: string;
    value: number;
    status: 'idle' | 'running' | 'complete' | 'error';
  };
}
```

### 5.7 Implementation Checklist

- [ ] Create `WorkshopView` container component
- [ ] Create `WorkshopCanvas` with mode switching
- [ ] Create `ToolPanelContainer` with slide animation
- [ ] Create `WorkshopToolbar` component
- [ ] Adapt existing views as canvas content:
  - [ ] `BuildCanvas` (from HomeWorldBuilderView)
  - [ ] `StageCanvas` (from StageView)
  - [ ] `EvolveCanvas` (from EvolutionView)
  - [ ] `TestCanvas` (from GameplayView)
  - [ ] `ReviewCanvas` (from GalleryView)
- [ ] Create tool panel components for each mode
- [ ] Implement project selector in context drawer
- [ ] Add mode-specific keyboard shortcuts
- [ ] Create smooth transitions between modes

---

## 6. Phase 4: Library

### 6.1 Objectives
- Search-first discovery
- Unified asset/project/knowledge browser
- Replace Search + Projects + Memory views

### 6.2 Layout Structure

```
┌──────────────────────────────────────────────────────────────────┐
│  LIBRARY                                                         │
├──────────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────────────┐│
│  │  🔍  Search assets, projects, knowledge...            [⌘/]  ││
│  └──────────────────────────────────────────────────────────────┘│
│                                                                  │
│  [Assets] [Projects] [Knowledge]              Sort: Recent ▾    │
│                                                                  │
│  FILTERS                    RESULTS                              │
│  ┌─────────────┐           ┌────────────────────────────────────┐│
│  │ Type        │           │ ┌──────┐ ┌──────┐ ┌──────┐        ││
│  │ ☑ GLB      │           │ │      │ │      │ │      │        ││
│  │ ☑ PNG      │           │ │ img  │ │ img  │ │ img  │        ││
│  │ ☐ Config   │           │ │      │ │      │ │      │        ││
│  │             │           │ └──────┘ └──────┘ └──────┘        ││
│  │ Project     │           │ Asset 1   Asset 2   Asset 3        ││
│  │ ☑ All      │           │                                    ││
│  │ ☐ Dungeon  │           │ ┌──────┐ ┌──────┐ ┌──────┐        ││
│  │ ☐ Forest   │           │ │      │ │      │ │      │        ││
│  │             │           │ │ img  │ │ img  │ │ img  │        ││
│  │ Date        │           │ │      │ │      │ │      │        ││
│  │ ○ All time │           │ └──────┘ └──────┘ └──────┘        ││
│  │ ● This week│           │ Asset 4   Asset 5   Asset 6        ││
│  │ ○ Today    │           │                                    ││
│  └─────────────┘           │         Load more...               ││
│                            └────────────────────────────────────┘│
└──────────────────────────────────────────────────────────────────┘
```

### 6.3 Tabs

#### 6.3.1 Assets Tab
All generated outputs: models, renders, configs, logs.

**Filters:**
- Type (GLB, PNG, YAML, JSON, etc.)
- Project/World
- Date range
- Status (approved, pending, rejected)
- Tags

**Views:**
- Grid (default) - Thumbnail previews
- List - Detailed metadata
- Compare - Side-by-side

**Actions:**
- Preview → Opens in viewer capsule
- Open in Workshop → Navigates with asset loaded
- Download → Export to filesystem
- Delete → With confirmation

#### 6.3.2 Projects Tab
Organizational units (worlds/universes).

**Display:**
- Project cards with thumbnail, name, status
- Last modified date
- Asset count
- Active tasks indicator

**Actions:**
- Open → Navigate to Workshop with project
- Duplicate → Create copy
- Archive → Soft delete
- Export → Full project bundle

#### 6.3.3 Knowledge Tab
Memory and learned patterns from the AI system.

**Content Types:**
- Successful patterns (what worked)
- Failure modes (what to avoid)
- Style guides (learned aesthetics)
- Prompt templates

**Interface:**
- Semantic search ("how to make realistic water")
- Browse by category
- Linked to source runs

### 6.4 Search System

```typescript
interface SearchQuery {
  text: string;
  tab: 'assets' | 'projects' | 'knowledge';
  filters: {
    type?: string[];
    project?: string[];
    dateRange?: { from: Date; to: Date };
    status?: string[];
    tags?: string[];
  };
  sort: 'recent' | 'name' | 'relevance';
  page: number;
  pageSize: number;
}

interface SearchResult {
  id: string;
  type: 'asset' | 'project' | 'knowledge';
  title: string;
  description?: string;
  thumbnail?: string;
  metadata: Record<string, unknown>;
  score: number;  // Relevance score
}
```

### 6.5 Context Drawer (Library)

```
┌─────────────────────────┐
│  COLLECTIONS            │
│  ┌─────────────────┐    │
│  │ ⭐ Favorites    │    │
│  └─────────────────┘    │
│  ┌─────────────────┐    │
│  │ 📁 Hero Assets  │    │
│  └─────────────────┘    │
│  + New Collection       │
├─────────────────────────┤
│  SAVED SEARCHES         │
│  • "dungeon props"      │
│  • "water materials"    │
├─────────────────────────┤
│  RECENT                 │
│  • Asset_042.glb        │
│  • dark_dungeon config  │
└─────────────────────────┘
```

### 6.6 Implementation Checklist

- [ ] Create `LibraryView` container component
- [ ] Create `LibrarySearch` with instant results
- [ ] Create `AssetGrid` with virtualization
- [ ] Create `AssetCard` component
- [ ] Create `ProjectCard` component
- [ ] Create `KnowledgeEntry` component
- [ ] Create `FilterPanel` component
- [ ] Implement search service integration
- [ ] Add collection management
- [ ] Create preview modal/capsule integration
- [ ] Implement bulk actions

---

## 7. Phase 5: Capsule System

### 7.1 Objectives
- Contextual floating panels for tools/output
- Reduce sidebar clutter
- Auto-open on relevant events
- Consistent interaction model

### 7.2 Capsule Types

#### 7.2.1 Terminal Capsule
Command-line interface.

**Trigger:** ⌘T or dock icon
**Size:** 600x400 default, resizable
**Features:**
- Multiple terminal tabs
- Session persistence
- Output search
- Copy/paste support

#### 7.2.2 Output Capsule
Task output and logs.

**Trigger:** Auto-opens when task has output, or click notification
**Size:** 500x350 default
**Features:**
- Streaming log view
- Error highlighting
- Link to source task
- Filter by level (info, warn, error)

#### 7.2.3 Inspector Capsule
Deep-dive into selected items.

**Trigger:** Select item + press I, or right-click → Inspect
**Size:** 400x500 default
**Features:**
- JSON tree view for data
- Image preview for assets
- Metadata display
- Action buttons

#### 7.2.4 Chat Capsule
AI assistant interface.

**Trigger:** ⌘J or dock icon
**Size:** 400x600 default
**Features:**
- Conversational interface
- Context-aware suggestions
- Can execute actions
- History persistence

### 7.3 Capsule Behavior

#### 7.3.1 States

```typescript
type CapsuleState =
  | 'closed'      // Not visible
  | 'minimized'   // Icon in dock rail
  | 'floating'    // Visible, draggable
  | 'docked'      // Attached to edge
  | 'fullscreen'; // Takes full canvas area
```

#### 7.3.2 Positioning

```typescript
interface CapsulePosition {
  x: number;
  y: number;
  width: number;
  height: number;
  anchor: 'none' | 'top' | 'right' | 'bottom' | 'left';
}
```

**Default positions:**
- Terminal: Bottom-right
- Output: Right edge, middle
- Inspector: Right edge, top
- Chat: Right edge, bottom

#### 7.3.3 Auto-Open Intelligence

```typescript
interface AutoOpenRule {
  trigger: 'task_output' | 'error' | 'selection' | 'mention';
  capsuleType: CapsuleType;
  conditions?: {
    mode?: string[];      // Only in certain modes
    importance?: number;  // Threshold for auto-open
  };
  behavior: 'open' | 'notify' | 'badge';
}

const defaultRules: AutoOpenRule[] = [
  { trigger: 'error', capsuleType: 'output', behavior: 'open' },
  { trigger: 'task_output', capsuleType: 'output', behavior: 'badge' },
  { trigger: 'selection', capsuleType: 'inspector', behavior: 'notify' },
];
```

### 7.4 Dock Rail

The bottom dock rail shows:
1. **Minimized capsules** - Click to restore
2. **Quick launch icons** - For frequently used capsules
3. **Notification badges** - Unread counts

```
┌──────────────────────────────────────────────────────────────────┐
│  [Terminal ●] [Output (3)] [Inspector]    |    🔔 2  ⚡ Active   │
└──────────────────────────────────────────────────────────────────┘
     ^               ^            ^              ^       ^
     |               |            |              |       |
 Minimized      Has 3 new    Quick launch   Notifs  System status
 with activity  messages
```

### 7.5 Implementation Checklist

- [ ] Refactor existing `Capsule` component
- [ ] Create `CapsuleManager` context
- [ ] Implement drag-and-drop positioning
- [ ] Implement edge docking
- [ ] Create `TerminalCapsule` component
- [ ] Create `OutputCapsule` component
- [ ] Create `InspectorCapsule` component
- [ ] Create `ChatCapsule` component
- [ ] Implement auto-open rules engine
- [ ] Update `DockRail` with new features
- [ ] Add keyboard shortcuts
- [ ] Persist capsule positions/state

---

## 8. Visual Design System

### 8.1 Color Palette

```css
/* Foundation - Pure neutral darks */
--void: oklch(8% 0 0);        /* Deepest background */
--abyss: oklch(13% 0 0);      /* Panel backgrounds */
--obsidian: oklch(18% 0 0);   /* Elevated surfaces */
--slate: oklch(40% 0 0);      /* Borders, dividers */

/* Text Hierarchy */
--text-primary: oklch(93% 0 0);    /* High contrast */
--text-secondary: oklch(72% 0 0);  /* Supporting text */
--text-tertiary: oklch(58% 0 0);   /* Muted text */

/* Accent - The Signature Gold */
--accent-primary: oklch(78% 0.12 65);   /* Primary actions */
--accent-glow: oklch(85% 0.15 65);      /* Hover states */
--accent-subtle: oklch(78% 0.06 65);    /* Backgrounds */

/* Signals */
--signal-active: oklch(75% 0.18 160);   /* Cyan - running */
--signal-success: oklch(72% 0.16 145);  /* Teal - passed */
--signal-warning: oklch(78% 0.16 85);   /* Amber - attention */
--signal-error: oklch(65% 0.22 25);     /* Coral - failed */
```

### 8.2 Typography

```css
/* Font Stack */
--font-mono: "JetBrains Mono", "Berkeley Mono", ui-monospace, monospace;
--font-sans: "Geist", "Space Grotesk", system-ui, sans-serif;

/* Type Scale */
--text-xs: 0.694rem;    /* 11px - metadata */
--text-sm: 0.833rem;    /* 13px - secondary */
--text-base: 1rem;      /* 16px - body */
--text-lg: 1.2rem;      /* 19px - section headers */
--text-xl: 1.44rem;     /* 23px - panel titles */
--text-2xl: 1.728rem;   /* 28px - view titles */

/* Mode Labels */
.mode-label {
  font-size: var(--text-xs);
  font-weight: 500;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--text-secondary);
}
```

### 8.3 Spacing

```css
/* Spacing Scale */
--space-1: 4px;
--space-2: 8px;
--space-3: 12px;
--space-4: 16px;
--space-6: 24px;
--space-8: 32px;

/* Layout Constants */
--rail-width: 64px;
--drawer-width: 280px;
--toolbar-height: 48px;
--dock-height: 48px;
```

### 8.4 Component Tokens

```css
/* Cards */
--card-bg: var(--obsidian);
--card-border: var(--slate);
--card-hover-bg: oklch(22% 0 0);
--card-selected-bg: oklch(22% 0.04 65);
--card-selected-border: var(--accent-primary);

/* Inputs */
--input-bg: oklch(10% 0 0);
--input-border: oklch(40% 0 0);
--input-focus-border: var(--accent-primary);

/* Buttons */
--btn-primary-bg: var(--accent-primary);
--btn-primary-text: var(--void);
--btn-secondary-bg: var(--obsidian);
--btn-secondary-border: var(--slate);
```

### 8.5 Shadows & Glows

```css
/* Shadows */
--shadow-sm: 0 1px 2px oklch(0% 0 0 / 0.3);
--shadow-md: 0 4px 12px oklch(0% 0 0 / 0.4);
--shadow-lg: 0 12px 40px oklch(0% 0 0 / 0.5);

/* Glows - used for active/running states */
--glow-accent: 0 0 20px oklch(78% 0.12 65 / 0.3);
--glow-active: 0 0 20px oklch(75% 0.18 160 / 0.3);
--glow-success: 0 0 20px oklch(72% 0.16 145 / 0.3);
--glow-error: 0 0 20px oklch(65% 0.22 25 / 0.3);
```

---

## 9. Motion & Animation

### 9.1 Timing Functions

```css
--ease-out: cubic-bezier(0.33, 1, 0.68, 1);
--ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);
--spring: cubic-bezier(0.34, 1.56, 0.64, 1);

--duration-fast: 100ms;
--duration-normal: 200ms;
--duration-slow: 300ms;
```

### 9.2 Animation Patterns

#### 9.2.1 Mode Transitions
```css
.mode-enter {
  animation: mode-in var(--duration-normal) var(--ease-out);
}

@keyframes mode-in {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
```

#### 9.2.2 Agent Pulse (for active agents)
```css
.agent-active {
  animation: pulse 2s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { box-shadow: 0 0 0 0 var(--glow-active); }
  50% { box-shadow: 0 0 20px 4px var(--glow-active); }
}
```

#### 9.2.3 Progress Flow
```css
.progress-bar {
  background: linear-gradient(
    90deg,
    var(--accent-primary),
    var(--accent-glow),
    var(--accent-primary)
  );
  background-size: 200% 100%;
  animation: flow 1.5s linear infinite;
}

@keyframes flow {
  from { background-position: 200% 0; }
  to { background-position: -200% 0; }
}
```

#### 9.2.4 Capsule Open/Close
```css
.capsule-enter {
  animation: capsule-in var(--duration-normal) var(--spring);
}

@keyframes capsule-in {
  from {
    opacity: 0;
    transform: scale(0.95) translateY(10px);
  }
  to {
    opacity: 1;
    transform: scale(1) translateY(0);
  }
}
```

### 9.3 Reduced Motion

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

---

## 10. Migration Strategy

### 10.1 Feature Flags

```typescript
// Feature flag configuration
const shellFeatures = {
  newNavigation: false,      // Phase 1
  dashboard: false,          // Phase 2
  workshop: false,           // Phase 3
  library: false,            // Phase 4
  capsuleSystem: false,      // Phase 5
};
```

### 10.2 Phase Rollout

#### Phase 1: Navigation (Week 1-2)
- Implement 3-mode rail behind flag
- Keep all old routes working
- Add redirect mapping old → new routes
- A/B test with internal users

#### Phase 2: Dashboard (Week 3-4)
- Build Dashboard view
- Run alongside old Kernel/Runs views
- Measure engagement and task completion
- Iterate based on feedback

#### Phase 3: Workshop (Week 5-8)
- Build Workshop container
- Migrate existing views as canvas components
- Progressive replacement of old routes
- Ensure no functionality loss

#### Phase 4: Library (Week 9-10)
- Build Library view
- Migrate search/project/memory
- Implement unified search backend
- Deprecate old views

#### Phase 5: Capsules (Week 11-12)
- Enhance capsule system
- Implement auto-open
- Polish dock rail
- Final deprecation of old shell

### 10.3 Backwards Compatibility

```typescript
// Route redirects for old bookmarks/links
const legacyRoutes = {
  '/kernel': '/dashboard',
  '/kernel/:id': '/dashboard/agents/:id',
  '/runs': '/dashboard/activity',
  '/runs/:id': '/dashboard/activity/:id',
  '/universe': '/workshop/build',
  '/universe/:id': '/workshop/build/:id',
  '/stage': '/workshop/stage',
  '/evolution': '/workshop/evolve',
  '/gallery': '/workshop/review',
  '/gameplay': '/workshop/test',
  '/search': '/library',
  '/projects': '/library/projects',
  '/memory': '/library/knowledge',
  '/terminals': null,  // Opens capsule instead
};
```

### 10.4 Data Migration

No data migration required - all data sources remain the same. Only UI layer changes.

---

## 11. Technical Architecture

### 11.1 Component Hierarchy

```
App
├── ThemeProvider
├── DockProvider
│   ├── ModeRail
│   ├── ContextDrawer
│   ├── MainContent
│   │   ├── DashboardView
│   │   │   ├── AgentGrid
│   │   │   ├── AttentionQueue
│   │   │   ├── ActivityStream
│   │   │   └── HealthBar
│   │   ├── WorkshopView
│   │   │   ├── ModeSelector
│   │   │   ├── WorkshopCanvas
│   │   │   ├── ToolPanel
│   │   │   └── WorkshopToolbar
│   │   └── LibraryView
│   │       ├── SearchBar
│   │       ├── FilterPanel
│   │       └── ResultsGrid
│   ├── CapsuleLayer
│   │   ├── Capsule (multiple)
│   │   └── CapsuleManager
│   └── DockRail
└── CommandPalette
```

### 11.2 State Management

```typescript
// Mode state
interface ShellState {
  currentMode: 'dashboard' | 'workshop' | 'library';
  workshopSubMode: 'build' | 'stage' | 'evolve' | 'test' | 'review';
  activeProjectId: string | null;
  drawerOpen: boolean;
  drawerContent: DrawerContent;
}

// Capsule state (existing, enhanced)
interface CapsuleState {
  capsules: CapsuleInstance[];
  activeCapsuleId: string | null;
  autoOpenRules: AutoOpenRule[];
}

// Combined in context
const ShellContext = createContext<{
  shell: ShellState;
  capsules: CapsuleState;
  actions: ShellActions;
}>(null);
```

### 11.3 File Structure

```
src/
├── shell/
│   ├── ShellLayout.tsx          # Main layout
│   ├── ModeRail.tsx             # 3-icon navigation
│   ├── ContextDrawer.tsx        # Adaptive sidebar
│   ├── modes/
│   │   ├── Dashboard/
│   │   │   ├── DashboardView.tsx
│   │   │   ├── AgentGrid.tsx
│   │   │   ├── AttentionQueue.tsx
│   │   │   ├── ActivityStream.tsx
│   │   │   └── HealthBar.tsx
│   │   ├── Workshop/
│   │   │   ├── WorkshopView.tsx
│   │   │   ├── WorkshopCanvas.tsx
│   │   │   ├── ToolPanel.tsx
│   │   │   ├── WorkshopToolbar.tsx
│   │   │   └── canvas/
│   │   │       ├── BuildCanvas.tsx
│   │   │       ├── StageCanvas.tsx
│   │   │       ├── EvolveCanvas.tsx
│   │   │       ├── TestCanvas.tsx
│   │   │       └── ReviewCanvas.tsx
│   │   └── Library/
│   │       ├── LibraryView.tsx
│   │       ├── SearchBar.tsx
│   │       ├── FilterPanel.tsx
│   │       ├── ResultsGrid.tsx
│   │       └── tabs/
│   │           ├── AssetsTab.tsx
│   │           ├── ProjectsTab.tsx
│   │           └── KnowledgeTab.tsx
│   ├── capsules/
│   │   ├── CapsuleLayer.tsx
│   │   ├── CapsuleManager.tsx
│   │   ├── TerminalCapsule.tsx
│   │   ├── OutputCapsule.tsx
│   │   ├── InspectorCapsule.tsx
│   │   └── ChatCapsule.tsx
│   └── dock/
│       ├── DockRail.tsx
│       └── DockItem.tsx
├── styles/
│   ├── shell.css
│   ├── dashboard.css
│   ├── workshop.css
│   ├── library.css
│   └── capsules.css
```

### 11.4 Performance Considerations

1. **Lazy loading**: Each mode loads its content lazily
2. **Virtualization**: Asset grids and activity streams use virtual scrolling
3. **Memoization**: Heavy computations (search results, filters) are memoized
4. **Debouncing**: Search input debounced at 200ms
5. **Skeleton loading**: Show placeholders during data fetch

---

## 12. Success Metrics

### 12.1 Quantitative Metrics

| Metric | Current | Target | Method |
|--------|---------|--------|--------|
| Time to first meaningful action | ? | < 5s | Analytics |
| Navigation clicks to reach task | ~3-4 | 1-2 | Analytics |
| Error discovery time | ? | < 30s | User testing |
| Feature discoverability | ? | > 80% | Survey |
| Task completion rate | ? | > 90% | Analytics |

### 12.2 Qualitative Metrics

- User can explain what each mode is for
- User can find any asset within 3 clicks
- User notices errors without active monitoring
- User feels "in control" of AI agents

### 12.3 Measurement Plan

1. **Baseline**: Measure current metrics before Phase 1
2. **Per-phase**: Measure after each phase completion
3. **Feedback**: Collect qualitative feedback via in-app surveys
4. **Iteration**: Adjust subsequent phases based on learnings

---

## Appendix A: Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| ⌘1 | Dashboard |
| ⌘2 | Workshop |
| ⌘3 | Library |
| ⌘K | Command Palette |
| ⌘T | Terminal Capsule |
| ⌘J | Chat Capsule |
| ⌘I | Inspector Capsule |
| ⌘, | Settings |
| ⌘/ | Search (in Library) |
| ⌘Enter | Primary action |
| Esc | Close capsule/panel |
| ⌘[ | Previous sub-mode |
| ⌘] | Next sub-mode |

---

## Appendix B: Glossary

| Term | Definition |
|------|------------|
| Mode | Top-level navigation destination (Dashboard, Workshop, Library) |
| Sub-mode | Secondary navigation within Workshop (Build, Stage, etc.) |
| Capsule | Floating panel for contextual tools/output |
| Context Drawer | Left sidebar that adapts content to current mode |
| Canvas | Main content area where work happens |
| Tool Panel | Right-side panel with context-specific controls |

---

## Revision History

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | 2026-01-11 | Initial specification |

---

*End of Specification*
