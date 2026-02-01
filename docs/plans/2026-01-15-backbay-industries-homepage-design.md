# Backbay Industries Homepage Design

**Date**: 2026-01-15
**Status**: Ready for Implementation
**Location**: `apps/backbay/client/web/`

---

## Overview

Backbay Industries is a holding company for multiple ventures. The homepage is a fully interactive desktop operating system experience in the browser, inspired by [daedalOS](https://github.com/DustinBrett/daedalOS). Visitors don't see a website—they boot into the machine-spirit interface.

### Aesthetic

**Techno Classical Gothic** — a fusion of:
- **Warhammer 40K gothic**: Cathedral machinery, industrial religious iconography, imperial gravitas
- **Cyberpunk noir**: Neon on black, cold digital elements
- **Brutalist digital**: Stark, monumental, heavy typography, minimal ornament

### Color Palette (E6: Gold + Steel)

| Token | Hex | Usage |
|-------|-----|-------|
| `--bg-void` | `#030303` | Deepest black, wallpaper base |
| `--bg-base` | `#0a0a0a` | Window backgrounds |
| `--bg-surface` | `#111111` | Elevated surfaces, taskbar |
| `--bg-raised` | `#1a1a1a` | Hover states, input fields |
| `--border-subtle` | `#222222` | Dividers, inactive borders |
| `--border-mid` | `#333333` | Active borders |
| `--text-muted` | `#555555` | Disabled, tertiary text |
| `--text-dim` | `#888888` | Secondary text, labels |
| `--text-base` | `#cccccc` | Body text |
| `--text-bright` | `#ffffff` | Headings, emphasis |
| `--gold` | `#d4a84b` | Primary accent: user actions, sacred, highlights |
| `--gold-dim` | `#a67c35` | Gold muted state |
| `--gold-glow` | `#d4a84b33` | Gold at 20% for backgrounds/glows |
| `--steel` | `#4a6fa5` | Secondary accent: system, machine, info |
| `--steel-bright` | `#6b8cbe` | Steel highlighted |
| `--steel-glow` | `#4a6fa522` | Steel at 13% for backgrounds/glows |

### Typography

| Role | Font | Weight | Size | Tracking |
|------|------|--------|------|----------|
| Display | Cinzel | 700 | 2.5rem+ | 0.2em |
| Heading | Cinzel | 600 | 1.25-1.5rem | 0.1em |
| Label | Rajdhani | 600 | 0.75rem | 0.08em |
| Body | Rajdhani | 400 | 0.875rem | 0.02em |
| Mono | JetBrains Mono | 400 | 0.8rem | 0 |

- All caps for labels and headings
- Sentence case for body text
- Roman numerals for dates and counts where appropriate

### Visual Effects

| Effect | Value |
|--------|-------|
| Window shadow | `0 8px 32px rgba(0,0,0,0.6)` |
| Gold glow | `0 0 20px var(--gold-glow)` |
| Backdrop blur | `blur(12px)` |
| Noise texture | 3% opacity grain overlay |
| Border radius | 2-4px max (nearly sharp) |
| Border width | 2px on windows (brutalist weight) |

---

## Technology Stack

| Technology | Purpose |
|------------|---------|
| **Next.js 14** | App Router, SSR for initial load, client interactivity |
| **styled-components** | CSS-in-JS, theming via context |
| **Zustand** | Lightweight state for windows, processes, filesystem |
| **Framer Motion** | Window animations, transitions, micro-interactions |
| **TypeScript** | Type safety throughout |

---

## Architecture

### Core Systems

| System | Purpose |
|--------|---------|
| **WindowManager** | Z-index stacking, focus, minimize/maximize/close, drag & resize |
| **ProcessRegistry** | Track running apps, spawn/kill processes |
| **FileSystem** | Virtual FS for dossiers, config, user data (IndexedDB persistence) |
| **ThemeProvider** | E6 palette + typography tokens |

### Component Hierarchy

```
<Desktop>
  <Wallpaper />              // Animated background (shader or static + vignette)
  <IconGrid />               // Desktop shortcuts
  <WindowContainer>          // All open windows rendered here
    <Window app="terminal" />
    <Window app="dossier" />
    ...
  </WindowContainer>
  <Taskbar />                // Bottom bar: start, running apps, clock
</Desktop>
```

---

## Desktop Shell

### Taskbar

Fixed bottom, 48px height. Semi-transparent (`--bg-surface` at 80%) with backdrop blur.

```
┌─────────────────────────────────────────────────────────────────────────┐
│ [☠] │ ▣ Terminal  ▣ Dossier  ▣ Musicae │              │ XIV:XXIII │
│Start│         Running Apps              │    Tray     │   Clock   │
└─────────────────────────────────────────────────────────────────────────┘
```

| Element | Behavior |
|---------|----------|
| **Start Button** | Skull icon (☠). Opens Start Menu with app launcher grid |
| **App Buttons** | Running apps. Gold underline = focused. Click to focus/minimize toggle |
| **System Tray** | Volume control, notification indicator (optional) |
| **Clock** | Roman numeral time (XIV:XXIII). Hover tooltip shows full date |

### Start Menu

Slides up from taskbar on Start click. Gothic panel: gold border top edge, dark interior, grid of app icons with labels.

### Desktop

**Wallpaper**: Atmospheric, not decorative
- Option A: Animated shader (slow dark fog, faint particle drift, noise field)
- Option B: Static deep black/charcoal texture with heavy vignette

**Icons**: Left-aligned grid, 48px symbols, Cinzel labels below
- Gold highlight on select
- Steel highlight on hover

### Desktop Icons

| Icon | Name | Type | Opens |
|------|------|------|-------|
| ◉ | **Origin** | Premier Platform | Dossier window |
| ⚕ | **Medica** | Premier Platform | Dossier window |
| ⚔ | **Imperium** | Premier Platform | Dossier window |
| ⟁ | **Cod3x** | Open Source | Dossier window |
| ◇ | **Glia** | Open Source | Dossier window |
| ⛊ | **Aegis Net** | Open Source | Dossier window |
| ▶ | **Play** | Misc | Mini-game window |
| ♫ | **Musicae** | Misc | Music player |
| ◈ | **Baia** | Misc | Generative art tool |
| ☠ | **Terminal** | System | Command interface |

---

## Applications

### Terminal

Command-line interface with custom commands, ASCII art, and hidden lore.

**Appearance**:
- JetBrains Mono font
- Gold prompt (`sanctum:backbay$`)
- Steel command output
- Full-screen capable

**Commands**:

```
sanctum:backbay$ help

AVAILABLE COMMANDS
───────────────────────────────────────
  status        System diagnostics
  projects      List all ventures
  origin        Origin platform brief
  medica        Medica platform brief
  imperium      Imperium platform brief
  cod3x         Cod3x tool brief
  glia          Glia project brief
  aegis         Aegis Net brief
  about         About Backbay Industries
  contact       Communication channels
  clear         Clear terminal
  music         Control Musicae [play|pause|next|prev]
  baia          Launch Baia sigil generator
  ███████       [REDACTED]

sanctum:backbay$ _
```

**Hidden Features**:
- Easter egg commands for lore hunters
- ASCII art responses for certain queries
- Text adventure mode via `play --text`

---

### Dossier Viewer

Document viewer for project information, styled as classified files.

**Layout**:
```
┌─────────────────────────────────────────────────────────────────┐
│ ORIGIN                                    [LEVEL-III]     ─ □ × │
├─────────────────────────────────────────────────────────────────┤
│ ┌───────────┐                                                   │
│ │ CONTENTS  │  # ORIGIN                                         │
│ │           │                                                   │
│ │ Overview  │  Premier platform for [description].              │
│ │ Features  │                                                   │
│ │ Status    │  ## Overview                                      │
│ │ Access    │                                                   │
│ │           │  Lorem ipsum dolor sit amet...                    │
│ └───────────┘                                                   │
│                ## Features                                      │
│                                                                 │
│                - Feature one                                    │
│                - Feature two                                    │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│ DOC-0001-ORI │ 2026.01.15 │ CLEARANCE: PUBLIC                   │
└─────────────────────────────────────────────────────────────────┘
```

**Components**:
- Header: Project name (Cinzel), classification badge
- Sidebar: Table of contents, navigation
- Body: Markdown-rendered content with gothic styling
- Footer: Document ID, timestamp, clearance level

**Content**: Stored as markdown in `src/content/dossiers/`

---

### Musicae

Minimal dark ambient / industrial music player.

**Layout**:
```
┌─────────────────────────────────────────────────────────────┐
│ MUSICAE                                               ─ □ × │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│      ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░      │
│      ░░▓▓░░▓▓▓▓░░▓▓░░░░▓▓▓▓░░▓▓░░░░░░▓▓▓▓░░▓▓░░░░░░░░      │
│      ▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░▓▓▓▓▓▓▓▓▓▓▓▓░░▓▓▓▓▓▓▓▓▓▓▓▓░░▓▓▓▓      │
│                                                             │
│      Ambient Ruins — The Machine Sleeps                     │
│                                                             │
│      ━━━━━━━━━━━━━━━●━━━━━━━━━━━━━━    02:34 / 05:12        │
│                                                             │
│              ⏮    ⏸    ⏭         🔊 ━━━━━━━━━━━            │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

**Features**:
- Audio visualizer (frequency bars, gold/steel colors)
- Track info: artist, title
- Progress bar with seek
- Controls: prev, play/pause, next, volume
- Playlist drawer (optional)

**Audio Source**: Embedded copyright-safe ambient tracks or SoundCloud/YouTube embed

---

### Baia (Generative Art)

Sigil and pattern generator. Canvas-based, exports PNG.

**Layout**:
```
┌─────────────────────────────────────────────────────────────┐
│ BAIA                                                  ─ □ × │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│   ┌─────────────────────────────────┐    PARAMETERS         │
│   │                                 │    ────────────────   │
│   │                                 │    Seed: [183756]     │
│   │         [Generated              │                       │
│   │          Sigil Art]             │    Style:             │
│   │                                 │    ○ Gothic           │
│   │                                 │    ● Circuit          │
│   │                                 │    ○ Runic            │
│   │                                 │    ○ Organic          │
│   │                                 │                       │
│   └─────────────────────────────────┘    Complexity: ━━●━━  │
│                                          Symmetry:   ━━━●━  │
│   [  GENERATE  ]    [  EXPORT PNG  ]     Density:    ━●━━━  │
│                                                             │
│   Color: ○ Gold  ● Steel  ○ Mono                            │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

**Features**:
- Seed input (manual or random)
- Style presets: Gothic, Circuit, Runic, Organic
- Parameter sliders: Complexity, Symmetry, Density
- Color modes: Gold, Steel, Monochrome
- Generate button (re-renders)
- Export PNG button (downloads file)

**Algorithm**: Recursive subdivision, L-systems, or noise-based pattern generation

---

### Play (Mini-Game)

Atmospheric idle/clicker game: "Power the Machine-Spirit"

**Concept**:
- Click to generate energy
- Accumulate power to unlock subsystems
- Each subsystem reveals lore snippets
- Upgrades increase passive generation
- Gothic/industrial visual theme

**Layout**:
```
┌─────────────────────────────────────────────────────────────┐
│ PLAY — MACHINE-SPIRIT                                 ─ □ × │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│                    ╔═══════════════╗                        │
│                    ║               ║                        │
│                    ║   [CORE]      ║     POWER: 1,247       │
│                    ║               ║     +12/sec            │
│                    ╚═══════════════╝                        │
│                                                             │
│   SUBSYSTEMS                                                │
│   ────────────────────────────────────────────────────────  │
│   [■] Cogitator Array      Lv.3    +5/sec     [UPGRADE 50]  │
│   [■] Plasma Conduit       Lv.2    +3/sec     [UPGRADE 30]  │
│   [□] Void Shield          Lv.0    LOCKED     [UNLOCK 100]  │
│   [□] Astropathic Choir    Lv.0    LOCKED     [UNLOCK 500]  │
│                                                             │
│   ARCHIVES                                                  │
│   ────────────────────────────────────────────────────────  │
│   ◆ "The machine-spirit awakens..."                         │
│   ◇ [LOCKED - Unlock Void Shield]                           │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

**Persistence**: State saved to localStorage

---

## Mobile Experience

Desktop OS does not translate to mobile. On mobile viewports (<768px), show a simplified landing page:

**Mobile Layout**:
```
┌─────────────────────────┐
│                         │
│   BACKBAY INDUSTRIES    │
│                         │
│   ◈                     │
│                         │
│   A holding company     │
│   for digital ventures  │
│                         │
│   ─────────────────     │
│                         │
│   PLATFORMS             │
│   → Origin              │
│   → Medica              │
│   → Imperium            │
│                         │
│   OPEN SOURCE           │
│   → Cod3x               │
│   → Glia                │
│   → Aegis Net           │
│                         │
│   ─────────────────     │
│                         │
│   [ACCESS FULL TERMINAL │
│    FROM DESKTOP]        │
│                         │
│   ─────────────────     │
│                         │
│   contact@backbay.io    │
│                         │
└─────────────────────────┘
```

**Features**:
- Same typography and color palette
- Simple list of projects with links
- Message encouraging desktop access for full experience
- Contact information

---

## File Structure

```
apps/backbay/client/web/
├── src/
│   ├── app/
│   │   ├── layout.tsx              # Root layout, providers, fonts
│   │   ├── page.tsx                # Desktop entry (or mobile redirect)
│   │   └── globals.css             # Base reset, CSS variables, noise texture
│   │
│   ├── components/
│   │   ├── desktop/
│   │   │   ├── Desktop.tsx         # Main desktop container
│   │   │   ├── Wallpaper.tsx       # Animated/static background
│   │   │   ├── IconGrid.tsx        # Desktop icon layout
│   │   │   └── DesktopIcon.tsx     # Individual icon component
│   │   │
│   │   ├── shell/
│   │   │   ├── Taskbar.tsx         # Bottom taskbar
│   │   │   ├── StartMenu.tsx       # App launcher menu
│   │   │   ├── Clock.tsx           # Roman numeral clock
│   │   │   └── TaskbarButton.tsx   # Running app button
│   │   │
│   │   ├── window/
│   │   │   ├── Window.tsx          # Draggable/resizable window frame
│   │   │   ├── WindowTitlebar.tsx  # Title bar with controls
│   │   │   └── WindowContent.tsx   # Content container
│   │   │
│   │   ├── apps/
│   │   │   ├── Terminal.tsx        # Command interface
│   │   │   ├── Dossier.tsx         # Document viewer
│   │   │   ├── Musicae.tsx         # Music player
│   │   │   ├── Baia.tsx            # Generative art tool
│   │   │   └── Play.tsx            # Idle clicker game
│   │   │
│   │   └── mobile/
│   │       └── MobileLanding.tsx   # Simplified mobile page
│   │
│   ├── state/
│   │   ├── windowStore.ts          # Window positions, focus, z-index
│   │   ├── processStore.ts         # Running apps, spawn/kill
│   │   ├── filesystemStore.ts      # Virtual filesystem
│   │   └── gameStore.ts            # Play mini-game state
│   │
│   ├── lib/
│   │   ├── theme.ts                # Color tokens, typography scale
│   │   ├── commands.ts             # Terminal command registry
│   │   ├── filesystem.ts           # Virtual FS operations
│   │   ├── romanNumerals.ts        # Number/time formatting
│   │   └── sigil.ts                # Baia generation algorithms
│   │
│   ├── content/
│   │   ├── dossiers/
│   │   │   ├── origin.md
│   │   │   ├── medica.md
│   │   │   ├── imperium.md
│   │   │   ├── cod3x.md
│   │   │   ├── glia.md
│   │   │   └── aegis-net.md
│   │   │
│   │   └── terminal/
│   │       ├── ascii.ts            # ASCII art definitions
│   │       ├── responses.ts        # Command responses, lore
│   │       └── secrets.ts          # Hidden command responses
│   │
│   └── hooks/
│       ├── useWindow.ts            # Window management hook
│       ├── useDrag.ts              # Drag behavior
│       ├── useResize.ts            # Resize behavior
│       ├── useKeyboard.ts          # Global keyboard shortcuts
│       └── useMediaQuery.ts        # Responsive breakpoints
│
├── public/
│   ├── audio/                      # Musicae tracks (MP3/OGG)
│   ├── icons/                      # Desktop & app icons (SVG)
│   └── textures/
│       ├── noise.png               # Grain overlay
│       └── wallpaper.jpg           # Static wallpaper option
│
├── package.json
├── next.config.mjs
├── tsconfig.json
└── README.md
```

---

## Implementation Phases

### Phase 1: Shell Foundation
**Goal**: Boot into empty desktop with working window system

- [ ] Project setup (Next.js 14, styled-components, Zustand)
- [ ] Theme provider with E6 color tokens
- [ ] Desktop component with wallpaper (static initially)
- [ ] Window component (drag, resize, focus, minimize/maximize/close)
- [ ] WindowManager state (z-index, focus tracking)
- [ ] Taskbar with clock (Roman numerals)
- [ ] Start Menu (empty grid)

### Phase 2: Desktop & Icons
**Goal**: Clickable desktop icons that open windows

- [ ] DesktopIcon component
- [ ] IconGrid layout
- [ ] ProcessRegistry (spawn/kill apps)
- [ ] Wire icons to open corresponding windows
- [ ] Taskbar shows running apps
- [ ] Start Menu shows all apps

### Phase 3: Terminal
**Goal**: Functional command interface

- [ ] Terminal component with input/output
- [ ] Command parser
- [ ] Basic commands: help, clear, status, about, contact
- [ ] Project commands: origin, medica, imperium, cod3x, glia, aegis
- [ ] ASCII art responses
- [ ] Hidden easter egg commands

### Phase 4: Dossier Viewer
**Goal**: View project information

- [ ] Dossier component with markdown rendering
- [ ] Sidebar navigation
- [ ] Write all 6 dossier markdown files
- [ ] Classification badge styling
- [ ] Document footer metadata

### Phase 5: Musicae
**Goal**: Working music player

- [ ] Musicae component
- [ ] Audio element integration
- [ ] Play/pause/next/prev controls
- [ ] Progress bar with seek
- [ ] Volume control
- [ ] Basic visualizer (frequency bars)
- [ ] Source 3-5 ambient tracks

### Phase 6: Baia
**Goal**: Generative art tool

- [ ] Baia component with canvas
- [ ] Seed input
- [ ] Style presets (at least 2)
- [ ] Parameter sliders
- [ ] Color mode toggle
- [ ] Generate function
- [ ] Export PNG function

### Phase 7: Play
**Goal**: Idle clicker mini-game

- [ ] Play component
- [ ] Click-to-generate mechanic
- [ ] Power accumulation
- [ ] Subsystem upgrades
- [ ] Lore unlocks
- [ ] localStorage persistence

### Phase 8: Polish
**Goal**: Production-ready experience

- [ ] Animated wallpaper (shader or video)
- [ ] Window open/close animations
- [ ] Sound effects (optional)
- [ ] Keyboard shortcuts (Escape to close, etc.)
- [ ] Mobile landing page
- [ ] Performance optimization
- [ ] SEO meta tags
- [ ] Favicon and OG image

---

## Dependencies

```json
{
  "dependencies": {
    "next": "^14.x",
    "react": "^18.x",
    "react-dom": "^18.x",
    "styled-components": "^6.x",
    "zustand": "^4.x",
    "framer-motion": "^11.x",
    "react-rnd": "^10.x",
    "react-markdown": "^9.x",
    "remark-gfm": "^4.x"
  },
  "devDependencies": {
    "typescript": "^5.x",
    "@types/react": "^18.x",
    "@types/node": "^20.x"
  }
}
```

---

## Open Questions

1. **Wallpaper**: Animated shader vs static with vignette? (Can decide during Phase 8)
2. **Audio source**: Self-hosted tracks vs embed? (Copyright considerations)
3. **Domain**: What domain will this deploy to?
4. **Analytics**: Any tracking requirements?
5. **Contact form**: Email link only, or actual form submission?

---

## References

- [daedalOS](https://github.com/DustinBrett/daedalOS) — Primary inspiration for desktop OS architecture
- [react-rnd](https://github.com/bokuweb/react-rnd) — Draggable/resizable window library
- [Cinzel font](https://fonts.google.com/specimen/Cinzel) — Classical serif
- [Rajdhani font](https://fonts.google.com/specimen/Rajdhani) — Industrial sans
- [JetBrains Mono](https://www.jetbrains.com/lp/mono/) — Terminal font

---

*Document ID: SPEC-2026-0115-BBI*
*Classification: INTERNAL*
*Generated by: Claude Opus 4.5*
