# Resizable Context Drawer Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make the ContextDrawer resizable with drag-to-resize and double-click-to-collapse, persisting width per mode.

**Architecture:** Create a ResizableDrawer wrapper component that manages width state and resize interactions. ContextDrawer receives a `collapsed` prop and renders a compact view when true. Width is persisted per-mode to localStorage.

**Tech Stack:** React, CSS custom properties, localStorage, pointer events for drag handling

---

## Task 1: Create useResizableDrawer Hook

**Files:**
- Create: `apps/origin/client/desktop/src/hooks/useResizableDrawer.ts`

**Step 1: Create the hook file with types and constants**

```typescript
import { useState, useCallback, useEffect, useRef } from "react";
import type { ShellMode } from "../shell/modes/types";

const MIN_WIDTH = 80;
const MAX_WIDTH = 360;
const DEFAULT_WIDTH = 280;
const COLLAPSE_THRESHOLD = 120;

const STORAGE_KEY_PREFIX = "drawer-width-";
const EXPANDED_WIDTH_KEY = "drawer-expanded-width";

interface UseResizableDrawerOptions {
  mode: ShellMode;
}

interface UseResizableDrawerReturn {
  width: number;
  collapsed: boolean;
  isDragging: boolean;
  handleMouseDown: (e: React.MouseEvent) => void;
  handleDoubleClick: () => void;
}

function getStorageKey(mode: ShellMode): string {
  return `${STORAGE_KEY_PREFIX}${mode}`;
}

function loadWidth(mode: ShellMode): number {
  try {
    const stored = localStorage.getItem(getStorageKey(mode));
    if (stored) {
      const parsed = parseInt(stored, 10);
      if (!isNaN(parsed) && parsed >= MIN_WIDTH && parsed <= MAX_WIDTH) {
        return parsed;
      }
    }
  } catch {
    // localStorage not available
  }
  return DEFAULT_WIDTH;
}

function saveWidth(mode: ShellMode, width: number): void {
  try {
    localStorage.setItem(getStorageKey(mode), String(width));
  } catch {
    // localStorage not available
  }
}

function loadExpandedWidth(): number {
  try {
    const stored = localStorage.getItem(EXPANDED_WIDTH_KEY);
    if (stored) {
      const parsed = parseInt(stored, 10);
      if (!isNaN(parsed) && parsed > COLLAPSE_THRESHOLD && parsed <= MAX_WIDTH) {
        return parsed;
      }
    }
  } catch {
    // localStorage not available
  }
  return DEFAULT_WIDTH;
}

function saveExpandedWidth(width: number): void {
  try {
    localStorage.setItem(EXPANDED_WIDTH_KEY, String(width));
  } catch {
    // localStorage not available
  }
}

export function useResizableDrawer({ mode }: UseResizableDrawerOptions): UseResizableDrawerReturn {
  const [width, setWidth] = useState(() => loadWidth(mode));
  const [isDragging, setIsDragging] = useState(false);
  const dragStartX = useRef(0);
  const dragStartWidth = useRef(0);

  // Load width when mode changes
  useEffect(() => {
    setWidth(loadWidth(mode));
  }, [mode]);

  const collapsed = width <= COLLAPSE_THRESHOLD;

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    dragStartX.current = e.clientX;
    dragStartWidth.current = width;
  }, [width]);

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      const delta = e.clientX - dragStartX.current;
      const newWidth = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, dragStartWidth.current + delta));
      setWidth(newWidth);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      // Save on drag end
      saveWidth(mode, width);
      if (width > COLLAPSE_THRESHOLD) {
        saveExpandedWidth(width);
      }
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDragging, mode, width]);

  const handleDoubleClick = useCallback(() => {
    if (collapsed) {
      // Expand to last expanded width
      const expandedWidth = loadExpandedWidth();
      setWidth(expandedWidth);
      saveWidth(mode, expandedWidth);
    } else {
      // Save current as expanded width, then collapse
      saveExpandedWidth(width);
      setWidth(MIN_WIDTH);
      saveWidth(mode, MIN_WIDTH);
    }
  }, [collapsed, mode, width]);

  return {
    width,
    collapsed,
    isDragging,
    handleMouseDown,
    handleDoubleClick,
  };
}
```

**Step 2: Export from hooks index**

Check if there's a hooks index file. If `apps/origin/client/desktop/src/hooks/index.ts` exists, add export. Otherwise create it.

**Step 3: Commit**

```bash
git add apps/origin/client/desktop/src/hooks/useResizableDrawer.ts
git commit -m "feat(shell): add useResizableDrawer hook for drawer resize state"
```

---

## Task 2: Create ResizableDrawer Component

**Files:**
- Create: `apps/origin/client/desktop/src/shell/components/ResizableDrawer.tsx`

**Step 1: Create the wrapper component**

```typescript
import React from "react";
import { useResizableDrawer } from "../../hooks/useResizableDrawer";
import type { ShellMode } from "../modes/types";

interface ResizableDrawerProps {
  mode: ShellMode;
  children: (props: { collapsed: boolean; width: number }) => React.ReactNode;
}

export function ResizableDrawer({ mode, children }: ResizableDrawerProps) {
  const { width, collapsed, isDragging, handleMouseDown, handleDoubleClick } = useResizableDrawer({ mode });

  return (
    <div
      className={`resizable-drawer${isDragging ? " resizable-drawer--dragging" : ""}`}
      style={{ "--drawer-width": `${width}px` } as React.CSSProperties}
    >
      {children({ collapsed, width })}
      <div
        className="resizable-drawer-handle"
        onMouseDown={handleMouseDown}
        onDoubleClick={handleDoubleClick}
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize sidebar"
      />
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add apps/origin/client/desktop/src/shell/components/ResizableDrawer.tsx
git commit -m "feat(shell): add ResizableDrawer wrapper component"
```

---

## Task 3: Add CSS for Resizable Drawer

**Files:**
- Modify: `apps/origin/client/desktop/src/styles/shell.css:163-179` (after MODE RAIL section)

**Step 1: Add resizable drawer CSS variables and styles**

Add after line 162 (after the mode-rail section, before CONTEXT DRAWER):

```css
  /* ═══════════════════════════════════════════════════════════════
     RESIZABLE DRAWER WRAPPER
     ═══════════════════════════════════════════════════════════════ */

  .resizable-drawer {
    --drawer-width: 280px;
    --drawer-min-width: 80px;
    --drawer-max-width: 360px;
    --drawer-collapse-threshold: 120px;

    grid-column: 2;
    grid-row: 2;
    position: relative;
    width: var(--drawer-width);
    min-width: var(--drawer-min-width);
    max-width: var(--drawer-max-width);
    height: 100%;
    z-index: 30;
    flex-shrink: 0;
  }

  .resizable-drawer--dragging {
    user-select: none;
  }

  .resizable-drawer-handle {
    position: absolute;
    top: 0;
    right: -4px;
    width: 8px;
    height: 100%;
    cursor: col-resize;
    z-index: 50;
  }

  .resizable-drawer-handle::after {
    content: "";
    position: absolute;
    top: 0;
    left: 3px;
    width: 2px;
    height: 100%;
    background: transparent;
    transition: background 0.15s ease;
  }

  .resizable-drawer-handle:hover::after,
  .resizable-drawer--dragging .resizable-drawer-handle::after {
    background: var(--accent-primary);
    box-shadow: 0 0 8px rgba(212, 175, 55, 0.4);
  }

  /* Transition for double-click toggle (not during drag) */
  .resizable-drawer:not(.resizable-drawer--dragging) {
    transition: width 0.15s ease-out;
  }
```

**Step 2: Update context-drawer to use parent width**

Modify `.context-drawer` class (around line 167-179) to remove fixed width:

```css
  .context-drawer {
    /* Remove: width: var(--shell-drawer-width); */
    width: 100%;
    height: 100%;
    background: linear-gradient(180deg, rgba(15, 15, 20, 0.98) 0%, rgba(10, 10, 15, 0.99) 100%);
    border-right: 1px solid rgba(255, 255, 255, 0.04);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    flex-shrink: 0;
  }
```

**Step 3: Commit**

```bash
git add apps/origin/client/desktop/src/styles/shell.css
git commit -m "feat(shell): add resizable drawer CSS with handle and transitions"
```

---

## Task 4: Add Collapsed View CSS

**Files:**
- Modify: `apps/origin/client/desktop/src/styles/shell.css` (after context-drawer section)

**Step 1: Add collapsed state styles**

Add after the existing context-drawer styles (around line 1019):

```css
  /* ═══════════════════════════════════════════════════════════════
     CONTEXT DRAWER - COLLAPSED STATE
     ═══════════════════════════════════════════════════════════════ */

  .context-drawer--collapsed {
    /* Compact padding */
  }

  .context-drawer--collapsed .context-drawer-header {
    padding: var(--space-2);
  }

  .context-drawer--collapsed .context-drawer-mode {
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-1);
  }

  .context-drawer--collapsed .context-drawer-mode-info {
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
  }

  .context-drawer--collapsed .context-drawer-mode-name {
    font-size: var(--text-xs);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }

  .context-drawer--collapsed .context-drawer-mode-shortcut {
    display: none;
  }

  .context-drawer--collapsed .context-drawer-mode-desc {
    display: none;
  }

  /* Cockpit switcher collapsed */
  .context-drawer--collapsed .cockpit-switcher-trigger {
    padding: 6px 8px;
    justify-content: center;
  }

  .context-drawer--collapsed .cockpit-name {
    font-size: var(--text-xs);
    text-align: center;
  }

  .context-drawer--collapsed .cockpit-switcher-trigger svg:last-child {
    display: none;
  }

  /* Search collapsed - icon only */
  .context-drawer--collapsed .context-drawer-search {
    margin: var(--space-2);
    padding: 0;
    justify-content: center;
    height: 32px;
  }

  .context-drawer--collapsed .context-drawer-search-input {
    display: none;
  }

  /* New button collapsed */
  .context-drawer--collapsed .context-drawer-new-btn {
    margin: var(--space-1) var(--space-2);
    padding: 0 var(--space-2);
    height: 32px;
    font-size: var(--text-xs);
  }

  .context-drawer--collapsed .context-drawer-new-btn span {
    display: none;
  }

  /* Section headers collapsed */
  .context-drawer--collapsed .session-section-header {
    padding: var(--space-1) var(--space-2);
    margin: var(--space-1) var(--space-1) 0;
  }

  .context-drawer--collapsed .session-section-header .label-caps {
    font-size: 8px;
  }

  /* Session rows collapsed */
  .context-drawer--collapsed .session-row {
    margin: 2px var(--space-1);
  }

  .context-drawer--collapsed .session-row-main {
    padding: var(--space-2);
    gap: var(--space-2);
  }

  .context-drawer--collapsed .session-row-content {
    min-width: 0;
  }

  .context-drawer--collapsed .session-row-title {
    font-size: var(--text-xs);
  }

  .context-drawer--collapsed .session-row-subtitle {
    display: none;
  }

  .context-drawer--collapsed .session-pin {
    display: none;
  }

  /* Tooltip styles for collapsed items */
  .context-drawer--collapsed [data-tooltip] {
    position: relative;
  }

  .context-drawer--collapsed [data-tooltip]::before {
    content: attr(data-tooltip);
    position: absolute;
    left: calc(100% + 8px);
    top: 50%;
    transform: translateY(-50%);
    padding: 6px 10px;
    background: var(--surface-primary);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-md);
    font-size: var(--text-xs);
    color: var(--text-primary);
    white-space: nowrap;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.15s ease;
    z-index: 100;
    box-shadow: var(--shadow-lg);
  }

  .context-drawer--collapsed [data-tooltip]:hover::before {
    opacity: 1;
  }
```

**Step 2: Commit**

```bash
git add apps/origin/client/desktop/src/styles/shell.css
git commit -m "feat(shell): add collapsed state CSS for context drawer"
```

---

## Task 5: Update ContextDrawer Component

**Files:**
- Modify: `apps/origin/client/desktop/src/shell/modes/ContextDrawer.tsx`

**Step 1: Add collapsed prop to interface**

Update the interface (lines 19-36):

```typescript
export interface ContextDrawerProps {
  /** Current shell mode */
  mode: ShellMode;
  /** Currently active app within the mode */
  activeAppId: AppId;
  /** Callback when an app is selected */
  onSelectApp: (appId: AppId) => void;
  /** Sessions for the active app */
  sessions: Session[];
  /** Currently selected session */
  selectedSessionId: string | null;
  /** Callback when a session is selected */
  onSelectSession: (id: string) => void;
  /** Callback to create a new session */
  onNewSession: () => void;
  /** Callback to toggle session pin */
  onTogglePin?: (id: string) => void;
  /** Whether the drawer is in collapsed state */
  collapsed?: boolean;
  /** Callback when search or new button is clicked in collapsed state */
  onRequestExpand?: () => void;
}
```

**Step 2: Update component to handle collapsed state**

Update the component function (around line 38):

```typescript
export function ContextDrawer({
  mode,
  activeAppId,
  onSelectApp,
  sessions,
  selectedSessionId,
  onSelectSession,
  onNewSession,
  onTogglePin,
  collapsed = false,
  onRequestExpand,
}: ContextDrawerProps) {
  const [search, setSearch] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  const modeConfig = getMode(mode);
  const activePlugin = getPlugin(activeAppId);

  // Filter sessions by search
  const { pinned, recent } = useMemo(() => {
    const filtered = sessions.filter(
      (s) => !search || s.title.toLowerCase().includes(search.toLowerCase())
    );
    return {
      pinned: filtered.filter((s) => s.pinned),
      recent: filtered.filter((s) => !s.pinned),
    };
  }, [sessions, search]);

  const handleSearchClick = useCallback(() => {
    if (collapsed && onRequestExpand) {
      onRequestExpand();
      // Focus search after expand animation
      setTimeout(() => searchInputRef.current?.focus(), 200);
    }
  }, [collapsed, onRequestExpand]);

  const handleNewClick = useCallback(() => {
    if (collapsed && onRequestExpand) {
      onRequestExpand();
      setTimeout(() => onNewSession(), 200);
    } else {
      onNewSession();
    }
  }, [collapsed, onRequestExpand, onNewSession]);

  return (
    <aside className={`context-drawer${collapsed ? " context-drawer--collapsed" : ""}`}>
      {/* Mode Header */}
      <div className="context-drawer-header" data-tooltip={collapsed ? `${modeConfig.name} - ${modeConfig.description}` : undefined}>
        <div className="context-drawer-mode">
          <SigilIcon name={modeConfig.sigil} size={collapsed ? 16 : 20} className="context-drawer-mode-icon" />
          <div className="context-drawer-mode-info">
            <span className="context-drawer-mode-name">{modeConfig.name}</span>
            {!collapsed && <span className="context-drawer-mode-shortcut">{modeConfig.shortcut}</span>}
          </div>
        </div>
        {!collapsed && <p className="context-drawer-mode-desc">{modeConfig.description}</p>}
        <CockpitSwitcher mode={mode} activeAppId={activeAppId} onSelectApp={onSelectApp} />
      </div>

      {/* Session Search */}
      <div
        className="context-drawer-search"
        onClick={collapsed ? handleSearchClick : undefined}
        data-tooltip={collapsed ? `Search ${activePlugin?.name ?? "sessions"}...` : undefined}
      >
        <svg
          className="context-drawer-search-icon"
          width="14"
          height="14"
          viewBox="0 0 14 14"
          aria-hidden="true"
        >
          <circle cx="6" cy="6" r="4" stroke="currentColor" strokeWidth="1.5" fill="none" />
          <path d="M9 9L12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        {!collapsed && (
          <input
            ref={searchInputRef}
            className="context-drawer-search-input"
            placeholder={`Search ${activePlugin?.name ?? "sessions"}...`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search sessions"
          />
        )}
      </div>

      {/* New Session Button */}
      <button
        type="button"
        className="context-drawer-new-btn"
        onClick={handleNewClick}
        aria-label={`New ${activePlugin?.name ?? "session"}`}
        data-tooltip={collapsed ? `New ${activePlugin?.name ?? "session"}` : undefined}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="M8 3.5V12.5M3.5 8H12.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
        {!collapsed && <span>New {activePlugin?.name ?? "session"}</span>}
      </button>

      {/* Sessions List */}
      <div className="context-drawer-content">
        {pinned.length > 0 && (
          <div className="session-section">
            <div className="session-section-header">
              <span className="label-caps">{collapsed ? "Pin" : "Pinned"}</span>
            </div>
            <div role="list">
              {pinned.map((s) => (
                <SessionRow
                  key={s.id}
                  session={s}
                  selected={selectedSessionId === s.id}
                  onSelect={() => onSelectSession(s.id)}
                  onTogglePin={() => onTogglePin?.(s.id)}
                  collapsed={collapsed}
                />
              ))}
            </div>
          </div>
        )}
        {recent.length > 0 && (
          <div className="session-section">
            <div className="session-section-header">
              <span className="label-caps">{collapsed ? "Rec" : "Recent"}</span>
            </div>
            <div role="list">
              {recent.map((s) => (
                <SessionRow
                  key={s.id}
                  session={s}
                  selected={selectedSessionId === s.id}
                  onSelect={() => onSelectSession(s.id)}
                  onTogglePin={() => onTogglePin?.(s.id)}
                  collapsed={collapsed}
                />
              ))}
            </div>
          </div>
        )}
        {sessions.length === 0 && !collapsed && (
          <div className="session-empty">
            <div className="session-empty-title">No sessions</div>
            <div className="session-empty-subtitle">Create your first {activePlugin?.name ?? "session"}</div>
          </div>
        )}
      </div>
    </aside>
  );
}
```

**Step 3: Add useRef import**

Update imports at top of file:

```typescript
import React, { useState, useMemo, useCallback, useRef } from "react";
```

**Step 4: Commit**

```bash
git add apps/origin/client/desktop/src/shell/modes/ContextDrawer.tsx
git commit -m "feat(shell): add collapsed prop and compact rendering to ContextDrawer"
```

---

## Task 6: Update SessionRow for Collapsed State

**Files:**
- Modify: `apps/origin/client/desktop/src/shell/components/SessionRow.tsx`

**Step 1: Read the file to understand current structure**

Read `apps/origin/client/desktop/src/shell/components/SessionRow.tsx` first.

**Step 2: Add collapsed prop and tooltip**

Add `collapsed?: boolean` prop and wrap with tooltip attribute when collapsed.

**Step 3: Commit**

```bash
git add apps/origin/client/desktop/src/shell/components/SessionRow.tsx
git commit -m "feat(shell): add collapsed support to SessionRow with tooltips"
```

---

## Task 7: Integrate ResizableDrawer in ShellLayout

**Files:**
- Modify: `apps/origin/client/desktop/src/shell/ShellLayout.tsx`

**Step 1: Import ResizableDrawer**

Add to imports (around line 26):

```typescript
import { ResizableDrawer } from "./components/ResizableDrawer";
```

**Step 2: Wrap ContextDrawer with ResizableDrawer**

Update the rendering section (around lines 838-849):

```typescript
{!isRealmRoute && activeAppId !== "integrations" && currentMode !== "library" && (
  <ResizableDrawer mode={currentMode}>
    {({ collapsed, width }) => (
      <ContextDrawer
        mode={currentMode}
        activeAppId={activeAppId}
        onSelectApp={handleSelectApp}
        sessions={sessions}
        selectedSessionId={activeSessionId}
        onSelectSession={handleSelectSession}
        onNewSession={handleNewSession}
        onTogglePin={handleTogglePin}
        collapsed={collapsed}
      />
    )}
  </ResizableDrawer>
)}
```

**Step 3: Update grid template to use CSS variable**

The grid layout needs to respond to the dynamic drawer width. Update the shell.css `.shell-app-layout` to use the CSS variable that ResizableDrawer sets.

**Step 4: Commit**

```bash
git add apps/origin/client/desktop/src/shell/ShellLayout.tsx
git commit -m "feat(shell): integrate ResizableDrawer in ShellLayout"
```

---

## Task 8: Update Shell Layout Grid for Dynamic Width

**Files:**
- Modify: `apps/origin/client/desktop/src/styles/shell.css:8-20`

**Step 1: Update grid to support dynamic drawer width**

The resizable drawer sets `--drawer-width` on itself. We need the grid to respond. Update `.shell-app-layout`:

```css
  .shell-app-layout {
    --shell-drawer-width: 280px; /* fallback */

    display: grid;
    /* Column 2 is sized by the resizable-drawer element itself */
    grid-template-columns: var(--nav-rail-width) auto 1fr;
    grid-template-rows: var(--command-bar-height) 1fr;
    flex: 1;
    min-height: 0;
    position: relative;
    z-index: 1;
    padding-bottom: 52px;
  }
```

**Step 2: Commit**

```bash
git add apps/origin/client/desktop/src/styles/shell.css
git commit -m "feat(shell): update grid layout for dynamic drawer width"
```

---

## Task 9: Test and Verify

**Step 1: Run the development server**

```bash
cd apps/origin/client/desktop && bun run tauri dev
```

**Step 2: Manual testing checklist**

- [ ] Drag handle appears on hover (right edge of drawer)
- [ ] Dragging resizes the drawer between 80px and 360px
- [ ] Double-clicking toggles between collapsed (80px) and expanded (280px or last width)
- [ ] Collapsed view shows icons + truncated text
- [ ] Tooltips appear on hover in collapsed state
- [ ] Clicking search in collapsed state expands and focuses
- [ ] Clicking "New" in collapsed state expands and triggers new session
- [ ] Width persists after page refresh
- [ ] Different modes can have different widths
- [ ] Animation is smooth on double-click toggle (150ms)

**Step 3: Commit any fixes**

```bash
git add -A
git commit -m "fix(shell): address testing feedback for resizable drawer"
```

---

## Task 10: Final Cleanup and Documentation

**Step 1: Update component exports if needed**

Ensure ResizableDrawer is exported from components index if one exists.

**Step 2: Final commit**

```bash
git add -A
git commit -m "feat(shell): complete resizable context drawer implementation"
```
