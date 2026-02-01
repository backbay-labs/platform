# Backbay Industries Homepage — Implementation Handoff

## Context

You are implementing a desktop OS experience for Backbay Industries' homepage. The full design spec is at `docs/plans/2026-01-15-backbay-industries-homepage-design.md`. Read it before starting.

## What This Is

A **browser-based desktop environment** (like [daedalOS](https://dustinbrett.com)) for a holding company called **Backbay Industries**. Visitors boot directly into an OS interface with draggable windows, a taskbar, and functional mini-apps.

**Aesthetic**: Techno classical gothic — Warhammer 40K industrial cathedral meets cyberpunk noir meets brutalist minimalism.

## Tech Stack

- **Next.js 14** (App Router)
- **styled-components** for CSS-in-JS
- **Zustand** for state (windows, processes, filesystem)
- **Framer Motion** for animations
- **react-rnd** for draggable/resizable windows
- **TypeScript** throughout

## Color Palette (E6)

```css
/* Base */
--bg-void: #030303;
--bg-base: #0a0a0a;
--bg-surface: #111111;
--bg-raised: #1a1a1a;
--border-subtle: #222222;
--border-mid: #333333;
--text-muted: #555555;
--text-dim: #888888;
--text-base: #cccccc;
--text-bright: #ffffff;

/* Accents */
--gold: #d4a84b;          /* Primary: user actions, sacred */
--gold-dim: #a67c35;
--gold-glow: #d4a84b33;
--steel: #4a6fa5;         /* Secondary: system, machine */
--steel-bright: #6b8cbe;
--steel-glow: #4a6fa522;
```

## Typography

| Role | Font | Weight | Use |
|------|------|--------|-----|
| Display/Heading | Cinzel | 600-700 | Titles, window headers |
| Label/Body | Rajdhani | 400-600 | UI text, descriptions |
| Mono | JetBrains Mono | 400 | Terminal, code |

All caps for labels. Roman numerals for time/counts.

## Desktop Icons (apps to build)

**Premier Platforms** (open Dossier viewer):
- Origin
- Medica
- Imperium

**Open Source** (open Dossier viewer):
- Cod3x
- Glia
- Aegis Net

**Misc Apps**:
- Terminal — Command interface with custom commands, ASCII art, hidden lore
- Musicae — Dark ambient music player with visualizer
- Baia — Generative sigil/pattern art tool, exports PNG
- Play — Idle clicker game "Power the Machine-Spirit"

## Implementation Phases

| Phase | Scope |
|-------|-------|
| **1** | Shell: Desktop, Wallpaper, Taskbar, Window system (drag/resize/focus) |
| **2** | Icons + ProcessRegistry: Desktop icons open windows |
| **3** | Terminal: Command parser, responses, ASCII art |
| **4** | Dossier: Markdown viewer for project info |
| **5** | Musicae: Audio player with visualizer |
| **6** | Baia: Canvas-based generative art |
| **7** | Play: Idle clicker with upgrades and lore unlocks |
| **8** | Polish: Animations, sound, mobile fallback, SEO |

## File Structure

```
apps/backbay/client/web/
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   └── globals.css
│   ├── components/
│   │   ├── desktop/      # Desktop, Wallpaper, IconGrid, DesktopIcon
│   │   ├── shell/        # Taskbar, StartMenu, Clock
│   │   ├── window/       # Window, WindowTitlebar, WindowContent
│   │   ├── apps/         # Terminal, Dossier, Musicae, Baia, Play
│   │   └── mobile/       # MobileLanding
│   ├── state/            # Zustand stores
│   ├── lib/              # theme, commands, filesystem, romanNumerals
│   ├── content/          # dossiers/*.md, terminal responses
│   └── hooks/            # useWindow, useDrag, useKeyboard
├── public/
│   ├── audio/
│   ├── icons/
│   └── textures/
└── package.json
```

## Key Behaviors

**Windows**:
- Draggable and resizable (react-rnd)
- Focus brings to front (z-index management)
- Minimize hides window, click taskbar to restore
- Maximize fills viewport, toggle back
- Close kills process
- Gold border = focused, steel border = unfocused

**Taskbar**:
- Fixed bottom, 48px, backdrop blur
- Start button (☠) opens app launcher
- Running apps show as buttons with gold underline when focused
- Clock shows Roman numeral time (XIV:XXIII)

**Desktop**:
- Dark atmospheric wallpaper (static with vignette, or animated shader)
- Icons in left-aligned grid
- Double-click or single-click to open (decide)

**Mobile** (<768px):
- No OS simulation
- Simple dark landing page with project list and contact
- Message: "Access full terminal from desktop"

## Starting Point

Begin with Phase 1. Create the project scaffolding:

```bash
cd apps/backbay/client/web
bunx create-next-app@latest . --typescript --app --src-dir --tailwind=false
bun add styled-components zustand framer-motion react-rnd
bun add -d @types/styled-components
```

Then build:
1. Theme provider with E6 tokens
2. Desktop component with static wallpaper
3. Window component with react-rnd
4. WindowManager store (Zustand)
5. Taskbar with clock

## Reference Files

- **Full spec**: `docs/plans/2026-01-15-backbay-industries-homepage-design.md`
- **Theme demos**: `apps/backbay/client/web/theme-demos-e.html` (open in browser to see palette)
- **Inspiration**: https://github.com/DustinBrett/daedalOS

## Notes

- Brutalist weight: 2px borders, 2-4px border-radius max
- Noise texture overlay at 3% opacity for grit
- Window shadow: `0 8px 32px rgba(0,0,0,0.6)`
- Gold glow on hover/focus: `0 0 20px #d4a84b33`
- All UI text is uppercase except body paragraphs

---

*Ready to build the machine-spirit interface.*
