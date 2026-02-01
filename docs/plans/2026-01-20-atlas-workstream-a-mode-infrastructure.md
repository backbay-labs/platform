# Atlas Mode Infrastructure Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add mode switching (Canvas/Execute/Watchlist/Settings) with persistent state per mode.

**Architecture:** Zustand store manages current mode and per-mode state. Tab bar renders mode tabs. Keyboard shortcuts and commands switch modes. Each mode is a separate component that receives its persisted state.

**Tech Stack:** React, Zustand, styled-components, localStorage

---

### Task 1: Create Mode Store

**Files:**
- Create: `apps/backbay/client/web/src/state/atlasModeStore.ts`

**Step 1: Write the mode store**

```typescript
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type AtlasMode = 'canvas' | 'execute' | 'watchlist' | 'settings';

interface ModeState {
  currentMode: AtlasMode;
  // Per-mode state preservation
  canvasState: Record<string, unknown>;
  executeState: Record<string, unknown>;
  watchlistState: Record<string, unknown>;
  settingsState: Record<string, unknown>;
}

interface ModeActions {
  setMode: (mode: AtlasMode) => void;
  updateModeState: (mode: AtlasMode, state: Record<string, unknown>) => void;
  getModeState: (mode: AtlasMode) => Record<string, unknown>;
}

export const useAtlasModeStore = create<ModeState & ModeActions>()(
  persist(
    (set, get) => ({
      currentMode: 'canvas',
      canvasState: {},
      executeState: {},
      watchlistState: {},
      settingsState: {},

      setMode: (mode) => set({ currentMode: mode }),

      updateModeState: (mode, state) => {
        const key = `${mode}State` as keyof ModeState;
        set({ [key]: { ...get()[key], ...state } });
      },

      getModeState: (mode) => {
        const key = `${mode}State` as keyof ModeState;
        return get()[key] as Record<string, unknown>;
      },
    }),
    {
      name: 'atlas-mode-storage',
    }
  )
);

// Selectors
export const useCurrentMode = () => useAtlasModeStore((s) => s.currentMode);
export const useSetMode = () => useAtlasModeStore((s) => s.setMode);
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/state/atlasModeStore.ts
git commit -m "feat(atlas): add mode store with persistence"
```

---

### Task 2: Create Mode Tab Bar Component

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/ModeTabBar.tsx`

**Step 1: Write the tab bar component**

```typescript
'use client';

import { memo } from 'react';
import styled from 'styled-components';
import { useCurrentMode, useSetMode, type AtlasMode } from '@/state/atlasModeStore';

const Container = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0 12px;
  height: 32px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Tab = styled.button<{ $active: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: ${({ $active }) => ($active ? 600 : 400)};
  letter-spacing: 0.05em;
  text-transform: uppercase;
  background: ${({ $active, theme }) =>
    $active ? theme.colors.bgRaised : 'transparent'};
  border: none;
  border-bottom: 2px solid ${({ $active, theme }) =>
    $active ? theme.colors.gold : 'transparent'};
  color: ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.textMuted};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    color: ${({ theme }) => theme.colors.gold};
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const TabIcon = styled.span`
  font-size: 12px;
`;

const Shortcut = styled.span`
  font-size: 8px;
  opacity: 0.5;
  margin-left: 4px;
`;

interface ModeConfig {
  id: AtlasMode;
  label: string;
  icon: string;
  shortcut: string;
}

const MODES: ModeConfig[] = [
  { id: 'canvas', label: 'Canvas', icon: '◬', shortcut: '⌘1' },
  { id: 'execute', label: 'Execute', icon: '⚡', shortcut: '⌘2' },
  { id: 'watchlist', label: 'Watchlist', icon: '▤', shortcut: '⌘3' },
  { id: 'settings', label: 'Settings', icon: '⚙', shortcut: '⌘4' },
];

export const ModeTabBar = memo(function ModeTabBar() {
  const currentMode = useCurrentMode();
  const setMode = useSetMode();

  return (
    <Container>
      {MODES.map((mode) => (
        <Tab
          key={mode.id}
          $active={currentMode === mode.id}
          onClick={() => setMode(mode.id)}
          title={`${mode.label} (${mode.shortcut})`}
        >
          <TabIcon>{mode.icon}</TabIcon>
          {mode.label}
          <Shortcut>{mode.shortcut}</Shortcut>
        </Tab>
      ))}
    </Container>
  );
});
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/ModeTabBar.tsx
git commit -m "feat(atlas): add mode tab bar component"
```

---

### Task 3: Create Mode Keyboard Shortcuts Hook

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/hooks/useModeShortcuts.ts`

**Step 1: Write the keyboard shortcuts hook**

```typescript
import { useEffect } from 'react';
import { useSetMode, type AtlasMode } from '@/state/atlasModeStore';

export function useModeShortcuts(enabled: boolean = true) {
  const setMode = useSetMode();

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Only handle Cmd/Ctrl + number
      if (!e.metaKey && !e.ctrlKey) return;

      const modeMap: Record<string, AtlasMode> = {
        '1': 'canvas',
        '2': 'execute',
        '3': 'watchlist',
        '4': 'settings',
      };

      const mode = modeMap[e.key];
      if (mode) {
        e.preventDefault();
        setMode(mode);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, setMode]);
}
```

**Step 2: Export from hooks index**

Modify: `apps/backbay/client/web/src/components/apps/Atlas/hooks/index.ts`

Add to exports:
```typescript
export { useModeShortcuts } from './useModeShortcuts';
```

**Step 3: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/hooks/useModeShortcuts.ts
git add apps/backbay/client/web/src/components/apps/Atlas/hooks/index.ts
git commit -m "feat(atlas): add mode keyboard shortcuts hook"
```

---

### Task 4: Add MODE Command to Command Handler

**Files:**
- Modify: `apps/backbay/client/web/src/components/apps/Atlas/hooks/useAtlasCommands.ts`

**Step 1: Add mode switching to command handlers**

In the `CommandHandlers` interface, add:
```typescript
onSwitchMode?: (mode: 'canvas' | 'execute' | 'watchlist' | 'settings') => void;
```

In the `executeCommand` function, add case for MODE command after the existing switch statement:

```typescript
// Handle MODE command
if (upperCmd === 'MODE' || upperCmd === 'M') {
  const modeArg = args[0]?.toLowerCase();
  const validModes = ['canvas', 'execute', 'watchlist', 'settings'];
  if (modeArg && validModes.includes(modeArg)) {
    handlers.onSwitchMode?.(modeArg as 'canvas' | 'execute' | 'watchlist' | 'settings');
    return { success: true };
  }
  return { success: false, error: 'Usage: MODE <canvas|execute|watchlist|settings>' };
}
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/hooks/useAtlasCommands.ts
git commit -m "feat(atlas): add MODE command for switching modes"
```

---

### Task 5: Create Mode Container Components

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Atlas/modes/index.ts`
- Create: `apps/backbay/client/web/src/components/apps/Atlas/modes/CanvasMode.tsx`
- Create: `apps/backbay/client/web/src/components/apps/Atlas/modes/ExecuteMode.tsx`
- Create: `apps/backbay/client/web/src/components/apps/Atlas/modes/WatchlistMode.tsx`
- Create: `apps/backbay/client/web/src/components/apps/Atlas/modes/SettingsMode.tsx`

**Step 1: Create index**

```typescript
export { CanvasMode } from './CanvasMode';
export { ExecuteMode } from './ExecuteMode';
export { WatchlistMode } from './WatchlistMode';
export { SettingsMode } from './SettingsMode';
```

**Step 2: Create CanvasMode (extract from current Atlas.tsx WorkArea)**

```typescript
'use client';

import { memo } from 'react';
import styled from 'styled-components';

const WorkArea = styled.div`
  flex: 1;
  position: relative;
  overflow: hidden;
  background:
    radial-gradient(circle at 50% 50%, rgba(212, 168, 75, 0.03) 0%, transparent 50%),
    linear-gradient(90deg, rgba(60, 60, 60, 0.4) 1px, transparent 1px),
    linear-gradient(rgba(60, 60, 60, 0.4) 1px, transparent 1px);
  background-size: 100% 100%, 40px 40px, 40px 40px;
  background-position: center, -1px -1px, -1px -1px;
`;

interface CanvasModeProps {
  children: React.ReactNode;
}

export const CanvasMode = memo(function CanvasMode({ children }: CanvasModeProps) {
  return <WorkArea>{children}</WorkArea>;
});
```

**Step 3: Create ExecuteMode placeholder**

```typescript
'use client';

import { memo } from 'react';
import styled from 'styled-components';

const Container = styled.div`
  flex: 1;
  display: grid;
  grid-template-columns: 300px 1fr 350px;
  gap: 1px;
  background: ${({ theme }) => theme.colors.borderSubtle};
`;

const Column = styled.div`
  background: ${({ theme }) => theme.colors.bgBase};
  padding: 12px;
`;

const Placeholder = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

export const ExecuteMode = memo(function ExecuteMode() {
  return (
    <Container>
      <Column>
        <Placeholder>Order Book</Placeholder>
      </Column>
      <Column>
        <Placeholder>Order Entry</Placeholder>
      </Column>
      <Column>
        <Placeholder>Positions & P/L</Placeholder>
      </Column>
    </Container>
  );
});
```

**Step 4: Create WatchlistMode placeholder**

```typescript
'use client';

import { memo } from 'react';
import styled from 'styled-components';

const Container = styled.div`
  flex: 1;
  display: grid;
  grid-template-columns: 400px 1fr;
  gap: 1px;
  background: ${({ theme }) => theme.colors.borderSubtle};
`;

const Pane = styled.div`
  background: ${({ theme }) => theme.colors.bgBase};
  overflow: hidden;
`;

const Placeholder = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

export const WatchlistMode = memo(function WatchlistMode() {
  return (
    <Container>
      <Pane>
        <Placeholder>Symbol Table</Placeholder>
      </Pane>
      <Pane>
        <Placeholder>Analysis Pane</Placeholder>
      </Pane>
    </Container>
  );
});
```

**Step 5: Create SettingsMode placeholder**

```typescript
'use client';

import { memo } from 'styled-components';
import styled from 'styled-components';

const Container = styled.div`
  flex: 1;
  padding: 24px;
  overflow-y: auto;
  background: ${({ theme }) => theme.colors.bgBase};
`;

const Header = styled.h1`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 18px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBase};
  margin-bottom: 24px;
`;

const Section = styled.section`
  margin-bottom: 32px;
`;

const SectionTitle = styled.h2`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 12px;
`;

const Placeholder = styled.div`
  padding: 16px;
  border: 1px dashed ${({ theme }) => theme.colors.borderMid};
  border-radius: 4px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

export const SettingsMode = memo(function SettingsMode() {
  return (
    <Container>
      <Header>Settings</Header>
      <Section>
        <SectionTitle>Layout Management</SectionTitle>
        <Placeholder>Template save/load controls will go here</Placeholder>
      </Section>
      <Section>
        <SectionTitle>API Connections</SectionTitle>
        <Placeholder>Exchange and data source configuration</Placeholder>
      </Section>
      <Section>
        <SectionTitle>Preferences</SectionTitle>
        <Placeholder>Theme, keyboard shortcuts, defaults</Placeholder>
      </Section>
    </Container>
  );
});
```

**Step 6: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/modes/
git commit -m "feat(atlas): add mode container components"
```

---

### Task 6: Integrate Modes into Atlas.tsx

**Files:**
- Modify: `apps/backbay/client/web/src/components/apps/Atlas/Atlas.tsx`

**Step 1: Import mode components and hooks**

Add imports:
```typescript
import { ModeTabBar } from './ModeTabBar';
import { CanvasMode, ExecuteMode, WatchlistMode, SettingsMode } from './modes';
import { useCurrentMode, useSetMode } from '@/state/atlasModeStore';
import { useModeShortcuts } from './hooks';
```

**Step 2: Add mode state and shortcuts**

Inside the Atlas component, add:
```typescript
const currentMode = useCurrentMode();
const setMode = useSetMode();
useModeShortcuts(true);
```

**Step 3: Add onSwitchMode to commandHandlers**

```typescript
onSwitchMode: setMode,
```

**Step 4: Add ModeTabBar after AppControlStrip**

```tsx
<ModeTabBar />
```

**Step 5: Replace WorkArea with mode-based rendering**

Replace the `<WorkArea>...</WorkArea>` section with:

```tsx
{currentMode === 'canvas' && (
  <CanvasMode>
    {/* existing panel rendering code */}
  </CanvasMode>
)}
{currentMode === 'execute' && <ExecuteMode />}
{currentMode === 'watchlist' && <WatchlistMode />}
{currentMode === 'settings' && <SettingsMode />}
```

**Step 6: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Atlas/Atlas.tsx
git commit -m "feat(atlas): integrate mode switching into main component"
```

---

### Task 7: Test Mode Switching

**Step 1: Manual testing checklist**

- [ ] Click each tab - mode switches
- [ ] Cmd+1/2/3/4 - mode switches
- [ ] Type `MODE EXECUTE` in command bar - mode switches
- [ ] Switch to Canvas, add panels, switch away, switch back - panels preserved
- [ ] Refresh page - last mode restored

**Step 2: Commit any fixes**

```bash
git add -A
git commit -m "fix(atlas): mode switching polish"
```
