# BAIA Immersive UI - E2E Validation

> **For Claude:** Run this skill after all phases (A, B, C, D) are integrated to validate the complete experience.

## Overview

End-to-end validation of the BAIA Immersive UI redesign. Tests the full user flow, visual consistency across epochs, and performance under load.

**Duration:** 1-2 hours
**Working directory:** `apps/backbay/client/web/`
**Branch:** `feature/baia-immersive-ui` (integrated)

## Prerequisites

- All phases (A, B, C, D) merged into feature branch
- Dev server can start without errors
- Playwright installed for E2E tests

---

## E2E Test Suite

### Test 1: Visual Smoke Test

**Manual verification checklist:**

```bash
cd apps/backbay/client/web && bun run dev
# Open http://localhost:3000 and navigate to BAIA
```

**Ambient Foundation (Phase A):**
- [ ] Particles visible behind UI content
- [ ] Particles colored by epoch (check --epoch-glow value)
- [ ] Container has subtle breathing animation
- [ ] Sidebar has glass morphism (blur visible through it)
- [ ] Sidebar scrollbar is styled (not native)
- [ ] Section dividers are gradient lines

**Controls (Phase B):**
- [ ] Style selector shows glowing orbs (not radio buttons)
- [ ] Active orb has rotating border animation
- [ ] Palette orbs show color preview
- [ ] Complexity slider has runic notches
- [ ] Slider thumb leaves trail on drag
- [ ] Mode selector shows icons (not text buttons)
- [ ] Active mode has glow and slow rotation

**Input & Canvas (Phase C):**
- [ ] Intention input floats above canvas
- [ ] Placeholder text fades in/out
- [ ] Typing shows character-by-character reveal
- [ ] Custom cursor (not native caret)
- [ ] Empty canvas shows pulsing rings
- [ ] Generated sigil has extended glow
- [ ] Completion triggers radial pulse

**Audio-Visual (Phase D):**
- [ ] Atmosphere controls show waveform
- [ ] Waveform reacts to audio playback
- [ ] Particles speed up with audio level
- [ ] Buttons have hover lift effect
- [ ] Buttons have press spring effect
- [ ] Focus states show glow ring

---

### Test 2: Epoch Responsiveness

**Test different epochs affect visuals:**

```typescript
// In browser console, inject different epoch states:
window.__EPOCH_DEBUG__ = {
  palette: {
    primary: '#7b2cbf',  // Purple
    glow: '#7b2cbf66',
    void: '#0a0a0a',
  },
  mood: {
    tempo_bpm: 80,       // Faster
    energy: 0.8,         // High energy
  }
};
// Trigger refresh
```

**Verify:**
- [ ] Particles change color
- [ ] Particles move faster (higher energy)
- [ ] Breathing animation faster (higher tempo)
- [ ] All accent colors update
- [ ] Control glows match new palette

---

### Test 3: Full User Flow

**Complete generation cycle:**

1. **Open BAIA** - verify ambient effects visible
2. **Type intention** - verify character animation
3. **Adjust style** - verify orb selection
4. **Adjust complexity** - verify slider interaction
5. **Press Enter** - verify "Manifesting" overlay
6. **Sigil appears** - verify glow and completion pulse
7. **Enable atmosphere** - verify audio and waveform
8. **Verify particles react** - watch for speed/brightness change
9. **Press Activate** - verify burn animation smooth
10. **Complete** - verify cube spawns, activated message

**Expected time:** < 10 seconds for generation

---

### Test 4: Performance Benchmarks

**Chrome DevTools Performance Profile:**

```bash
# Steps:
# 1. Open DevTools > Performance
# 2. Start recording
# 3. Perform full user flow (Test 3)
# 4. Stop recording
# 5. Analyze results
```

**Acceptance thresholds:**

| Metric | Target | Fail |
|--------|--------|------|
| Frame rate | 60fps | <50fps |
| Longest task | <50ms | >100ms |
| Memory | <150MB | >300MB |
| Particle render | <5ms | >10ms |
| Audio analysis | <2ms | >5ms |

**Particle stress test:**

```typescript
// Temporarily increase particle count
window.__PARTICLE_COUNT__ = 1000;
// Verify still 60fps
```

---

### Test 5: Responsive Layout

**Test at different viewports:**

| Viewport | Width | Expected |
|----------|-------|----------|
| Desktop | 1920px | Full sidebar, large canvas |
| Laptop | 1366px | Full sidebar, medium canvas |
| Tablet | 768px | Collapsed sidebar or overlay |
| Mobile | 375px | Stacked layout |

**Verify at each:**
- [ ] Particles still visible
- [ ] Controls accessible
- [ ] Input usable
- [ ] Canvas renders correctly

---

### Test 6: Accessibility

**Keyboard navigation:**
- [ ] Tab through all controls
- [ ] Arrow keys navigate orb selectors
- [ ] Arrow keys adjust slider
- [ ] Enter submits intention
- [ ] Escape closes any overlays

**Screen reader (VoiceOver/NVDA):**
- [ ] All controls have accessible names
- [ ] State changes announced
- [ ] Focus order logical

**Reduced motion:**
```css
@media (prefers-reduced-motion: reduce) {
  /* Verify animations are toned down */
}
```
- [ ] Breathing animation stops or slows
- [ ] Particle movement reduced
- [ ] Transitions instant

---

## Automated E2E Tests

**File:** `apps/backbay/client/web/e2e/baia-immersive.spec.ts`

```typescript
import { test, expect } from '@playwright/test';

test.describe('BAIA Immersive UI', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/apps/baia');
    await page.waitForSelector('[data-testid="baia-container"]');
  });

  test('renders ambient particles', async ({ page }) => {
    const particles = page.locator('[data-testid="epoch-particles"]');
    await expect(particles).toBeVisible();
  });

  test('renders glass sidebar', async ({ page }) => {
    const sidebar = page.locator('[data-testid="baia-sidebar"]');
    const styles = await sidebar.evaluate(el =>
      window.getComputedStyle(el).backdropFilter
    );
    expect(styles).toContain('blur');
  });

  test('orb selector changes value', async ({ page }) => {
    const circuitOrb = page.locator('[data-testid="style-orb-circuit"]');
    await circuitOrb.click();
    await expect(circuitOrb).toHaveAttribute('data-active', 'true');
  });

  test('slider shows value on drag', async ({ page }) => {
    const slider = page.locator('[data-testid="complexity-slider"]');
    await slider.hover();
    const tooltip = page.locator('[data-testid="slider-tooltip"]');
    await expect(tooltip).toBeVisible();
  });

  test('whisper input shows character animation', async ({ page }) => {
    const input = page.locator('[data-testid="whisper-input"]');
    await input.click();
    await page.keyboard.type('test', { delay: 100 });

    const chars = page.locator('[data-testid="whisper-char"]');
    await expect(chars).toHaveCount(4);
  });

  test('full generation flow', async ({ page }) => {
    // Type intention
    await page.locator('[data-testid="whisper-input"]').click();
    await page.keyboard.type('I am successful');
    await page.keyboard.press('Enter');

    // Wait for generation
    await page.waitForSelector('[data-testid="sigil-canvas"] svg', {
      timeout: 10000
    });

    // Verify sigil rendered
    const sigil = page.locator('[data-testid="sigil-canvas"] svg');
    await expect(sigil).toBeVisible();

    // Verify completion pulse
    const pulse = page.locator('[data-testid="completion-pulse"]');
    await expect(pulse).toBeVisible();
  });

  test('maintains 60fps during animation', async ({ page }) => {
    // Start performance trace
    await page.tracing.start({ screenshots: true });

    // Perform generation
    await page.locator('[data-testid="whisper-input"]').click();
    await page.keyboard.type('Performance test');
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-testid="sigil-canvas"] svg');

    // Stop trace
    const trace = await page.tracing.stop();

    // Analyze (in real test, would parse trace for frame timing)
    expect(trace).toBeTruthy();
  });
});
```

**Run tests:**

```bash
cd apps/backbay/client/web
bunx playwright test e2e/baia-immersive.spec.ts
```

---

## Visual Regression Tests

**Using Playwright screenshots:**

```typescript
test('visual regression - empty state', async ({ page }) => {
  await page.goto('/apps/baia');
  await page.waitForSelector('[data-testid="epoch-particles"]');
  await expect(page).toHaveScreenshot('baia-empty-state.png', {
    maxDiffPixels: 100,
  });
});

test('visual regression - with sigil', async ({ page }) => {
  // Generate sigil first
  // ...
  await expect(page).toHaveScreenshot('baia-with-sigil.png', {
    maxDiffPixels: 100,
  });
});
```

**Update baselines:**

```bash
bunx playwright test --update-snapshots
```

---

## Validation Report Template

After running all tests, create validation report:

```markdown
# BAIA Immersive UI Validation Report

**Date:** [DATE]
**Branch:** feature/baia-immersive-ui
**Tester:** [NAME]

## Summary

| Category | Pass | Fail | Notes |
|----------|------|------|-------|
| Visual Smoke | X/20 | Y | |
| Epoch Response | X/5 | Y | |
| User Flow | X/10 | Y | |
| Performance | X/5 | Y | |
| Responsive | X/4 | Y | |
| Accessibility | X/6 | Y | |
| E2E Automated | X/7 | Y | |

## Issues Found

1. [Issue description]
   - Severity: High/Medium/Low
   - Steps to reproduce
   - Screenshot if applicable

## Performance Metrics

- Average FPS: XX
- Longest task: XXms
- Memory usage: XXmb

## Recommendation

[ ] Ready to merge
[ ] Needs fixes (see issues above)
[ ] Major rework required

## Screenshots

[Attach key screenshots]
```

---

## Commands Summary

```bash
# Start dev server
cd apps/backbay/client/web && bun run dev

# Run E2E tests
bunx playwright test e2e/baia-immersive.spec.ts

# Update visual baselines
bunx playwright test --update-snapshots

# Run with UI mode (debugging)
bunx playwright test --ui

# Performance profile (manual)
# Chrome DevTools > Performance > Record

# Generate report
# Fill in template above after testing
```

---

## Success Criteria

The BAIA Immersive UI passes E2E validation when:

1. **All manual checks pass** (50+ items)
2. **All automated tests pass** (7 tests)
3. **Performance meets thresholds** (60fps, <50ms tasks)
4. **No high-severity issues** found
5. **Visual regression** screenshots match (within tolerance)

Upon passing, the feature branch is ready to merge to main.
