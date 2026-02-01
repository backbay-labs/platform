# Environmental Effects Suite Design

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a suite of hybrid environmental effect components for bb-ui that work as standalone backgrounds OR integrate into Three.js scenes.

**Architecture:** Dual-mode components exporting both `<XxxLayer>` (standalone canvas) and `<XxxEffect>` (R3F). Shared patterns for intensity, color, speed with auto performance detection.

**Tech Stack:** React, Three.js, @react-three/fiber, @react-three/postprocessing, CSS/SVG fallbacks

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [WeatherLayer Component](#weatherlayer-component)
3. [FogLayer Component](#foglayer-component)
4. [VolumetricLight Component](#volumetriclight-component)
5. [AuroraLayer Component](#auroralayer-component)
6. [Integration Pattern](#integration-pattern)
7. [Performance & Accessibility](#performance--accessibility)

---

## Architecture Overview

These four components share a common pattern:

```
┌─────────────────────────────────────────────────────────┐
│  Environmental Layer                                     │
├─────────────────────────────────────────────────────────┤
│  Mode A: Standalone Canvas                               │
│  ┌─────────────────────────────────────────────────────┐│
│  │  <WeatherLayer type="rain" />                       ││
│  │  - Self-contained Canvas/WebGL                      ││
│  │  - Position: fixed/absolute behind content          ││
│  │  - Performance: requestAnimationFrame managed       ││
│  └─────────────────────────────────────────────────────┘│
├─────────────────────────────────────────────────────────┤
│  Mode B: Three.js Integration                            │
│  ┌─────────────────────────────────────────────────────┐│
│  │  <Canvas>                                           ││
│  │    <WeatherEffect type="rain" />  // R3F component  ││
│  │    <FogEffect density={0.5} />                      ││
│  │  </Canvas>                                          ││
│  └─────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────┘
```

**Shared patterns:**
- Each effect exports both `<XxxLayer>` (standalone) and `<XxxEffect>` (R3F)
- Common props: `intensity`, `color`, `speed`, `enabled`
- All respect `prefers-reduced-motion`
- GPU-accelerated with fallbacks

---

## WeatherLayer Component

Particle-based precipitation and atmospheric effects.

### Props

```typescript
interface WeatherLayerProps {
  type: 'rain' | 'snow' | 'dust' | 'leaves' | 'embers' | 'fireflies' | 'ash' | 'sakura' | 'sparks' | 'spores';
  intensity?: number;        // 0-1, affects particle count
  wind?: { x: number; y: number };  // direction bias
  color?: string;            // particle tint
  opacity?: number;          // layer opacity
  blur?: boolean;            // depth-of-field effect on particles

  // Performance
  maxParticles?: number;     // cap for mobile (default: 500)

  // Standalone mode only
  style?: CSSProperties;
  className?: string;
}
```

### Weather Types

| Type | Motion | Size | Opacity | Mood | Extra |
|------|--------|------|---------|------|-------|
| **rain** | Fast vertical, slight angle | Thin streaks | 0.4-0.7 | Melancholy, noir | Splash on bottom edge |
| **snow** | Slow drift, horizontal sway | Varied dots | 0.6-0.9 | Peaceful, winter | Accumulation optional |
| **dust** | Float/swirl, random | Tiny specs | 0.2-0.4 | Abandoned, desert | Reacts to mouse |
| **leaves** | Tumble, rotate | Medium shapes | 0.7-1.0 | Autumn, nature | SVG leaf shapes |
| **embers** | Rise upward, fade | Small glows | 0.5-0.8 | Warmth, campfire | Additive blending |
| **fireflies** | Lazy drift, pulse | Tiny glows | 0.3-1.0 | Magical, summer night | Bioluminescent pulse cycle |
| **ash** | Slow fall, slight tumble | Flakes | 0.3-0.6 | Apocalyptic, volcanic | Darker palette, settles |
| **sakura** | Float down, spiral | Petal shapes | 0.6-0.9 | Spring, romantic | Pink/white, rotates |
| **sparks** | Erratic burst, fast fade | Bright points | 0.7-1.0 | Industrial, electric | Short lifespan, trails |
| **spores** | Drift up, organic sway | Soft orbs | 0.4-0.7 | Alien, mystical | Slight glow, clusters |

### Usage

```typescript
// Standalone usage
<WeatherLayer type="rain" intensity={0.7} wind={{ x: -0.2, y: 0 }} />

// Three.js usage
<Canvas>
  <WeatherEffect type="snow" intensity={0.5} />
</Canvas>
```

---

## FogLayer Component

Atmospheric fog and mist effects for depth and mood.

### Props

```typescript
interface FogLayerProps {
  type: 'depth' | 'ground' | 'volumetric' | 'mist';
  density?: number;          // 0-1
  color?: string;            // fog color (default: matches theme)
  height?: number;           // for ground fog, 0-1 of viewport
  near?: number;             // depth fog start (Three.js mode)
  far?: number;              // depth fog end (Three.js mode)
  animated?: boolean;        // slow drift movement

  style?: CSSProperties;
  className?: string;
}
```

### Fog Types

| Type | Effect | Best for |
|------|--------|----------|
| **depth** | Fades distant elements | 3D scenes, z-depth |
| **ground** | Low-lying mist layer | Spooky, swamp, morning |
| **volumetric** | Light-reactive 3D fog | Dramatic scenes, god rays |
| **mist** | Soft overlay, drifts | Dreamy, ethereal UI backgrounds |

### Implementation Notes

- **Standalone mode**: Uses CSS gradients + animated SVG filters for convincing 2D fog without WebGL overhead
- **Three.js mode**: Real `THREE.Fog` or `THREE.FogExp2` plus custom shader for volumetric

---

## VolumetricLight Component

God rays, light shafts, and bloom effects.

### Props

```typescript
interface VolumetricLightProps {
  type: 'godrays' | 'shaft' | 'bloom' | 'flare' | 'caustics' | 'scanner' | 'neon' | 'spotlight' | 'rim' | 'laser';
  source?: { x: number; y: number };  // light origin (0-1 normalized)
  intensity?: number;         // 0-1
  color?: string;             // light color
  decay?: number;             // falloff rate
  samples?: number;           // quality (rays traced)

  // Godrays specific
  exposure?: number;          // brightness

  // Shaft specific
  angle?: number;             // rotation in degrees
  width?: number;             // beam width

  // Bloom specific
  threshold?: number;         // brightness threshold
  radius?: number;            // blur spread

  // Caustics
  causticScale?: number;      // pattern size
  causticSpeed?: number;      // ripple animation speed

  // Scanner
  scanSpeed?: number;         // rotation speed
  scanWidth?: number;         // beam width in degrees

  // Neon
  tubeRadius?: number;        // thickness of glow
  flicker?: boolean;          // subtle flicker effect

  // Spotlight
  coneAngle?: number;         // spread angle
  penumbra?: number;          // edge softness

  // Rim
  rimWidth?: number;          // edge thickness
  rimFalloff?: number;        // gradient sharpness

  // Laser
  beamCount?: number;         // number of beams
  beamSpacing?: number;       // angle between beams
  animated?: boolean;         // sweep/pulse animation

  style?: CSSProperties;
  className?: string;
}
```

### Light Types

| Type | Effect | Performance | Best for |
|------|--------|-------------|----------|
| **godrays** | Radial light beams from source | Medium | Sunlight through clouds/windows |
| **shaft** | Single angled light beam | Light | Spotlight, theatrical |
| **bloom** | Bright areas glow/bleed | Medium | Neon, HDR feel |
| **flare** | Lens flare artifacts | Light | Sci-fi, cinematic |
| **caustics** | Rippling water light patterns | Medium | Underwater, pool reflections |
| **scanner** | Sweeping beam, rotates | Light | Sci-fi, surveillance, club |
| **neon** | Tube glow with color bleed | Light | Cyberpunk, signage |
| **spotlight** | Focused cone with soft falloff | Light | Stage, dramatic reveal |
| **rim** | Edge lighting, silhouette glow | Medium | Dramatic portraits, backlit UI |
| **laser** | Thin precise beams, can animate | Light | Sci-fi, security, concert |

### Implementation Notes

- Standalone: `shaft` and `flare` use pure CSS/SVG; `godrays` and `bloom` use a small canvas shader
- Three.js: Integrates with `@react-three/postprocessing`

---

## AuroraLayer Component

Sky gradients, northern lights, and cosmic effects.

### Props

```typescript
interface AuroraLayerProps {
  type: 'aurora' | 'nebula' | 'gradient' | 'stars' | 'clouds' | 'sunset' | 'storm' | 'cosmic' | 'heat' | 'underwater';
  colors?: string[];          // gradient colors (auto if not set)
  speed?: number;             // animation speed 0-1
  complexity?: number;        // noise/wave detail 0-1
  direction?: 'horizontal' | 'vertical' | 'radial';
  blend?: 'normal' | 'screen' | 'overlay' | 'multiply';

  style?: CSSProperties;
  className?: string;
}
```

### Sky/Atmosphere Types

| Type | Effect | Motion | Best for |
|------|--------|--------|----------|
| **aurora** | Northern lights ribbons | Slow wave, shimmer | Magical, arctic, night |
| **nebula** | Space cloud formations | Slow drift | Cosmic, sci-fi, deep |
| **gradient** | Smooth color transitions | Optional pulse | Minimal, modern, calm |
| **stars** | Twinkling star field | Subtle twinkle | Night sky, space |
| **clouds** | Soft cloud layers | Slow drift | Dreamy, heaven, soft |
| **sunset** | Warm horizon bands | Color shift | Golden hour, warm |
| **storm** | Dark churning clouds | Roil, lightning flash | Ominous, dramatic |
| **cosmic** | Galaxies, star trails | Slow rotation | Deep space, epic |
| **heat** | Shimmering heat distortion | Ripple | Desert, hot, intense |
| **underwater** | Caustic light + blue depth | Ripple, drift | Ocean, submerged |

### Color Presets

```typescript
const colorPresets = {
  aurora: ['#00ff87', '#60efff', '#ff00aa'],
  nebula: ['#1a0533', '#4b0082', '#ff006e'],
  sunset: ['#ff6b35', '#f7c59f', '#2e294e'],
  storm: ['#1c1c1c', '#363636', '#4a4a4a'],
  cosmic: ['#0d0221', '#0f084b', '#26408b'],
  underwater: ['#006994', '#00a8cc', '#40e0d0'],
};
```

---

## Integration Pattern

### Composing Layers

```typescript
// Standalone: Stack layers as backgrounds
<div className="relative min-h-screen">
  {/* Bottom to top */}
  <AuroraLayer type="nebula" className="absolute inset-0 z-0" />
  <FogLayer type="mist" density={0.3} className="absolute inset-0 z-10" />
  <WeatherLayer type="fireflies" intensity={0.4} className="absolute inset-0 z-20" />
  <VolumetricLight type="godrays" source={{ x: 0.8, y: 0.1 }} className="absolute inset-0 z-30" />

  {/* Content */}
  <main className="relative z-40">
    {children}
  </main>
</div>

// Three.js: Compose inside Canvas
<Canvas>
  <AuroraEffect type="cosmic" />
  <FogEffect type="volumetric" density={0.5} />
  <WeatherEffect type="snow" intensity={0.6} />
  <VolumetricLightEffect type="godrays" />

  {/* Scene content */}
  <YourScene />
</Canvas>
```

### EnvironmentLayer Convenience Wrapper

```typescript
// Use preset as-is
<EnvironmentLayer preset="cyberpunk-city" />

// Override specific settings
<EnvironmentLayer
  preset="noir"
  intensity={0.8}
  overrides={{
    weather: { intensity: 0.9 },  // heavier rain
    fog: { density: 0.6 },        // thicker fog
  }}
/>

// Extend preset with additional layers
<EnvironmentLayer
  preset="deep-space"
  extend={[
    { type: 'weather', props: { type: 'embers' } }  // add embers
  ]}
/>
```

### Built-in Presets

| Preset | Layers combined | Mood |
|--------|-----------------|------|
| `enchanted-forest` | nebula + ground fog + fireflies + godrays | Magical, fantasy |
| `cyberpunk-city` | gradient (pink/cyan) + mist + rain + neon | Futuristic, noir |
| `deep-space` | cosmic + stars + dust + rim light | Epic, infinite |
| `underwater` | underwater aurora + volumetric fog + caustics + bubbles | Serene, submerged |
| `apocalypse` | storm + ash + embers + volumetric fog | Ominous, end times |
| `cozy-night` | stars + mist + snow + warm bloom | Peaceful, winter |
| `haunted` | ground fog + dust + shaft light + storm clouds | Horror, suspense |
| `synthwave` | sunset gradient + scanner + neon + stars | 80s retro, outrun |
| `zen-garden` | gradient (soft) + sakura + mist + soft bloom | Calm, minimal |
| `volcanic` | heat + embers + ash + red godrays | Hellish, intense |
| `arctic` | aurora + snow + mist + rim light | Frozen, northern |
| `noir` | rain + ground fog + shaft light + dark gradient | Detective, moody |
| `ethereal` | clouds + gradient (white/gold) + godrays + dust | Heavenly, ascend |
| `matrix` | gradient (black/green) + rain (green) + neon | Digital, hacker |
| `rave` | nebula + scanner + laser + sparks | Club, party, EDM |
| `alien-world` | nebula (strange colors) + spores + heat + caustics | Otherworldly, strange |

---

## Performance & Accessibility

### Performance Tiers

```typescript
interface PerformanceConfig {
  tier: 'high' | 'medium' | 'low' | 'minimal';
}

// Auto-detected or manual override
<EnvironmentLayer preset="cyberpunk-city" performance="medium" />
```

| Tier | Max particles | Shaders | FPS target | When |
|------|---------------|---------|------------|------|
| **high** | 2000 | Full | 60fps | Desktop, dedicated GPU |
| **medium** | 800 | Simplified | 60fps | Laptop, integrated GPU |
| **low** | 300 | CSS fallback | 30fps | Mobile, older devices |
| **minimal** | 0 | Static gradients | n/a | `prefers-reduced-motion` |

### Auto-Detection

```typescript
function detectPerformanceTier(): PerformanceConfig['tier'] {
  // Check reduced motion preference first
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return 'minimal';
  }

  // GPU/device heuristics
  const gpu = detectGPU();
  if (gpu.tier >= 3) return 'high';
  if (gpu.tier >= 2) return 'medium';
  if (gpu.isMobile) return 'low';
  return 'medium';
}
```

### Accessibility

- `prefers-reduced-motion: reduce` → static fallback, no animation
- All effects have `aria-hidden="true"` (decorative)
- No flashing >3Hz (WCAG compliance)
- `strobe` type requires explicit `allowStrobe={true}` prop

### Memory Management

- Particle pools recycled, not recreated
- Off-screen layers pause rendering
- Cleanup on unmount (no WebGL leaks)
- `<EnvironmentLayer lazy />` defers init until in viewport

---

## File Structure

```
src/primitives/
├── environment/
│   ├── WeatherLayer/
│   │   ├── WeatherLayer.tsx        # Standalone component
│   │   ├── WeatherEffect.tsx       # R3F component
│   │   ├── particles.ts            # Particle system logic
│   │   ├── WeatherLayer.stories.tsx
│   │   └── index.ts
│   ├── FogLayer/
│   │   ├── FogLayer.tsx
│   │   ├── FogEffect.tsx
│   │   ├── FogLayer.stories.tsx
│   │   └── index.ts
│   ├── VolumetricLight/
│   │   ├── VolumetricLight.tsx
│   │   ├── VolumetricLightEffect.tsx
│   │   ├── shaders/
│   │   │   ├── godrays.ts
│   │   │   ├── caustics.ts
│   │   │   └── bloom.ts
│   │   ├── VolumetricLight.stories.tsx
│   │   └── index.ts
│   ├── AuroraLayer/
│   │   ├── AuroraLayer.tsx
│   │   ├── AuroraEffect.tsx
│   │   ├── shaders/
│   │   │   ├── aurora.ts
│   │   │   ├── nebula.ts
│   │   │   └── clouds.ts
│   │   ├── AuroraLayer.stories.tsx
│   │   └── index.ts
│   ├── EnvironmentLayer/
│   │   ├── EnvironmentLayer.tsx
│   │   ├── presets.ts
│   │   ├── EnvironmentLayer.stories.tsx
│   │   └── index.ts
│   ├── shared/
│   │   ├── performance.ts          # Detection & config
│   │   ├── useReducedMotion.ts
│   │   └── particlePool.ts
│   └── index.ts
```
