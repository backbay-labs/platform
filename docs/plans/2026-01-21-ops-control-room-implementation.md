# Ops Control Room UI Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Transform the Nexus Ops page into a Control Room aesthetic with improved information hierarchy, denser cards, horizontal gauge stats, and refined micro-interactions.

**Architecture:** Parallel workstreams targeting independent CSS/component files. Each workstream can be executed by a subagent simultaneously. All changes use existing CSS variable infrastructure in `tokens.css`.

**Tech Stack:** React, CSS (using OKLCH color tokens), existing component structure

---

## Parallel Workstreams Overview

| Workstream | Files | Focus |
|------------|-------|-------|
| **WS1: Design Tokens** | `tokens.css` | Add Control Room signal colors |
| **WS2: Swimlane Columns** | `mission-control.css`, `SwimlaneTopology.tsx` | Column headers with beacons, card redesign |
| **WS3: Stats Widget** | `StatsWidget.tsx`, `mission-control.css` | Horizontal gauge bars |
| **WS4: Backlog Widget** | `IssueListWidget.tsx`, `mission-control.css` | Compact filter chips, dense list |
| **WS5: Cockpit Controls** | `Cockpit.tsx`, `mission-control.css` | LED-style buttons, parallelism gauge |
| **WS6: Inspector Panel** | `MissionControl.tsx`, `mission-control.css` | Refined typography, sections |

---

## WS1: Design Tokens Update

**Files:**
- Modify: `apps/origin/client/desktop/src/styles/tokens.css`

**Changes:**

Add Control Room signal colors (after existing signal colors ~line 31):

```css
    /* Control Room Signal Colors - More vibrant for ops display */
    --signal-cyan: oklch(75% 0.15 195);   /* Ready/info - brighter cyan */
    --signal-amber: oklch(78% 0.16 75);   /* Running/active - warm amber */
    --signal-emerald: oklch(72% 0.14 155); /* Success/done - clear green */
    --signal-rose: oklch(68% 0.18 15);    /* Failed/attention - coral red */
    --signal-violet: oklch(70% 0.15 300); /* Verifying - purple */
```

Update toolchain colors for better differentiation:

```css
    /* Toolchain Colors - Control Room palette */
    --toolchain-claude: oklch(70% 0.18 300);  /* Violet */
    --toolchain-codex: oklch(75% 0.15 195);   /* Cyan */
    --toolchain-opencode: oklch(75% 0.16 50); /* Orange */
    --toolchain-crush: oklch(68% 0.18 15);    /* Red */
    --toolchain-default: oklch(55% 0 0);      /* Gray */
```

---

## WS2: Swimlane Columns & Cards

**Files:**
- Modify: `apps/origin/client/desktop/src/styles/mission-control.css` (lines 1168-1490)
- Modify: `apps/origin/client/desktop/src/features/kernel/mission-control/SwimlaneTopology.tsx`

### CSS Changes (mission-control.css)

Replace `.swimlane-column-header` section (~line 1204):

```css
.swimlane-column-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  background: rgba(0, 0, 0, 0.3);
  border-bottom: 1px solid var(--border-subtle);
  position: relative;
}

/* Top accent bar - brighter */
.swimlane-column-header::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: var(--lane-color);
  opacity: 0.9;
}

/* Status beacon */
.swimlane-column-beacon {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--lane-color);
  box-shadow: 0 0 8px var(--lane-color);
  flex-shrink: 0;
}

.swimlane-column-beacon.has-activity {
  animation: beacon-pulse 2s ease-in-out infinite;
}

@keyframes beacon-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.5; transform: scale(0.8); }
}

.swimlane-column-label {
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--lane-color);
}

.swimlane-column-count {
  margin-left: auto;
  font-family: var(--font-mono);
  font-size: 14px;
  font-weight: 500;
  color: var(--text-secondary);
  font-feature-settings: "tnum";
}
```

Replace `.swimlane-node` card styles (~line 1282):

```css
/* Issue card - compact Control Room style */
.swimlane-node {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  min-height: 44px;
  background: var(--obsidian);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 6px;
  cursor: pointer;
  transition: all 150ms ease-out;
  position: relative;
}

.swimlane-node::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.08), transparent);
  pointer-events: none;
}

.swimlane-node:hover {
  transform: translateY(-2px);
  border-color: rgba(255, 255, 255, 0.12);
  background: rgba(0, 0, 0, 0.5);
}

.swimlane-node.selected {
  border-color: var(--signal-cyan);
  background: oklch(75% 0.15 195 / 0.08);
  box-shadow:
    0 0 0 1px oklch(75% 0.15 195 / 0.2),
    inset 0 1px 0 oklch(75% 0.15 195 / 0.1);
}

/* Toolchain indicator - glowing bar */
.swimlane-node-indicator {
  width: 4px;
  height: 24px;
  border-radius: 2px;
  flex-shrink: 0;
  box-shadow: 0 0 8px currentColor;
  opacity: 0.85;
}

.swimlane-node-content {
  flex: 1;
  min-width: 0;
}

.swimlane-node-title {
  font-family: var(--font-sans);
  font-size: 12px;
  font-weight: 500;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.4;
}

/* Status dot */
.swimlane-node-status {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.swimlane-node-status.running {
  animation: status-dot-pulse 2s ease-in-out infinite;
}

.swimlane-node-status.verifying {
  animation: status-dot-pulse 3s ease-in-out infinite;
}

@keyframes status-dot-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}
```

### Component Changes (SwimlaneTopology.tsx)

Update `SwimlaneColumnComponent` (~line 229) to add beacon:

```tsx
function SwimlaneColumnComponent({
  column,
  selectedIssueId,
  hoveredNodeId,
  onSelectIssue,
  onHoverNode,
  onRunIssue,
  onCancelIssue,
}: SwimlaneColumnProps) {
  const config = LANE_CONFIG[column.id];
  const hasActivity = column.id === "running" && column.issues.length > 0;

  // ... existing nodes memo ...

  return (
    <div className="swimlane-column" data-lane={column.id}>
      <div className="swimlane-column-header">
        <div
          className={`swimlane-column-beacon ${hasActivity ? "has-activity" : ""}`}
          style={{ background: config.color }}
        />
        <span className="swimlane-column-label" style={{ color: config.color }}>
          {config.label}
        </span>
        <span className="swimlane-column-count">{nodes.length}</span>
      </div>
      {/* ... rest unchanged ... */}
    </div>
  );
}
```

Update `SwimlaneNodeCard` (~line 121) to use simplified status dot:

```tsx
{/* Status dot - replaces status icon */}
<div
  className={`swimlane-node-status ${node.lane}`}
  style={{ background: LANE_CONFIG[node.lane]?.color || 'var(--text-tertiary)' }}
/>
```

---

## WS3: Stats Widget Redesign

**Files:**
- Modify: `apps/origin/client/desktop/src/features/kernel/mission-control/widgets/StatsWidget.tsx`
- Modify: `apps/origin/client/desktop/src/styles/mission-control.css`

### Component Changes (StatsWidget.tsx)

Replace the entire component with horizontal bar gauge design:

```tsx
export function StatsWidget({ issues, workcells, className = "" }: StatsWidgetProps) {
  const stats = React.useMemo(() => {
    // ... existing stats computation unchanged ...
  }, [issues, workcells]);

  const lanes = React.useMemo(() => [
    { key: "ready", label: "Ready", count: stats.ready, color: "var(--signal-cyan)" },
    { key: "running", label: "Running", count: stats.running, color: "var(--signal-amber)" },
    { key: "verifying", label: "Verifying", count: stats.verifying, color: "var(--signal-violet)" },
    { key: "attention", label: "Attention", count: stats.attention, color: "var(--signal-rose)" },
  ] satisfies { key: string; label: string; count: number; color: string }[], [stats]);

  const maxCount = Math.max(...lanes.map(l => l.count), 1);

  return (
    <div className={`widget stats-widget-v2 ${className}`}>
      <div className="widget-header">
        <span className="widget-header-icon" />
        <span className="widget-title">STATS</span>
        <span className="widget-count">{stats.total}</span>
      </div>
      <div className="widget-content">
        <div className="stats-gauges">
          {lanes.map((lane) => (
            <div key={lane.key} className="stats-gauge-row">
              <span className="stats-gauge-dot" style={{ background: lane.color }} />
              <span className="stats-gauge-label">{lane.label}</span>
              <span className="stats-gauge-count">{lane.count}</span>
              <div className="stats-gauge-bar">
                <div
                  className="stats-gauge-fill"
                  style={{
                    width: `${(lane.count / maxCount) * 100}%`,
                    background: lane.color
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="stats-divider" />

        <div className="stats-workcells-section">
          <div className="stats-workcells-header">
            <span>Workcells</span>
            <span>{stats.activeWorkcells}/{stats.workcells} active</span>
          </div>
          <div className="stats-workcells-bar">
            <div
              className="stats-workcells-fill"
              style={{ width: `${(stats.activeWorkcells / Math.max(stats.workcells, 1)) * 100}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
```

### CSS Changes (mission-control.css)

Add after existing widget styles (~line 900):

```css
/* Stats Widget V2 - Horizontal Gauge Style */
.stats-widget-v2 {
  background: var(--obsidian);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 8px;
  overflow: hidden;
}

.stats-widget-v2 .widget-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  background: rgba(0, 0, 0, 0.25);
  border-bottom: 1px solid rgba(255, 255, 255, 0.04);
}

.stats-widget-v2 .widget-header-icon {
  width: 6px;
  height: 6px;
  background: var(--text-tertiary);
  border-radius: 1px;
}

.stats-widget-v2 .widget-title {
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-secondary);
}

.stats-widget-v2 .widget-count {
  margin-left: auto;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-secondary);
  font-feature-settings: "tnum";
}

.stats-widget-v2 .widget-content {
  padding: 12px;
}

.stats-gauges {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.stats-gauge-row {
  display: grid;
  grid-template-columns: 8px 70px 32px 1fr;
  align-items: center;
  gap: 8px;
}

.stats-gauge-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.stats-gauge-label {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-secondary);
}

.stats-gauge-count {
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 500;
  color: var(--text-primary);
  text-align: right;
  font-feature-settings: "tnum";
}

.stats-gauge-bar {
  height: 4px;
  background: rgba(255, 255, 255, 0.06);
  border-radius: 2px;
  overflow: hidden;
}

.stats-gauge-fill {
  height: 100%;
  border-radius: 2px;
  transition: width 300ms ease-out;
}

.stats-divider {
  height: 1px;
  background: rgba(255, 255, 255, 0.06);
  margin: 12px 0;
}

.stats-workcells-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.stats-workcells-header {
  display: flex;
  justify-content: space-between;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--text-tertiary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.stats-workcells-bar {
  height: 6px;
  background: rgba(255, 255, 255, 0.06);
  border-radius: 3px;
  overflow: hidden;
}

.stats-workcells-fill {
  height: 100%;
  background: var(--signal-amber);
  border-radius: 3px;
  transition: width 300ms ease-out;
}
```

---

## WS4: Backlog Widget Redesign

**Files:**
- Modify: `apps/origin/client/desktop/src/features/kernel/mission-control/widgets/IssueListWidget.tsx`
- Modify: `apps/origin/client/desktop/src/styles/mission-control.css`

### Component Changes (IssueListWidget.tsx)

Update filter tabs to compact chips (~line 187):

```tsx
{/* Filter chips - compact single row */}
<div className="backlog-filters">
  {(["all", "ready", "active", "done", "attention"] as FilterOption[]).map((opt) => (
    <button
      key={opt}
      className={`backlog-filter-chip ${filter === opt ? "active" : ""}`}
      onClick={() => setFilter(opt)}
    >
      {FILTER_LABELS[opt]}
      <span className="backlog-filter-count">{counts[opt]}</span>
    </button>
  ))}
</div>
```

Update issue list items (~line 204):

```tsx
<div className="backlog-list">
  {filteredIssues.length === 0 ? (
    <div className="backlog-empty">No issues</div>
  ) : (
    <>
      {filteredIssues.slice(0, 20).map((issue) => (
        <div
          key={issue.id}
          className={`backlog-item ${selectedIssueId === issue.id ? "selected" : ""}`}
          onClick={() => onSelectIssue?.(issue.id)}
          role="button"
          tabIndex={0}
        >
          <span
            className="backlog-item-bar"
            style={{ background: getToolchainColor(issue.dkToolHint) }}
          />
          <span
            className="backlog-item-dot"
            style={{ background: getStatusColor(issue.status) }}
          />
          <span className="backlog-item-title" title={issue.title}>
            {truncateTitle(issue.title, 28)}
          </span>
          {issue.dkToolHint && (
            <span className="backlog-item-toolchain">{issue.dkToolHint}</span>
          )}
        </div>
      ))}
      {filteredIssues.length > 20 && (
        <div className="backlog-more">↓ {filteredIssues.length - 20} more</div>
      )}
    </>
  )}
</div>
```

Add helper function for toolchain color:

```tsx
function getToolchainColor(toolchain: string | undefined): string {
  const colors: Record<string, string> = {
    claude: "var(--toolchain-claude)",
    codex: "var(--toolchain-codex)",
    opencode: "var(--toolchain-opencode)",
    crush: "var(--toolchain-crush)",
  };
  return colors[toolchain?.toLowerCase() ?? ""] ?? "var(--toolchain-default)";
}
```

### CSS Changes (mission-control.css)

Add after stats widget styles:

```css
/* Backlog Widget - Compact Control Room Style */
.issue-list-widget {
  background: var(--obsidian);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 8px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  max-height: 360px;
}

.backlog-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 8px 12px;
  background: rgba(0, 0, 0, 0.2);
  border-bottom: 1px solid rgba(255, 255, 255, 0.04);
}

.backlog-filter-chip {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 4px;
  font-family: var(--font-mono);
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-tertiary);
  cursor: pointer;
  transition: all 150ms ease;
}

.backlog-filter-chip:hover {
  border-color: rgba(255, 255, 255, 0.15);
  color: var(--text-secondary);
}

.backlog-filter-chip.active {
  background: var(--graphite);
  border-color: var(--signal-cyan);
  color: var(--signal-cyan);
}

.backlog-filter-count {
  opacity: 0.7;
}

.backlog-list {
  flex: 1;
  overflow-y: auto;
  padding: 4px;
}

.backlog-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 4px;
  cursor: pointer;
  transition: background 150ms ease;
}

.backlog-item:hover {
  background: rgba(255, 255, 255, 0.03);
}

.backlog-item.selected {
  background: oklch(75% 0.15 195 / 0.1);
}

.backlog-item-bar {
  width: 3px;
  height: 16px;
  border-radius: 1px;
  flex-shrink: 0;
}

.backlog-item-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.backlog-item-title {
  flex: 1;
  font-size: 11px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.backlog-item-toolchain {
  font-family: var(--font-mono);
  font-size: 9px;
  color: var(--text-tertiary);
  text-transform: lowercase;
}

.backlog-empty {
  padding: 24px;
  text-align: center;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-tertiary);
}

.backlog-more {
  text-align: center;
  padding: 8px;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--text-tertiary);
}
```

---

## WS5: Cockpit Controls Refinement

**Files:**
- Modify: `apps/origin/client/desktop/src/styles/mission-control.css`

### CSS Changes

Update cockpit button styles (~line 300):

```css
/* Cockpit V2 - Control Room Style */
.cockpit-v2 {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-2) 0;
}

.cockpit-v2-primary {
  display: flex;
  gap: var(--space-2);
}

.cockpit-v2-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  background: var(--obsidian);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 6px;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 150ms ease;
}

.cockpit-v2-btn:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.15);
  background: rgba(0, 0, 0, 0.4);
  color: var(--text-primary);
}

.cockpit-v2-btn--run {
  background: var(--signal-cyan);
  border-color: var(--signal-cyan);
  color: var(--void);
}

.cockpit-v2-btn--run:hover:not(:disabled) {
  background: oklch(80% 0.15 195);
  border-color: oklch(80% 0.15 195);
  color: var(--void);
}

.cockpit-v2-btn--stop {
  background: var(--signal-rose);
  border-color: var(--signal-rose);
  color: var(--void);
}

.cockpit-v2-btn--watch.active {
  background: oklch(78% 0.16 75 / 0.15);
  border-color: var(--signal-amber);
  color: var(--signal-amber);
  box-shadow: 0 0 12px oklch(78% 0.16 75 / 0.2);
}

.cockpit-v2-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* Parallelism Gauge - LED style */
.cockpit-v2-gauge {
  display: flex;
  align-items: center;
  gap: 10px;
}

.cockpit-v2-gauge-label {
  font-family: var(--font-mono);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-tertiary);
}

.cockpit-v2-gauge-track {
  display: flex;
  gap: 4px;
}

.cockpit-v2-gauge-segment {
  width: 20px;
  height: 14px;
  background: transparent;
  border: none;
  padding: 2px;
  cursor: pointer;
  transition: all 150ms ease;
}

.cockpit-v2-gauge-segment-inner {
  display: block;
  width: 100%;
  height: 100%;
  background: rgba(255, 255, 255, 0.08);
  border-radius: 2px;
  transition: all 150ms ease;
}

.cockpit-v2-gauge-segment.active .cockpit-v2-gauge-segment-inner {
  background: var(--signal-cyan);
  box-shadow: 0 0 8px oklch(75% 0.15 195 / 0.4);
}

.cockpit-v2[data-running="true"] .cockpit-v2-gauge-segment.active .cockpit-v2-gauge-segment-inner {
  background: var(--signal-amber);
  box-shadow: 0 0 8px oklch(78% 0.16 75 / 0.4);
}

.cockpit-v2-gauge-segment:hover:not(:disabled) .cockpit-v2-gauge-segment-inner {
  background: rgba(255, 255, 255, 0.15);
}

.cockpit-v2-gauge-value {
  font-family: var(--font-mono);
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
  min-width: 24px;
}
```

---

## WS6: Inspector Panel Polish

**Files:**
- Modify: `apps/origin/client/desktop/src/styles/mission-control.css`

### CSS Changes

Update inspector panel styles (~line 1600):

```css
/* Inspector Panel - Control Room Style */
.mission-control-inspector {
  width: 300px;
  background: var(--obsidian);
  border-left: 1px solid rgba(255, 255, 255, 0.06);
  display: flex;
  flex-direction: column;
  transition: transform 300ms cubic-bezier(0.4, 0, 0.2, 1);
}

.inspector-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.inspector-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.inspector-title {
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
  line-height: 1.4;
  flex: 1;
  margin-right: 12px;
}

.inspector-close {
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: none;
  border-radius: 4px;
  color: var(--text-tertiary);
  font-size: 16px;
  cursor: pointer;
  transition: all 150ms ease;
}

.inspector-close:hover {
  background: rgba(255, 255, 255, 0.05);
  color: var(--text-secondary);
}

.inspector-content {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
}

.inspector-section {
  margin-bottom: 16px;
}

.inspector-section:not(:last-child) {
  padding-bottom: 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.04);
}

.inspector-label {
  display: block;
  font-family: var(--font-mono);
  font-size: 9px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-tertiary);
  margin-bottom: 6px;
}

.inspector-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 4px;
  font-family: var(--font-mono);
  font-size: 11px;
  text-transform: uppercase;
}

.inspector-description {
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.5;
}

.inspector-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.inspector-tag {
  padding: 3px 8px;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 3px;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--text-secondary);
}

.inspector-actions {
  padding: 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
  display: flex;
  gap: 8px;
}

.inspector-action-btn {
  flex: 1;
  padding: 10px 16px;
  border-radius: 6px;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  cursor: pointer;
  transition: all 150ms ease;
}

.inspector-action-btn.primary {
  background: var(--signal-cyan);
  border: none;
  color: var(--void);
}

.inspector-action-btn.primary:hover {
  filter: brightness(1.1);
}

.inspector-action-btn.secondary {
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: var(--text-secondary);
}

.inspector-action-btn.secondary:hover {
  border-color: rgba(255, 255, 255, 0.2);
  color: var(--text-primary);
}
```

---

## Execution Order

**Phase 1 (Parallel):** WS1, WS5, WS6 - Foundation tokens and frame components
**Phase 2 (Parallel):** WS2, WS3, WS4 - Main content areas

All workstreams can technically run in parallel as they modify different sections of the CSS file and different component files. Conflicts will be minimal if each agent targets their specified line ranges.

---

## Testing

After all workstreams complete:

```bash
cd apps/origin/client/desktop
bun run dev
```

Navigate to Nexus → Ops tab and verify:
1. Columns have glowing beacons
2. Cards are 44px compact with toolchain bars
3. Stats show horizontal gauge bars
4. Backlog has compact filter chips
5. Cockpit buttons have LED-style appearance
6. Inspector has refined typography
