# Atlas Superintelligence Terminal

> "What if ChatGPT and Google Search (in its prime) had a digital superintelligence quant child?"

**Date:** 2026-01-19
**Status:** Design Draft
**Authors:** Connor + Claude

---

## Vision

Atlas is not a Bloomberg terminal. Not a Wolfram Alpha calculator. Not a Khan Academy course.

**Atlas is all three fused into a single intelligence.**

- Ask for data → get data
- Ask for calculation → see the work
- Ask "why?" → get a 3Blue1Brown-style animated journey
- Ask "what if?" → watch the math morph in real-time

The power is invisible until invoked. Like Google's index—you never saw it, you just typed and it *knew*. Like ChatGPT—you just talked and intelligence revealed itself through the conversation.

---

## Core Metaphor: The Research Thread

The fundamental UX pattern is **pulling a thread**:

```
Curiosity → Query → Insight → Deeper Curiosity → Refined Query → Deeper Insight → Action
```

Every answer spawns the next question. Atlas keeps up, anticipates, offers paths forward. You're not browsing a dashboard—you're having a conversation with something that knows more than you.

---

## Header Architecture

### Layer 1: Control Strip (24px)

Minimal. Almost invisible. Just functional.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ ◬                                                           DERIVATIVES · ◉  ─ □ × │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Elements:**
- **Glyph (◬)**: Atlas identity, doubles as drag handle
- **Kernel indicator**: Current loaded brain (e.g., "DERIVATIVES")
- **Status dot (◉)**: Connection health (green pulse = live, amber = delayed, red = offline)
- **Window controls**: Minimize, maximize, close

**Styling:**
- Background: `bgVoid` with subtle noise texture
- Border-bottom: 1px `borderSubtle`
- Kernel name: `fonts.mono`, 10px, `textMuted`, uppercase, letter-spacing 0.1em
- Corner accents on focus (techno-gothic gold lines)

### Layer 2: Research Trail

Your exploration breadcrumb. Clickable. Provides context.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  AAPL › earnings impact › options chain › vol surface                        │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Behavior:**
- Each node is clickable → jumps back to that context
- Truncates from left when too long: `... › options chain › vol surface`
- Hover shows full path in tooltip
- Current node (rightmost) is highlighted gold

**Empty States:**
| Context | Trail Shows |
|---------|-------------|
| First launch ever | `◬ Start exploring...` |
| Morning return | `Markets › Pre-market summary` |
| Resuming session | `AAPL › vol surface › [yesterday]` |

### Layer 3: Command Input

The conversation interface. Central. Powerful.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  > what's driving the skew?_                                                 │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Styling:**
- Full width, generous padding (16px vertical, 20px horizontal)
- Background: `bgBase` with subtle inner shadow
- Prompt character `>` in gold
- Input: `fonts.mono`, 14px, `textBright`
- Cursor: gold bar, blinking

**Intelligence:**
- Understands natural language: "What's mispriced in tech?"
- Understands tickers: "AAPL"
- Understands formulas: "BS(AAPL, 180, 0.25, 0.05, 0.3)"
- Understands questions: "Why does volatility smile exist?"
- Tab completion for functions, tickers, common queries
- Up arrow for history

### Layer 4: Anticipations

Intelligent next-steps. Shows the system is thinking ahead.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│    ↳ Ω Implied vol by strike    ↳ Σ Compare to realized    ↳ ∆ Skew history │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Elements:**
- 3-4 suggestions, ranked by relevance
- Pack glyph prefix (Ω, Σ, ∆, ∫, ψ) shows which capability handles it
- Click or keyboard navigate (1, 2, 3, 4 keys)
- Updates dynamically as you type

**Empty/Start State:**
```
    ↳ What's moving today?    ↳ Portfolio risk check    ↳ "AAPL"
```

---

## Kernel & Pack Architecture

### Kernels

Bundles of analytical capabilities. Your loaded brain.

| Kernel | Packs Included | Use Case |
|--------|----------------|----------|
| **DERIVATIVES** | Ω BS-Engine, ∆ Greeks, ∫ Monte Carlo, Σ StatArb | Options trading, vol analysis |
| **MACRO** | ρ Correlation, τ Term Structure, ξ Regime Detection | Cross-asset, rates, macro |
| **ALPHA** | Σ StatArb, ψ Sentiment, μ Momentum, ∆ Greeks | Signal generation, alpha research |
| **CRYPTO** | Ω BS-Engine, ∫ Monte Carlo, ψ Sentiment, φ On-Chain | Digital assets |

Kernels can be switched via command: `kernel MACRO` or through settings.

### Packs

Individual analytical capabilities. The atoms of intelligence.

| Glyph | Pack | Capabilities |
|-------|------|--------------|
| **Ω** | Black-Scholes Engine | Options pricing, implied vol extraction, put-call parity |
| **Σ** | Statistical Arbitrage | Pair correlations, cointegration, mean reversion signals |
| **∆** | Greeks Calculator | Delta, gamma, theta, vega, rho, charm, vanna, volga |
| **∫** | Monte Carlo | Path simulation, VaR, CVaR, scenario analysis |
| **ψ** | Sentiment Oracle | NLP on news, social feeds, earnings calls |
| **ρ** | Correlation Matrix | Cross-asset correlation, regime analysis |
| **τ** | Term Structure | Yield curves, forward rates, carry analysis |
| **ξ** | Regime Detection | Hidden Markov models, volatility regimes |
| **μ** | Momentum | Trend following, breakout detection, RSI/MACD |
| **φ** | On-Chain | Blockchain analytics, whale watching, flow analysis |

**Visibility:**
- Packs are NOT displayed as widgets in the header
- Packs reveal themselves in **anticipations** (prefix glyphs)
- Packs reveal themselves in **response attribution** ("Calculated via Ω BS-Engine")
- You learn capabilities through use, not through UI

---

## Query Modes

The same input handles multiple intent types. Atlas routes intelligently.

### 1. Data Mode
```
> AAPL
> BTC
> SPY options chain
```
Returns: Quote panels, charts, order books, news. Traditional terminal data.

### 2. Calculation Mode
```
> BS(AAPL, 180, 0.25, 0.05, 0.3)
> greeks AAPL 180C 2026-03
> VaR portfolio 95%
```
Returns: Instant calculation + show work option. Pack attribution.

### 3. Tutor Mode
```
> why does volatility smile exist?
> explain black-scholes intuitively
> what is gamma risk?
```
Returns: Animated explanation panel. 3Blue1Brown-style visualization. Step-by-step.

### 4. Visualization Mode
```
> show vol surface AAPL
> plot correlation matrix tech
> monte carlo BTC 1000 paths
```
Returns: Interactive 3D visualization. Draggable, zoomable, parameter sliders.

### 5. Scenario Mode
```
> what if AAPL drops 10%?
> stress test portfolio vol spike 50%
> replay march 2020 on current positions
```
Returns: Live morphing visualization. Before/after. Greeks evolution.

### 6. Action Mode
```
> alert if AAPL delta > 0.7
> stage order: buy 10 AAPL 180C
> export vol surface to CSV
```
Returns: Confirmation, staged action, or file download.

---

## Living Mathematics: The Visualization Engine

### Technical Stack

```
┌─────────────────────────────────────────────────────────────────┐
│  React Three Fiber          - 3D scene management              │
│  └── MathBox                - Mathematical primitives          │
│      └── Custom shaders     - GPU-accelerated effects          │
│                                                                 │
│  D3.js                      - 2D charts, distributions         │
│  KaTeX                      - LaTeX equation rendering         │
│  react-spring               - Physics-based transitions        │
│  Framer Motion              - UI animations                    │
└─────────────────────────────────────────────────────────────────┘
```

### Visualization Types

#### Volatility Surfaces (MathBox)
- 3D parametric surface: strike × expiry × IV
- Color gradient: low vol (blue) → high vol (red)
- Animates as live data updates
- Click any point → show Greeks at that strike/expiry
- Drag to rotate, scroll to zoom

#### Probability Distributions (D3 + MathBox)
- 2D: bell curves, histograms, CDFs
- 3D: joint distributions, copulas
- **Breathing effect**: distribution subtly pulses with live vol
- Parameter sliders morph shape in real-time

#### Monte Carlo Paths (R3F + Instancing)
- Thousands of price paths via instanced line geometry
- GPU-accelerated rendering
- Watch convergence to theoretical value
- Click path → see that scenario's Greeks

#### Greeks as Geometry (MathBox)
- Delta: tangent plane slope (visual derivative)
- Gamma: curvature of surface (color intensity)
- Theta: time axis → watch surface evolve
- Vega: surface "breathes" with vol parameter

#### Equation Building (KaTeX + Framer Motion)
- Formulas animate into existence term-by-term
- Variables highlight on hover
- Numbers interpolate smoothly on parameter change
- Click term → explain that component

### Example: Black-Scholes Explanation Panel

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  BLACK-SCHOLES DERIVATION · Ω Engine                              Step 2/5 │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   The stock follows geometric Brownian motion:                              │
│                                                                             │
│              dS = μS dt + σS dW                                             │
│                    ↑        ↑                                               │
│                  drift    randomness                                        │
│                                                                             │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │                                                                     │  │
│   │         ╱╲    ╱╲                                                   │  │
│   │        ╱  ╲  ╱  ╲      ← paths diverge over time                   │  │
│   │       ╱    ╲╱    ╲                                                 │  │
│   │      ●──────────────    S₀ = $100                                  │  │
│   │       ╲    ╱╲    ╱                                                 │  │
│   │        ╲  ╱  ╲  ╱                                                  │  │
│   │         ╲╱    ╲╱                                                   │  │
│   │                                                                     │  │
│   │   [σ volatility: ████████░░ 0.30]  [μ drift: █████░░░░░ 0.05]     │  │
│   │                                                                     │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
│   Drag σ to see paths spread. Higher volatility = more uncertainty.        │
│                                                                             │
│                                              [← Previous]  [Next Step →]   │
├─────────────────────────────────────────────────────────────────────────────┤
│   ↳ Show 1000 paths    ↳ Jump to pricing formula    ↳ "What's the PDE?"   │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Panel System

Panels spawn from queries. They tile intelligently in the WorkArea.

### Panel Types

| Type | Triggered By | Content |
|------|--------------|---------|
| **Quote** | Ticker symbol | Price, change, mini-chart, key stats |
| **Chart** | "chart X" or click from quote | Full candlestick, indicators, drawings |
| **Explanation** | "why/explain/how" queries | Animated math, step-by-step, interactive |
| **Surface** | "show vol surface" etc | 3D MathBox visualization |
| **Matrix** | "correlation matrix" etc | Heatmap with animation |
| **Calculation** | Formula queries | Result + work shown + export option |
| **News** | "news X" or from quote | Feed with sentiment indicators |
| **Scenario** | "what if" queries | Before/after comparison, morphing |

### Panel Chrome

```
┌─────────────────────────────────────────────────────────────────┐
│ VOL SURFACE · AAPL                          [⟳] [⤢] [×]        │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│                      [visualization]                            │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│ Ω BS-Engine · Updated 2s ago                                    │
│ ↳ Compare to SPY    ↳ Show Greeks    ↳ Export data             │
└─────────────────────────────────────────────────────────────────┘
```

- **Header**: Panel type + context, refresh/expand/close buttons
- **Body**: The visualization or content
- **Footer**: Pack attribution, timestamp, next-step anticipations

### Panel Behavior

- Drag to reposition
- Resize from edges
- Double-click header to maximize
- Close with × or Escape when focused
- Panels remember position in layout
- `layout save "my-setup"` persists arrangement

---

## Keyboard-First Design

Atlas is built for speed. Everything reachable via keyboard.

### Global Shortcuts

| Key | Action |
|-----|--------|
| `/` or `Cmd+K` | Focus command input |
| `Escape` | Close focused panel / clear input |
| `Tab` | Cycle panel focus |
| `1-4` | Select anticipation |
| `↑ / ↓` | Command history |
| `Cmd+Enter` | Execute and keep input focused |
| `F1` | Help overlay |
| `F2` | Command palette |

### Command Input Shortcuts

| Key | Action |
|-----|--------|
| `Tab` | Accept autocomplete |
| `Ctrl+Space` | Force show completions |
| `Cmd+Shift+V` | Paste as formula |

### Panel Shortcuts (when focused)

| Key | Action |
|-----|--------|
| `R` | Refresh data |
| `E` | Expand/maximize |
| `X` | Export data |
| `?` | Show panel help |

---

## Styling Guide

### Typography

```css
--font-display: 'Cinzel', serif;           /* Headers, titles */
--font-mono: 'JetBrains Mono', monospace;  /* Code, data, commands */
--font-math: 'KaTeX_Main', serif;          /* Equations */
```

### Colors

```css
/* Core */
--gold: #d4a84b;
--gold-dim: #a67c35;
--steel: #4a6fa5;
--steel-bright: #6b8cbe;

/* Backgrounds */
--bg-void: #010100;
--bg-base: #0a0a0a;
--bg-surface: #141414;
--bg-raised: #1a1a1a;

/* Text */
--text-bright: #ffffff;
--text-base: #cccccc;
--text-muted: #888888;
--text-dim: #555555;

/* Semantic */
--positive: #2ecc71;
--negative: #e74c3c;
--warning: #f39c12;
```

### Animation Principles

1. **Purposeful motion**: Every animation communicates something
2. **Physics-based**: Use springs, not linear easing
3. **60fps minimum**: GPU-accelerated transforms only
4. **Interruptible**: Animations can be canceled mid-flight
5. **Reduced motion**: Respect `prefers-reduced-motion`

### Math Visualization Style

- **Line weight**: 2px for primary, 1px for secondary
- **Colors**: Gold for focus, steel for context, white for labels
- **Grid**: Subtle, desaturated, never distracting
- **Animation**: Smooth easing, ~300ms for transitions, ~1s for reveals
- **Interactivity**: Hover highlights, drag transforms, click selects

---

## Implementation Phases

### Phase 1: Header Refactor

**Tasks:**
- [ ] Add `hideWindowTitlebar` flag to ProcessDefinition
- [ ] Create shared `AppControlStrip` component (24px, window controls)
- [ ] Update Atlas to use AppControlStrip
- [ ] Remove Atlas's current Header component
- [ ] Implement `ResearchTrail` component
- [ ] Update AtlasCommandBar styling
- [ ] Update Terminal, Console, GraphLensCathedral to use AppControlStrip

**Definition of Done:**
- [ ] No double headers visible on any app
- [ ] Window controls (minimize/maximize/close) functional on all apps using AppControlStrip
- [ ] Drag-to-move works via control strip
- [ ] All existing Atlas keyboard shortcuts still work
- [ ] Visual regression tests pass

**Tests Required:**
```typescript
// Unit tests
describe('AppControlStrip', () => {
  it('renders window controls')
  it('emits minimize/maximize/close events')
  it('shows kernel indicator when provided')
  it('shows connection status dot with correct color')
  it('drag handle works for window movement')
})

describe('ResearchTrail', () => {
  it('renders breadcrumb nodes')
  it('truncates from left when exceeding max width')
  it('highlights current (rightmost) node in gold')
  it('clicking node navigates to that context')
  it('shows tooltip with full path on hover')
  it('handles empty state correctly')
})
```

**Quality Gate:**
- [ ] `bun run typecheck` passes
- [ ] `bun run lint` passes
- [ ] `bun run test` passes (all unit tests)
- [ ] Manual QA: open Atlas, Terminal, Console - no visual regressions
- [ ] Storybook stories exist for AppControlStrip and ResearchTrail

---

### Phase 2: Intelligence Layer

**Tasks:**
- [ ] Define Kernel and Pack TypeScript interfaces in `types/intelligence.ts`
- [ ] Create `KernelContext` React context
- [ ] Implement kernel switching command (`kernel DERIVATIVES`)
- [ ] Add pack attribution to command responses
- [ ] Build `AnticipationEngine` service
- [ ] Implement query mode router (data/calc/tutor/viz/scenario/action)
- [ ] Persist kernel choice to localStorage

**Definition of Done:**
- [ ] Can switch kernels via command bar
- [ ] Anticipations update based on current context and query
- [ ] Pack glyphs (Ω, Σ, ∆, etc.) appear in anticipation suggestions
- [ ] Query mode correctly routes to appropriate handler
- [ ] Kernel persists across page refresh

**Tests Required:**
```typescript
// Unit tests
describe('Kernel', () => {
  it('loads default kernel on init')
  it('switches kernel via command')
  it('persists kernel choice')
  it('emits kernel change events')
})

describe('AnticipationEngine', () => {
  it('returns relevant suggestions for ticker query')
  it('returns relevant suggestions for natural language query')
  it('includes pack glyph in suggestion')
  it('limits to 4 suggestions')
  it('ranks by relevance')
  it('updates when context changes')
})

describe('QueryModeRouter', () => {
  it('routes "AAPL" to data mode')
  it('routes "BS(AAPL, 180, 0.25)" to calculation mode')
  it('routes "why does vol smile exist?" to tutor mode')
  it('routes "show vol surface AAPL" to visualization mode')
  it('routes "what if AAPL drops 10%?" to scenario mode')
  it('routes "alert if delta > 0.7" to action mode')
})
```

**Integration Tests:**
```typescript
describe('Atlas Intelligence Integration', () => {
  it('typing ticker shows data anticipations')
  it('typing question shows tutor anticipations')
  it('selecting anticipation executes query')
  it('kernel switch updates available packs')
})
```

**Quality Gate:**
- [ ] All unit tests pass
- [ ] Integration tests pass
- [ ] Type coverage > 90% for new modules
- [ ] No `any` types in intelligence layer
- [ ] Documentation for Kernel/Pack architecture

---

### Phase 3: Living Math

**Tasks:**
- [ ] Install and configure MathBox with R3F
- [ ] Create `<MathScene>` wrapper component
- [ ] Implement `<VolatilitySurface>` component
- [ ] Implement `<DistributionPlot>` component (2D + 3D)
- [ ] Implement `<MonteCarloViz>` component
- [ ] Implement `<GreeksSurface>` component
- [ ] Add KaTeX dependency and `<Equation>` component
- [ ] Create `<AnimatedEquation>` with term-by-term reveal
- [ ] Build `<ExplanationPanel>` with step navigation
- [ ] Implement interactive parameter sliders

**Definition of Done:**
- [ ] Vol surface renders with live data, animates on update
- [ ] Distribution plot morphs smoothly when parameters change
- [ ] Monte Carlo shows 1000+ paths at 60fps
- [ ] Greeks visualized as geometric properties on surface
- [ ] Equations render correctly, animate term-by-term
- [ ] Explanation panel navigates through steps
- [ ] All visualizations respect `prefers-reduced-motion`

**Tests Required:**
```typescript
// Unit tests
describe('VolatilitySurface', () => {
  it('renders 3D surface mesh')
  it('updates when data prop changes')
  it('applies color gradient based on IV values')
  it('handles click to show Greeks at point')
  it('supports drag rotation and scroll zoom')
})

describe('MonteCarloViz', () => {
  it('renders specified number of paths')
  it('uses instanced rendering for performance')
  it('animates path convergence')
  it('handles click on individual path')
})

describe('Equation', () => {
  it('renders LaTeX via KaTeX')
  it('highlights variables on hover')
  it('animates number changes smoothly')
})

describe('ExplanationPanel', () => {
  it('renders current step content')
  it('navigates forward/back')
  it('shows progress indicator')
  it('supports keyboard navigation')
})
```

**Visual Regression Tests:**
```typescript
describe('Math Visualizations', () => {
  it('VolatilitySurface matches snapshot')
  it('DistributionPlot matches snapshot')
  it('MonteCarloViz matches snapshot')
  it('AnimatedEquation matches snapshot at each stage')
})
```

**Performance Budgets:**
| Component | Target | Max |
|-----------|--------|-----|
| VolatilitySurface render | 16ms | 33ms |
| MonteCarloViz (1000 paths) | 16ms | 33ms |
| Equation render | 5ms | 10ms |
| Parameter slider response | 16ms | 33ms |

**Quality Gate:**
- [ ] All unit tests pass
- [ ] Visual regression tests pass
- [ ] Performance budgets met (measure with React DevTools Profiler)
- [ ] Works on WebGL 1.0 fallback
- [ ] Storybook stories for each visualization component
- [ ] Accessibility: visualizations have aria-labels

---

### Phase 4: Panel Evolution

**Tasks:**
- [ ] Add `PanelFooter` component (attribution, timestamp, anticipations)
- [ ] Implement panel-level keyboard shortcuts (R, E, X, ?)
- [ ] Add CSV/JSON export functionality
- [ ] Create `<ScenarioPanel>` type (before/after morphing)
- [ ] Create `<TutorPanel>` type (explanation with viz)
- [ ] Implement panel focus management
- [ ] Add panel help overlay (? key)

**Definition of Done:**
- [ ] All panels show footer with pack attribution
- [ ] Keyboard shortcuts work when panel is focused
- [ ] Export produces valid CSV/JSON
- [ ] Scenario panel shows smooth morphing animation
- [ ] Tutor panel integrates explanation + visualization
- [ ] Focus ring visible on focused panel
- [ ] Help overlay shows panel-specific shortcuts

**Tests Required:**
```typescript
// Unit tests
describe('PanelFooter', () => {
  it('renders pack attribution')
  it('renders timestamp with relative time')
  it('renders anticipation suggestions')
  it('clicking anticipation executes query')
})

describe('Panel Keyboard', () => {
  it('R key refreshes panel data')
  it('E key toggles expand/restore')
  it('X key triggers export')
  it('? key shows help overlay')
  it('shortcuts only work when panel focused')
})

describe('ScenarioPanel', () => {
  it('renders before state')
  it('renders after state')
  it('animates morph between states')
  it('shows delta values')
})

describe('Export', () => {
  it('exports vol surface to CSV')
  it('exports calculation to JSON')
  it('includes metadata in export')
})
```

**Quality Gate:**
- [ ] All unit tests pass
- [ ] Export files validate (CSV parseable, JSON valid)
- [ ] Keyboard shortcuts don't conflict with global shortcuts
- [ ] Panel focus visible to screen readers

---

### Phase 5: Polish

**Tasks:**
- [ ] Build keyboard shortcut overlay (F1)
- [ ] Build command palette (F2)
- [ ] Implement layout save/restore
- [ ] Create onboarding flow for new users
- [ ] Performance optimization pass
- [ ] Bundle size audit
- [ ] Accessibility audit
- [ ] Cross-browser testing

**Definition of Done:**
- [ ] F1 shows all available shortcuts organized by context
- [ ] F2 opens searchable command palette
- [ ] Layouts persist and restore correctly
- [ ] Onboarding guides user through first query
- [ ] No jank (consistent 60fps)
- [ ] Bundle size increase < 200KB gzipped
- [ ] WCAG 2.1 AA compliance
- [ ] Works in Chrome, Firefox, Safari, Edge

**Tests Required:**
```typescript
// E2E tests (Playwright)
describe('Atlas E2E', () => {
  it('new user sees onboarding')
  it('can complete first query')
  it('can switch kernels')
  it('can save and load layout')
  it('keyboard navigation works throughout')
  it('F1 shows help, Escape closes')
  it('F2 opens palette, can execute command')
})

describe('Cross-browser', () => {
  browsers.forEach(browser => {
    it(`renders correctly in ${browser}`)
    it(`animations work in ${browser}`)
    it(`WebGL works in ${browser}`)
  })
})
```

**Performance Budgets:**
| Metric | Target | Max |
|--------|--------|-----|
| First Contentful Paint | 1.0s | 1.5s |
| Time to Interactive | 2.0s | 3.0s |
| Largest Contentful Paint | 1.5s | 2.5s |
| Total Bundle (Atlas chunk) | 150KB | 200KB |
| Memory (idle) | 50MB | 100MB |
| Memory (10 panels) | 150MB | 250MB |

**Accessibility Checklist:**
- [ ] All interactive elements focusable
- [ ] Focus order logical
- [ ] Color contrast meets AA (4.5:1 for text)
- [ ] Animations respect `prefers-reduced-motion`
- [ ] Screen reader announces panel changes
- [ ] Charts have text alternatives
- [ ] Keyboard-only navigation works end-to-end

**Quality Gate:**
- [ ] All E2E tests pass
- [ ] Lighthouse score > 90 (Performance, Accessibility)
- [ ] No console errors in production build
- [ ] Manual QA sign-off
- [ ] Documentation complete

---

## Verification Matrix

Summary of quality gates across all phases:

| Phase | Unit Tests | Integration | Visual Regression | E2E | Performance | Accessibility | Manual QA |
|-------|------------|-------------|-------------------|-----|-------------|---------------|-----------|
| 1. Header Refactor | ✓ | - | ✓ | - | - | - | ✓ |
| 2. Intelligence | ✓ | ✓ | - | - | - | - | - |
| 3. Living Math | ✓ | - | ✓ | - | ✓ | ✓ | - |
| 4. Panel Evolution | ✓ | - | - | - | - | ✓ | - |
| 5. Polish | ✓ | - | - | ✓ | ✓ | ✓ | ✓ |

### Test Coverage Targets

| Category | Minimum | Target |
|----------|---------|--------|
| Unit test line coverage | 70% | 85% |
| Unit test branch coverage | 60% | 75% |
| Integration test coverage | 50% | 70% |
| E2E critical paths | 100% | 100% |

### Continuous Integration Checks

Every PR must pass:
```yaml
# .github/workflows/atlas-ci.yml
jobs:
  quality:
    - bun run typecheck
    - bun run lint
    - bun run test --coverage
    - bun run test:integration
    - bun run build

  visual:
    - bun run storybook:build
    - bun run chromatic (visual regression)

  performance:
    - bun run build:analyze (bundle size)
    - lighthouse-ci (Core Web Vitals)
```

---

## Open Questions

1. **Kernel persistence**: Should kernel choice persist across sessions? Per-workspace?

2. **Pack marketplace**: Could users install additional packs? Community packs?

3. **Collaboration**: Could two users share a research thread? Real-time co-exploration?

4. **Voice**: Should Atlas support voice input? "Hey Atlas, what's AAPL doing?"

5. **Mobile**: How does this translate to touch? Is there a mobile Atlas?

---

## Success Metrics

- **Time to insight**: How fast from question to answer?
- **Thread depth**: How many follow-up queries per session? (deeper = more engaged)
- **Visualization engagement**: Time spent interacting with 3D/animated panels
- **Return rate**: Do users come back? Is Atlas their first stop?
- **Learning**: Do users discover new pack capabilities over time?

---

## References

- [MathBox](https://github.com/unconed/mathbox) - WebGL math visualization
- [3Blue1Brown](https://www.3blue1brown.com/) - The gold standard for math explanation
- [Bloomberg Terminal](https://www.bloomberg.com/professional/solution/bloomberg-terminal/) - What we're NOT building (but respect)
- [Wolfram Alpha](https://www.wolframalpha.com/) - Computational knowledge engine
- [Observable](https://observablehq.com/) - Reactive data visualization
- [Desmos](https://www.desmos.com/) - Beautiful, accessible math

---

## Release Sign-off Checklist

Before Atlas Superintelligence Terminal ships:

### Code Quality
- [ ] All phases complete with DoD met
- [ ] Zero TypeScript errors
- [ ] Zero ESLint errors/warnings
- [ ] No `console.log` statements in production code
- [ ] No `any` types in new code
- [ ] All TODO comments resolved or tracked in issues

### Test Coverage
- [ ] Unit test coverage ≥ 70%
- [ ] All integration tests pass
- [ ] All E2E critical paths pass
- [ ] Visual regression tests baselined and passing
- [ ] Performance budgets met

### Documentation
- [ ] README updated with Atlas features
- [ ] Storybook stories complete for all components
- [ ] Keyboard shortcuts documented
- [ ] API/type documentation generated
- [ ] Changelog entry written

### Performance
- [ ] Lighthouse Performance score ≥ 90
- [ ] No memory leaks (verified via DevTools)
- [ ] 60fps animations (verified via Performance panel)
- [ ] Bundle size within budget

### Accessibility
- [ ] Lighthouse Accessibility score ≥ 90
- [ ] Keyboard navigation tested end-to-end
- [ ] Screen reader tested (VoiceOver/NVDA)
- [ ] Color contrast verified
- [ ] `prefers-reduced-motion` tested

### Cross-Browser
- [ ] Chrome (latest)
- [ ] Firefox (latest)
- [ ] Safari (latest)
- [ ] Edge (latest)

### Security
- [ ] No exposed API keys or secrets
- [ ] Input sanitization for command bar
- [ ] CSP headers compatible

### Stakeholder Sign-off
- [ ] Design review approved
- [ ] Code review approved
- [ ] QA sign-off
- [ ] Product sign-off

---

*"The best interface is no interface—until you need one. Then it should be magnificent."*
