# bb-ui Desktop OS Components Extraction

**Date:** 2026-01-21
**Status:** Approved
**Goal:** Extract reusable desktop OS components from Backbay to `@backbay/bb-ui` for use in other apps and eventual npm publishing.

## Design Decisions

| Decision | Choice |
|----------|--------|
| Target usage | Monorepo + publishable to npm |
| Theming | Fully themeable via CSS variables |
| State management | Hybrid: stateless primitives + DesktopOSProvider |
| Scope | Full extraction (window, shell, desktop) |
| Dependencies | Keep react-rnd + motion, flexible styling |

## Package Structure

```
packages/bb-ui/
├── src/
│   ├── core/                    # Headless logic layer
│   │   ├── window/
│   │   │   ├── useWindowManager.ts
│   │   │   ├── useWindowDrag.ts
│   │   │   ├── useWindowResize.ts
│   │   │   ├── useSnapZones.ts
│   │   │   └── types.ts
│   │   ├── shell/
│   │   │   ├── useTaskbar.ts
│   │   │   ├── useStartMenu.ts
│   │   │   ├── useContextMenu.ts
│   │   │   └── types.ts
│   │   ├── desktop/
│   │   │   ├── useDesktop.ts
│   │   │   ├── useProcessRegistry.ts
│   │   │   └── types.ts
│   │   └── index.ts
│   │
│   ├── components/              # Styled components (CSS vars)
│   │   ├── window/
│   │   ├── shell/
│   │   ├── desktop/
│   │   └── index.ts
│   │
│   ├── providers/
│   │   ├── DesktopOSProvider.tsx
│   │   ├── ThemeProvider.tsx
│   │   └── index.ts
│   │
│   ├── themes/
│   │   ├── default.ts
│   │   ├── types.ts
│   │   └── index.ts
│   │
│   └── index.ts
```

## Export Paths

```ts
// Easy path - provider-managed
import { DesktopOSProvider, Window, Taskbar, Desktop } from '@backbay/bb-ui'

// Power user path - headless hooks
import { useWindowManager, useTaskbar } from '@backbay/bb-ui/core'

// Theming
import { ThemeProvider, defaultTheme } from '@backbay/bb-ui/themes'

// Base styles (optional)
import '@backbay/bb-ui/styles.css'
```

## Theme Interface

```ts
export interface DesktopOSTheme {
  colors: {
    windowBg: string
    windowBorder: string
    windowBorderFocused: string
    titlebarBg: string
    titlebarText: string
    accent: string
    accentMuted: string
    accentGlow: string
    taskbarBg: string
    taskbarText: string
    startMenuBg: string
    contextMenuBg: string
    contextMenuHover: string
    desktopBg: string
    iconText: string
    iconSelected: string
    destructive: string
    success: string
    warning: string
  }
  fonts: {
    display: string
    body: string
    mono: string
  }
  radii: {
    window: string
    button: string
    menu: string
  }
  shadows: {
    window: string
    windowFocused: string
    menu: string
  }
  spacing: {
    windowPadding: string
    taskbarHeight: string
    iconSize: string
    iconGap: string
  }
  animation: {
    duration: { fast: string; normal: string; slow: string }
    easing: { default: string; spring: string }
  }
}
```

CSS variables are injected as `--bb-color-accent`, `--bb-font-display`, etc.

## Core Hooks API

### useWindowManager

```ts
export interface WindowState {
  id: string
  title: string
  icon?: string
  position: { x: number; y: number }
  size: { width: number; height: number }
  minSize?: { width: number; height: number }
  maxSize?: { width: number; height: number }
  isMinimized: boolean
  isMaximized: boolean
  isFullscreen: boolean
  isFocused: boolean
  zIndex: number
  groupId?: string
}

export interface UseWindowManagerReturn {
  windows: WindowState[]
  focusedId: string | null
  open: (config: Omit<WindowState, 'id' | 'zIndex' | 'isFocused'>) => string
  close: (id: string) => void
  focus: (id: string) => void
  minimize: (id: string) => void
  maximize: (id: string) => void
  restore: (id: string) => void
  toggleFullscreen: (id: string) => void
  move: (id: string, position: { x: number; y: number }) => void
  resize: (id: string, size: { width: number; height: number }) => void
  groupWindows: (ids: string[]) => string
  ungroupWindow: (id: string) => void
  minimizeAll: () => void
  closeAll: () => void
  cascade: () => void
  tile: (layout: 'horizontal' | 'vertical' | 'grid') => void
}
```

### useTaskbar

```ts
export interface UseTaskbarReturn {
  items: TaskbarItem[]
  activeWindowId: string | null
  buttonPositions: Map<string, DOMRect>
  registerButtonRef: (id: string, ref: HTMLElement | null) => void
  pin: (appId: string) => void
  unpin: (appId: string) => void
}
```

### useContextMenu

```ts
export interface UseContextMenuReturn {
  isOpen: boolean
  position: { x: number; y: number }
  target: ContextMenuTarget | null
  show: (e: React.MouseEvent, target: ContextMenuTarget) => void
  hide: () => void
}
```

## Component API (Window example)

```tsx
export interface WindowProps {
  id: string
  title: string
  children: React.ReactNode
  position?: { x: number; y: number }
  size?: { width: number; height: number }
  isMinimized?: boolean
  isMaximized?: boolean
  isFullscreen?: boolean
  isFocused?: boolean
  zIndex?: number
  minSize?: { width: number; height: number }
  maxSize?: { width: number; height: number }
  resizable?: boolean
  draggable?: boolean
  onMove?: (position: { x: number; y: number }) => void
  onResize?: (size: { width: number; height: number }) => void
  onFocus?: () => void
  onClose?: () => void
  onMinimize?: () => void
  onMaximize?: () => void
  onRestore?: () => void
  icon?: React.ReactNode
  titlebarContent?: React.ReactNode
  hideTitlebar?: boolean
  className?: string
  style?: React.CSSProperties
}
```

**Dual-mode:** Components work standalone (fully controlled via props) or within DesktopOSProvider (state managed automatically).

## DesktopOSProvider API

```tsx
export interface ProcessDefinition {
  id: string
  name: string
  icon: React.ReactNode
  component: React.ComponentType<{ windowId: string }>
  defaultSize?: { width: number; height: number }
  minSize?: { width: number; height: number }
  singleton?: boolean
  pinned?: boolean
}

export interface DesktopOSProviderProps {
  children: React.ReactNode
  processes: ProcessDefinition[]
  initialWindows?: Partial<WindowState>[]
  initialPinnedApps?: string[]
  theme?: Partial<DesktopOSTheme>
  onWindowsChange?: (windows: WindowState[]) => void
  onPinnedAppsChange?: (appIds: string[]) => void
  enableSnapZones?: boolean
  enableWindowGroups?: boolean
  enableAnimations?: boolean
}
```

**Usage:**

```tsx
<DesktopOSProvider
  processes={myApps}
  theme={{ colors: { accent: '#00ff88' } }}
>
  <Desktop />
  <Taskbar />
  <ContextMenu />
</DesktopOSProvider>
```

## Migration Phases

### Phase 1: Foundation
- Set up bb-ui package structure with tsup build
- Create theme system with CSS variable injection
- Define TypeScript interfaces
- Extract default theme from Backbay styles

### Phase 2: Core Hooks
- Extract useWindowManager from windowStore
- Extract useSnapZones from snapZoneStore
- Extract useTaskbar from taskbarStore
- Extract useContextMenu
- Extract useStartMenu
- Extract useDesktop

### Phase 3: Components
- Window + WindowTitlebar (refactor to CSS vars)
- Taskbar + TaskbarButton
- ContextMenu
- StartMenu
- Desktop + DesktopIcon + IconGrid
- Supporting: Clock, WindowPreview, etc.

### Phase 4: Provider
- DesktopOSProvider wiring all hooks
- ThemeProvider with CSS variable injection
- Add context detection to components

### Phase 5: Backbay Migration
- Update Backbay imports to @backbay/bb-ui
- Remove duplicated code
- Pass Backbay theme to provider
- Verify functionality

## Build Configuration

```json
{
  "name": "@backbay/bb-ui",
  "version": "0.1.0",
  "type": "module",
  "exports": {
    ".": "./dist/index.js",
    "./core": "./dist/core/index.js",
    "./themes": "./dist/themes/index.js",
    "./styles.css": "./dist/styles.css"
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

## Source Files Reference

**Window Management:**
- `apps/backbay/client/web/src/components/window/Window.tsx`
- `apps/backbay/client/web/src/components/window/WindowTitlebar.tsx`
- `apps/backbay/client/web/src/state/windowStore.ts`
- `apps/backbay/client/web/src/state/snapZoneStore.ts`

**Shell:**
- `apps/backbay/client/web/src/components/shell/Taskbar.tsx`
- `apps/backbay/client/web/src/components/shell/TaskbarButton.tsx`
- `apps/backbay/client/web/src/components/shell/StartMenu.tsx`
- `apps/backbay/client/web/src/components/shell/ContextMenu.tsx`
- `apps/backbay/client/web/src/state/taskbarStore.ts`

**Desktop:**
- `apps/backbay/client/web/src/components/desktop/Desktop.tsx`
- `apps/backbay/client/web/src/components/desktop/DesktopIcon.tsx`
- `apps/backbay/client/web/src/components/desktop/IconGrid.tsx`
