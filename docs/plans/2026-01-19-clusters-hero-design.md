# Clusters Hero Page Design Spec

**Date**: 2026-01-19
**Status**: Draft
**Author**: Claude + Connor

---

## Overview

A reusable `ClusterHero` component serving as the landing page for each cluster (Alexandria, Alpha, Opus, Baia). Each cluster receives a unique visual identity while sharing the same structural template.

### Design Principles

1. **Architectural aesthetic** — Grand, classical, timeless. Not trendy tech.
2. **Cinematic quality** — Pre-rendered video for visual fidelity, WebGL for subtle interactivity
3. **Cluster identity** — Each cluster has distinct atmosphere, color, and copy reflecting its character
4. **Content hierarchy** — Video serves the content, never competes with it

---

## Component Architecture

```
<ClusterHero cluster="alexandria">
  ├── <VideoBackground />        // Pre-rendered .mp4 loop, fullscreen
  ├── <AtmosphericOverlay />     // WebGL canvas: particles, fog, light rays
  ├── <GradientVeil />           // CSS gradient for text legibility
  └── <HeroContent>
        ├── <ClusterBadge />     // "CLUSTERS" label with accent underline
        ├── <ClusterTitle />     // "ALEXANDRIA" in display serif
        ├── <Tagline />          // Aspirational sub-copy
        └── <ButtonGroup />      // Launch, Docs, Governance
      </HeroContent>
</ClusterHero>
```

### Props Interface

```typescript
interface ClusterHeroProps {
  cluster: ClusterId;
  className?: string;
}

type ClusterId = 'alexandria' | 'alpha' | 'opus' | 'baia';

interface ClusterConfig {
  id: ClusterId;
  name: string;
  tagline: string;
  videoSrc: string;
  videoPoster: string;  // First frame for loading state
  atmosphere: AtmosphereType;
  accentColor: string;
  accentColorRGB: string;  // For rgba() usage
  buttons: ButtonConfig[];
}

type AtmosphereType = 'dustMotes' | 'fogParallax' | 'bloomParticles' | 'causticRays';

interface ButtonConfig {
  label: string;
  href: string;
  variant: 'primary' | 'secondary' | 'ghost';
}
```

---

## Cluster Configurations

### Alexandria

| Property | Value |
|----------|-------|
| **Name** | ALEXANDRIA |
| **Tagline** | "Where knowledge compounds" |
| **Accent** | `#C9A227` (warm gold) |
| **Video** | Grand library halls, endless shelves, warm lamplight, slow camera drift |
| **Atmosphere** | Dust motes + volumetric light rays |
| **Character** | Scholarly, reverent, timeless wisdom |

### Alpha

| Property | Value |
|----------|-------|
| **Name** | ALPHA |
| **Tagline** | "The origin of everything" |
| **Accent** | `#E8E8E8` (silver/white) |
| **Video** | Stark monolithic forms emerging from darkness, minimal, bold geometry |
| **Atmosphere** | Fog + depth parallax (mouse-reactive) |
| **Character** | Primordial, foundational, confident |

### Opus

| Property | Value |
|----------|-------|
| **Name** | OPUS |
| **Tagline** | "Craft that endures" |
| **Accent** | `#B87333` (copper/bronze) |
| **Video** | Workshop atelier, materials, focused directional light, tools of creation |
| **Atmosphere** | Soft bloom + drifting particles |
| **Character** | Craftsmanship, mastery, intimate focus |

### Baia

| Property | Value |
|----------|-------|
| **Name** | BAIA |
| **Tagline** | "Where ambition rests" |
| **Accent** | `#D4AF37` (sun gold) |
| **Video** | Coastal columns, marble terraces, water, Mediterranean warmth |
| **Atmosphere** | Light rays + caustic water ripples |
| **Character** | Luxury, leisure, warmth, reward |

---

## Visual Design

### Typography

| Element | Font | Size | Weight | Style |
|---------|------|------|--------|-------|
| Badge ("CLUSTERS") | `font-mono` | 12px | 500 | uppercase, tracking 0.2em |
| Title | `font-serif` (Spectral) | 72-96px | 400 | uppercase, tracking 0.15em |
| Tagline | `font-serif` | 20-24px | 400 | normal case, italic optional |
| Buttons | `font-sans` | 14px | 500 | normal case |

### Layout

```
┌─────────────────────────────────────────────────────────────┐
│                                                             │
│  [VIDEO BACKGROUND - fullscreen, object-fit: cover]         │
│                                                             │
│  [ATMOSPHERIC OVERLAY - WebGL canvas, pointer-events: none] │
│                                                             │
│  [GRADIENT VEIL - bottom-anchored fade]                     │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │                                                     │   │
│  │                                                     │   │
│  │                                                     │   │
│  │  ─── CLUSTERS ───                                   │   │
│  │                                                     │   │
│  │  ALEXANDRIA                                         │   │
│  │                                                     │   │
│  │  Where knowledge compounds                          │   │
│  │                                                     │   │
│  │  [Launch]  [Docs]  [Governance]                     │   │
│  │                                                     │   │
│  └─────────────────────────────────────────────────────┘   │
│   ↑ Content anchored bottom-left, padding 64-80px          │
└─────────────────────────────────────────────────────────────┘
```

### Gradient Veil

Ensures text legibility over video:

```css
.gradient-veil {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to top,
    rgba(0, 0, 0, 0.85) 0%,
    rgba(0, 0, 0, 0.5) 30%,
    rgba(0, 0, 0, 0.2) 50%,
    transparent 70%
  );
  pointer-events: none;
}
```

### Button Variants

```css
/* Primary - filled with accent */
.btn-primary {
  background: var(--cluster-accent);
  color: #000;
  padding: 12px 24px;
  border: none;
}

/* Secondary - outlined */
.btn-secondary {
  background: transparent;
  color: var(--cluster-accent);
  padding: 12px 24px;
  border: 1px solid var(--cluster-accent);
}

/* Ghost - minimal */
.btn-ghost {
  background: transparent;
  color: rgba(255, 255, 255, 0.7);
  padding: 12px 24px;
  border: 1px solid rgba(255, 255, 255, 0.2);
}
```

---

## Atmospheric Overlay System

**Key Discovery**: `packages/bb-ui` already has a complete atmosphere system we can compose:

| Existing Primitive | Path | Use For |
|--------------------|------|---------|
| `DustMotesLayer` | `primitives/ambient/` | Alexandria — floating particles |
| `FogLayer` | `primitives/environment/FogLayer/` | Alpha — depth/volumetric fog |
| `VolumetricLight` | `primitives/environment/VolumetricLight/` | All clusters — godrays, bloom, caustics |
| `EnvironmentLayer` | `primitives/environment/EnvironmentLayer/` | Preset composition system |

**VolumetricLight types available**:
- `godrays` — conic gradient rays (Alexandria)
- `bloom` — soft radial glow (Opus)
- `caustics` — animated water ripples (Baia)
- `shaft`, `flare`, `spotlight`, `rim` — additional options

**FogLayer types available**:
- `depth` — simple gradient fade
- `ground` — height-based ground fog
- `volumetric` — animated volumetric clouds (Alpha)
- `mist` — soft animated mist

### Cluster Atmosphere Mapping (Using Existing Primitives)

```tsx
// Alexandria — Library atmosphere
<>
  <DustMotesLayer
    colors={['#C9A227', '#E8D5A3', '#FFFFFF']}
    density={0.6}
    speed={0.8}
  />
  <VolumetricLight
    type="godrays"
    color="#C9A227"
    intensity={0.5}
    source={{ x: 0.7, y: 0 }}
  />
</>

// Alpha — Primordial void
<>
  <FogLayer
    type="volumetric"
    color="#0a0a12"
    intensity={0.7}
    animated={true}
  />
</>

// Opus — Workshop glow
<>
  <DustMotesLayer
    colors={['#B87333', '#D4A574', '#FFFFFF']}
    density={0.4}
    speed={0.5}
  />
  <VolumetricLight
    type="bloom"
    color="#B87333"
    intensity={0.6}
    source={{ x: 0.5, y: 0.3 }}
  />
</>

// Baia — Mediterranean light
<>
  <VolumetricLight
    type="godrays"
    color="#D4AF37"
    intensity={0.4}
    source={{ x: 0.6, y: 0 }}
  />
  <VolumetricLight
    type="caustics"
    color="#D4AF37"
    intensity={0.5}
  />
</>
```

### Shared Architecture

```typescript
interface AtmosphereRenderer {
  init(canvas: HTMLCanvasElement, config: AtmosphereConfig): void;
  resize(width: number, height: number): void;
  updateMouse(x: number, y: number): void;  // Normalized 0-1
  render(deltaTime: number): void;
  dispose(): void;
}

interface AtmosphereConfig {
  type: AtmosphereType;
  accentColor: [number, number, number];  // RGB 0-1
  intensity: number;  // 0-1, controls overall visibility
}
```

### Effect Specifications

#### 1. Dust Motes (Alexandria)

Floating particles catching volumetric light.

```typescript
interface DustMotesConfig {
  particleCount: 200-400;
  particleSize: 1-3px;
  drift: { x: 0.1, y: -0.05 };  // Slow upward drift
  turbulence: 0.3;
  lightRays: {
    count: 3-5;
    angle: -30deg;  // From upper right
    width: 80-150px;
    opacity: 0.15;
    animate: true;  // Subtle pulse
  };
}
```

#### 2. Fog Parallax (Alpha)

Layered fog planes that shift with mouse movement.

```typescript
interface FogParallaxConfig {
  layers: 3;
  layerDepths: [0.2, 0.5, 0.8];  // Parallax multipliers
  mouseInfluence: 0.05;  // How much mouse moves layers
  fogDensity: 0.4;
  fogColor: [0.05, 0.05, 0.08];  // Near-black with slight blue
  noiseScale: 2.0;
  noiseSpeed: 0.1;
}
```

#### 3. Bloom Particles (Opus)

Soft glowing particles with bloom post-processing.

```typescript
interface BloomParticlesConfig {
  particleCount: 50-80;
  particleSize: 4-8px;
  bloom: {
    threshold: 0.6;
    intensity: 0.8;
    radius: 0.4;
  };
  drift: { x: 0, y: -0.02 };  // Very slow rise
  colorVariance: 0.1;  // Slight warmth variation
}
```

#### 4. Caustic Rays (Baia)

Light rays with animated water caustic patterns.

```typescript
interface CausticRaysConfig {
  rayCount: 4-6;
  rayAngle: -45deg;
  rayWidth: 100-200px;
  causticTexture: 'procedural';  // Animated Voronoi
  causticScale: 0.5;
  causticSpeed: 0.3;
  causticIntensity: 0.2;
  waterRipple: {
    frequency: 2.0;
    amplitude: 0.02;
    speed: 0.5;
  };
}
```

### Performance Considerations

- **RAF throttling**: Cap at 30fps for atmosphere (cinematic, saves battery)
- **Reduced motion**: Respect `prefers-reduced-motion`, disable particle animation
- **Mobile**: Reduce particle counts by 50%, disable fog layers
- **Fallback**: If WebGL unavailable, show only video + gradient (graceful degradation)

---

## Video Background

### Technical Requirements

| Property | Specification |
|----------|---------------|
| **Format** | H.264 MP4 (primary), WebM VP9 (fallback) |
| **Resolution** | 1920x1080 minimum, 4K preferred |
| **Duration** | 15-30 second seamless loop |
| **Framerate** | 24fps (cinematic) |
| **Bitrate** | 8-12 Mbps for quality, compressed versions for mobile |
| **Audio** | None (muted) |

### Implementation

```tsx
<video
  autoPlay
  muted
  loop
  playsInline
  poster={config.videoPoster}
  className="absolute inset-0 w-full h-full object-cover"
>
  <source src={config.videoSrc} type="video/mp4" />
  <source src={config.videoSrcWebm} type="video/webm" />
</video>
```

### Loading States

1. **Poster frame** displays immediately (JPEG, ~100KB)
2. **Video streams** in background
3. **Crossfade** from poster to video when ready (opacity transition)

---

## Responsive Behavior

### Breakpoints

| Breakpoint | Title Size | Padding | Button Layout |
|------------|------------|---------|---------------|
| Mobile (<640px) | 48px | 24px | Stacked vertical |
| Tablet (640-1024px) | 64px | 48px | Horizontal |
| Desktop (>1024px) | 80-96px | 64-80px | Horizontal with gaps |

### Mobile Optimizations

- Video: Serve lower resolution (720p)
- Atmosphere: Reduce particle count, disable fog layers
- Touch: Disable mouse-reactive parallax
- Height: `min-height: 100svh` (safe viewport height)

---

## Animation & Motion

### Page Load Sequence

```
0ms     - Poster visible, gradient veil fades in
200ms   - Badge fades in, slides up 8px
400ms   - Title fades in, slides up 12px
600ms   - Tagline fades in, slides up 8px
800ms   - Buttons fade in, slide up 8px
1000ms  - Atmosphere particles begin spawning
~1500ms - Video crossfades from poster (when loaded)
```

### CSS Animation

```css
@keyframes heroFadeUp {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.hero-badge    { animation: heroFadeUp 0.6s ease-out 0.2s both; }
.hero-title    { animation: heroFadeUp 0.6s ease-out 0.4s both; }
.hero-tagline  { animation: heroFadeUp 0.6s ease-out 0.6s both; }
.hero-buttons  { animation: heroFadeUp 0.6s ease-out 0.8s both; }
```

### Reduced Motion

```css
@media (prefers-reduced-motion: reduce) {
  .hero-badge,
  .hero-title,
  .hero-tagline,
  .hero-buttons {
    animation: none;
    opacity: 1;
    transform: none;
  }
}
```

---

## File Structure

```
packages/bb-ui/src/
├── components/
│   └── ClusterHero/
│       ├── ClusterHero.tsx              // Main component
│       ├── ClusterHero.stories.tsx      // Storybook stories
│       ├── VideoBackground.tsx          // Video layer with poster crossfade
│       ├── GradientVeil.tsx             // CSS gradient overlay
│       ├── HeroContent.tsx              // Badge, title, tagline, buttons
│       ├── ClusterAtmosphere.tsx        // Composes existing primitives
│       ├── ScrollIndicator.tsx          // Animated scroll hint
│       ├── config.ts                    // Cluster configurations
│       ├── types.ts                     // TypeScript interfaces
│       └── index.ts                     // Exports
│
├── primitives/
│   ├── ambient/
│   │   └── DustMotesLayer.tsx           // (existing) - use for Alexandria, Opus
│   └── environment/
│       ├── FogLayer/                    // (existing) - use for Alpha
│       ├── VolumetricLight/             // (existing) - godrays, bloom, caustics
│       └── EnvironmentLayer/            // (existing) - preset system
│
└── index.ts                             // Export ClusterHero

fab/projects/cluster_videos/
├── shared/
│   ├── architectural_base.blend         // Base scene template
│   └── camera_paths/
│       └── slow_drift.jsonl             // Cinematic camera trajectory
├── alexandria/
│   ├── world.yaml
│   └── stages/
│       └── setup_library_scene.py
├── alpha/
│   ├── world.yaml
│   └── stages/
│       └── setup_void_scene.py
├── opus/
│   ├── world.yaml
│   └── stages/
│       └── setup_workshop_scene.py
└── baia/
    ├── world.yaml
    └── stages/
        └── setup_terrace_scene.py

fab/gates/
└── hero_video_quality.yaml              // Quality gate for video consistency
```

---

## Implementation Plan

### Phase 1: Foundation (Core Component)

1. Create `ClusterHero` component in `packages/bb-ui/src/components/ClusterHero/`
2. Implement cluster config system with type definitions
3. Build `VideoBackground` component with loading states (poster → video crossfade)
4. Build `GradientVeil` component (CSS gradient overlay)
5. Build `HeroContent` with badge, title, tagline, buttons
6. Add responsive styles and staggered load animations
7. Create Storybook stories for each cluster variant

**Deliverable**: Working hero with placeholder video, atmosphere ready

### Phase 2: Atmosphere Integration

Compose existing `bb-ui` primitives — no new renderers needed:

1. Create `ClusterAtmosphere` wrapper that selects primitives per cluster
2. Wire up `DustMotesLayer` for Alexandria/Opus
3. Wire up `FogLayer` (volumetric) for Alpha
4. Wire up `VolumetricLight` (godrays, bloom, caustics) per cluster
5. Add performance detection and graceful fallbacks
6. Test reduced motion compliance

**Deliverable**: All four atmosphere effects working via existing primitives

### Phase 3: Scroll Behavior

1. Implement scroll-triggered hero section (100vh, sticky video)
2. Add `FeatureCardsSection` with staggered whileInView animations
3. Add `ClusterStatsSection` with animated counters
4. Add `CTASection` final call to action
5. Implement scroll indicator with fade-out behavior
6. Test scroll performance on mobile

**Deliverable**: Full scrolling landing page template

### Phase 4: Video Generation Pipeline

1. Create `fab/projects/cluster_videos/` with shared base scene
2. Set up Blender scene templates per cluster (library, void, workshop, terrace)
3. Define camera trajectories for slow cinematic loops (30s)
4. Configure `render_temporal` stage in world.yaml
5. Set up LTX-2 video-to-video enhancement stage
6. Create quality gate config for video consistency
7. Render and encode all four cluster videos

**Deliverable**: Production video assets

### Phase 5: Integration & Polish

1. Integrate `ClusterHeroPage` into aegis/origin apps
2. Set up video CDN hosting
3. Add preload hints for video assets
4. Performance audit (Lighthouse, Core Web Vitals)
5. Cross-browser testing
6. Documentation and usage examples

**Deliverable**: Production-ready landing pages deployed

---

## Scroll Behavior: Hero Tutorial Pattern

Content continues below the hero with scroll-triggered reveals. The hero "unlocks" as you scroll.

### Structure

```
┌─────────────────────────────────────────────────────────────┐
│  HERO SECTION (100vh)                                       │
│  - Video background (fixed/sticky)                          │
│  - Atmospheric overlay                                       │
│  - Title, tagline, buttons                                  │
│  - Scroll indicator at bottom                               │
└─────────────────────────────────────────────────────────────┘
                          ↓ scroll
┌─────────────────────────────────────────────────────────────┐
│  FEATURE CARDS (scroll-triggered)                           │
│  - Staggered fade-in as cards enter viewport                │
│  - Cards: Key features of the cluster                       │
└─────────────────────────────────────────────────────────────┘
                          ↓ scroll
┌─────────────────────────────────────────────────────────────┐
│  CLUSTER STATS / METRICS                                    │
│  - Animated counters on scroll into view                    │
│  - Active users, uptime, compute hours, etc.                │
└─────────────────────────────────────────────────────────────┘
                          ↓ scroll
┌─────────────────────────────────────────────────────────────┐
│  CALL TO ACTION                                             │
│  - Final CTA section with buttons                           │
│  - "Ready to launch?" messaging                             │
└─────────────────────────────────────────────────────────────┘
```

### Scroll Animations (using framer-motion)

```tsx
import { useScroll, useTransform, motion } from 'framer-motion';

function HeroSection() {
  const { scrollYProgress } = useScroll();

  // Video dims as you scroll past hero
  const videoOpacity = useTransform(scrollYProgress, [0, 0.3], [1, 0.3]);

  // Title parallax (moves up slower than scroll)
  const titleY = useTransform(scrollYProgress, [0, 0.5], [0, -100]);

  return (
    <section className="relative h-screen">
      <motion.div style={{ opacity: videoOpacity }}>
        <VideoBackground />
      </motion.div>
      <motion.div style={{ y: titleY }}>
        <HeroContent />
      </motion.div>
    </section>
  );
}

// Feature cards with intersection observer
function FeatureCard({ index, children }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-100px" }}
      transition={{ delay: index * 0.1, duration: 0.5 }}
    >
      {children}
    </motion.div>
  );
}
```

### Scroll Indicator

Animated chevron at bottom of hero, fades out after scroll begins:

```tsx
<motion.div
  className="absolute bottom-8 left-1/2 -translate-x-1/2"
  initial={{ opacity: 1 }}
  animate={{ opacity: scrollY > 50 ? 0 : 1, y: [0, 8, 0] }}
  transition={{ y: { repeat: Infinity, duration: 1.5 } }}
>
  <ChevronDown className="w-6 h-6 text-white/50" />
</motion.div>
```

---

## Video Generation Pipeline

Using existing fab infrastructure for generative architectural videos.

### Pipeline Stages

```yaml
# Example: fab/projects/cluster_videos/alexandria/world.yaml
name: alexandria-hero-video
version: 1.0.0

stages:
  - id: scene_setup
    type: blender
    script: stages/setup_library_scene.py
    inputs:
      - template: ../shared/architectural_base.blend
    outputs:
      - scene/alexandria_scene.blend

  - id: render_temporal
    type: blender
    script: ../../_shared/blender/stages/render_temporal.py
    inputs:
      - scene/alexandria_scene.blend
    params:
      frames: 720           # 30 seconds at 24fps
      resolution: [1920, 1080]
      camera_mode: trajectory
      trajectory: camera_paths/slow_drift.jsonl
    outputs:
      - render/temporal/frames/*.png
      - render/temporal/video.mp4
      - render/temporal/metadata/poses.jsonl

  - id: ai_enhance
    type: runpod
    adapter: ltx2
    inputs:
      - render/temporal/video.mp4
    params:
      task: video_to_video
      prompt: "Cinematic grand library interior, volumetric golden light rays, floating dust particles, warm amber atmosphere, 4K quality"
      strength: 0.3  # Light enhancement, preserve structure
    outputs:
      - enhanced/alexandria_hero.mp4
```

### Camera Trajectories

Slow, cinematic camera movement for hero loops:

```jsonl
// camera_paths/slow_drift.jsonl
{"frame": 0, "position": [0, 1.6, 5], "look_at": [0, 1.2, 0], "fov": 50}
{"frame": 180, "position": [0.5, 1.7, 4.8], "look_at": [0, 1.2, 0.2], "fov": 50}
{"frame": 360, "position": [0.3, 1.65, 5.1], "look_at": [-0.2, 1.1, 0], "fov": 50}
{"frame": 540, "position": [-0.2, 1.6, 4.9], "look_at": [0, 1.2, 0.1], "fov": 50}
{"frame": 720, "position": [0, 1.6, 5], "look_at": [0, 1.2, 0], "fov": 50}
```

### Scene Templates Per Cluster

| Cluster | Scene Description | Key Elements |
|---------|-------------------|--------------|
| **Alexandria** | Grand library hall | Endless bookshelves, warm lamplight, vaulted ceilings, dust in air |
| **Alpha** | Monolithic void | Dark space, geometric forms emerging, stark lighting, minimal |
| **Opus** | Artisan workshop | Workbenches, tools, focused light pools, warm materials |
| **Baia** | Coastal terrace | Marble columns, Mediterranean sea, golden hour, water reflections |

### Quality Gates

```yaml
# fab/gates/hero_video_quality.yaml
name: hero-video-quality
version: 1.0.0

critics:
  - name: temporal_consistency
    type: video_consistency
    threshold: 0.85
    weight: 0.3

  - name: visual_coherence
    type: clip_alignment
    prompt: "Cinematic architectural interior, professional quality"
    threshold: 0.7
    weight: 0.3

  - name: motion_stability
    type: optical_flow
    max_jitter: 0.02
    weight: 0.2

  - name: loop_seamless
    type: frame_similarity
    first_frame: 0
    last_frame: -1
    min_similarity: 0.95
    weight: 0.2
```

---

## Decisions Made

1. **Video creation**: Generative via fab pipeline (Blender temporal rendering + LTX-2 for AI enhancement)
2. **Package location**: `packages/bb-ui` — integrate with existing primitives
3. **Scroll behavior**: Hero scroll tutorial pattern — content reveals below with scroll-triggered animations

## Open Questions

1. **Cluster list link**: Should the hero include navigation to other clusters?

---

## Appendix: Existing Primitive Reference

The atmosphere system leverages existing `bb-ui` primitives. Key references:

### DustMotesLayer

```tsx
import { DustMotesLayer } from '@bb-ui/primitives/ambient';

<DustMotesLayer
  colors={['#C9A227', '#E8D5A3', '#FFFFFF']}  // Particle colors
  density={0.6}                                 // 0-1 particle density
  speed={0.8}                                   // Animation speed multiplier
  sizeRange={[2, 6]}                            // Particle size range in px
/>
```

### VolumetricLight

```tsx
import { VolumetricLight } from '@bb-ui/primitives/environment';

// Godrays (Alexandria)
<VolumetricLight type="godrays" color="#C9A227" intensity={0.5} source={{ x: 0.7, y: 0 }} />

// Bloom (Opus)
<VolumetricLight type="bloom" color="#B87333" intensity={0.6} source={{ x: 0.5, y: 0.3 }} />

// Caustics (Baia)
<VolumetricLight type="caustics" color="#D4AF37" intensity={0.5} />
```

### FogLayer

```tsx
import { FogLayer } from '@bb-ui/primitives/environment';

// Volumetric fog (Alpha)
<FogLayer type="volumetric" color="#0a0a12" intensity={0.7} animated={true} />

// Types: 'depth' | 'ground' | 'volumetric' | 'mist'
```

### Performance & Accessibility

All primitives automatically:
- Respect `prefers-reduced-motion`
- Detect performance tier and reduce effects on low-end devices
- Support `enabled` prop for manual control
