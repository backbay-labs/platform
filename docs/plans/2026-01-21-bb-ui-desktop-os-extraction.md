# bb-ui Desktop OS Components Extraction

**Date:** 2026-01-21
**Status:** Implemented
**Goal:** Extract reusable desktop OS components from Backbay to `@backbay/bb-ui` for use in other apps and eventual npm publishing.

## Design Decisions

| Decision | Choice |
|----------|--------|
| Target usage | Monorepo + publishable to npm |
| Theming | Fully themeable via CSS variables |
| State management | Hybrid: stateless primitives + DesktopOSProvider |
| Scope | Full extraction (window, shell, desktop) |
| Dependencies | Keep react-rnd + motion, flexible styling |
| Migration strategy | Adapter pattern for Backbay compatibility |

## Package Structure

```
packages/bb-ui/
├── src/
│   ├── desktop/
│   │   ├── core/                    # Headless logic layer
│   │   │   ├── window/
│   │   │   │   ├── useWindowManager.ts
│   │   │   │   └── types.ts
│   │   │   ├── shell/
│   │   │   │   ├── useTaskbar.ts
│   │   │   │   └── types.ts
│   │   │   ├── desktop/
│   │   │   │   ├── useSnapZones.ts
│   │   │   │   └── types.ts
│   │   │   └── index.ts
│   │   │
│   │   ├── components/              # Styled components (CSS vars)
│   │   │   ├── window/
│   │   │   │   ├── Window.tsx
│   │   │   │   ├── WindowTitlebar.tsx
│   │   │   │   └── index.ts
│   │   │   ├── shell/
│   │   │   │   ├── Taskbar.tsx
│   │   │   │   ├── TaskbarButton.tsx
│   │   │   │   ├── ContextMenu.tsx
│   │   │   │   ├── Clock.tsx
│   │   │   │   └── index.ts
│   │   │   ├── desktop/
│   │   │   │   ├── Desktop.tsx
│   │   │   │   ├── DesktopIcon.tsx
│   │   │   │   ├── SnapZoneOverlay.tsx
│   │   │   │   └── index.ts
│   │   │   └── index.ts
│   │   │
│   │   ├── providers/
│   │   │   ├── DesktopOSProvider.tsx
│   │   │   ├── ThemeProvider.tsx
│   │   │   └── index.ts
│   │   │
│   │   ├── themes/
│   │   │   ├── default.ts
│   │   │   ├── types.ts
│   │   │   └── index.ts
│   │   │
│   │   └── index.ts
```

## Export Paths

```ts
// Main desktop import
import {
  DesktopOSProvider,
  Window,
  Taskbar,
  Desktop,
  useWindowManager,
  useTaskbar,
  useSnapZones,
} from '@backbay/bb-ui/desktop';

// Power user path - headless hooks only
import {
  useWindowManager,
  useTaskbar,
  useSnapZones,
  useWindowManagerStore,
  useTaskbarStore,
  useSnapZoneStore,
} from '@backbay/bb-ui/desktop/core';

// Theming
import { ThemeProvider, defaultTheme } from '@backbay/bb-ui/desktop/themes';
```

## Theme Interface

```ts
export interface DesktopOSTheme {
  id: string;
  name: string;
  colors: {
    windowBg: string;
    windowBorder: string;
    windowBorderFocused: string;
    titlebarBg: string;
    titlebarText: string;
    accent: string;
    accentMuted: string;
    accentGlow: string;
    taskbarBg: string;
    taskbarText: string;
    startMenuBg: string;
    contextMenuBg: string;
    contextMenuHover: string;
    desktopBg: string;
    iconText: string;
    iconSelected: string;
    destructive: string;
    success: string;
    warning: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
  };
  fonts: {
    display: string;
    body: string;
    mono: string;
  };
  radii: {
    window: string;
    button: string;
    menu: string;
    input: string;
  };
  shadows: {
    window: string;
    windowFocused: string;
    menu: string;
    tooltip: string;
  };
  spacing: {
    windowPadding: string;
    taskbarHeight: string;
    iconSize: string;
    iconGap: string;
  };
  animation: {
    duration: { fast: string; normal: string; slow: string };
    easing: { default: string; spring: string; bounce: string };
  };
  blur: {
    backdrop: string;
  };
}
```

CSS variables are injected as `--bb-color-accent`, `--bb-font-display`, etc.

## Core Hooks API

### useWindowManager

```ts
export interface WindowState {
  id: WindowId;
  title: string;
  icon?: string;
  position: { x: number; y: number };
  size: { width: number; height: number };
  minSize?: { width: number; height: number };
  maxSize?: { width: number; height: number };
  isMinimized: boolean;
  isMaximized: boolean;
  isFullscreen: boolean;
  isFocused: boolean;
  zIndex: number;
  tilePosition?: TilePosition;
  groupId?: string;
  isGroupActive?: boolean;
  preMaximize?: { x: number; y: number; width: number; height: number };
  preFullscreen?: { x: number; y: number; width: number; height: number };
  preTile?: { x: number; y: number; width: number; height: number };
}

export interface UseWindowManagerReturn {
  windows: WindowState[];
  focusedId: WindowId | null;
  fullscreenId: WindowId | null;
  groups: WindowGroup[];

  // Window lifecycle
  open: (config: WindowOpenConfig) => WindowId;
  close: (id: WindowId) => void;

  // Focus management
  focus: (id: WindowId) => void;
  cycleFocusNext: () => void;

  // Window state changes
  minimize: (id: WindowId) => void;
  maximize: (id: WindowId) => void;
  restore: (id: WindowId) => void;
  fullscreen: (id: WindowId) => void;
  exitFullscreen: () => void;

  // Position and size
  move: (id: WindowId, position: { x: number; y: number }) => void;
  resize: (id: WindowId, size: { width: number; height: number }) => void;

  // Tiling (Hyprland-style)
  tile: (id: WindowId, position: TilePosition) => void;
  untile: (id: WindowId) => void;

  // Window grouping (tab groups)
  createGroup: (windowId1: WindowId, windowId2: WindowId) => string | null;
  addToGroup: (groupId: string, windowId: WindowId) => void;
  removeFromGroup: (windowId: WindowId) => void;
  setActiveTab: (groupId: string, windowId: WindowId) => void;

  // Bulk operations
  minimizeAll: () => void;
  closeAll: () => void;
  cascade: () => void;
  tileAll: (layout: 'horizontal' | 'vertical' | 'grid') => void;

  // Queries
  getWindow: (id: WindowId) => WindowState | undefined;
  getWindowGroup: (windowId: WindowId) => WindowGroup | undefined;
}
```

### Optimized Selector Hooks

```ts
// Get window IDs only (avoids re-render on window content changes)
useWindowIds(): WindowId[]

// Get single window (only re-renders when that window changes)
useWindow(id: WindowId): WindowState | undefined

// Focus state checks
useIsWindowFocused(id: WindowId): boolean
useIsWindowFullscreen(id: WindowId): boolean
useIsFullscreenActive(): boolean

// Get actions without subscribing to state
useWindowActions(): { open, close, focus, minimize, maximize, ... }

// Get window group
useWindowGroup(groupId: string | undefined): WindowGroup | undefined
```

### useTaskbar

```ts
export interface UseTaskbarReturn {
  items: TaskbarItem[];
  activeWindowId: WindowId | null;
  previewState: TaskbarPreviewState | null;
  buttonPositions: Map<string, TaskbarButtonPosition>;

  registerButtonPosition: (id: string, position: TaskbarButtonPosition) => void;
  unregisterButtonPosition: (id: string) => void;
  getButtonCenter: (id: string) => { x: number; y: number } | undefined;

  pin: (appId: string) => void;
  unpin: (appId: string) => void;

  startPreviewHover: (windowId: WindowId, icon?: string) => void;
  endPreviewHover: () => void;
  cancelHidePreview: () => void;
  hidePreview: () => void;
}
```

### useSnapZones

```ts
export interface UseSnapZonesReturn {
  activeZone: SnapZone | null;
  draggingWindowId: WindowId | null;

  setActiveZone: (zone: SnapZone | null) => void;
  setDraggingWindow: (id: WindowId | null) => void;
  detectSnapZone: (cursorX: number, cursorY: number) => SnapZone | null;
  getSnapZoneDimensions: (zone: SnapZone) => { x, y, width, height };
}

export type SnapZone =
  | 'left' | 'right'
  | 'top-left' | 'top-right'
  | 'bottom-left' | 'bottom-right'
  | 'maximize';
```

## Component API

### Window

```tsx
export interface WindowProps {
  id: WindowId;
  title: string;
  children: React.ReactNode;

  // Position/size (controlled mode)
  position?: { x: number; y: number };
  size?: { width: number; height: number };
  minSize?: { width: number; height: number };
  maxSize?: { width: number; height: number };

  // State (controlled mode)
  isMinimized?: boolean;
  isMaximized?: boolean;
  isFullscreen?: boolean;
  isFocused?: boolean;
  zIndex?: number;

  // Behavior
  resizable?: boolean;
  draggable?: boolean;
  variant?: 'default' | 'prominent';

  // Callbacks (standalone mode)
  onPositionChange?: (position: { x: number; y: number }) => void;
  onSizeChange?: (size: { width: number; height: number }) => void;
  onFocus?: () => void;
  onClose?: () => void;
  onMinimize?: () => void;
  onMaximize?: () => void;
  onRestore?: () => void;

  // Titlebar customization
  icon?: React.ReactNode;
  titlebarContent?: React.ReactNode;
  hideTitlebar?: boolean;

  // Animation
  minimizeTargetPosition?: { x: number; y: number };

  // Styling
  className?: string;
  style?: React.CSSProperties;
}
```

**Dual-mode:** Components work standalone (fully controlled via props) or within DesktopOSProvider (state managed automatically via hooks).

### Taskbar (Compound Component)

```tsx
<Taskbar showClock clockProps={{ format: 'roman' }}>
  <Taskbar.StartButton icon={<Logo />} onClick={openStartMenu} />
  <Taskbar.Divider />
  <Taskbar.RunningApps>
    {items.map(item => <TaskbarButton key={item.id} {...item} />)}
  </Taskbar.RunningApps>
  <Taskbar.SystemTray>
    <Taskbar.Clock />
  </Taskbar.SystemTray>
</Taskbar>
```

## DesktopOSProvider API

```tsx
export interface ProcessDefinition {
  id: string;
  name: string;
  icon: React.ReactNode | string;
  component: React.ComponentType<{ windowId: WindowId }>;
  defaultSize?: { width: number; height: number };
  minSize?: { width: number; height: number };
  maxSize?: { width: number; height: number };
  singleton?: boolean;
  pinned?: boolean;
  hideWindowTitlebar?: boolean;
  category?: string;
  description?: string;
}

export interface DesktopOSProviderProps {
  children: React.ReactNode;
  processes: ProcessDefinition[];
  initialWindows?: Partial<WindowState>[];
  initialPinnedApps?: string[];
  theme?: PartialDesktopOSTheme;
  onWindowsChange?: (windows: WindowState[]) => void;
  onPinnedAppsChange?: (appIds: string[]) => void;
  enableSnapZones?: boolean;
  enableWindowGroups?: boolean;
  enableAnimations?: boolean;
}
```

**Usage:**

```tsx
<DesktopOSProvider
  processes={myApps}
  theme={{ colors: { accent: '#00ff88' } }}
  enableSnapZones
  enableWindowGroups
>
  <Desktop>
    {/* Windows render here */}
  </Desktop>
  <Taskbar />
</DesktopOSProvider>
```

## Migration Phases

### Phase 1: Foundation ✅
- Set up bb-ui/desktop package structure
- Create theme system with CSS variable injection
- Define TypeScript interfaces
- Extract default "Gold + Steel" theme from Backbay styles

### Phase 2: Core Hooks ✅
- Extract useWindowManager from windowStore (1000+ LOC)
- Extract useSnapZones from snapZoneStore
- Extract useTaskbar from taskbarStore
- Create optimized selector hooks (useWindowIds, useIsWindowFocused, etc.)

### Phase 3: Components ✅
- Window + WindowTitlebar (with Hyprland-style animations)
- Taskbar + TaskbarButton (compound component pattern)
- ContextMenu (with AnimatePresence)
- Clock (Roman numeral support)
- Desktop + DesktopIcon + SnapZoneOverlay

### Phase 4: Provider ✅
- DesktopOSProvider wiring all hooks + process registry
- ThemeProvider with CSS variable injection (SSR-safe)
- Dual-mode detection in components

### Phase 5: Backbay Migration ✅
- Created store adapters (windowStore, taskbarStore, snapZoneStore)
- Adapters wrap bb-ui hooks while maintaining Backbay API
- Kept Backbay components (heavily customized with wallet, 3D, etc.)
- DesktopOSProvider integrated in page.tsx

## Build Configuration

```json
{
  "exports": {
    "./desktop": {
      "types": "./dist/desktop/index.d.ts",
      "import": "./dist/desktop/index.js"
    },
    "./desktop/core": {
      "types": "./dist/desktop/core/index.d.ts",
      "import": "./dist/desktop/core/index.js"
    },
    "./desktop/themes": {
      "types": "./dist/desktop/themes/index.d.ts",
      "import": "./dist/desktop/themes/index.js"
    }
  },
  "peerDependencies": {
    "react": "^18.0.0 || ^19.0.0",
    "react-dom": "^18.0.0 || ^19.0.0"
  },
  "dependencies": {
    "react-rnd": "^10.4.0",
    "motion": "^11.0.0",
    "zustand": "^5.0.0"
  }
}
```

## Architecture Notes

### Adapter Pattern (Backbay Integration)

Backbay uses store adapters that delegate to bb-ui while maintaining backward compatibility:

```
┌─────────────────────────────────────────────────────────────┐
│  Backbay Web Client                                         │
│  ├── Custom UI Components (Desktop, Taskbar, Window, etc.)  │
│  ├── Backbay-specific features (Purse, Sentinel, 3D)        │
│  └── Store Adapters ─────────────────────────┐              │
│       (windowStore, taskbarStore, snapZoneStore)            │
└──────────────────────────────────────────────┼──────────────┘
                                               │ delegates to
┌──────────────────────────────────────────────▼──────────────┐
│  @backbay/bb-ui/desktop                                     │
│  ├── Core Hooks (useWindowManager, useTaskbar, useSnapZones)│
│  ├── Components (Window, Taskbar, Desktop, etc.)            │
│  ├── ThemeProvider (CSS variables)                          │
│  └── DesktopOSProvider (wires everything together)          │
└─────────────────────────────────────────────────────────────┘
```

### Not Implemented (Intentional)

These were planned but intentionally kept in Backbay due to heavy customization:

- `useStartMenu` - Backbay's StartMenu has process registry integration
- `useContextMenu` - Context menu items are app-specific
- `useDesktop` / `useProcessRegistry` - Logic embedded in DesktopOSProvider
- `StartMenu` component - Too coupled to Backbay's process system
- `WindowPreview` component - Backbay-specific thumbnail rendering
- `useWindowDrag` / `useWindowResize` - Drag/resize logic embedded in Window component using react-rnd

## Source Files Reference

**bb-ui Desktop:**
- `packages/bb-ui/src/desktop/core/window/useWindowManager.ts`
- `packages/bb-ui/src/desktop/core/shell/useTaskbar.ts`
- `packages/bb-ui/src/desktop/core/desktop/useSnapZones.ts`
- `packages/bb-ui/src/desktop/components/window/Window.tsx`
- `packages/bb-ui/src/desktop/providers/DesktopOSProvider.tsx`

**Backbay Adapters:**
- `apps/backbay/client/web/src/state/windowStore.ts`
- `apps/backbay/client/web/src/state/taskbarStore.ts`
- `apps/backbay/client/web/src/state/snapZoneStore.ts`
