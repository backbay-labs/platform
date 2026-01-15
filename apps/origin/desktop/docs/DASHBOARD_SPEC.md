# Cyntra Dashboard Specification

## Overview

The Dashboard is the **operations hub** for Cyntra - where developers monitor kernel activity, manage terminals, track runs, and configure projects. This spec defines the unified vision for Dashboard mode following the shell redesign (Phase 1).

## Current State Analysis

### Dashboard Apps (from Mode System)
| App | Purpose | Lines of Code | Quality |
|-----|---------|---------------|---------|
| **Kernel** | Workcell monitoring, issue triage | 481 (split) | Good architecture, missing features |
| **Terminals** | PTY session management | 227 | Functional, needs persistence |
| **Runs** | Run history, artifacts | 493 | Monolith, needs refactoring |
| **Projects** | Project configuration | 449 | Missing core features |

### Key Pain Points

1. **Isolated Views**: No cross-linking between kernel issues → runs → terminal output
2. **No Session Persistence**: Terminal sessions lost on refresh
3. **Feature Stubs**: Chat, issue creation form defined but not rendered
4. **Inconsistent Architecture**: Mix of thin wrappers and monolithic views
5. **Missing CRUD**: Can't delete projects, no artifact caching, no run filtering

---

## Design Principles

### 1. **Connected Operations**
Every action should be traceable. Running an issue → see its output in runs → debug in terminal. The dashboard should feel like one cohesive tool, not four separate tabs.

### 2. **Real-Time by Default**
Operations are live. Status updates stream in. Logs tail automatically. No manual refresh buttons for core data.

### 3. **Progressive Disclosure**
Show the essential 20% upfront. Details available on demand. Collapsed panels remember their state.

### 4. **Keyboard-First**
Power users live in the terminal. Dashboard should support full keyboard navigation with vim-style bindings optional.

### 5. **Resilient State**
Sessions persist. Scroll positions restore. Selected items survive navigation. The app should feel stateful.

---

## Information Architecture

```
Dashboard Mode (⌘⇧1)
├── Kernel Tab (default)
│   ├── Constellation View (3D workcell visualization)
│   ├── Issue List (filterable, sortable)
│   ├── Issue Inspector (details, run history, actions)
│   └── Live Output (streaming logs from active jobs)
│
├── Terminals Tab
│   ├── Session List (persistent, with status)
│   ├── Terminal Viewport (xterm.js)
│   ├── Session Actions (split, rename, kill)
│   └── Command History (searchable)
│
├── Runs Tab
│   ├── Run Timeline (chronological, grouped by day)
│   ├── Run Inspector (artifacts, logs, metadata)
│   ├── Artifact Preview (with caching)
│   └── Run Actions (re-run, archive, delete)
│
└── Projects Tab
    ├── Project List (with integration status)
    ├── Project Config (env, paths, bootstrap)
    ├── Integration Wizard (fix missing paths)
    └── Project Actions (remove, archive, export)
```

---

## Feature Specifications

### F1: Unified Activity Feed

**Problem**: Users switch between Kernel, Runs, Terminals to piece together what happened.

**Solution**: Add a unified activity feed that shows all operations chronologically.

```typescript
interface ActivityEvent {
  id: string;
  type: 'issue_created' | 'run_started' | 'run_completed' | 'terminal_opened' | 'kernel_event';
  timestamp: number;
  summary: string;
  details: Record<string, unknown>;
  links: {
    issueId?: string;
    runId?: string;
    terminalId?: string;
  };
}
```

**UI Location**: Bottom dock in Kernel view, accessible from all Dashboard tabs via ⌘L.

**Implementation**:
- New `ActivityContext` that aggregates events from all sources
- Persists last 1000 events to localStorage
- Clicking an event navigates to the relevant view with item selected

---

### F2: Issue → Run → Output Linking

**Problem**: When an issue runs, users can't easily see its output or associated terminal.

**Solution**: Add bidirectional linking between issues, runs, and terminals.

**Data Model Changes**:
```typescript
interface IssueRun {
  issueId: string;
  runId: string;
  terminalId?: string; // If run was executed in terminal
  startedAt: number;
  completedAt?: number;
  exitCode?: number;
}

// Add to KernelContext
issueRuns: Map<string, IssueRun[]>;
```

**UI Changes**:
- Issue Inspector: "Runs" tab showing all runs for this issue
- Run Inspector: "Source Issue" link when run originated from kernel
- Terminal: "Associated Runs" badge when terminal has run output

---

### F3: Terminal Session Persistence

**Problem**: Terminal sessions are lost on page refresh or app restart.

**Solution**: Persist session metadata and reconnect on mount.

**Implementation**:
```typescript
interface PersistedSession {
  id: string;
  command: string;
  cwd: string;
  createdAt: number;
  lastAccessedAt: number;
  scrollback?: string[]; // Last N lines for reconnection
}

// In TerminalContext
const STORAGE_KEY = 'cyntra:terminal:sessions';

// On mount: Load persisted sessions, attempt reconnect
// On session change: Debounce save to localStorage
// On unmount: Save current state
```

**New Features**:
- Session rename (double-click title)
- Session reorder (drag-drop)
- Session groups (collapsible folders)
- Auto-reconnect with retry indicator

---

### F4: Run Artifact Caching

**Problem**: Artifact previews re-fetch every time you switch tabs.

**Solution**: LRU cache for artifact content with size limits.

```typescript
interface ArtifactCache {
  maxSize: number; // 50MB default
  maxAge: number;  // 30 minutes
  entries: Map<string, {
    content: string | ArrayBuffer;
    size: number;
    fetchedAt: number;
  }>;
}

// Cache key: `${projectRoot}:${runId}:${artifactPath}`
// Eviction: LRU when maxSize exceeded
// Invalidation: On run update or manual refresh
```

---

### F5: Project Management Improvements

**Problem**: Can't delete projects, bootstrap errors are silent, env has no validation.

**Solutions**:

#### 5a. Project Deletion
- Add "Remove Project" button in project hero (danger zone)
- Confirmation modal with project name input
- Option to also delete .cyntra directory

#### 5b. Bootstrap Logging
- Show bootstrap output in collapsible log panel
- Stream output in real-time
- Save bootstrap log to .cyntra/bootstrap.log
- Retry button on failure

#### 5c. Environment Editor
Replace textarea with structured editor:
```
┌─────────────────────────────────────────┐
│ Environment Variables                    │
├─────────────────────────────────────────┤
│ OPENAI_API_KEY    │ sk-...xxxx │ [👁] [✕]│
│ ANTHROPIC_API_KEY │ sk-...yyyy │ [👁] [✕]│
│ + Add Variable                          │
└─────────────────────────────────────────┘
```
- Key-value rows with validation
- Secret masking (👁 to reveal)
- Import from .env file
- Export to clipboard

---

### F6: Kernel Issue Creation UI

**Problem**: Issue creation form is defined in code but never rendered.

**Solution**: Add issue creation modal accessible via ⌘I.

```
┌─────────────────────────────────────────┐
│ Create Issue                            │
├─────────────────────────────────────────┤
│ Title                                   │
│ ┌─────────────────────────────────────┐ │
│ │ Fix authentication bug              │ │
│ └─────────────────────────────────────┘ │
│                                         │
│ Description                             │
│ ┌─────────────────────────────────────┐ │
│ │ Users report 401 errors when...     │ │
│ │                                     │ │
│ └─────────────────────────────────────┘ │
│                                         │
│ Labels          [bug] [auth] [+]        │
│ Toolchain       [Auto] [Claude] [Codex] │
│ Priority        [Normal ▼]              │
│                                         │
│         [Cancel]  [Create Issue]        │
└─────────────────────────────────────────┘
```

**Integration**:
- Creates issue in .beads/issues.jsonl
- Appears immediately in kernel constellation
- Option to run immediately after creation

---

### F7: Keyboard Navigation

**Global Dashboard Shortcuts**:
| Shortcut | Action |
|----------|--------|
| `⌘1` | Focus Kernel tab |
| `⌘2` | Focus Terminals tab |
| `⌘3` | Focus Runs tab |
| `⌘4` | Focus Projects tab |
| `⌘I` | Create new issue |
| `⌘T` | New terminal |
| `⌘R` | New run |
| `⌘L` | Toggle activity feed |
| `⌘K` | Command palette |
| `⌘/` | Show shortcuts help |

**View-Specific Shortcuts**:
- Kernel: `j/k` navigate issues, `Enter` inspect, `r` run issue, `t` triage mode
- Terminals: `⌘[/]` prev/next session, `⌘W` close session
- Runs: `j/k` navigate runs, `Enter` inspect, `⌘⌫` delete run
- Projects: `j/k` navigate projects, `Enter` select, `e` edit env

---

### F8: Search & Filter

**Problem**: Long lists in runs, terminals, projects have no search.

**Solution**: Unified search component with filters.

```typescript
interface SearchState {
  query: string;
  filters: {
    status?: 'running' | 'success' | 'failed' | 'all';
    dateRange?: { start: Date; end: Date };
    toolchain?: 'claude' | 'codex' | 'opencode' | 'crush';
    tags?: string[];
  };
  sortBy: 'date' | 'name' | 'status';
  sortOrder: 'asc' | 'desc';
}
```

**UI**: Search bar in each view's header with filter dropdown.

---

## Component Architecture

### Refactoring Plan

**Current Issues**:
- RunsView2.tsx is 493 lines (too large)
- Mixed concerns (data fetching, UI, business logic)
- Inconsistent patterns across views

**Target Architecture**:

```
features/kernel/
├── KernelView.tsx          # Container (context hookup)
├── components/
│   ├── ConstellationCanvas.tsx
│   ├── IssueList.tsx
│   ├── IssueInspector.tsx
│   ├── IssueForm.tsx        # NEW
│   └── LiveOutput.tsx
├── hooks/
│   ├── useIssueSelection.ts
│   ├── useEventStream.ts
│   └── useIssueActions.ts   # NEW
└── index.ts

features/terminals/
├── TerminalsView.tsx
├── components/
│   ├── SessionList.tsx
│   ├── TerminalViewport.tsx
│   ├── SessionActions.tsx   # NEW
│   └── CommandHistory.tsx   # NEW
├── hooks/
│   ├── useTerminalSession.ts
│   ├── usePersistence.ts    # NEW
│   └── useSessionGroups.ts  # NEW
└── index.ts

features/runs/
├── RunsView.tsx
├── components/
│   ├── RunTimeline.tsx      # NEW (replace list)
│   ├── RunInspector.tsx
│   ├── ArtifactPreview.tsx
│   ├── ArtifactList.tsx
│   └── RunActions.tsx       # NEW
├── hooks/
│   ├── useRunSelection.ts
│   ├── useArtifactCache.ts  # NEW
│   └── useRunFilters.ts     # NEW
└── index.ts

features/projects/
├── ProjectsView.tsx
├── components/
│   ├── ProjectList.tsx
│   ├── ProjectHero.tsx
│   ├── EnvEditor.tsx        # NEW (replace textarea)
│   ├── IntegrationWizard.tsx # NEW
│   └── BootstrapLog.tsx     # NEW
├── hooks/
│   ├── useProjectSelection.ts
│   └── useEnvManagement.ts  # NEW
└── index.ts
```

---

## Visual Design

### Layout Dimensions

```
┌─────────────────────────────────────────────────────────────┐
│ Command Bar (48px)                                          │
├────┬──────────┬─────────────────────────────────────────────┤
│    │          │                                             │
│ M  │ Context  │                                             │
│ o  │ Drawer   │           Main Viewport                     │
│ d  │ (280px)  │           (flex: 1)                         │
│ e  │          │                                             │
│    │          │                                             │
│ R  │ ┌──────┐ │  ┌────────────────────────────────────────┐ │
│ a  │ │ Tabs │ │  │                                        │ │
│ i  │ └──────┘ │  │                                        │ │
│ l  │          │  │                                        │ │
│    │          │  │                                        │ │
│(64)│          │  └────────────────────────────────────────┘ │
├────┴──────────┴─────────────────────────────────────────────┤
│ Status Bar (32px)                                           │
└─────────────────────────────────────────────────────────────┘
```

### Color Semantics

| Purpose | Token | Value |
|---------|-------|-------|
| Running | `--signal-active` | oklch(75% 0.18 160) |
| Success | `--signal-success` | oklch(72% 0.16 145) |
| Failed | `--signal-error` | oklch(65% 0.22 25) |
| Warning | `--signal-warning` | oklch(75% 0.15 85) |
| Idle | `--text-tertiary` | oklch(55% 0 0) |

### Animation Guidelines

- **State Changes**: 200ms ease-out
- **Panel Expansion**: 300ms ease-in-out
- **Loading Indicators**: 1s linear infinite
- **Micro-interactions**: 150ms ease
- **Respect `prefers-reduced-motion`**

---

## Implementation Phases

### Phase 2A: Foundation (1-2 weeks)
- [ ] Refactor RunsView2.tsx into components
- [ ] Add ActivityContext for unified events
- [ ] Implement artifact caching
- [ ] Add keyboard shortcuts hook

### Phase 2B: Linking (1 week)
- [ ] Add Issue → Run linking
- [ ] Add Run → Terminal linking
- [ ] Implement activity feed UI

### Phase 2C: Persistence (1 week)
- [ ] Terminal session persistence
- [ ] Selection state persistence
- [ ] Scroll position restoration

### Phase 2D: Missing Features (1-2 weeks)
- [ ] Issue creation modal
- [ ] Project deletion
- [ ] Environment editor
- [ ] Bootstrap logging
- [ ] Search & filter UI

### Phase 2E: Polish (1 week)
- [ ] Keyboard navigation
- [ ] Accessibility audit
- [ ] Performance optimization
- [ ] Documentation

---

## Success Metrics

| Metric | Current | Target |
|--------|---------|--------|
| Time to find run output | ~15s (navigate, search) | <3s (linked) |
| Terminal session recovery | 0% (lost on refresh) | 100% |
| Artifact preview load | Network fetch each time | <100ms cached |
| Issue creation | N/A (no UI) | <10s flow |
| Keyboard navigation coverage | ~20% | 100% |

---

## Open Questions

1. **Activity Feed Persistence**: How long to keep events? Local only or sync to server?
2. **Terminal Scrollback**: How much to persist? Full history or last N lines?
3. **Run Archival**: Should we support archiving old runs vs deletion?
4. **Multi-Project**: Should dashboard show cross-project activity or stay scoped?

---

## Appendix: Current File Inventory

```
src/features/kernel/
├── KernelView.tsx (281 lines)
├── KernelView2.tsx (200 lines)
├── components/ (27 files)
└── index.ts

src/features/terminals/
├── TerminalsView2.tsx (227 lines)
└── index.ts

src/features/runs/
├── RunsView2.tsx (493 lines)
└── index.ts

src/features/projects/
├── ProjectsView2.tsx (449 lines)
└── index.ts

src/context/
├── KernelContext.tsx (725 lines)
├── ProjectContext.tsx (306 lines)
└── TerminalContext.tsx (271 lines)

src/styles/
├── projects.css (496 lines)
└── runs.css (572 lines)
```

---

*Last Updated: 2026-01-11*
*Status: Draft for Review*
