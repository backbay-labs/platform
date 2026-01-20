# Atlas Workspace Modes Design

## Overview

Redesign Atlas from a single free-floating canvas into a multi-modal workspace with AI-native interactions, hyperactions, and a widget library.

## Mode Architecture

Atlas has 4 primary modes, switchable via tabs or commands:

```
┌─────────────────────────────────────────────────────────────────────┐
│ [◬ CANVAS]  [⚡ EXECUTE]  [▤ WATCHLIST]  [⚙ SETTINGS]              │
├─────────────────────────────────────────────────────────────────────┤
```

| Mode | Purpose | Layout |
|------|---------|--------|
| **Canvas** | Free exploration, research, AI chat | Floating panels (current) |
| **Execute** | Order entry, positions, P&L | Fixed 3-column: Book / Entry / Positions |
| **Watchlist** | Dense symbols + live simulations | Master-detail: Table left, analysis right |
| **Settings** | Config, connections, templates | Standard form/list UI |

### Switching
- Click tab (mouse users)
- `MODE CANVAS`, `MODE EXECUTE`, etc. (keyboard)
- `Cmd+1/2/3/4` (power users)

### State Persistence
- Each mode remembers its own state
- Canvas panels persist when switching away and back
- Watchlist selections persist
- Execute order drafts persist

---

## AI Manifestation System

AI appears in 4 forms, each suited to different contexts:

```
┌─────────────────────────────────────────────────────────────────────┐
│  SIDEBAR          │           CANVAS                                │
│  ┌─────────┐      │   ┌──────────┐  ┌──────────┐                   │
│  │ Widget  │      │   │ QUOTE    │  │ AI ZONE  │ ← Drag-to-claim   │
│  │ Library │ drag →   │ AAPL     │  │ (B,D)    │                   │
│  ├─────────┤      │   └──────────┘  └──────────┘                   │
│  │ AI Orb  │      │                                                 │
│  │ (D)     │      │   ┌─────────────────────────────────────────┐  │
│  └─────────┘      │   │ AI STRIP (C) - expandable from bottom   │  │
└───────────────────┴─────────────────────────────────────────────────┘
```

| Manifestation | Trigger | Behavior |
|---------------|---------|----------|
| **Drag-to-claim** | Drag "AI Zone" from sidebar onto canvas | Creates resizable AI region, can split existing space |
| **Panel takeover** | Right-click panel → "Ask AI about this" | Panel morphs to chat, pre-seeded with panel context (symbol, data) |
| **AI Strip** | `Cmd+J` or click expand on command bar | Bottom third expands into full chat, can see canvas above |
| **Floating Orb** | `Cmd+.` or drag orb from sidebar | Floating panel, docks to edges, always aware of focused panel |

### Context Injection
- All AI zones receive: current symbol focus, active kernel, research trail, visible panel data
- Panel takeover gets: that panel's full data payload
- Orb tracks: whatever panel has focus, updates as you click around

---

## Hyperactions & Templates

### Hyperactions

Agent-driven workflows that spawn and orchestrate multiple panels:

```
User types: HYPERISK AAPL
                │
                ▼
┌─────────────────────────────────────────────────────────────────────┐
│ Agent executes multi-step workflow:                                 │
│                                                                     │
│  1. Fetches AAPL positions, options chain, correlations            │
│  2. Spawns panels as it works:                                      │
│     ┌────────────┐ ┌────────────┐ ┌────────────┐                   │
│     │ RISK MATRIX│ │ GREEKS     │ │ CORRELATION│                   │
│     │ populating…│ │ populating…│ │ populating…│                   │
│     └────────────┘ └────────────┘ └────────────┘                   │
│  3. AI Strip shows reasoning: "Analyzing delta exposure..."        │
│  4. Final: panels populated, suggested next actions appear         │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### Built-in Hyperactions

| Command | What it does |
|---------|--------------|
| `HYPERISK <symbol>` | Risk analysis: Greeks, VaR, correlation, scenario |
| `HYPERSCAN <criteria>` | Screener: spawns watchlist + top matches + charts |
| `HYPERFLOW <strategy>` | Strategy builder: backtest + signals + staged orders |
| `HYPERDRILL <symbol>` | Deep dive: fundamentals + technicals + news + sentiment |

### Templates

Saved workspace snapshots:

```
TEMPLATE SAVE "earnings-setup"    → Saves: mode, all panels, positions, sizes
TEMPLATE LOAD "earnings-setup"    → Restores entire workspace
TEMPLATE LIST                     → Shows library
```

### Agent-Produced Macros
- After a hyperaction completes, AI suggests: "Save this as macro?"
- Macros are lightweight templates: just the panel types + queries, not full state
- Suggested macros preloaded: `@morning-scan`, `@risk-check`, `@close-positions`

---

## Widget Library & Sidebar

Left sidebar is the component palette - collapsible, always accessible:

```
┌──────────────────┐
│ ◬ ATLAS          │  ← Collapse toggle
├──────────────────┤
│ 🔍 Search...     │
├──────────────────┤
│ ▼ AI ZONES       │
│   ◉ AI Orb       │  ← Drag onto canvas
│   ▣ AI Region    │
│   ◫ AI Takeover  │
├──────────────────┤
│ ▼ MARKET         │
│   Quote          │
│   Chart          │
│   Depth          │
│   Watchlist      │
│   News           │
├──────────────────┤
│ ▼ TRADING        │
│   Order Entry    │
│   Positions      │
│   Staged Orders  │
│   P&L            │
├──────────────────┤
│ ▼ ANALYSIS       │
│   Correlation    │
│   Greeks         │
│   Vol Surface    │
│   Backtest       │
├──────────────────┤
│ ▼ TEMPLATES      │
│   @morning-scan  │
│   @risk-check    │
│   + New...       │
├──────────────────┤
│ ▼ HYPERACTIONS   │
│   ⚡ HYPERISK    │
│   ⚡ HYPERSCAN   │
│   ⚡ HYPERFLOW   │
│   ⚡ HYPERDRILL  │
└──────────────────┘
```

### Interactions

| Action | Result |
|--------|--------|
| **Drag widget to canvas** | Creates panel at drop location |
| **Drag template** | Restores that template's layout |
| **Drag hyperaction** | Executes with prompt for symbol/params |
| **Double-click** | Opens at default position |
| **Right-click** | Options: "Open", "Add to favorites", "Edit" |

### Sidebar States
- **Expanded**: Full labels visible (~200px)
- **Collapsed**: Icons only (~48px)
- **Hidden**: `Cmd+B` to toggle, more canvas space

---

## Watchlist / Simulation Cockpit

Dense, data-driven view for monitoring 50+ symbols with live AI analysis:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ [◬ CANVAS]  [⚡ EXECUTE]  [▤ WATCHLIST]  [⚙ SETTINGS]                      │
├────────────────────────────────────┬────────────────────────────────────────┤
│ WATCHLIST                    +Add  │  ANALYSIS PANE                         │
├────────────────────────────────────┤  ┌──────────────────────────────────┐  │
│ ▼ PORTFOLIO (12)            Σ +2.3%│  │ CORRELATION MATRIX               │  │
│ SYM    PRICE   Δ24H  SIGNAL  SCORE │  │  ┌─────────────────────────┐     │  │
│ AAPL   198.45  +1.6% ▲ LONG   87   │  │  │ [heatmap visualization] │     │  │
│ NVDA   891.20  +3.2% ▲ LONG   92   │  │  └─────────────────────────┘     │  │
│ TSLA   178.30  -2.1% — HOLD   54   │  │  ! ANOMALY: AAPL-NVDA decorr.   │  │
│ ...                                │  ├──────────────────────────────────┤  │
├────────────────────────────────────┤  │ LIVE SIMULATIONS                 │  │
│ ▼ CRYPTO (8)                Σ -0.8%│  │  ┌────────────────────────────┐  │  │
│ BTCUSDT  97,420  -1.2% — HOLD  61  │  │  │ momentum-v2   +2.3% ✓     │  │  │
│ ETHUSDT   3,180  +0.4% ▲ LONG  78  │  │  │ mean-revert   -0.4%       │  │  │
│ ...                                │  │  │ breakout-btc  +5.1% ✓✓    │  │  │
│                                    │  │  └────────────────────────────┘  │  │
├────────────────────────────────────┤  ├──────────────────────────────────┤  │
│ ▼ SCANNING... (live)               │  │ AI INSIGHTS                      │  │
│ Found: XYZ showing breakout pattern│  │ "NVDA momentum diverging from    │  │
│ Found: ABC unusual volume          │  │  sector. Consider reducing..."   │  │
└────────────────────────────────────┴──────────────────────────────────────────┘
```

### Left Pane - Symbol Table
- Grouped watchlists (Portfolio, Crypto, Sectors, Custom)
- Columns: Symbol, Price, Δ24h, Signal, AI Score (0-100)
- Click row → populates Analysis Pane
- Multi-select for batch actions
- Live scanner results stream in at bottom

### Right Pane - Analysis (contextual)
- **Correlation Matrix**: Auto-computed, highlights anomalies
- **Live Simulations**: Strategies backtesting in real-time against watchlist
- **AI Insights**: Running commentary on portfolio state

### Auto-behaviors
- Correlation matrix recomputes on price updates
- Simulations run continuously, surface winners
- AI monitors for regime changes, alerts

---

## Implementation Workstreams

### Workstream A: Mode Infrastructure
- Mode state management (Zustand store)
- Tab bar component with mode switching
- Keyboard shortcuts (Cmd+1/2/3/4)
- Mode persistence to localStorage
- Command integration (`MODE CANVAS`, etc.)

### Workstream B: Sidebar & Widget Library
- Collapsible sidebar component
- Widget registry with categories
- Drag-and-drop from sidebar to canvas
- Search/filter functionality
- Template and hyperaction entries

### Workstream C: AI Manifestation System
- AI Orb floating panel
- AI Strip expandable region
- Panel takeover context menu
- Drag-to-claim AI zones
- Context injection system

### Workstream D: Hyperaction Engine
- Hyperaction registry and executor
- Multi-panel spawning orchestration
- Progress/reasoning display in AI Strip
- Built-in hyperactions (HYPERISK, HYPERSCAN, etc.)

### Workstream E: Template System
- Template save/load commands
- Template storage (localStorage + optional sync)
- Macro creation from hyperaction results
- Preloaded suggested macros

### Workstream F: Watchlist Mode
- Master-detail layout component
- Symbol table with grouping
- Correlation matrix panel
- Live simulation runner
- AI insights panel

### Workstream G: Execute Mode
- Fixed 3-column layout
- Order entry panel
- Positions panel
- P&L panel

---

## File Structure

```
apps/backbay/client/web/src/components/apps/Atlas/
├── Atlas.tsx                    # Main orchestrator (modify)
├── modes/
│   ├── index.ts
│   ├── CanvasMode.tsx          # Current free-panel mode
│   ├── ExecuteMode.tsx         # Trading mode
│   ├── WatchlistMode.tsx       # Simulation cockpit
│   └── SettingsMode.tsx        # Configuration
├── sidebar/
│   ├── index.ts
│   ├── AtlasSidebar.tsx        # Main sidebar
│   ├── WidgetLibrary.tsx       # Draggable widgets
│   ├── TemplateList.tsx        # Saved templates
│   └── HyperactionList.tsx     # Hyperaction shortcuts
├── ai/
│   ├── index.ts
│   ├── AIOrb.tsx               # Floating AI panel
│   ├── AIStrip.tsx             # Expandable bottom strip
│   ├── AIZone.tsx              # Drag-to-claim region
│   └── usePanelContext.ts      # Context injection hook
├── hyperactions/
│   ├── index.ts
│   ├── registry.ts             # Hyperaction definitions
│   ├── executor.ts             # Multi-panel orchestration
│   ├── hyperisk.ts
│   ├── hyperscan.ts
│   ├── hyperflow.ts
│   └── hyperdrill.ts
├── templates/
│   ├── index.ts
│   ├── templateStore.ts        # Template persistence
│   └── presets.ts              # Built-in templates/macros
└── ...existing panels, hooks, etc.
```

---

## Success Metrics

| Metric | Target |
|--------|--------|
| Mode switch latency | < 100ms |
| Sidebar expand/collapse | < 50ms |
| Widget drag-drop | 60fps |
| Hyperaction panel spawn | < 500ms per panel |
| Template restore | < 200ms |
| Watchlist render (50 symbols) | < 100ms |
