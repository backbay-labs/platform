# Atlas Superintelligence Terminal - Implementation Handoff

## TL;DR

You're implementing a quant trading terminal that feels like "ChatGPT + Google Search had a superintelligence child." The core insight: **the research feedback loop is a conversation, not a dashboard.**

Full spec: `docs/plans/2026-01-19-atlas-superintelligence-terminal.md`

---

## What You're Building

**Atlas** transforms from a traditional panel-based terminal into an intelligence interface where:

1. **You pull threads** - Each query leads to deeper questions
2. **The system anticipates** - Suggestions show what you might ask next
3. **Math comes alive** - 3Blue1Brown-style animated explanations
4. **Packs power everything** - Invisible analytical engines (Black-Scholes, Greeks, Monte Carlo) revealed through attribution

---

## Current State

- Atlas exists at `apps/backbay/client/web/src/components/apps/Atlas/`
- Has command bar, panel system, keyboard shortcuts
- **Problem**: Double header (window titlebar + app header)
- **Problem**: Static terminal, no intelligence layer, no animated math

---

## Phase 1: Header Refactor (Start Here)

### The Task

Fix double headers across Backbay apps. Create a thin control strip that apps use instead of the window's titlebar.

### Files to Modify

```
apps/backbay/client/web/src/
├── state/processRegistry.ts          # Add hideWindowTitlebar flag
├── components/window/Window.tsx      # Conditionally hide WindowTitlebar
├── components/window/WindowTitlebar.tsx  # Reference for control styling
├── components/apps/Atlas/Atlas.tsx   # Remove Header, add AppControlStrip
├── components/apps/Terminal/index.tsx    # Same treatment
├── components/apps/Console/index.tsx     # Same treatment
├── components/apps/GraphLensCathedral/   # Same treatment
```

### New Components to Create

**1. AppControlStrip** (`components/shared/AppControlStrip.tsx`)

```tsx
interface AppControlStripProps {
  windowId: string;
  kernelName?: string;        // e.g., "DERIVATIVES"
  connectionStatus?: 'live' | 'delayed' | 'offline';
  onMinimize: () => void;
  onMaximize: () => void;
  onClose: () => void;
}
```

Styling:
- Height: 24px
- Background: `theme.colors.bgVoid`
- Left: App glyph (◬ for Atlas), acts as drag handle
- Center: Kernel name (if provided)
- Right: Status dot + window controls (minimize/maximize/close)
- Gold corner accents on focus

**2. ResearchTrail** (`components/apps/Atlas/ResearchTrail.tsx`)

```tsx
interface ResearchTrailProps {
  nodes: Array<{ id: string; label: string }>;
  onNodeClick: (id: string) => void;
}
```

Styling:
- Breadcrumb: `AAPL › earnings › vol surface`
- Truncates from LEFT when too long
- Current node (rightmost) highlighted gold
- Clickable to jump back

### ProcessDefinition Change

```typescript
// state/processRegistry.ts
export interface ProcessDefinition {
  // ... existing fields
  hideWindowTitlebar?: boolean;  // NEW: app provides its own chrome
}

// Usage:
atlas: {
  Component: Atlas,
  title: 'Atlas',
  hideWindowTitlebar: true,  // Atlas handles its own header
  // ...
}
```

### Window.tsx Change

```tsx
// In WindowInner component, conditionally render titlebar:
const definition = processRegistry[window.processId];
const showTitlebar = !definition?.hideWindowTitlebar;

return (
  <WindowFrame ...>
    {hasGroup && <WindowTabBar groupId={window.groupId} />}
    {showTitlebar && <WindowTitlebar ... />}
    <WindowContent>{children}</WindowContent>
  </WindowFrame>
);
```

### Definition of Done

- [ ] No double headers on Atlas, Terminal, Console, GraphLensCathedral
- [ ] Window controls work (minimize/maximize/close)
- [ ] Drag-to-move works via control strip
- [ ] Existing keyboard shortcuts still work
- [ ] Storybook stories for AppControlStrip, ResearchTrail

---

## Technical Decisions Already Made

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Math visualization | MathBox + React Three Fiber | Native WebGL, declarative API |
| LaTeX rendering | KaTeX | Fastest option, React bindings exist |
| Animation | react-spring + Framer Motion | Already in codebase |
| State for kernels | React Context + localStorage | Simple, persistent |
| Pack visibility | Attribution only, not widgets | Keeps UI clean, reveals through use |

---

## Quality Expectations

**Every PR must pass:**
```bash
bun run typecheck
bun run lint
bun run test
```

**Phase 1 specifically needs:**
- Unit tests for AppControlStrip and ResearchTrail
- Manual QA on all affected apps
- Storybook stories

---

## Key Patterns in Codebase

**Styled Components** - All styling uses styled-components with theme:
```tsx
const Container = styled.div`
  background: ${({ theme }) => theme.colors.bgVoid};
  font-family: ${({ theme }) => theme.fonts.mono};
`;
```

**Window Store** - Window state managed via Zustand:
```tsx
const { closeWindow, minimizeWindow, maximizeWindow } = useWindowStore(
  useShallow((state) => ({ ... }))
);
```

**Process Registry** - Apps registered in `processRegistry.ts`:
```tsx
export const processRegistry: Record<string, ProcessDefinition> = {
  atlas: { Component: Atlas, title: 'Atlas', ... },
};
```

---

## After Phase 1

Proceed to Phase 2 (Intelligence Layer) which introduces:
- Kernel and Pack TypeScript interfaces
- AnticipationEngine for context-aware suggestions
- Query mode routing (data/calc/tutor/viz/scenario/action)

Full implementation details in the main spec.

---

## Questions?

Check the full spec first: `docs/plans/2026-01-19-atlas-superintelligence-terminal.md`

Key sections:
- Header Architecture (lines 38-130)
- Kernel & Pack Architecture (lines 132-170)
- Implementation Phases with DoD (lines 452-779)
- Verification Matrix (lines 783-824)
