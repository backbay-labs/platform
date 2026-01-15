# UI Quality System

A comprehensive quality testing and feedback system for the Cyntra Mission Control desktop app, inspired by the fab gate architecture.

## Overview

The UI Quality System provides multi-signal quality gates to ensure high standards for:
- **Aesthetics**: Visual quality, design coherence, brand consistency
- **Utility**: Functionality, user interaction patterns
- **Accessibility**: WCAG compliance, keyboard navigation, screen reader support
- **Performance**: Bundle size, render time, memory usage

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    UI QUALITY GATE                          │
├─────────────────────────────────────────────────────────────┤
│  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌──────────┐ │
│  │ TypeCheck  │ │   Lint     │ │   Test     │ │  Bundle  │ │
│  │   (0.20)   │ │   (0.20)   │ │   (0.35)   │ │  (0.25)  │ │
│  └─────┬──────┘ └─────┬──────┘ └─────┬──────┘ └────┬─────┘ │
│        │              │              │              │       │
│  TypeScript    Design Tokens    Vitest +      Size-Limit   │
│    Strict        ESLint         Axe-Core       500kB JS    │
│                                                 50kB CSS   │
├─────────────────────────────────────────────────────────────┤
│                    AESTHETIC LAYER                          │
│  ┌──────────────────┐  ┌──────────────────────────────────┐ │
│  │ Screenshot       │  │ CLIP/VLM Critics                 │ │
│  │ Capture Pipeline │→ │ • Aesthetic Scoring              │ │
│  │ (Playwright)     │  │ • Design Coherence               │ │
│  └──────────────────┘  │ • Color Harmony                  │ │
│                        └──────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

## Quick Start

```bash
# Run the full quality gate
bun run ui-gate

# Run individual critics
bun run typecheck      # TypeScript
bun run lint           # ESLint + design tokens
bun run test -- --run  # Unit + A11y tests
bun run build && node scripts/bundle-report.js  # Bundle size

# Run aesthetic evaluation (requires Storybook running)
bun run storybook &
bun run aesthetic:capture
bun run aesthetic:evaluate
```

## Components

### Phase 1: Foundation

#### 1.1 Accessibility Testing (vitest-axe)
- Automated WCAG 2.1 compliance checking
- Integrated into component tests
- Location: `src/test/a11y.ts`

```tsx
import { testA11y } from "@/test/a11y";

it("has no a11y violations", async () => {
  const result = render(<Button>Click me</Button>);
  await testA11y(result);
});
```

#### 1.2 Design Token Enforcement (ESLint)
- Custom ESLint rules forbid hardcoded colors/spacing
- Location: `eslint-plugins/design-tokens.js`

Rules:
- `design-tokens/no-hardcoded-colors`: Forbid raw color values
- `design-tokens/no-hardcoded-spacing`: Forbid raw px values in spacing
- `design-tokens/no-hardcoded-typography`: Forbid raw font sizes

#### 1.3 Bundle Size Checks
- Size-limit configuration for JS/CSS budgets
- Custom report generator
- Location: `scripts/bundle-report.js`

Limits:
- JavaScript: 500 kB (gzipped)
- CSS: 50 kB (gzipped)
- Total: 600 kB (gzipped)

### Phase 2: Visual Layer

#### 2.1 Storybook
- Component documentation and development
- Design token showcase
- Location: `.storybook/`

```bash
bun run storybook        # Development server
bun run storybook:build  # Static build
```

#### 2.2 Visual Regression Testing
- Playwright-based screenshot comparison
- Baseline management
- Location: `src/test/visual.ts`

```bash
bun run test:visual         # Run visual tests
bun run test:visual:update  # Update baselines
```

#### 2.3 Component Documentation
- MDX documentation in Storybook
- Design system tokens reference
- Component guidelines

### Phase 3: Critic Integration

#### 3.1 UI Gate CLI
- Unified quality gate runner
- Weighted scoring (like fab gates)
- Location: `scripts/ui-gate.js`

```bash
bun run ui-gate              # Full gate
bun run ui-gate --json       # JSON output
bun run ui-gate --skip=lint  # Skip specific critics
```

Output:
```
═══════════════════════════════════════════════════════════
  UI QUALITY GATE
═══════════════════════════════════════════════════════════
Gate: ui_quality_v001 v1.0.0
Threshold: 80%

▶️  Running typecheck: TypeScript type checking
   ✅ PASSED (1234ms)

▶️  Running lint: ESLint with design token enforcement
   ⚠️  PARTIAL 90% (floor: 80%)

▶️  Running unit: Unit tests (including a11y)
   ✅ PASSED (5678ms)

▶️  Running bundle: Bundle size limits
   ✅ PASSED (2345ms)

═══════════════════════════════════════════════════════════
  GATE VERDICT
═══════════════════════════════════════════════════════════

  ✅ PASSED
  Score: 95.0% (threshold: 80%)
```

#### 3.2 CI Integration
- GitHub Actions workflow
- Per-critic detailed output
- Gate summary with artifacts
- Location: `.github/workflows/desktop-quality.yml`

#### 3.3 Repair Playbooks
- Debugging guides for common failures
- Location: `docs/repair-playbooks.md`

### Phase 4: LLM Aesthetic Critique

#### 4.1 Screenshot Capture Pipeline
- Automated Storybook screenshot capture
- Manifest generation for batch processing
- Location: `scripts/screenshot-capture.js`

```bash
bun run aesthetic:capture --stories=ui-button --max=10
```

#### 4.2 Aesthetic Scoring
- CLIP-based visual quality assessment
- Color harmony analysis
- Composition evaluation
- Location: `kernel/src/cyntra/critics/ui_aesthetic.py`

```python
from cyntra.critics.ui_aesthetic import UIAestheticCritic

critic = UIAestheticCritic(threshold=0.65, use_vlm=True)
result = critic.evaluate("screenshot.png")
print(f"Score: {result.score:.2f}")
```

#### 4.3 Design Coherence
- Cross-component consistency checking
- Color palette adherence
- Location: `kernel/src/cyntra/critics/design_coherence.py`

## Configuration

### Gate Configuration (in scripts/ui-gate.js)
```javascript
const GATE_CONFIG = {
  critics: {
    typecheck: { weight: 0.20 },
    lint: { weight: 0.20 },
    unit: { weight: 0.35 },
    bundle: { weight: 0.25 },
  },
  decision: {
    overall_pass_min: 0.80,
  },
};
```

### Design Tokens (src/styles/tokens.css)
All UI values should reference tokens:
- Colors: `var(--signal-active)`, `var(--text-primary)`
- Spacing: `var(--space-4)`, `var(--space-8)`
- Typography: `var(--text-sm)`, `var(--font-mono)`

## Workflow

### Development
1. Create component with stories
2. Add unit tests with a11y checks
3. Run `bun run ui-gate` locally
4. Fix any issues using repair playbooks

### CI/CD
1. Push triggers quality gate workflow
2. Each critic runs in parallel
3. Gate produces weighted verdict
4. Artifacts saved for debugging

### Aesthetic Review (Optional)
1. Start Storybook: `bun run storybook`
2. Capture screenshots: `bun run aesthetic:capture`
3. Run aesthetic evaluation: `bun run aesthetic:evaluate`
4. Review scores and VLM critique

## File Structure

```
apps/desktop/
├── .storybook/              # Storybook configuration
├── docs/
│   ├── repair-playbooks.md  # Debugging guides
│   └── ui-quality-system.md # This document
├── eslint-plugins/
│   └── design-tokens.js     # Custom ESLint rules
├── scripts/
│   ├── bundle-report.js     # Bundle size reporter
│   ├── screenshot-capture.js # Storybook screenshotter
│   └── ui-gate.js           # Quality gate CLI
├── src/
│   ├── components/ui/*.stories.tsx  # Component stories
│   ├── stories/             # Design system docs
│   └── test/
│       ├── a11y.ts          # A11y test utilities
│       └── visual.ts        # Visual test utilities
└── visual-snapshots/        # Baseline screenshots

kernel/src/cyntra/critics/
├── ui_aesthetic.py          # CLIP/VLM aesthetic critic
└── design_coherence.py      # Cross-component consistency
```
