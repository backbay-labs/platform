# Ops Page "Control Room" UI/UX Redesign

**Date:** 2026-01-21
**Status:** Approved
**Scope:** `apps/origin/client/desktop/src/features/kernel/mission-control/`

## Overview

Comprehensive UI/UX refresh of the Nexus Ops page with a "Control Room" aesthetic inspired by NASA/SpaceX mission control interfaces. The goal is to create a dense but organized information display that makes users feel like they're piloting a powerful agent swarm.

## Design Principles

1. **Technical credibility** - Monospace-forward typography, data-dense layouts
2. **Information at a glance** - Visual gauges over text lists, clear status indicators
3. **Ambient awareness** - Subtle animations for running states, no distracting motion when idle
4. **Instrument panel feel** - Sidebar as gauges, swimlanes as primary workspace

---

## 1. Typography System

### Fonts

| Role | Font | Usage |
|------|------|-------|
| Primary | JetBrains Mono | Data, labels, counts, status text, metrics |
| Secondary | Inter (tight tracking) | Issue titles, descriptions, longer text |

### Scale

```css
/* Labels and counts */
--text-label: 10px;
--tracking-label: 0.1em;
--text-transform-label: uppercase;

/* Card titles */
--text-card: 12px;
--weight-card: 500;

/* Section headers */
--text-header: 11px;
--weight-header: 700;

/* Metrics/numbers */
--text-metric: 14px;
--text-metric-lg: 16px;
--font-feature-tabular: "tnum";
```

---

## 2. Color Palette

### Base Layers

```css
:root {
  /* Backgrounds - deep to elevated */
  --void: #0a0a0c;
  --obsidian: #12121a;
  --graphite: #1a1a24;
  --slate: #252530;

  /* Borders */
  --border-subtle: rgba(255, 255, 255, 0.06);
  --border-medium: rgba(255, 255, 255, 0.12);
  --border-bright: rgba(255, 255, 255, 0.18);
}
```

### Signal Colors

```css
:root {
  /* Status signals - limited palette for clarity */
  --signal-cyan: #06b6d4;    /* Ready, info, primary actions */
  --signal-amber: #f59e0b;   /* Running, active, in-progress */
  --signal-emerald: #10b981; /* Success, done, verified */
  --signal-rose: #f43f5e;    /* Failed, attention, errors */
  --signal-violet: #8b5cf6;  /* Verifying, reviewing */

  /* Toolchain colors */
  --toolchain-claude: #8b5cf6;
  --toolchain-codex: #06b6d4;
  --toolchain-opencode: #f97316;
  --toolchain-crush: #ef4444;
  --toolchain-default: #6b7280;
}
```

### Text Hierarchy

```css
:root {
  --text-primary: #e4e4e7;   /* zinc-200 */
  --text-secondary: #a1a1aa; /* zinc-400 */
  --text-tertiary: #52525b;  /* zinc-600 */
}
```

### Glow Effects

```css
/* Instrument panel luminosity */
.glow-cyan { box-shadow: 0 0 12px rgba(6, 182, 212, 0.2); }
.glow-amber { box-shadow: 0 0 12px rgba(245, 158, 11, 0.2); }
.glow-emerald { box-shadow: 0 0 12px rgba(16, 185, 129, 0.2); }
.glow-rose { box-shadow: 0 0 12px rgba(244, 63, 94, 0.2); }
```

---

## 3. Layout Structure

### Overall Grid

```
┌─────────────────────────────────────────────────────────────────┐
│  HEADER (48px)                                                  │
│  [▶ Run][◉ Watch]    ████░░ 3/5 workers    [Ops][Mon][Grph]    │
├──────────────┬──────────────────────────────┬───────────────────┤
│              │                              │                   │
│  INSTRUMENTS │        SWIMLANES             │    INSPECTOR      │
│  (240px)     │        (flex: 1)             │    (300px)        │
│  fixed       │                              │    collapsible    │
│              │                              │                   │
└──────────────┴──────────────────────────────┴───────────────────┘
```

### CSS Grid Definition

```css
.mission-control {
  display: grid;
  grid-template-rows: 48px 1fr;
  grid-template-columns: 240px 1fr auto;
  height: 100%;
  background: var(--void);
}

.mission-control-header {
  grid-column: 1 / -1;
}

.mission-control-instruments {
  grid-row: 2;
  grid-column: 1;
  overflow-y: auto;
}

.mission-control-swimlanes {
  grid-row: 2;
  grid-column: 2;
  overflow: hidden;
}

.mission-control-inspector {
  grid-row: 2;
  grid-column: 3;
  width: 300px;
  transform: translateX(0);
  transition: transform 300ms cubic-bezier(0.4, 0, 0.2, 1);
}

.mission-control-inspector.collapsed {
  transform: translateX(100%);
  width: 0;
}
```

---

## 4. Header Bar

### Run/Watch Controls

```
┌────────────┐ ┌─────────────┐
│  ▶  Run    │ │  ◉  Watch   │
└────────────┘ └─────────────┘

When running:
┌────────────────────────────┐
│  ■  Stop   │  ◉ Watching   │  ← Amber glow
└────────────────────────────┘
```

```css
.control-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  background: var(--obsidian);
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-secondary);
  transition: all 150ms ease;
}

.control-btn:hover {
  border-color: var(--border-medium);
  color: var(--text-primary);
}

.control-btn.active {
  background: rgba(245, 158, 11, 0.1);
  border-color: var(--signal-amber);
  color: var(--signal-amber);
  box-shadow: 0 0 12px rgba(245, 158, 11, 0.15);
}

.control-btn.primary {
  background: var(--signal-cyan);
  border-color: var(--signal-cyan);
  color: var(--void);
}
```

### Parallelism Indicator

```
PARALLEL  ██ ██ ██ ░░ ░░  3×
```

```css
.parallelism-gauge {
  display: flex;
  align-items: center;
  gap: 12px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-tertiary);
}

.parallelism-blocks {
  display: flex;
  gap: 4px;
}

.parallelism-block {
  width: 16px;
  height: 12px;
  border-radius: 2px;
  background: var(--border-subtle);
  transition: background 200ms ease;
}

.parallelism-block.active {
  background: var(--signal-cyan);
  box-shadow: 0 0 8px rgba(6, 182, 212, 0.3);
}

.parallelism-block.running {
  background: var(--signal-amber);
  box-shadow: 0 0 8px rgba(245, 158, 11, 0.3);
}

.parallelism-count {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}
```

### Lens Tabs

```css
.lens-tabs {
  display: flex;
  gap: 2px;
  background: var(--obsidian);
  border-radius: 6px;
  padding: 2px;
}

.lens-tab {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  background: transparent;
  border: none;
  border-radius: 4px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-tertiary);
  cursor: pointer;
  transition: all 150ms ease;
}

.lens-tab:hover {
  color: var(--text-secondary);
  background: rgba(255, 255, 255, 0.03);
}

.lens-tab.active {
  background: var(--graphite);
  color: var(--text-primary);
}
```

---

## 5. Swimlane Columns

### Column Structure

```
┌─────────────────────────────────┐
│ ◉ READY                      93 │
├─────────────────────────────────┤
│                                 │
│  ┌───────────────────────────┐  │
│  │ Card                      │  │
│  └───────────────────────────┘  │
│  ┌───────────────────────────┐  │
│  │ Card                      │  │
│  └───────────────────────────┘  │
│         ...                     │
│                                 │
└─────────────────────────────────┘
```

```css
.swimlane-column {
  flex: 1;
  min-width: 220px;
  max-width: 320px;
  display: flex;
  flex-direction: column;
  background: linear-gradient(
    180deg,
    rgba(255, 255, 255, 0.02) 0%,
    rgba(0, 0, 0, 0.15) 100%
  );
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  overflow: hidden;
}

.swimlane-column-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  background: rgba(0, 0, 0, 0.25);
  border-bottom: 1px solid var(--border-subtle);
  position: relative;
}

/* Top accent bar */
.swimlane-column-header::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: var(--lane-color);
}

/* Status beacon */
.swimlane-column-beacon {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--lane-color);
  box-shadow: 0 0 8px var(--lane-color);
}

.swimlane-column-beacon.has-active {
  animation: beacon-pulse 2s ease-in-out infinite;
}

@keyframes beacon-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.5; transform: scale(0.85); }
}

.swimlane-column-label {
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--lane-color);
  margin-left: 10px;
}

.swimlane-column-count {
  font-family: 'JetBrains Mono', monospace;
  font-size: 14px;
  font-weight: 500;
  color: var(--text-secondary);
  font-feature-settings: "tnum";
}

/* Lane-specific colors */
.swimlane-column[data-lane="ready"] { --lane-color: var(--signal-cyan); }
.swimlane-column[data-lane="running"] { --lane-color: var(--signal-amber); }
.swimlane-column[data-lane="verifying"] { --lane-color: var(--signal-violet); }
.swimlane-column[data-lane="done"] { --lane-color: var(--signal-emerald); }
.swimlane-column[data-lane="failed"] { --lane-color: var(--signal-rose); }

.swimlane-column-content {
  flex: 1;
  overflow-y: auto;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
```

### Issue Cards

```
┌─────────────────────────────────────────┐
│ ▌ [EPIC] Kernel Core - Remaining...   ○ │
└─────────────────────────────────────────┘
```

```css
.swimlane-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  min-height: 44px;
  background: var(--obsidian);
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  cursor: pointer;
  transition: all 150ms ease-out;
  position: relative;
}

.swimlane-card::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(255, 255, 255, 0.06),
    transparent
  );
}

.swimlane-card:hover {
  transform: translateY(-2px);
  border-color: var(--border-medium);
  background: rgba(0, 0, 0, 0.4);
}

.swimlane-card.selected {
  border-color: var(--signal-cyan);
  background: rgba(6, 182, 212, 0.08);
  box-shadow:
    0 0 0 1px rgba(6, 182, 212, 0.2),
    inset 0 1px 0 rgba(6, 182, 212, 0.1);
}

/* Toolchain indicator bar */
.swimlane-card-indicator {
  width: 4px;
  height: 24px;
  border-radius: 2px;
  flex-shrink: 0;
  box-shadow: 0 0 8px currentColor;
  opacity: 0.85;
}

.swimlane-card-indicator[data-toolchain="claude"] {
  background: var(--toolchain-claude);
}
.swimlane-card-indicator[data-toolchain="codex"] {
  background: var(--toolchain-codex);
}
.swimlane-card-indicator[data-toolchain="opencode"] {
  background: var(--toolchain-opencode);
}
.swimlane-card-indicator[data-toolchain="crush"] {
  background: var(--toolchain-crush);
}

/* Card content */
.swimlane-card-content {
  flex: 1;
  min-width: 0;
}

.swimlane-card-title {
  font-family: 'Inter', sans-serif;
  font-size: 12px;
  font-weight: 500;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Status dot */
.swimlane-card-status {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
  background: var(--lane-color);
}

.swimlane-card-status.running {
  animation: status-pulse 2s ease-in-out infinite;
}

.swimlane-card-status.verifying {
  animation: status-pulse 3s ease-in-out infinite;
}

@keyframes status-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}

/* Hover actions */
.swimlane-card-actions {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  opacity: 0;
  transition: opacity 150ms ease;
}

.swimlane-card:hover .swimlane-card-actions {
  opacity: 1;
}

.swimlane-card-action {
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--graphite);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  color: var(--text-secondary);
  font-size: 10px;
  cursor: pointer;
  transition: all 150ms ease;
}

.swimlane-card-action:hover {
  background: var(--signal-cyan);
  border-color: var(--signal-cyan);
  color: var(--void);
}
```

### Empty Column State

```css
.swimlane-column-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 32px 16px;
  color: var(--text-tertiary);
  text-align: center;
}

.swimlane-column-empty-icon {
  font-size: 24px;
  margin-bottom: 8px;
  opacity: 0.5;
}

.swimlane-column-empty-text {
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
```

---

## 6. Sidebar Instruments

### Stats Widget (Gauge Cluster)

```
┌─────────────────────────────────┐
│ ■ STATS                      93 │
├─────────────────────────────────┤
│                                 │
│  ● Ready     93 ════════════── │
│  ● Running    0 ░░░░░░░░░░░░░░ │
│  ● Verifying  0 ░░░░░░░░░░░░░░ │
│  ● Attention  0 ░░░░░░░░░░░░░░ │
│                                 │
│  ─────────────────────────────  │
│                                 │
│  Workcells   0/5 active        │
│  ░░░░░░░░░░░░░░░░░░░░░░░░░░░░  │
│                                 │
└─────────────────────────────────┘
```

```css
.stats-widget {
  background: var(--obsidian);
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  overflow: hidden;
}

.widget-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  background: rgba(0, 0, 0, 0.2);
  border-bottom: 1px solid var(--border-subtle);
}

.widget-header-icon {
  width: 6px;
  height: 6px;
  background: var(--text-tertiary);
  border-radius: 1px;
}

.widget-title {
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-secondary);
  margin-left: 8px;
}

.widget-count {
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  color: var(--text-secondary);
  font-feature-settings: "tnum";
}

.widget-content {
  padding: 12px;
}

/* Stats rows */
.stats-row {
  display: grid;
  grid-template-columns: auto 1fr 36px;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
}

.stats-row-label {
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  color: var(--text-secondary);
}

.stats-row-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.stats-row-bar {
  height: 4px;
  background: var(--border-subtle);
  border-radius: 2px;
  overflow: hidden;
}

.stats-row-bar-fill {
  height: 100%;
  border-radius: 2px;
  transition: width 300ms ease-out;
}

.stats-row-count {
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  font-weight: 500;
  color: var(--text-primary);
  text-align: right;
  font-feature-settings: "tnum";
}

.stats-divider {
  height: 1px;
  background: var(--border-subtle);
  margin: 12px 0;
}

/* Workcell gauge */
.stats-workcells-header {
  display: flex;
  justify-content: space-between;
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: var(--text-tertiary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin-bottom: 8px;
}

.stats-workcells-bar {
  height: 6px;
  background: var(--border-subtle);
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

### Backlog Widget

```css
.backlog-widget {
  background: var(--obsidian);
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  max-height: 400px;
}

.backlog-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 8px 12px;
  background: rgba(0, 0, 0, 0.15);
  border-bottom: 1px solid var(--border-subtle);
}

.backlog-filter {
  padding: 4px 8px;
  background: transparent;
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-tertiary);
  cursor: pointer;
  transition: all 150ms ease;
}

.backlog-filter:hover {
  border-color: var(--border-medium);
  color: var(--text-secondary);
}

.backlog-filter.active {
  background: var(--graphite);
  border-color: var(--signal-cyan);
  color: var(--signal-cyan);
}

.backlog-filter-count {
  margin-left: 4px;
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
  background: rgba(6, 182, 212, 0.1);
}

.backlog-item-indicator {
  width: 3px;
  height: 16px;
  border-radius: 1px;
  flex-shrink: 0;
}

.backlog-item-status {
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
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  color: var(--text-tertiary);
  text-transform: lowercase;
}

.backlog-more {
  text-align: center;
  padding: 8px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: var(--text-tertiary);
}
```

### Activity Sparkline

```css
.activity-widget {
  background: var(--obsidian);
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  overflow: hidden;
}

.activity-sparkline {
  height: 32px;
  padding: 8px 12px;
  display: flex;
  align-items: flex-end;
  gap: 2px;
}

.activity-bar {
  flex: 1;
  min-width: 3px;
  background: var(--signal-cyan);
  border-radius: 1px 1px 0 0;
  opacity: 0.7;
  transition: height 200ms ease-out;
}

.activity-bar.recent {
  opacity: 1;
  box-shadow: 0 0 4px var(--signal-cyan);
}
```

---

## 7. Inspector Panel

```css
.inspector-panel {
  height: 100%;
  background: var(--obsidian);
  border-left: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
}

.inspector-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 16px;
  border-bottom: 1px solid var(--border-subtle);
}

.inspector-title {
  font-family: 'Inter', sans-serif;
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
  border-bottom: 1px solid var(--border-subtle);
}

.inspector-label {
  display: block;
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-tertiary);
  margin-bottom: 6px;
}

.inspector-value {
  font-size: 13px;
  color: var(--text-primary);
}

.inspector-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 4px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  text-transform: uppercase;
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
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: var(--text-secondary);
}

.inspector-actions {
  padding: 16px;
  border-top: 1px solid var(--border-subtle);
  display: flex;
  gap: 8px;
}

.inspector-action-primary {
  flex: 1;
  padding: 10px 16px;
  background: var(--signal-cyan);
  border: none;
  border-radius: 6px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--void);
  cursor: pointer;
  transition: all 150ms ease;
}

.inspector-action-primary:hover {
  filter: brightness(1.1);
}

.inspector-action-secondary {
  padding: 10px 16px;
  background: transparent;
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 150ms ease;
}

.inspector-action-secondary:hover {
  border-color: var(--border-medium);
  color: var(--text-primary);
}
```

---

## 8. Animations & Micro-interactions

### Transitions

```css
/* Default transition for interactive elements */
--transition-fast: 150ms ease-out;
--transition-medium: 200ms ease-out;
--transition-slow: 300ms cubic-bezier(0.4, 0, 0.2, 1);

/* Card hover lift */
.swimlane-card:hover {
  transform: translateY(-2px);
  transition: transform var(--transition-fast);
}

/* Card select pulse */
@keyframes select-pulse {
  0% { transform: scale(1); }
  50% { transform: scale(1.02); }
  100% { transform: scale(1); }
}

.swimlane-card.just-selected {
  animation: select-pulse 200ms ease-out;
}

/* Inspector slide */
.inspector-panel {
  transition: transform var(--transition-slow);
}

/* Card enter animation */
@keyframes card-enter {
  from {
    opacity: 0;
    transform: translateY(-8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.swimlane-card {
  animation: card-enter 200ms ease-out;
}

/* Staggered entry */
.swimlane-card:nth-child(1) { animation-delay: 0ms; }
.swimlane-card:nth-child(2) { animation-delay: 30ms; }
.swimlane-card:nth-child(3) { animation-delay: 60ms; }
.swimlane-card:nth-child(4) { animation-delay: 90ms; }
.swimlane-card:nth-child(5) { animation-delay: 120ms; }
/* ... */
```

### Loading States

```css
/* Skeleton shimmer */
@keyframes shimmer {
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}

.skeleton {
  background: linear-gradient(
    90deg,
    var(--obsidian) 0%,
    var(--graphite) 50%,
    var(--obsidian) 100%
  );
  background-size: 200% 100%;
  animation: shimmer 1.5s infinite;
  border-radius: 4px;
}

.skeleton-card {
  height: 44px;
  margin-bottom: 8px;
}
```

---

## 9. Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `R` | Run once |
| `W` | Toggle watch mode |
| `↑` / `↓` | Navigate issues |
| `Enter` | Select/open issue |
| `Esc` | Deselect / close inspector |
| `?` | Show shortcuts overlay |

---

## 10. Implementation Files

### Files to Modify

| File | Changes |
|------|---------|
| `src/styles/mission-control.css` | Complete rewrite of swimlane/widget styles |
| `src/features/kernel/mission-control/SwimlaneTopology.tsx` | Update card structure, add beacon |
| `src/features/kernel/mission-control/widgets/StatsWidget.tsx` | Horizontal bar gauges |
| `src/features/kernel/mission-control/widgets/IssueListWidget.tsx` | Compact chip filters |
| `src/features/kernel/mission-control/Cockpit.tsx` | New control button styles |
| `src/features/kernel/mission-control/MissionControl.tsx` | Grid layout update |

### New CSS Variables to Add

Add to `src/styles/theme.css` or equivalent:

```css
:root {
  /* Control Room palette */
  --void: #0a0a0c;
  --obsidian: #12121a;
  --graphite: #1a1a24;
  --slate: #252530;

  --signal-cyan: #06b6d4;
  --signal-amber: #f59e0b;
  --signal-emerald: #10b981;
  --signal-rose: #f43f5e;
  --signal-violet: #8b5cf6;

  --toolchain-claude: #8b5cf6;
  --toolchain-codex: #06b6d4;
  --toolchain-opencode: #f97316;
  --toolchain-crush: #ef4444;

  --border-subtle: rgba(255, 255, 255, 0.06);
  --border-medium: rgba(255, 255, 255, 0.12);
  --border-bright: rgba(255, 255, 255, 0.18);

  --transition-fast: 150ms ease-out;
  --transition-medium: 200ms ease-out;
  --transition-slow: 300ms cubic-bezier(0.4, 0, 0.2, 1);
}
```

---

## Summary

This design transforms the Ops page from a generic Kanban board into a purposeful mission control interface. Key improvements:

1. **Typography**: JetBrains Mono throughout for technical credibility
2. **Color**: Limited signal palette (cyan/amber/emerald/rose) for clear status communication
3. **Layout**: 3-column grid with fixed instrument panel and collapsible inspector
4. **Cards**: Compact 44px height, glowing toolchain bars, clear status dots
5. **Widgets**: Horizontal gauge bars, compact filter chips, ambient sparkline
6. **Polish**: Subtle animations, loading skeletons, keyboard shortcuts

The result should feel like piloting a powerful system while remaining highly functional for daily ops work.
