# Cyntra UI-Fab Loop Specification

**Version**: 0.1.0
**Status**: Draft
**Authors**: Connor, Claude
**Created**: 2026-01-11

## Abstract

This document specifies the UI-Fab Loop, a system for automated UI development using the same Generate → Render → Critics → Verdict → Repair pattern proven successful for 3D asset generation. The goal is to evolve optimal user interfaces through multi-signal quality evaluation and genomic prompt evolution.

## Table of Contents

1. [Motivation](#1-motivation)
2. [Architecture Overview](#2-architecture-overview)
3. [UI Render Harness](#3-ui-render-harness)
4. [Multi-Signal Critics](#4-multi-signal-critics)
5. [UI Genome System](#5-ui-genome-system)
6. [Evolution Controller](#6-evolution-controller)
7. [Kernel Integration](#7-kernel-integration)
8. [Implementation Phases](#8-implementation-phases)
9. [Schemas](#9-schemas)
10. [CLI Reference](#10-cli-reference)

---

## 1. Motivation

### 1.1 The Problem

Manual UI development faces several challenges:

- **Subjective quality**: "Good design" is hard to define and measure
- **Iteration overhead**: Each design change requires manual review
- **Consistency drift**: Design systems degrade over time without enforcement
- **Accessibility gaps**: A11y issues often discovered late in development
- **AI slop**: LLM-generated UIs converge to generic, uninspired aesthetics

### 1.2 The Insight

The Fab system for 3D assets demonstrates that quality can be automated:

```
Generate → Render → Critics → Verdict → Repair Loop
```

Each stage has clear contracts:
- **Generate**: Produce candidate artifact
- **Render**: Create evaluable representation (screenshots, videos)
- **Critics**: Score across multiple quality dimensions
- **Verdict**: Aggregate scores, pass/fail decision
- **Repair**: Fix failures, retry with targeted patches

This pattern applies directly to UI development.

### 1.3 Goals

1. **Automated quality gates** for every UI change
2. **Multi-signal evaluation** (functional, aesthetic, accessible, performant)
3. **Evolution-driven optimization** toward Pareto-optimal designs
4. **Human preference learning** to personalize aesthetic judgments
5. **Anti-slop measures** to ensure distinctive, high-quality output

---

## 2. Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                        UI-Fab Pipeline                               │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  ┌──────────────┐     ┌──────────────┐     ┌──────────────┐         │
│  │   Design     │     │     UI       │     │    Build     │         │
│  │   Brief      │────▶│  Generator   │────▶│    Gate      │         │
│  │              │     │              │     │              │         │
│  └──────────────┘     └──────────────┘     └──────┬───────┘         │
│                                                   │                  │
│                                              Pass │ Fail → Repair    │
│                                                   ▼                  │
│  ┌──────────────┐     ┌──────────────┐     ┌──────────────┐         │
│  │   Verdict    │◀────│   Critics    │◀────│   Render     │         │
│  │  Aggregator  │     │   (6 types)  │     │   Harness    │         │
│  └──────┬───────┘     └──────────────┘     └──────────────┘         │
│         │                                                            │
│    Pass │ Fail                                                       │
│         ▼                                                            │
│  ┌──────────────┐     ┌──────────────┐                              │
│  │   Accept &   │     │   Repair     │                              │
│  │   Evolve     │     │   Loop       │◀─── Fail                     │
│  └──────────────┘     └──────────────┘                              │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### 2.1 Data Flow

1. **Input**: Design brief (natural language) + UI genome (design parameters)
2. **Generation**: LLM produces React/TSX code adhering to genome
3. **Build**: TypeScript compilation, linting, unit tests
4. **Render**: Storybook/Playwright captures multi-viewport screenshots
5. **Critics**: Six critic types evaluate renders
6. **Verdict**: Weighted aggregation determines pass/fail
7. **Output**: Accepted component + updated Pareto frontier, OR repair iteration

### 2.2 Key Principles

- **Determinism**: Same inputs produce same outputs (seeded randomness)
- **Observability**: Every decision logged with full provenance
- **Composability**: Critics are independent, gates are configurable
- **Evolution**: Failed attempts inform future generations

---

## 3. UI Render Harness

The render harness captures evaluable representations of UI components.

### 3.1 Capture Modes

| Mode | Description | Output |
|------|-------------|--------|
| `storybook` | Capture Storybook stories | PNG per story × viewport |
| `app` | Capture running application routes | PNG per route × viewport |
| `interaction` | Record user interactions | MP4 video + event log |
| `diff` | Compare against baseline | Diff PNG + similarity score |

### 3.2 Viewport Matrix

```yaml
viewports:
  mobile:
    width: 375
    height: 667
    deviceScaleFactor: 2
  tablet:
    width: 768
    height: 1024
    deviceScaleFactor: 2
  desktop:
    width: 1440
    height: 900
    deviceScaleFactor: 1
  ultrawide:
    width: 2560
    height: 1080
    deviceScaleFactor: 1
```

### 3.3 State Matrix

Components are captured in multiple states:

```yaml
states:
  - name: empty
    description: No data loaded
    mock: { items: [] }
  - name: loading
    description: Data fetching in progress
    mock: { loading: true }
  - name: error
    description: Error state
    mock: { error: "Connection failed" }
  - name: minimal
    description: Single item
    mock: { items: [1] }
  - name: typical
    description: Normal usage
    mock: { items: [1..10] }
  - name: stress
    description: Maximum data
    mock: { items: [1..1000] }
```

### 3.4 Output Structure

```
.cyntra/ui-renders/
├── manifest.json                    # Capture metadata
├── components/
│   ├── Button/
│   │   ├── Primary/
│   │   │   ├── desktop-default.png
│   │   │   ├── desktop-hover.png
│   │   │   ├── desktop-active.png
│   │   │   ├── mobile-default.png
│   │   │   └── metadata.json
│   │   └── Secondary/
│   │       └── ...
│   └── KernelView/
│       ├── desktop-empty.png
│       ├── desktop-loading.png
│       ├── desktop-typical.png
│       └── ...
└── interactions/
    └── KernelView-issue-selection.mp4
```

### 3.5 Implementation

```typescript
// fab/ui/render-harness.ts
interface RenderConfig {
  mode: 'storybook' | 'app' | 'interaction' | 'diff';
  viewports: Viewport[];
  states: StateConfig[];
  output: string;
  baseline?: string;  // For diff mode
}

interface RenderResult {
  captures: Capture[];
  duration: number;
  errors: string[];
}

interface Capture {
  component: string;
  story?: string;
  viewport: string;
  state: string;
  path: string;
  hash: string;  // SHA256 for determinism
  timestamp: string;
}
```

---

## 4. Multi-Signal Critics

Six critic types evaluate UI quality across different dimensions.

### 4.1 Critic Overview

| Critic | Signal | Method | Weight |
|--------|--------|--------|--------|
| Functional | Works correctly | Automated tests | 0.25 |
| Accessibility | Usable by all | axe-core audit | 0.20 |
| Performance | Fast and light | Lighthouse/bundle | 0.15 |
| Visual | Token compliance | Static analysis | 0.15 |
| Aesthetic | Looks good | VLM evaluation | 0.15 |
| Consistency | Fits system | Pattern matching | 0.10 |

### 4.2 Functional Critic

Evaluates whether the UI works correctly.

```yaml
functional_critic:
  checks:
    - type: unit_tests
      command: "bun run test"
      pass_threshold: 100%

    - type: console_errors
      severity: error
      max_allowed: 0

    - type: runtime_exceptions
      capture_duration: 5s
      max_allowed: 0

    - type: hydration
      check_mismatch: true
```

### 4.3 Accessibility Critic

Evaluates WCAG compliance using axe-core.

```yaml
accessibility_critic:
  standard: WCAG21-AA

  rules:
    # Critical (must pass)
    - id: color-contrast
      impact: critical

    - id: keyboard-navigation
      impact: critical

    - id: focus-visible
      impact: critical

    # Serious (should pass)
    - id: aria-labels
      impact: serious

    - id: heading-order
      impact: serious

  scoring:
    critical_violation: -1.0  # Instant fail
    serious_violation: -0.3
    moderate_violation: -0.1
    minor_violation: -0.05
```

### 4.4 Performance Critic

Evaluates load time and resource efficiency.

```yaml
performance_critic:
  metrics:
    - name: largest_contentful_paint
      target: 2500ms
      weight: 0.3

    - name: cumulative_layout_shift
      target: 0.1
      weight: 0.2

    - name: first_input_delay
      target: 100ms
      weight: 0.2

    - name: bundle_size
      target: 500kb
      weight: 0.3

  lighthouse:
    categories:
      - performance
    min_score: 80
```

### 4.5 Visual Critic

Evaluates design token compliance and visual consistency.

```yaml
visual_critic:
  design_tokens:
    source: apps/desktop/src/styles/tokens.css

    checks:
      - type: color_usage
        description: All colors must come from token palette
        severity: error

      - type: spacing_usage
        description: Spacing must use token scale
        allowed: [0, 4, 8, 12, 16, 24, 32, 48, 64]
        tolerance: 2px
        severity: warning

      - type: typography
        description: Font sizes must use type scale
        severity: warning

      - type: border_radius
        description: Border radius must use tokens
        severity: warning

  alignment:
    grid: 4px
    tolerance: 1px
```

### 4.6 Aesthetic Critic

Evaluates visual appeal using Vision Language Models.

```yaml
aesthetic_critic:
  model: claude-3-opus  # or gpt-4-vision

  prompt: |
    You are an expert UI/UX designer evaluating a screenshot.

    Rate this interface on each dimension (1-10):

    1. VISUAL HIERARCHY (1-10)
       - Is the most important content immediately apparent?
       - Do size, color, and position guide the eye correctly?

    2. COLOR HARMONY (1-10)
       - Do colors work well together?
       - Is there appropriate contrast?
       - Does the palette feel cohesive?

    3. TYPOGRAPHY (1-10)
       - Is text readable at all sizes?
       - Is there clear hierarchy (headings vs body)?
       - Are line lengths comfortable?

    4. SPACING & LAYOUT (1-10)
       - Is whitespace used effectively?
       - Does the layout feel balanced?
       - Are elements properly aligned?

    5. ORIGINALITY (1-10)
       - Does this avoid generic "AI-generated" aesthetics?
       - Are there distinctive design choices?
       - Does it feel intentionally designed vs template-like?

    6. EMOTIONAL IMPACT (1-10)
       - Does the UI evoke the intended feeling?
       - Is it engaging or merely functional?
       - Would users enjoy interacting with this?

    Be critical. Most AI-generated UIs score 4-6.
    Exceptional human-designed UIs score 8-9.
    Perfect 10s are rare.

    Provide scores and brief justification for each.
    End with an OVERALL score (1-10).

  scoring:
    min_overall: 6.0
    min_per_dimension: 5.0

  anti_slop:
    # Patterns that indicate generic AI output
    red_flags:
      - "purple gradient on white"
      - "generic card layout"
      - "stock icon usage"
      - "inter font default"
      - "evenly distributed elements"
    penalty_per_flag: -0.5

  reference_comparison:
    enabled: true
    references:
      - path: fab/references/ui/linear-dashboard.png
        style: "minimal, monochrome, dense"
      - path: fab/references/ui/figma-canvas.png
        style: "clean, professional, tool-focused"
      - path: fab/references/ui/raycast-command.png
        style: "dark, keyboard-first, efficient"
      - path: fab/references/ui/stripe-dashboard.png
        style: "refined, data-rich, trustworthy"
    similarity_method: clip_embedding
    min_similarity: 0.6
```

### 4.7 Consistency Critic

Evaluates adherence to established patterns.

```yaml
consistency_critic:
  pattern_library: apps/desktop/src/components/

  checks:
    - type: component_reuse
      description: Prefer existing components over new implementations
      existing_components:
        - Button
        - Card
        - Modal
        - Input
        - Select
      penalty_for_reinvention: -0.3

    - type: naming_convention
      pattern: "^[A-Z][a-zA-Z]+$"  # PascalCase

    - type: file_structure
      expected:
        - "{Component}.tsx"
        - "{Component}.test.tsx"
        - "index.ts"

    - type: prop_patterns
      conventions:
        - "on{Event} for callbacks"
        - "is{State} for booleans"
        - "className for styling"
```

### 4.8 Critic Aggregation

```typescript
interface CriticResult {
  critic: string;
  score: number;        // 0.0 - 1.0
  weight: number;
  passed: boolean;
  details: {
    checks: CheckResult[];
    suggestions: string[];
  };
}

interface VerdictResult {
  passed: boolean;
  score: number;         // Weighted average
  critics: CriticResult[];
  blockers: string[];    // Critical failures
  suggestions: string[]; // Improvement hints
}

function aggregateVerdict(results: CriticResult[]): VerdictResult {
  // Any critical failure = instant fail
  const blockers = results
    .filter(r => r.score === 0 && r.weight > 0.15)
    .map(r => `${r.critic}: ${r.details.suggestions[0]}`);

  if (blockers.length > 0) {
    return { passed: false, score: 0, critics: results, blockers, suggestions: [] };
  }

  // Weighted average
  const totalWeight = results.reduce((sum, r) => sum + r.weight, 0);
  const score = results.reduce((sum, r) => sum + r.score * r.weight, 0) / totalWeight;

  const passed = score >= 0.7 && results.every(r => r.score >= 0.5);

  return { passed, score, critics: results, blockers: [], suggestions: collectSuggestions(results) };
}
```

---

## 5. UI Genome System

Genomes encode design parameters that can be evolved.

### 5.1 Genome Schema

```yaml
# fab/genomes/ui/cyntra_dark_v001.yaml
meta:
  id: cyntra_dark_v001
  version: 1
  parent: null
  created: 2026-01-11T00:00:00Z
  fitness:
    score: 0.82
    generation: 5
    evaluated_at: 2026-01-11T12:00:00Z

# Color System
colors:
  mode: hsl  # hsl | oklch | rgb

  primary:
    h: 220
    s: 90
    l: 56

  secondary:
    h: 280
    s: 65
    l: 52

  accent:
    h: 160
    s: 80
    l: 45

  semantic:
    success: { h: 142, s: 71, l: 45 }
    warning: { h: 38, s: 92, l: 50 }
    error: { h: 0, s: 84, l: 60 }
    info: { h: 200, s: 80, l: 50 }

  neutral:
    background: { h: 220, s: 15, l: 8 }
    surface: { h: 220, s: 12, l: 12 }
    border: { h: 220, s: 10, l: 20 }
    text_primary: { h: 220, s: 10, l: 90 }
    text_secondary: { h: 220, s: 8, l: 60 }
    text_muted: { h: 220, s: 5, l: 40 }

# Typography
typography:
  families:
    mono: "JetBrains Mono"
    sans: "Space Grotesk"
    display: "Space Grotesk"

  scale:
    ratio: 1.25  # Major third
    base: 14

  weights:
    normal: 400
    medium: 500
    semibold: 600
    bold: 700

  line_heights:
    tight: 1.2
    normal: 1.5
    relaxed: 1.75

# Spacing
spacing:
  unit: 4
  scale: [0, 1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64]
  density: comfortable  # compact | comfortable | spacious

# Borders
borders:
  radius:
    none: 0
    sm: 4
    md: 6
    lg: 8
    xl: 12
    full: 9999
  width:
    thin: 1
    medium: 2

# Shadows
shadows:
  enabled: true
  color: { h: 220, s: 50, l: 5, a: 0.5 }

  levels:
    sm: "0 1px 2px"
    md: "0 4px 6px"
    lg: "0 10px 15px"
    xl: "0 20px 25px"

# Motion
motion:
  duration:
    instant: 0
    fast: 100
    normal: 200
    slow: 300
    slower: 500

  easing:
    default: "cubic-bezier(0.4, 0, 0.2, 1)"
    in: "cubic-bezier(0.4, 0, 1, 1)"
    out: "cubic-bezier(0, 0, 0.2, 1)"
    bounce: "cubic-bezier(0.34, 1.56, 0.64, 1)"

# Effects
effects:
  glow:
    enabled: true
    color: primary
    intensity: 0.3

  backdrop_blur:
    enabled: true
    amount: 12

  ambient_animation:
    enabled: true
    type: "pcb-traces"  # pcb-traces | particles | gradient
    intensity: 0.5

# Layout
layout:
  max_content_width: 1200
  sidebar_width: 240
  header_height: 48

  breakpoints:
    sm: 640
    md: 768
    lg: 1024
    xl: 1280
    2xl: 1536
```

### 5.2 Mutation Operators

```typescript
interface MutationOperator {
  name: string;
  target: string;           // JSON path in genome
  probability: number;      // 0.0 - 1.0
  apply(value: any): any;
}

const operators: MutationOperator[] = [
  // Color mutations
  {
    name: 'shift_hue',
    target: 'colors.*.h',
    probability: 0.3,
    apply: (h) => (h + randomInt(-30, 30) + 360) % 360
  },
  {
    name: 'adjust_saturation',
    target: 'colors.*.s',
    probability: 0.2,
    apply: (s) => clamp(s + randomInt(-15, 15), 0, 100)
  },
  {
    name: 'adjust_lightness',
    target: 'colors.*.l',
    probability: 0.2,
    apply: (l) => clamp(l + randomInt(-10, 10), 0, 100)
  },

  // Typography mutations
  {
    name: 'swap_font_family',
    target: 'typography.families.sans',
    probability: 0.1,
    apply: () => randomChoice([
      'Space Grotesk',
      'Inter',
      'Geist',
      'IBM Plex Sans',
      'Outfit',
      'Instrument Sans'
    ])
  },
  {
    name: 'adjust_type_scale',
    target: 'typography.scale.ratio',
    probability: 0.15,
    apply: (r) => randomChoice([1.125, 1.2, 1.25, 1.333, 1.414, 1.5])
  },

  // Spacing mutations
  {
    name: 'change_density',
    target: 'spacing.density',
    probability: 0.1,
    apply: () => randomChoice(['compact', 'comfortable', 'spacious'])
  },
  {
    name: 'adjust_base_unit',
    target: 'spacing.unit',
    probability: 0.1,
    apply: () => randomChoice([3, 4, 5, 6])
  },

  // Border mutations
  {
    name: 'adjust_radius',
    target: 'borders.radius.md',
    probability: 0.2,
    apply: () => randomChoice([0, 2, 4, 6, 8, 12, 16])
  },

  // Effect mutations
  {
    name: 'toggle_glow',
    target: 'effects.glow.enabled',
    probability: 0.1,
    apply: (v) => !v
  },
  {
    name: 'toggle_blur',
    target: 'effects.backdrop_blur.enabled',
    probability: 0.1,
    apply: (v) => !v
  }
];
```

### 5.3 Crossover

```typescript
function crossover(parent1: Genome, parent2: Genome): Genome {
  const child: Genome = {
    meta: {
      id: generateId(),
      parent: `${parent1.meta.id}×${parent2.meta.id}`,
      version: 1,
      created: new Date().toISOString()
    }
  };

  // Uniform crossover with section preference
  const sections = ['colors', 'typography', 'spacing', 'borders', 'motion', 'effects'];

  for (const section of sections) {
    // 50% chance to take from each parent, but keep sections intact
    child[section] = Math.random() < 0.5
      ? deepClone(parent1[section])
      : deepClone(parent2[section]);
  }

  return child;
}
```

---

## 6. Evolution Controller

Manages the population of UI variants and drives evolution.

### 6.1 Evolution Algorithm

```typescript
interface EvolutionConfig {
  population_size: number;      // e.g., 8
  elite_count: number;          // e.g., 2 (preserved without mutation)
  mutation_rate: number;        // e.g., 0.3
  crossover_rate: number;       // e.g., 0.7
  max_generations: number;      // e.g., 20
  convergence_threshold: number; // e.g., 0.02 (stop if improvement < this)
}

class UIEvolutionController {
  private population: Genome[];
  private paretoFrontier: ParetoPoint[];

  async evolve(spec: ComponentSpec, config: EvolutionConfig): Promise<Genome> {
    // Initialize population
    this.population = await this.initializePopulation(config.population_size);

    for (let gen = 0; gen < config.max_generations; gen++) {
      // Generate UI variants from each genome
      const variants = await Promise.all(
        this.population.map(g => this.generateUI(spec, g))
      );

      // Build and capture
      const renders = await Promise.all(
        variants.map(v => this.buildAndCapture(v))
      );

      // Evaluate with all critics
      const scores = await Promise.all(
        renders.map(r => this.evaluateAll(r))
      );

      // Update fitness in genomes
      this.population.forEach((g, i) => {
        g.meta.fitness = {
          score: scores[i].overall,
          generation: gen,
          evaluated_at: new Date().toISOString()
        };
      });

      // Update Pareto frontier
      this.updateParetoFrontier(this.population, scores);

      // Check convergence
      if (this.hasConverged(config.convergence_threshold)) {
        break;
      }

      // Selection
      const elite = this.selectElite(config.elite_count);
      const parents = this.selectParents(config.population_size - config.elite_count);

      // Create next generation
      const offspring = this.reproduce(parents, config);
      this.population = [...elite, ...offspring];
    }

    return this.getBestGenome();
  }

  private updateParetoFrontier(genomes: Genome[], scores: Score[]) {
    // Multi-objective: aesthetics, performance, accessibility
    const points = genomes.map((g, i) => ({
      genome: g,
      aesthetics: scores[i].aesthetic,
      performance: scores[i].performance,
      accessibility: scores[i].accessibility
    }));

    // Keep only non-dominated points
    this.paretoFrontier = points.filter(p =>
      !points.some(q => this.dominates(q, p))
    );
  }

  private dominates(a: ParetoPoint, b: ParetoPoint): boolean {
    // a dominates b if a is >= in all objectives and > in at least one
    const dominated =
      a.aesthetics >= b.aesthetics &&
      a.performance >= b.performance &&
      a.accessibility >= b.accessibility &&
      (a.aesthetics > b.aesthetics ||
       a.performance > b.performance ||
       a.accessibility > b.accessibility);
    return dominated;
  }
}
```

### 6.2 Fitness Landscape

```
                    High Aesthetics
                          ▲
                          │
                     ★────┼────★ ← Pareto frontier
                    /     │     \
                   /      │      \
                  ★───────┼───────★
                 /        │        \
                /         │         \
               /          │          \
    High ◀────┼───────────┼───────────┼────▶ High
    Perf      │           │           │      A11y
              │           │           │
              │           │           │
              │           ▼           │
                   Low Aesthetics

★ = Genome on Pareto frontier (non-dominated)
```

### 6.3 Human Feedback Integration

```typescript
interface FeedbackEvent {
  genome_id: string;
  component: string;
  action: 'like' | 'dislike' | 'prefer';
  comparison_id?: string;  // For A/B preference
  timestamp: string;
}

class PreferenceLearner {
  private feedbackHistory: FeedbackEvent[] = [];

  recordFeedback(event: FeedbackEvent) {
    this.feedbackHistory.push(event);
    this.updatePreferenceModel();
  }

  async getPreferenceScore(genome: Genome): Promise<number> {
    // Use feedback history to predict user preference
    // Could be simple heuristics or trained model

    const features = this.extractFeatures(genome);
    return this.model.predict(features);
  }

  private updatePreferenceModel() {
    // Retrain on new feedback
    // Start with simple weighted averaging
    // Graduate to learned embeddings
  }
}
```

---

## 7. Kernel Integration

The UI-Fab loop integrates with the Cyntra kernel for orchestration.

### 7.1 Bead Type

```yaml
# New bead type for UI work
bead:
  id: ui-component-kernel-dashboard
  type: ui-component
  title: "Create kernel monitoring dashboard"
  description: |
    Build a dashboard view for monitoring Cyntra kernel operations.
    Should display:
    - Active jobs with progress
    - Issue queue with filtering
    - Workcell status constellation
    - Event log stream

  tags: [ui, dashboard, kernel]

  dk_risk: medium
  dk_size: L
  dk_tool_hint: claude  # Use Claude for UI generation

  ui_spec:
    genome: cyntra_dark_v001
    component_type: view
    routes: ["/kernel", "/kernel/:issueId"]

  acceptance:
    gates:
      - ui_quality_v001     # Existing gate
      - ui_aesthetic_v001   # New aesthetic gate
```

### 7.2 Routing Rules

```yaml
# .cyntra/config.yaml additions
routing:
  - match:
      type: ui-component
    toolchain: claude

    gates:
      - ui_quality_v001
      - ui_aesthetic_v001

    speculation:
      enabled: true
      variants: 3  # Generate 3 design variants
      selection: pareto  # Pick from Pareto frontier

    repair:
      max_iterations: 3
      strategy: targeted  # Use critic feedback for fixes
```

### 7.3 Verification Flow

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Kernel    │────▶│  Workcell   │────▶│   Build     │
│  Scheduler  │     │  (Claude)   │     │   Gate      │
└─────────────┘     └─────────────┘     └──────┬──────┘
                                               │
                                          Pass │ Fail → Repair
                                               ▼
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Accept    │◀────│   UI-Fab    │◀────│   Render    │
│   Patch     │     │   Critics   │     │   Harness   │
└─────────────┘     └─────────────┘     └─────────────┘
```

---

## 8. Implementation Phases

### Phase 1: Screenshot Infrastructure (Week 1)

**Goal**: Capture evaluable UI representations

**Deliverables**:
- [ ] `fab-ui-render` CLI command
- [ ] Playwright integration with Storybook
- [ ] Multi-viewport capture matrix
- [ ] State simulation framework
- [ ] Output manifest schema

**Success Criteria**:
```bash
fab-ui-render --stories "Button/*" --viewports mobile,desktop
# Produces: .cyntra/ui-renders/components/Button/...
```

### Phase 2: Visual Critics (Week 2)

**Goal**: Implement first three critics

**Deliverables**:
- [ ] Functional critic (tests, console errors)
- [ ] Accessibility critic (axe-core integration)
- [ ] Visual critic (token compliance)
- [ ] Critic aggregation framework
- [ ] Gate configuration schema

**Success Criteria**:
```bash
fab-ui-gate --config fab/gates/ui_visual_v001.yaml --renders .cyntra/ui-renders/
# Produces: verdict JSON with pass/fail + scores
```

### Phase 3: Aesthetic Critic (Week 3)

**Goal**: VLM-based aesthetic evaluation

**Deliverables**:
- [ ] Claude Vision integration
- [ ] Anti-slop prompt engineering
- [ ] Reference library curation
- [ ] CLIP embedding similarity
- [ ] Consistency critic

**Success Criteria**:
```bash
fab-ui-aesthetic --screenshot button-primary.png
# Returns: { "overall": 7.2, "dimensions": {...}, "suggestions": [...] }
```

### Phase 4: Genome System (Week 4)

**Goal**: Evolvable design parameters

**Deliverables**:
- [ ] Genome schema (YAML)
- [ ] Token generator (genome → CSS variables)
- [ ] Mutation operators
- [ ] Crossover function
- [ ] Lineage tracking

**Success Criteria**:
```bash
fab-ui-mutate --genome cyntra_dark_v001.yaml --output cyntra_dark_v002.yaml
# Produces: mutated genome with tracked lineage
```

### Phase 5: Evolution Controller (Week 5-6)

**Goal**: Automated design evolution

**Deliverables**:
- [ ] Population manager
- [ ] Fitness evaluation pipeline
- [ ] Pareto frontier tracking
- [ ] Selection algorithms
- [ ] Convergence detection

**Success Criteria**:
```bash
fab-ui-evolve --spec "dashboard with job list" --generations 10
# Produces: best genome + Pareto frontier + evolution log
```

### Phase 6: Kernel Integration (Week 7-8)

**Goal**: End-to-end automation

**Deliverables**:
- [ ] `ui-component` bead type
- [ ] Routing rules for UI work
- [ ] Speculation with variants
- [ ] Repair loop integration
- [ ] Human feedback hooks

**Success Criteria**:
```bash
cyntra run --once
# Processes UI beads through full fab loop
```

---

## 9. Schemas

### 9.1 Render Manifest

```json
{
  "$schema": "https://cyntra.dev/schemas/ui-render-manifest.json",
  "version": "1.0.0",
  "created": "2026-01-11T12:00:00Z",
  "config": {
    "mode": "storybook",
    "viewports": ["mobile", "desktop"],
    "states": ["default", "hover", "active"]
  },
  "captures": [
    {
      "component": "Button",
      "story": "Primary",
      "viewport": "desktop",
      "state": "default",
      "path": "components/Button/Primary/desktop-default.png",
      "hash": "sha256:abc123...",
      "dimensions": { "width": 1440, "height": 900 }
    }
  ],
  "errors": [],
  "duration_ms": 12500
}
```

### 9.2 Critic Report

```json
{
  "$schema": "https://cyntra.dev/schemas/ui-critic-report.json",
  "version": "1.0.0",
  "created": "2026-01-11T12:00:00Z",
  "component": "KernelView",
  "renders": ["desktop-typical.png", "mobile-typical.png"],
  "critics": {
    "functional": {
      "score": 1.0,
      "weight": 0.25,
      "passed": true,
      "checks": [
        { "name": "unit_tests", "passed": true, "details": "42/42 passed" },
        { "name": "console_errors", "passed": true, "details": "0 errors" }
      ]
    },
    "accessibility": {
      "score": 0.85,
      "weight": 0.20,
      "passed": true,
      "checks": [
        { "name": "color_contrast", "passed": true },
        { "name": "focus_visible", "passed": false, "details": "Missing on 2 buttons" }
      ],
      "suggestions": ["Add focus-visible styles to action buttons"]
    },
    "aesthetic": {
      "score": 0.72,
      "weight": 0.15,
      "passed": true,
      "dimensions": {
        "visual_hierarchy": 8,
        "color_harmony": 7,
        "typography": 8,
        "spacing": 7,
        "originality": 6,
        "emotional_impact": 7
      },
      "suggestions": ["Consider more distinctive color accents"]
    }
  },
  "verdict": {
    "passed": true,
    "score": 0.84,
    "blockers": [],
    "suggestions": [
      "Add focus-visible styles to action buttons",
      "Consider more distinctive color accents"
    ]
  }
}
```

### 9.3 Evolution Log

```json
{
  "$schema": "https://cyntra.dev/schemas/ui-evolution-log.json",
  "version": "1.0.0",
  "run_id": "evo-20260111-001",
  "spec": "kernel monitoring dashboard",
  "config": {
    "population_size": 8,
    "max_generations": 20,
    "mutation_rate": 0.3
  },
  "generations": [
    {
      "number": 0,
      "population": [
        { "genome_id": "gen0-001", "fitness": 0.65 },
        { "genome_id": "gen0-002", "fitness": 0.58 }
      ],
      "best_fitness": 0.65,
      "pareto_size": 3
    },
    {
      "number": 1,
      "population": [...],
      "best_fitness": 0.71,
      "pareto_size": 4,
      "mutations_applied": 12,
      "crossovers": 3
    }
  ],
  "result": {
    "best_genome": "gen15-003",
    "final_fitness": 0.87,
    "generations_run": 16,
    "converged": true,
    "pareto_frontier": [
      { "genome_id": "gen15-003", "aesthetics": 0.85, "performance": 0.92, "accessibility": 0.88 },
      { "genome_id": "gen14-007", "aesthetics": 0.91, "performance": 0.78, "accessibility": 0.85 }
    ]
  }
}
```

---

## 10. CLI Reference

### 10.1 fab-ui-render

Capture UI screenshots for evaluation.

```bash
# Capture all Storybook stories
fab-ui-render --stories --output .cyntra/ui-renders/

# Capture specific stories
fab-ui-render --stories "Button/*,Card/*" --viewports mobile,desktop

# Capture running app routes
fab-ui-render --app http://localhost:1420 --routes /kernel,/projects

# Capture with state simulation
fab-ui-render --stories "KernelView" --states empty,loading,typical,stress

# Diff against baseline
fab-ui-render --stories --baseline .cyntra/ui-baseline/ --diff
```

### 10.2 fab-ui-gate

Run UI quality gate evaluation.

```bash
# Run gate on renders
fab-ui-gate --config fab/gates/ui_aesthetic_v001.yaml --renders .cyntra/ui-renders/

# Run gate on specific component
fab-ui-gate --component Button --renders .cyntra/ui-renders/components/Button/

# Output detailed report
fab-ui-gate --config fab/gates/ui_aesthetic_v001.yaml --output report.json --verbose
```

### 10.3 fab-ui-aesthetic

Evaluate aesthetic quality with VLM.

```bash
# Score single screenshot
fab-ui-aesthetic --screenshot button.png

# Score with reference comparison
fab-ui-aesthetic --screenshot dashboard.png --references fab/references/ui/

# Batch evaluation
fab-ui-aesthetic --renders .cyntra/ui-renders/ --output scores.json
```

### 10.4 fab-ui-evolve

Run evolutionary design optimization.

```bash
# Evolve from spec
fab-ui-evolve --spec "dashboard with job monitoring" --generations 10

# Evolve from existing component
fab-ui-evolve --component KernelView --generations 5 --population 8

# Continue from checkpoint
fab-ui-evolve --checkpoint .cyntra/evolution/run-001/ --generations 10

# With custom genome seed
fab-ui-evolve --spec "..." --seed-genome fab/genomes/ui/cyntra_dark_v001.yaml
```

### 10.5 fab-ui-genome

Manage UI genomes.

```bash
# Validate genome
fab-ui-genome validate fab/genomes/ui/cyntra_dark_v001.yaml

# Generate CSS from genome
fab-ui-genome compile fab/genomes/ui/cyntra_dark_v001.yaml --output tokens.css

# Mutate genome
fab-ui-genome mutate cyntra_dark_v001.yaml --output cyntra_dark_v002.yaml

# Crossover two genomes
fab-ui-genome crossover parent1.yaml parent2.yaml --output child.yaml

# Show lineage
fab-ui-genome lineage cyntra_dark_v015.yaml
```

---

## Appendix A: Anti-Slop Guidelines

### A.1 Common AI UI Patterns to Avoid

| Pattern | Problem | Alternative |
|---------|---------|-------------|
| Purple gradients on white | Overused, low-effort | Commit to dark or light, use brand colors |
| Inter/Roboto fonts | Generic, default | Distinctive fonts (JetBrains, Space Grotesk) |
| Evenly spaced cards | Template-like | Varied layouts, asymmetric grids |
| Rainbow button gradients | Unprofessional | Solid colors with subtle states |
| Generic icons | No personality | Custom or carefully curated icons |
| Drop shadows everywhere | Cluttered | Subtle, purposeful elevation |
| Rounded everything | Soft, unfocused | Mix of sharp and rounded |

### A.2 Distinctive Design Strategies

1. **Commit to an aesthetic**: Dark mode + neon accents, or brutalist minimalism
2. **Use asymmetry**: Break the grid intentionally
3. **Limit the palette**: 2-3 colors max, with purpose
4. **Typography as personality**: Display fonts for headers, mono for data
5. **Motion with meaning**: Animations that communicate, not decorate
6. **Density as feature**: Information-rich for power users

---

## Appendix B: Reference UI Library

Curated exemplar interfaces for style reference:

| Name | Style | Use For |
|------|-------|---------|
| Linear | Minimal, dense, keyboard-first | Developer tools |
| Figma | Clean, tool-focused | Design applications |
| Raycast | Dark, efficient, command-driven | Utilities |
| Stripe | Refined, data-rich | Dashboards |
| Vercel | Bold typography, dramatic | Marketing-adjacent |
| Notion | Calm, content-focused | Document apps |
| Discord | Playful, social | Community features |
| VS Code | Utilitarian, customizable | IDEs |

---

## Changelog

- **v0.1.0** (2026-01-11): Initial draft
