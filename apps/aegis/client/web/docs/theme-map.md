# Theme Map: Nebula HUD System

> Audit of all theme-controlled surfaces, primitives, and ambient layers in Out-of-Scope.

## Core Surfaces

### 1. Shell Background
- **Location:** `apps/web/src/app/(shell)/layout.tsx`
- **Current Implementation:**
  - Fixed `bg-[#02040a]` base
  - Radial gradients: cyan-neon/8, fuchsia/6, rose/4
- **Theme Tokens Needed:**
  - `color.bg.body` – deep space base
  - `ambient.horizonGradient` – background gradient composition

### 2. Nebula Ripple
- **Location:** `apps/web/src/app/(shell)/layout.tsx` (inline component)
- **Current Implementation:**
  - Framer motion radial glow responding to `hudHoverActive`
  - Hard-coded `from-cyan-neon/[0.04]`, `from-fuchsia-500/[0.025]`
- **Theme Tokens Needed:**
  - `ambient.rippleColorPrimary`
  - `ambient.rippleColorSecondary`
  - `motion.ripple` timing

### 3. Dock System (FocusShelf, DockCapsules)
- **Location:** `apps/web/src/components/dock/DockSystem.tsx`
- **Current Implementation:**
  - Local `glass` object defining:
    - `glass.container`: `backdrop-blur-3xl bg-[#040810]/94`, cyan-neon/12 border
    - `glass.header`: gradient `from-white/[0.025] via-white/[0.015]`
    - `glass.card`: `bg-white/[0.015]`, white/4 border
    - `glass.hover`, `glass.active`: cyan-neon accent borders/shadows
  - `buttonGlow`: cyan-neon hover effects
  - `HoverGlow`, `AmbientGlow` helper components
- **Theme Tokens Needed:**
  - `glass.panelBg`, `glass.panelBorder`, `glass.panelBlur`
  - `glass.headerGradient`
  - `glass.cardBg`, `glass.cardBorder`
  - `color.accent.primary` (cyan-neon → sun/leaf in Solarpunk)
  - `elevation.softDrop`, `elevation.hudPanel`

### 4. Session Rail
- **Location:** `apps/web/src/components/layout/SessionRail.tsx`
- **Current Implementation:**
  - Same `glass` pattern as DockSystem
  - Cyan-neon ambient gradient above rail
- **Theme Tokens Needed:**
  - Same glass tokens as Dock
  - `elevation.hudRail`
  - `ambient.railGlow`

### 5. Sidebar
- **Location:** `packages/ui/src/components/ui/sidebar/`
- **Current Implementation:**
  - Uses CSS vars from globals.css (--sidebar, --sidebar-foreground, etc.)
- **Theme Tokens Needed:**
  - Already uses CSS vars; ensure theme override compatibility

### 6. Modals (NewMissionModal, etc.)
- **Location:** `apps/web/src/components/mission/NewMissionModal.tsx`
- **Current Implementation:**
  - Mix of `glass` utility class and custom gradients
- **Theme Tokens Needed:**
  - `glass.panelBg`, `elevation.modal`

---

## Core Primitives

### Buttons
- **GlowButton:** `packages/ui/src/components/atoms/GlowButton/`
  - Uses cyan-neon, magenta-neon variants
  - Theme: `color.accent.primary`, `color.accent.secondary`

### Toggles & Switches
- **ModeToggle:** `packages/ui/src/components/atoms/ModeToggle/`
  - Cycles dark/light/meditative themes
  - Uses `next-themes`
- **CalmModeToggle:** `packages/ui/src/components/atoms/CalmModeToggle/`
  - Toggles `.calm-mode` class on document
  - Uses cyan-neon/emerald indicators
- **Switch:** `packages/ui/src/components/ui/switch.tsx`
  - Standard Radix switch, uses CSS vars
  - Theme: `controls.switchTrackBg`, `controls.switchThumbBg`

### Progress Indicators
- **HUDProgressRing:** `packages/ui/src/components/atoms/HUDProgressRing/`
  - Uses cyan-neon, magenta-neon colors
- **StatBadge:** `packages/ui/src/components/atoms/StatBadge/`
  - Uses neon accent colors

### Text Effects
- **TextGenerateEffect:** `packages/ui/src/components/atoms/TextGenerateEffect/`
- **GlitchText:** `packages/ui/src/components/atoms/GlitchText/`

---

## Ambient Layers

### 3D Scenes
- **OutOfScopeScene:** `packages/ui/src/components/three/OutOfScopeScene.tsx`
  - Multi-layer particle hero background
  - Hard-coded emissive colors
- **ParticleField:** `packages/ui/src/components/three/ParticleField/`
  - Dodecahedron instances with emissive materials
  - Cyan/magenta color scheme

### CSS Ambient
- **AuroraBackground:** `packages/ui/src/components/atoms/AuroraBackground/`
  - CSS aurora using --cyan-neon, --magenta-neon, --emerald-neon
- **Grid backgrounds:** `.grid-bg` utility in globals.css
- **Holo effects:** `.holo` utility in globals.css

---

## Theme Variables (Current)

### From `apps/web/src/styles/globals.css`
```css
:root {
  --cyan-neon: #22D3EE;
  --magenta-neon: #F43F5E;
  --emerald-neon: #10B981;
  --glow: #22D3EE;
  --glass-border: #22D3EE;
}

.meditative {
  --cyan-neon: hsl(185 50% 54%);
  /* reduced saturation neons */
}

.calm-mode {
  --cyan-neon: hsl(185 30% 44%);
  /* further reduced, slower animations */
}
```

### From `packages/ui/src/styles.css`
```css
@theme {
  --color-cyan-neon: oklch(0.84 0.16 185);
  --color-magenta-neon: oklch(0.7 0.2 310);
  --color-emerald-neon: oklch(0.75 0.18 160);
  --shadow-neon-cyan: 0 0 12px -3px var(--color-cyan-neon);
  --animate-soft-glow: soft-glow 2.4s ease-in-out infinite;
}
```

---

## Theme Mode Interactions

1. **next-themes** (dark/light/meditative)
   - Controls base color scheme via `.dark`, `.light`, `.meditative` classes
   - Applied to `<html>` element

2. **Calm Mode** (class toggle)
   - Applied via `.calm-mode` class on `<html>`
   - Reduces neon intensity, slows animations
   - Independent of next-themes

3. **UI Theme (Nebula/Solarpunk)** – TO BE IMPLEMENTED
   - Will be orthogonal to dark/light mode
   - Applied via `data-ui-theme` attribute or `.theme-*` class
   - Controls visual "skin" (colors, glass, ambient)

---

## Recommended Token Schema

```typescript
interface UiTheme {
  id: UiThemeId;
  name: string;
  
  color: {
    bg: { body, panel, elevated, horizon };
    text: { primary, muted, soft };
    accent: { primary, secondary, positive, warning };
  };
  
  glass: {
    panelBg: string;
    panelBorder: string;
    panelBlur: string;
    headerGradient: string;
    cardBg: string;
    cardBorder: string;
  };
  
  elevation: {
    softDrop: string;
    hudPanel: string;
    hudRail: string;
    modal: string;
  };
  
  motion: {
    hoverIn: MotionConfig;
    hoverOut: MotionConfig;
    ambientDrift: MotionConfig;
    ripple: MotionConfig;
  };
  
  ambient: {
    type: 'nebula-stars' | 'dust-motes';
    particleColor: string[];
    particleDensity: number;
    particleSpeed: number;
    horizonGradient: string;
    rippleColorPrimary: string;
    rippleColorSecondary: string;
  };
  
  controls: {
    switchTrackBg: { on: string; off: string };
    switchThumbBg: { on: string; off: string };
    sliderTrackBg: string;
    sliderThumbBg: string;
  };
}
```

