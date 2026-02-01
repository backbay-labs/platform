# Sound Synthesis System - Complete Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Complete the sigil audio synthesis architecture with 8 styles, 5-layer progressive rarity system, adaptive LFO, full stereo field, layered reverb, and deep epoch integration.

**Architecture:** Hybrid synthesis system using Web Audio API oscillators for core tones, with generative sample fallback for textures. Multi-layer mixer with rarity-gated progression. Epoch atmosphere crossfade for mythic tier.

**Tech Stack:** Web Audio API, TypeScript, React hooks, existing lib/sigil/audio/ infrastructure

---

## Phase 0: Foundation - Types & Styles

### Task 0.1: Extend Style Type System

**Files:**
- Modify: `apps/backbay/client/web/src/lib/sigil/audio/types.ts`

**Step 1: Write failing test**

```typescript
// apps/backbay/client/web/src/lib/sigil/audio/__tests__/types.test.ts
import { STYLE_AUDIO_PROFILES, SigilStyle } from '../types';

describe('Style Audio Profiles', () => {
  it('should have profiles for all 8 styles', () => {
    const expectedStyles: SigilStyle[] = [
      'gothic', 'circuit', 'runic', 'organic',
      'crystalline', 'abyssal', 'celestial', 'spectral'
    ];

    expectedStyles.forEach(style => {
      expect(STYLE_AUDIO_PROFILES[style]).toBeDefined();
      expect(STYLE_AUDIO_PROFILES[style].baseFrequency).toBeGreaterThan(0);
      expect(STYLE_AUDIO_PROFILES[style].envelope).toBeDefined();
      expect(STYLE_AUDIO_PROFILES[style].reverb).toBeDefined();
    });
  });

  it('should have distinct frequency ranges', () => {
    expect(STYLE_AUDIO_PROFILES.crystalline.baseFrequency).toBe(440);
    expect(STYLE_AUDIO_PROFILES.abyssal.baseFrequency).toBe(32);
    expect(STYLE_AUDIO_PROFILES.celestial.baseFrequency).toBe(330);
    expect(STYLE_AUDIO_PROFILES.spectral.baseFrequency).toBe(165);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd apps/backbay/client/web && bun test types.test.ts`
Expected: FAIL - missing new styles

**Step 3: Add new style types and profiles**

```typescript
// In types.ts, extend SigilStyle type
export type SigilStyle =
  | 'gothic'
  | 'circuit'
  | 'runic'
  | 'organic'
  | 'crystalline'
  | 'abyssal'
  | 'celestial'
  | 'spectral';

// Add new style profiles to STYLE_AUDIO_PROFILES
export const STYLE_AUDIO_PROFILES: Record<SigilStyle, StyleAudioProfile> = {
  gothic: {
    baseFrequency: 110,
    envelope: { attack: 0.3, decay: 0.4, sustain: 0.7, release: 2.0 },
    reverb: { wet: 0.7, decay: 3.5, damping: 0.6 },
    lfoRange: { min: 0.3, max: 1.0 },
    spaceType: 'cathedral',
    oscillatorType: 'sawtooth',
  },
  circuit: {
    baseFrequency: 220,
    envelope: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.3 },
    reverb: { wet: 0.2, decay: 0.4, damping: 0.9 },
    lfoRange: { min: 2.0, max: 4.0 },
    spaceType: 'room',
    oscillatorType: 'square',
  },
  runic: {
    baseFrequency: 55,
    envelope: { attack: 0.5, decay: 0.6, sustain: 0.6, release: 3.0 },
    reverb: { wet: 0.8, decay: 5.0, damping: 0.4 },
    lfoRange: { min: 0.2, max: 0.6 },
    spaceType: 'cave',
    oscillatorType: 'sine',
  },
  organic: {
    baseFrequency: 110,
    envelope: { attack: 0.2, decay: 0.3, sustain: 0.75, release: 1.5 },
    reverb: { wet: 0.5, decay: 1.8, damping: 0.5 },
    lfoRange: { min: 0.8, max: 1.5 },
    spaceType: 'forest',
    oscillatorType: 'triangle',
  },
  crystalline: {
    baseFrequency: 440,
    envelope: { attack: 0.02, decay: 0.3, sustain: 0.4, release: 2.5 },
    reverb: { wet: 0.6, decay: 2.8, damping: 0.3 },
    lfoRange: { min: 1.5, max: 3.0 },
    spaceType: 'ice',
    oscillatorType: 'sine',
  },
  abyssal: {
    baseFrequency: 32,
    envelope: { attack: 0.8, decay: 1.0, sustain: 0.5, release: 4.0 },
    reverb: { wet: 0.95, decay: 8.0, damping: 0.2 },
    lfoRange: { min: 0.1, max: 0.4 },
    spaceType: 'void',
    oscillatorType: 'sine',
  },
  celestial: {
    baseFrequency: 330,
    envelope: { attack: 0.4, decay: 0.5, sustain: 0.65, release: 2.5 },
    reverb: { wet: 0.85, decay: 4.0, damping: 0.35 },
    lfoRange: { min: 0.5, max: 1.2 },
    spaceType: 'sky',
    oscillatorType: 'sine',
  },
  spectral: {
    baseFrequency: 165,
    envelope: { attack: 0.3, decay: 0.4, sustain: 0.5, release: 3.5 },
    reverb: { wet: 0.75, decay: 3.0, damping: 0.45 },
    lfoRange: { min: 0.6, max: 2.0 },
    spaceType: 'hall',
    oscillatorType: 'triangle',
  },
};
```

**Step 4: Run test to verify it passes**

Run: `cd apps/backbay/client/web && bun test types.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add apps/backbay/client/web/src/lib/sigil/audio/types.ts
git add apps/backbay/client/web/src/lib/sigil/audio/__tests__/types.test.ts
git commit -m "feat(audio): add 4 new sigil styles - crystalline, abyssal, celestial, spectral"
```

---

### Task 0.2: Add Rarity Layer Unlock Types

**Files:**
- Modify: `apps/backbay/client/web/src/lib/sigil/audio/types.ts`

**Step 1: Write failing test**

```typescript
// Add to types.test.ts
import { RARITY_AUDIO_CONFIG, RarityTier } from '../types';

describe('Rarity Audio Config', () => {
  it('should define progressive layer unlocks', () => {
    expect(RARITY_AUDIO_CONFIG.common.layers).toEqual(['seed_drone']);
    expect(RARITY_AUDIO_CONFIG.uncommon.layers).toContain('trait_texture');
    expect(RARITY_AUDIO_CONFIG.rare.layers).toContain('shimmer');
    expect(RARITY_AUDIO_CONFIG.legendary.layers).toContain('lfo_movement');
    expect(RARITY_AUDIO_CONFIG.mythic.layers).toContain('epoch_atmosphere');
  });

  it('should have increasing stereo width', () => {
    expect(RARITY_AUDIO_CONFIG.common.stereoWidth).toBe(0);
    expect(RARITY_AUDIO_CONFIG.mythic.stereoWidth).toBe(1.0);
  });

  it('should have increasing reverb wet', () => {
    expect(RARITY_AUDIO_CONFIG.common.reverbWet).toBe(0);
    expect(RARITY_AUDIO_CONFIG.mythic.reverbWet).toBeGreaterThan(0.5);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd apps/backbay/client/web && bun test types.test.ts`
Expected: FAIL - RARITY_AUDIO_CONFIG not defined

**Step 3: Add rarity audio configuration**

```typescript
// In types.ts
export type AudioLayer =
  | 'seed_drone'
  | 'trait_texture'
  | 'shimmer'
  | 'lfo_movement'
  | 'epoch_atmosphere';

export interface RarityAudioConfig {
  volumeMultiplier: number;
  layers: AudioLayer[];
  harmonicCount: { min: number; max: number };
  stereoWidth: number;
  reverbWet: { early: number; tail: number };
  shimmerAmount: number;
  chorusDetune: number;  // cents
  lfoDepth: number;
}

export const RARITY_AUDIO_CONFIG: Record<RarityTier, RarityAudioConfig> = {
  common: {
    volumeMultiplier: 1.0,
    layers: ['seed_drone'],
    harmonicCount: { min: 2, max: 3 },
    stereoWidth: 0,
    reverbWet: { early: 0, tail: 0 },
    shimmerAmount: 0,
    chorusDetune: 0,
    lfoDepth: 0,
  },
  uncommon: {
    volumeMultiplier: 1.1,
    layers: ['seed_drone', 'trait_texture'],
    harmonicCount: { min: 3, max: 4 },
    stereoWidth: 0.15,
    reverbWet: { early: 0.1, tail: 0.05 },
    shimmerAmount: 0,
    chorusDetune: 0,
    lfoDepth: 0,
  },
  rare: {
    volumeMultiplier: 1.2,
    layers: ['seed_drone', 'trait_texture', 'shimmer'],
    harmonicCount: { min: 4, max: 5 },
    stereoWidth: 0.3,
    reverbWet: { early: 0.15, tail: 0.15 },
    shimmerAmount: 0.25,
    chorusDetune: 0,
    lfoDepth: 0,
  },
  legendary: {
    volumeMultiplier: 1.4,
    layers: ['seed_drone', 'trait_texture', 'shimmer', 'lfo_movement'],
    harmonicCount: { min: 5, max: 6 },
    stereoWidth: 0.5,
    reverbWet: { early: 0.2, tail: 0.25 },
    shimmerAmount: 0.5,
    chorusDetune: 8,
    lfoDepth: 0.3,
  },
  mythic: {
    volumeMultiplier: 1.6,
    layers: ['seed_drone', 'trait_texture', 'shimmer', 'lfo_movement', 'epoch_atmosphere'],
    harmonicCount: { min: 6, max: 8 },
    stereoWidth: 1.0,
    reverbWet: { early: 0.25, tail: 0.35 },
    shimmerAmount: 0.8,
    chorusDetune: 15,
    lfoDepth: 0.5,
  },
};
```

**Step 4: Run test to verify it passes**

Run: `cd apps/backbay/client/web && bun test types.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add apps/backbay/client/web/src/lib/sigil/audio/types.ts
git commit -m "feat(audio): add rarity-based progressive layer unlock system"
```

---

### Task 0.3: Add Element and Symmetry Modulation Types

**Files:**
- Modify: `apps/backbay/client/web/src/lib/sigil/audio/types.ts`

**Step 1: Write failing test**

```typescript
// Add to types.test.ts
import { ELEMENT_LFO_MODULATION, SYMMETRY_STABILITY } from '../types';

describe('Element LFO Modulation', () => {
  it('should define rate multipliers for all elements', () => {
    expect(ELEMENT_LFO_MODULATION.flame.rateMultiplier).toBe(2.0);
    expect(ELEMENT_LFO_MODULATION.void.rateMultiplier).toBe(0.5);
    expect(ELEMENT_LFO_MODULATION.spiral.rateMultiplier).toBeCloseTo(1.618); // golden ratio
  });
});

describe('Symmetry Stability', () => {
  it('should have decreasing detune with higher symmetry', () => {
    expect(SYMMETRY_STABILITY.none.detuneRange).toBeGreaterThan(
      SYMMETRY_STABILITY.perfect.detuneRange
    );
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd apps/backbay/client/web && bun test types.test.ts`
Expected: FAIL

**Step 3: Add element and symmetry modulation constants**

```typescript
// In types.ts
export interface ElementLfoModulation {
  rateMultiplier: number;
  depthMultiplier: number;
  character: string;
}

export const ELEMENT_LFO_MODULATION: Record<string, ElementLfoModulation> = {
  eye: { rateMultiplier: 1.0, depthMultiplier: 0.8, character: 'watchful' },
  spiral: { rateMultiplier: 1.618, depthMultiplier: 1.2, character: 'golden' },
  star: { rateMultiplier: 1.5, depthMultiplier: 1.0, character: 'twinkling' },
  void: { rateMultiplier: 0.5, depthMultiplier: 1.5, character: 'deep' },
  flame: { rateMultiplier: 2.0, depthMultiplier: 1.3, character: 'flickering' },
  crown: { rateMultiplier: 0.8, depthMultiplier: 0.6, character: 'regal' },
};

export interface SymmetryStability {
  detuneRange: number;      // cents
  driftAmount: number;      // 0-1
  panSpread: number;        // multiplier on base spread
}

export const SYMMETRY_STABILITY: Record<string, SymmetryStability> = {
  none: { detuneRange: 20, driftAmount: 1.0, panSpread: 1.2 },
  bilateral: { detuneRange: 12, driftAmount: 0.7, panSpread: 1.0 },
  radial4: { detuneRange: 8, driftAmount: 0.5, panSpread: 0.8 },
  radial6: { detuneRange: 5, driftAmount: 0.3, panSpread: 0.6 },
  radial8: { detuneRange: 3, driftAmount: 0.15, panSpread: 0.4 },
  perfect: { detuneRange: 1, driftAmount: 0, panSpread: 0.2 },
};
```

**Step 4: Run test to verify it passes**

Run: `cd apps/backbay/client/web && bun test types.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add apps/backbay/client/web/src/lib/sigil/audio/types.ts
git commit -m "feat(audio): add element LFO modulation and symmetry stability types"
```

---

## Phase 1: Core Synthesis - LFO System

### Task 1.1: Create LFO Manager

**Files:**
- Create: `apps/backbay/client/web/src/lib/sigil/audio/lfo.ts`
- Create: `apps/backbay/client/web/src/lib/sigil/audio/__tests__/lfo.test.ts`

**Step 1: Write failing test**

```typescript
// apps/backbay/client/web/src/lib/sigil/audio/__tests__/lfo.test.ts
import { calculateLfoParams, LfoTarget } from '../lfo';

describe('LFO Parameter Calculation', () => {
  it('should calculate base rate from style', () => {
    const params = calculateLfoParams({
      style: 'circuit',
      element: undefined,
      symmetry: 'bilateral',
      rarity: 'legendary',
    });

    expect(params.rate).toBeGreaterThanOrEqual(2.0);
    expect(params.rate).toBeLessThanOrEqual(4.0);
  });

  it('should apply element rate multiplier', () => {
    const baseParams = calculateLfoParams({
      style: 'organic',
      element: undefined,
      symmetry: 'bilateral',
      rarity: 'legendary',
    });

    const flameParams = calculateLfoParams({
      style: 'organic',
      element: 'flame',
      symmetry: 'bilateral',
      rarity: 'legendary',
    });

    expect(flameParams.rate).toBeCloseTo(baseParams.rate * 2.0, 1);
  });

  it('should return zero depth for common/uncommon/rare', () => {
    const params = calculateLfoParams({
      style: 'gothic',
      element: undefined,
      symmetry: 'bilateral',
      rarity: 'rare',
    });

    expect(params.targets.filter(t => t.depth > 0)).toHaveLength(1); // filter only for rare
  });

  it('should enable all targets for mythic', () => {
    const params = calculateLfoParams({
      style: 'gothic',
      element: undefined,
      symmetry: 'bilateral',
      rarity: 'mythic',
    });

    expect(params.targets.length).toBe(5);
    expect(params.targets.every(t => t.depth > 0)).toBe(true);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd apps/backbay/client/web && bun test lfo.test.ts`
Expected: FAIL - module not found

**Step 3: Implement LFO parameter calculator**

```typescript
// apps/backbay/client/web/src/lib/sigil/audio/lfo.ts
import {
  SigilStyle,
  RarityTier,
  STYLE_AUDIO_PROFILES,
  ELEMENT_LFO_MODULATION,
  SYMMETRY_STABILITY,
  RARITY_AUDIO_CONFIG,
} from './types';

export type LfoTargetType = 'pitch' | 'filter' | 'pan' | 'amplitude' | 'harmonicMix';

export interface LfoTarget {
  type: LfoTargetType;
  depth: number;
  phaseOffset: number;  // 0-1, for cross-modulation
}

export interface LfoParams {
  rate: number;           // Hz
  waveform: OscillatorType;
  targets: LfoTarget[];
}

export interface LfoInput {
  style: SigilStyle;
  element: string | undefined;
  symmetry: string;
  rarity: RarityTier;
}

// Depth ranges per target
const TARGET_DEPTH_RANGES: Record<LfoTargetType, { min: number; max: number; unit: string }> = {
  pitch: { min: 0, max: 50, unit: 'cents' },
  filter: { min: 0, max: 2000, unit: 'hz' },
  pan: { min: 0, max: 0.5, unit: 'position' },
  amplitude: { min: 0, max: 0.3, unit: 'gain' },
  harmonicMix: { min: 0, max: 0.4, unit: 'mix' },
};

// Which targets are enabled per rarity
const RARITY_LFO_TARGETS: Record<RarityTier, LfoTargetType[]> = {
  common: [],
  uncommon: [],
  rare: ['filter'],
  legendary: ['filter', 'pitch', 'amplitude'],
  mythic: ['filter', 'pitch', 'amplitude', 'pan', 'harmonicMix'],
};

export function calculateLfoParams(input: LfoInput): LfoParams {
  const styleProfile = STYLE_AUDIO_PROFILES[input.style];
  const elementMod = input.element ? ELEMENT_LFO_MODULATION[input.element] : null;
  const symmetryStab = SYMMETRY_STABILITY[input.symmetry] ?? SYMMETRY_STABILITY.bilateral;
  const rarityConfig = RARITY_AUDIO_CONFIG[input.rarity];

  // Calculate base rate from style range
  const { min: rateMin, max: rateMax } = styleProfile.lfoRange;
  let rate = (rateMin + rateMax) / 2;

  // Apply element multiplier
  if (elementMod) {
    rate *= elementMod.rateMultiplier;
  }

  // Determine active targets based on rarity
  const activeTargetTypes = RARITY_LFO_TARGETS[input.rarity];

  const targets: LfoTarget[] = activeTargetTypes.map((type, index) => {
    const range = TARGET_DEPTH_RANGES[type];
    let depth = range.max * rarityConfig.lfoDepth;

    // Element affects depth
    if (elementMod) {
      depth *= elementMod.depthMultiplier;
    }

    // Symmetry affects stability (reduces drift/depth)
    depth *= symmetryStab.driftAmount;

    return {
      type,
      depth,
      phaseOffset: index * 0.2, // Stagger phases for organic feel
    };
  });

  // Choose waveform based on style character
  const waveform: OscillatorType =
    input.style === 'circuit' ? 'square' :
    input.style === 'spectral' ? 'triangle' :
    'sine';

  return { rate, waveform, targets };
}

export function createLfoNode(
  audioContext: AudioContext,
  params: LfoParams
): OscillatorNode {
  const lfo = audioContext.createOscillator();
  lfo.type = params.waveform;
  lfo.frequency.value = params.rate;
  return lfo;
}

export function connectLfoToTarget(
  lfo: OscillatorNode,
  target: LfoTarget,
  audioContext: AudioContext,
  destinationParam: AudioParam
): GainNode {
  // Scale LFO output to appropriate range
  const lfoGain = audioContext.createGain();
  lfoGain.gain.value = target.depth;

  lfo.connect(lfoGain);
  lfoGain.connect(destinationParam);

  return lfoGain;
}
```

**Step 4: Run test to verify it passes**

Run: `cd apps/backbay/client/web && bun test lfo.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add apps/backbay/client/web/src/lib/sigil/audio/lfo.ts
git add apps/backbay/client/web/src/lib/sigil/audio/__tests__/lfo.test.ts
git commit -m "feat(audio): add adaptive LFO system with element/symmetry/rarity modulation"
```

---

### Task 1.2: Create Stereo Field Manager

**Files:**
- Create: `apps/backbay/client/web/src/lib/sigil/audio/stereo.ts`
- Create: `apps/backbay/client/web/src/lib/sigil/audio/__tests__/stereo.test.ts`

**Step 1: Write failing test**

```typescript
// apps/backbay/client/web/src/lib/sigil/audio/__tests__/stereo.test.ts
import {
  calculateHarmonicPanPositions,
  calculateLayerPanZones,
  StereoConfig
} from '../stereo';

describe('Harmonic Pan Distribution', () => {
  it('should center the fundamental', () => {
    const positions = calculateHarmonicPanPositions(4, 'bilateral', 'rare');
    expect(positions[0]).toBe(0); // fundamental centered
  });

  it('should alternate left/right for harmonics', () => {
    const positions = calculateHarmonicPanPositions(4, 'bilateral', 'legendary');
    expect(positions[1]).toBeLessThan(0);  // 2nd harmonic left
    expect(positions[2]).toBeGreaterThan(0); // 3rd harmonic right
  });

  it('should return mono for common rarity', () => {
    const positions = calculateHarmonicPanPositions(4, 'bilateral', 'common');
    expect(positions.every(p => p === 0)).toBe(true);
  });

  it('should apply symmetry spread multiplier', () => {
    const widePan = calculateHarmonicPanPositions(4, 'none', 'legendary');
    const narrowPan = calculateHarmonicPanPositions(4, 'perfect', 'legendary');

    expect(Math.abs(widePan[1])).toBeGreaterThan(Math.abs(narrowPan[1]));
  });
});

describe('Layer Pan Zones', () => {
  it('should place seed drone near center', () => {
    const zones = calculateLayerPanZones('legendary');
    expect(zones.seed_drone.center).toBe(0);
    expect(zones.seed_drone.width).toBeLessThan(0.3);
  });

  it('should place shimmer wide', () => {
    const zones = calculateLayerPanZones('legendary');
    expect(zones.shimmer.width).toBeGreaterThan(0.5);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd apps/backbay/client/web && bun test stereo.test.ts`
Expected: FAIL

**Step 3: Implement stereo field manager**

```typescript
// apps/backbay/client/web/src/lib/sigil/audio/stereo.ts
import {
  RarityTier,
  AudioLayer,
  RARITY_AUDIO_CONFIG,
  SYMMETRY_STABILITY,
} from './types';

export interface PanZone {
  center: number;     // -1 to 1
  width: number;      // max deviation from center
  lfoRate: number;    // Hz
  lfoDepth: number;   // max pan swing
}

export interface StereoConfig {
  harmonicPositions: number[];
  layerZones: Record<AudioLayer, PanZone>;
}

// Base pan positions for harmonics (before symmetry/rarity scaling)
const BASE_HARMONIC_PANS = [
  0,      // fundamental - center
  -0.3,   // 2nd - left
  0.3,    // 3rd - right
  -0.5,   // 4th - wider left
  0.5,    // 5th - wider right
  -0.7,   // 6th - edge left
  0.7,    // 7th - edge right
  -0.8,   // 8th - far left
];

// Layer zone definitions (max width, scaled by rarity)
const LAYER_ZONE_DEFINITIONS: Record<AudioLayer, { center: number; maxWidth: number; lfoRate: number }> = {
  seed_drone: { center: 0, maxWidth: 0.2, lfoRate: 0.05 },
  trait_texture: { center: 0, maxWidth: 0.4, lfoRate: 0.15 },
  shimmer: { center: 0, maxWidth: 0.7, lfoRate: 0.4 },
  lfo_movement: { center: 0, maxWidth: 0.5, lfoRate: 0.2 },
  epoch_atmosphere: { center: 0, maxWidth: 0.9, lfoRate: 0.08 },
};

export function calculateHarmonicPanPositions(
  harmonicCount: number,
  symmetry: string,
  rarity: RarityTier
): number[] {
  const rarityConfig = RARITY_AUDIO_CONFIG[rarity];
  const symmetryStab = SYMMETRY_STABILITY[symmetry] ?? SYMMETRY_STABILITY.bilateral;

  const maxWidth = rarityConfig.stereoWidth;
  const spreadMultiplier = symmetryStab.panSpread;

  const positions: number[] = [];

  for (let i = 0; i < harmonicCount; i++) {
    const basePan = BASE_HARMONIC_PANS[i] ?? (i % 2 === 0 ? -0.8 : 0.8);
    const scaledPan = basePan * maxWidth * spreadMultiplier;
    positions.push(scaledPan);
  }

  return positions;
}

export function calculateLayerPanZones(rarity: RarityTier): Record<AudioLayer, PanZone> {
  const rarityConfig = RARITY_AUDIO_CONFIG[rarity];
  const maxWidth = rarityConfig.stereoWidth;

  const zones: Record<AudioLayer, PanZone> = {} as Record<AudioLayer, PanZone>;

  for (const [layer, def] of Object.entries(LAYER_ZONE_DEFINITIONS)) {
    const activeForRarity = rarityConfig.layers.includes(layer as AudioLayer);

    zones[layer as AudioLayer] = {
      center: def.center,
      width: activeForRarity ? def.maxWidth * maxWidth : 0,
      lfoRate: def.lfoRate,
      lfoDepth: activeForRarity ? def.maxWidth * maxWidth * 0.3 : 0,
    };
  }

  return zones;
}

export function createStereoPanner(
  audioContext: AudioContext,
  panValue: number
): StereoPannerNode {
  const panner = audioContext.createStereoPanner();
  panner.pan.value = Math.max(-1, Math.min(1, panValue));
  return panner;
}

export function createPanLfo(
  audioContext: AudioContext,
  panner: StereoPannerNode,
  zone: PanZone
): { lfo: OscillatorNode; gain: GainNode } | null {
  if (zone.lfoDepth === 0) return null;

  const lfo = audioContext.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = zone.lfoRate;

  const lfoGain = audioContext.createGain();
  lfoGain.gain.value = zone.lfoDepth;

  lfo.connect(lfoGain);
  lfoGain.connect(panner.pan);

  return { lfo, gain: lfoGain };
}
```

**Step 4: Run test to verify it passes**

Run: `cd apps/backbay/client/web && bun test stereo.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add apps/backbay/client/web/src/lib/sigil/audio/stereo.ts
git add apps/backbay/client/web/src/lib/sigil/audio/__tests__/stereo.test.ts
git commit -m "feat(audio): add stereo field manager with harmonic distribution and layer zones"
```

---

## Phase 2: Effects - Reverb System

### Task 2.1: Create Layered Reverb Generator

**Files:**
- Create: `apps/backbay/client/web/src/lib/sigil/audio/reverb.ts`
- Create: `apps/backbay/client/web/src/lib/sigil/audio/__tests__/reverb.test.ts`

**Step 1: Write failing test**

```typescript
// apps/backbay/client/web/src/lib/sigil/audio/__tests__/reverb.test.ts
import {
  generateImpulseResponse,
  ReverbParams,
  STYLE_REVERB_SPACES
} from '../reverb';

describe('Style Reverb Spaces', () => {
  it('should define spaces for all 8 styles', () => {
    const styles = ['gothic', 'circuit', 'runic', 'organic', 'crystalline', 'abyssal', 'celestial', 'spectral'];
    styles.forEach(style => {
      expect(STYLE_REVERB_SPACES[style]).toBeDefined();
      expect(STYLE_REVERB_SPACES[style].earlyReflections).toBeDefined();
      expect(STYLE_REVERB_SPACES[style].lateTail).toBeDefined();
    });
  });

  it('should have longest decay for abyssal', () => {
    expect(STYLE_REVERB_SPACES.abyssal.lateTail.decayTime).toBeGreaterThan(
      STYLE_REVERB_SPACES.circuit.lateTail.decayTime
    );
  });
});

describe('Impulse Response Generation', () => {
  it('should generate buffer of correct duration', async () => {
    const audioContext = new OfflineAudioContext(2, 44100 * 2, 44100);
    const params: ReverbParams = {
      style: 'gothic',
      seed: 'test-seed-123',
      rarity: 'rare',
    };

    const buffer = await generateImpulseResponse(audioContext, params);
    expect(buffer.duration).toBeCloseTo(STYLE_REVERB_SPACES.gothic.lateTail.decayTime, 0);
  });

  it('should produce different buffers for different seeds', async () => {
    const audioContext1 = new OfflineAudioContext(2, 44100 * 2, 44100);
    const audioContext2 = new OfflineAudioContext(2, 44100 * 2, 44100);

    const buffer1 = await generateImpulseResponse(audioContext1, {
      style: 'runic',
      seed: 'seed-a',
      rarity: 'legendary',
    });

    const buffer2 = await generateImpulseResponse(audioContext2, {
      style: 'runic',
      seed: 'seed-b',
      rarity: 'legendary',
    });

    // Compare first few samples - should differ
    const data1 = buffer1.getChannelData(0).slice(0, 100);
    const data2 = buffer2.getChannelData(0).slice(0, 100);

    let differences = 0;
    for (let i = 0; i < 100; i++) {
      if (Math.abs(data1[i] - data2[i]) > 0.001) differences++;
    }
    expect(differences).toBeGreaterThan(0);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd apps/backbay/client/web && bun test reverb.test.ts`
Expected: FAIL

**Step 3: Implement reverb generator**

```typescript
// apps/backbay/client/web/src/lib/sigil/audio/reverb.ts
import { SigilStyle, RarityTier, RARITY_AUDIO_CONFIG } from './types';
import { hashString } from './utils';

export interface EarlyReflectionConfig {
  density: number;        // reflections per second
  delayRange: [number, number];  // ms
  decayRate: number;      // 0-1 per reflection
  diffusion: number;      // 0-1
}

export interface LateTailConfig {
  decayTime: number;      // seconds
  damping: number;        // high freq rolloff 0-1
  diffusion: number;      // 0-1
  modulationRate: number; // Hz
  modulationDepth: number; // 0-1
}

export interface ReverbSpace {
  name: string;
  earlyReflections: EarlyReflectionConfig;
  lateTail: LateTailConfig;
  preDelay: number;       // ms
  character: string;
}

export const STYLE_REVERB_SPACES: Record<SigilStyle, ReverbSpace> = {
  gothic: {
    name: 'Cathedral',
    earlyReflections: { density: 30, delayRange: [10, 80], decayRate: 0.7, diffusion: 0.8 },
    lateTail: { decayTime: 3.5, damping: 0.6, diffusion: 0.9, modulationRate: 0.5, modulationDepth: 0.1 },
    preDelay: 25,
    character: 'Dark, massive stone',
  },
  circuit: {
    name: 'Server Room',
    earlyReflections: { density: 60, delayRange: [2, 20], decayRate: 0.9, diffusion: 0.3 },
    lateTail: { decayTime: 0.4, damping: 0.9, diffusion: 0.4, modulationRate: 0, modulationDepth: 0 },
    preDelay: 5,
    character: 'Tight, metallic',
  },
  runic: {
    name: 'Cave System',
    earlyReflections: { density: 15, delayRange: [20, 150], decayRate: 0.5, diffusion: 0.95 },
    lateTail: { decayTime: 5.0, damping: 0.4, diffusion: 0.95, modulationRate: 0.2, modulationDepth: 0.15 },
    preDelay: 40,
    character: 'Ancient, endless',
  },
  organic: {
    name: 'Forest Clearing',
    earlyReflections: { density: 25, delayRange: [8, 60], decayRate: 0.6, diffusion: 0.7 },
    lateTail: { decayTime: 1.8, damping: 0.5, diffusion: 0.75, modulationRate: 0.8, modulationDepth: 0.08 },
    preDelay: 15,
    character: 'Warm, natural',
  },
  crystalline: {
    name: 'Ice Cavern',
    earlyReflections: { density: 45, delayRange: [5, 40], decayRate: 0.85, diffusion: 0.5 },
    lateTail: { decayTime: 2.8, damping: 0.3, diffusion: 0.6, modulationRate: 1.2, modulationDepth: 0.12 },
    preDelay: 10,
    character: 'Bright, reflective',
  },
  abyssal: {
    name: 'Oceanic Trench',
    earlyReflections: { density: 5, delayRange: [50, 300], decayRate: 0.3, diffusion: 0.99 },
    lateTail: { decayTime: 8.0, damping: 0.2, diffusion: 0.98, modulationRate: 0.1, modulationDepth: 0.2 },
    preDelay: 80,
    character: 'Bottomless void',
  },
  celestial: {
    name: 'Open Sky',
    earlyReflections: { density: 20, delayRange: [15, 100], decayRate: 0.55, diffusion: 0.85 },
    lateTail: { decayTime: 4.0, damping: 0.35, diffusion: 0.9, modulationRate: 0.4, modulationDepth: 0.1 },
    preDelay: 30,
    character: 'Heavenly, vast',
  },
  spectral: {
    name: 'Empty Hall',
    earlyReflections: { density: 22, delayRange: [12, 90], decayRate: 0.65, diffusion: 0.75 },
    lateTail: { decayTime: 3.0, damping: 0.45, diffusion: 0.8, modulationRate: 0.6, modulationDepth: 0.18 },
    preDelay: 20,
    character: 'Ghostly, decayed',
  },
};

export interface ReverbParams {
  style: SigilStyle;
  seed: string;
  rarity: RarityTier;
}

// Simple seeded PRNG
function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

export async function generateImpulseResponse(
  audioContext: BaseAudioContext,
  params: ReverbParams
): Promise<AudioBuffer> {
  const space = STYLE_REVERB_SPACES[params.style];
  const rarityConfig = RARITY_AUDIO_CONFIG[params.rarity];

  // Seed-derived variations
  const seedHash = hashString(params.seed);
  const random = seededRandom(seedHash);

  const sizeVariation = 0.7 + random() * 0.6;     // 0.7-1.3x
  const decayVariation = 0.8 + random() * 0.4;    // 0.8-1.2x
  const dampingVariation = 0.8 + random() * 0.4;  // variation on damping

  const effectiveDecay = space.lateTail.decayTime * decayVariation * sizeVariation;
  const sampleRate = audioContext.sampleRate;
  const length = Math.ceil(effectiveDecay * sampleRate);

  // Create stereo buffer
  const buffer = audioContext.createBuffer(2, length, sampleRate);
  const leftChannel = buffer.getChannelData(0);
  const rightChannel = buffer.getChannelData(1);

  // Generate early reflections
  const earlyEnd = Math.min(length, Math.ceil(0.08 * sampleRate)); // First 80ms
  const reflectionCount = Math.ceil(space.earlyReflections.density * 0.08);

  for (let r = 0; r < reflectionCount; r++) {
    const delay = space.earlyReflections.delayRange[0] +
      random() * (space.earlyReflections.delayRange[1] - space.earlyReflections.delayRange[0]);
    const sampleIndex = Math.floor((delay / 1000) * sampleRate * sizeVariation);

    if (sampleIndex < earlyEnd) {
      const amplitude = Math.pow(space.earlyReflections.decayRate, r / reflectionCount);
      const pan = (random() - 0.5) * 2 * space.earlyReflections.diffusion;

      leftChannel[sampleIndex] += amplitude * (1 - pan * 0.5);
      rightChannel[sampleIndex] += amplitude * (1 + pan * 0.5);
    }
  }

  // Generate late tail (noise with exponential decay)
  const effectiveDamping = space.lateTail.damping * dampingVariation;

  for (let i = earlyEnd; i < length; i++) {
    const t = i / sampleRate;
    const envelope = Math.exp(-3 * t / effectiveDecay);

    // High-frequency damping (simple low-pass approximation)
    const dampFactor = 1 - effectiveDamping * (i / length);

    const noiseL = (random() * 2 - 1) * envelope * dampFactor;
    const noiseR = (random() * 2 - 1) * envelope * dampFactor;

    // Apply diffusion (decorrelation between channels)
    const diffusion = space.lateTail.diffusion;
    leftChannel[i] = noiseL * diffusion + noiseR * (1 - diffusion);
    rightChannel[i] = noiseR * diffusion + noiseL * (1 - diffusion);
  }

  // Normalize
  let maxSample = 0;
  for (let i = 0; i < length; i++) {
    maxSample = Math.max(maxSample, Math.abs(leftChannel[i]), Math.abs(rightChannel[i]));
  }
  if (maxSample > 0) {
    const normFactor = 0.9 / maxSample;
    for (let i = 0; i < length; i++) {
      leftChannel[i] *= normFactor;
      rightChannel[i] *= normFactor;
    }
  }

  return buffer;
}

// Cache for generated impulse responses
const irCache = new Map<string, AudioBuffer>();

export async function getOrCreateImpulseResponse(
  audioContext: BaseAudioContext,
  params: ReverbParams
): Promise<AudioBuffer> {
  const cacheKey = `${params.style}-${params.seed}-${params.rarity}`;

  if (irCache.has(cacheKey)) {
    return irCache.get(cacheKey)!;
  }

  const buffer = await generateImpulseResponse(audioContext, params);
  irCache.set(cacheKey, buffer);

  // Limit cache size
  if (irCache.size > 50) {
    const firstKey = irCache.keys().next().value;
    irCache.delete(firstKey);
  }

  return buffer;
}

export interface LayeredReverb {
  earlyConvolver: ConvolverNode;
  lateConvolver: ConvolverNode;
  earlyGain: GainNode;
  lateGain: GainNode;
  dryGain: GainNode;
  output: GainNode;
}

export async function createLayeredReverb(
  audioContext: AudioContext,
  params: ReverbParams
): Promise<LayeredReverb> {
  const rarityConfig = RARITY_AUDIO_CONFIG[params.rarity];
  const ir = await getOrCreateImpulseResponse(audioContext, params);

  // Create separate buffers for early and late
  const earlyLength = Math.ceil(0.08 * audioContext.sampleRate);
  const earlyBuffer = audioContext.createBuffer(2, earlyLength, audioContext.sampleRate);
  const lateBuffer = audioContext.createBuffer(2, ir.length - earlyLength, audioContext.sampleRate);

  // Split the IR
  for (let ch = 0; ch < 2; ch++) {
    const irData = ir.getChannelData(ch);
    earlyBuffer.getChannelData(ch).set(irData.slice(0, earlyLength));
    lateBuffer.getChannelData(ch).set(irData.slice(earlyLength));
  }

  const earlyConvolver = audioContext.createConvolver();
  earlyConvolver.buffer = earlyBuffer;

  const lateConvolver = audioContext.createConvolver();
  lateConvolver.buffer = lateBuffer;

  const earlyGain = audioContext.createGain();
  earlyGain.gain.value = rarityConfig.reverbWet.early;

  const lateGain = audioContext.createGain();
  lateGain.gain.value = rarityConfig.reverbWet.tail;

  const dryGain = audioContext.createGain();
  dryGain.gain.value = 1 - (rarityConfig.reverbWet.early + rarityConfig.reverbWet.tail) * 0.7;

  const output = audioContext.createGain();

  earlyConvolver.connect(earlyGain);
  lateConvolver.connect(lateGain);

  earlyGain.connect(output);
  lateGain.connect(output);
  dryGain.connect(output);

  return {
    earlyConvolver,
    lateConvolver,
    earlyGain,
    lateGain,
    dryGain,
    output,
  };
}
```

**Step 4: Add utility function**

```typescript
// apps/backbay/client/web/src/lib/sigil/audio/utils.ts
export function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return Math.abs(hash);
}
```

**Step 5: Run test to verify it passes**

Run: `cd apps/backbay/client/web && bun test reverb.test.ts`
Expected: PASS

**Step 6: Commit**

```bash
git add apps/backbay/client/web/src/lib/sigil/audio/reverb.ts
git add apps/backbay/client/web/src/lib/sigil/audio/utils.ts
git add apps/backbay/client/web/src/lib/sigil/audio/__tests__/reverb.test.ts
git commit -m "feat(audio): add layered reverb with per-style spaces and seed-derived variation"
```

---

### Task 2.2: Create Shimmer Effect Generator

**Files:**
- Create: `apps/backbay/client/web/src/lib/sigil/audio/shimmer.ts`
- Create: `apps/backbay/client/web/src/lib/sigil/audio/__tests__/shimmer.test.ts`

**Step 1: Write failing test**

```typescript
// apps/backbay/client/web/src/lib/sigil/audio/__tests__/shimmer.test.ts
import { calculateShimmerParams, ShimmerParams } from '../shimmer';

describe('Shimmer Parameters', () => {
  it('should return zero shimmer for common/uncommon rarity', () => {
    const params = calculateShimmerParams('gothic', 'uncommon');
    expect(params.amount).toBe(0);
    expect(params.oscillatorCount).toBe(0);
  });

  it('should return shimmer for rare and above', () => {
    const params = calculateShimmerParams('gothic', 'rare');
    expect(params.amount).toBeGreaterThan(0);
    expect(params.oscillatorCount).toBeGreaterThan(0);
  });

  it('should increase shimmer with rarity', () => {
    const rare = calculateShimmerParams('celestial', 'rare');
    const legendary = calculateShimmerParams('celestial', 'legendary');
    const mythic = calculateShimmerParams('celestial', 'mythic');

    expect(legendary.amount).toBeGreaterThan(rare.amount);
    expect(mythic.amount).toBeGreaterThan(legendary.amount);
  });

  it('should have style-specific character', () => {
    const crystalline = calculateShimmerParams('crystalline', 'mythic');
    const abyssal = calculateShimmerParams('abyssal', 'mythic');

    // Crystalline should be brighter (higher frequency multiplier)
    expect(crystalline.frequencyMultiplier).toBeGreaterThan(abyssal.frequencyMultiplier);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd apps/backbay/client/web && bun test shimmer.test.ts`
Expected: FAIL

**Step 3: Implement shimmer effect**

```typescript
// apps/backbay/client/web/src/lib/sigil/audio/shimmer.ts
import { SigilStyle, RarityTier, RARITY_AUDIO_CONFIG, STYLE_AUDIO_PROFILES } from './types';

export interface ShimmerParams {
  amount: number;           // 0-1 overall intensity
  oscillatorCount: number;  // how many detuned oscillators
  detuneRange: number;      // cents of detune spread
  frequencyMultiplier: number;  // octave shift (2 = one octave up)
  lfoRate: number;          // shimmer movement rate
  panSpread: number;        // stereo spread of shimmer
}

// Style-specific shimmer character
const STYLE_SHIMMER_CHARACTER: Record<SigilStyle, Partial<ShimmerParams>> = {
  gothic: { frequencyMultiplier: 2, detuneRange: 15, lfoRate: 0.3 },
  circuit: { frequencyMultiplier: 4, detuneRange: 5, lfoRate: 2.0 },
  runic: { frequencyMultiplier: 1.5, detuneRange: 20, lfoRate: 0.15 },
  organic: { frequencyMultiplier: 2, detuneRange: 12, lfoRate: 0.6 },
  crystalline: { frequencyMultiplier: 4, detuneRange: 8, lfoRate: 1.5 },
  abyssal: { frequencyMultiplier: 0.5, detuneRange: 25, lfoRate: 0.08 },
  celestial: { frequencyMultiplier: 3, detuneRange: 10, lfoRate: 0.8 },
  spectral: { frequencyMultiplier: 2, detuneRange: 30, lfoRate: 0.5 },
};

export function calculateShimmerParams(
  style: SigilStyle,
  rarity: RarityTier
): ShimmerParams {
  const rarityConfig = RARITY_AUDIO_CONFIG[rarity];
  const styleChar = STYLE_SHIMMER_CHARACTER[style];

  const amount = rarityConfig.shimmerAmount;

  if (amount === 0) {
    return {
      amount: 0,
      oscillatorCount: 0,
      detuneRange: 0,
      frequencyMultiplier: 1,
      lfoRate: 0,
      panSpread: 0,
    };
  }

  // Scale oscillator count with rarity (2-6)
  const oscillatorCount = Math.ceil(2 + amount * 4);

  return {
    amount,
    oscillatorCount,
    detuneRange: styleChar.detuneRange ?? 15,
    frequencyMultiplier: styleChar.frequencyMultiplier ?? 2,
    lfoRate: styleChar.lfoRate ?? 0.5,
    panSpread: rarityConfig.stereoWidth * 0.8,
  };
}

export interface ShimmerLayer {
  oscillators: OscillatorNode[];
  panners: StereoPannerNode[];
  gains: GainNode[];
  masterGain: GainNode;
  lfo: OscillatorNode;
}

export function createShimmerLayer(
  audioContext: AudioContext,
  baseFrequency: number,
  params: ShimmerParams
): ShimmerLayer | null {
  if (params.amount === 0 || params.oscillatorCount === 0) {
    return null;
  }

  const oscillators: OscillatorNode[] = [];
  const panners: StereoPannerNode[] = [];
  const gains: GainNode[] = [];

  const masterGain = audioContext.createGain();
  masterGain.gain.value = params.amount * 0.3; // Shimmer is subtle

  const shimmerFreq = baseFrequency * params.frequencyMultiplier;

  for (let i = 0; i < params.oscillatorCount; i++) {
    const osc = audioContext.createOscillator();
    osc.type = 'sine';

    // Spread detune across oscillators
    const detuneOffset = (i / (params.oscillatorCount - 1) - 0.5) * 2 * params.detuneRange;
    osc.frequency.value = shimmerFreq;
    osc.detune.value = detuneOffset;

    const panner = audioContext.createStereoPanner();
    const panPosition = (i / (params.oscillatorCount - 1) - 0.5) * 2 * params.panSpread;
    panner.pan.value = panPosition;

    const gain = audioContext.createGain();
    gain.gain.value = 1 / params.oscillatorCount;

    osc.connect(gain);
    gain.connect(panner);
    panner.connect(masterGain);

    oscillators.push(osc);
    panners.push(panner);
    gains.push(gain);
  }

  // LFO for shimmer movement
  const lfo = audioContext.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = params.lfoRate;

  // Connect LFO to modulate shimmer gains slightly
  const lfoGain = audioContext.createGain();
  lfoGain.gain.value = 0.2; // Subtle amplitude modulation
  lfo.connect(lfoGain);

  gains.forEach((gain, i) => {
    // Phase offset for each oscillator
    const phase = (i / params.oscillatorCount) * Math.PI * 2;
    // Would need DelayNode for true phase offset, approximate with timing
    lfoGain.connect(gain.gain);
  });

  return {
    oscillators,
    panners,
    gains,
    masterGain,
    lfo,
  };
}

export function startShimmerLayer(layer: ShimmerLayer, when: number = 0): void {
  layer.oscillators.forEach(osc => osc.start(when));
  layer.lfo.start(when);
}

export function stopShimmerLayer(layer: ShimmerLayer, when: number = 0): void {
  layer.oscillators.forEach(osc => osc.stop(when));
  layer.lfo.stop(when);
}
```

**Step 4: Run test to verify it passes**

Run: `cd apps/backbay/client/web && bun test shimmer.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add apps/backbay/client/web/src/lib/sigil/audio/shimmer.ts
git add apps/backbay/client/web/src/lib/sigil/audio/__tests__/shimmer.test.ts
git commit -m "feat(audio): add shimmer effect with rarity-scaled detuned oscillators"
```

---

## Phase 3: Layer Mixer

### Task 3.1: Create Layer Mixer with Rarity Gating

**Files:**
- Modify: `apps/backbay/client/web/src/lib/sigil/audio/layers.ts`
- Create: `apps/backbay/client/web/src/lib/sigil/audio/__tests__/layers.test.ts`

**Step 1: Write failing test**

```typescript
// apps/backbay/client/web/src/lib/sigil/audio/__tests__/layers.test.ts
import { LayerMixer, createLayerMixer } from '../layers';
import { RARITY_AUDIO_CONFIG } from '../types';

describe('Layer Mixer', () => {
  it('should only create layers allowed by rarity', () => {
    const mixer = createLayerMixer({
      rarity: 'common',
      style: 'gothic',
      seed: 'test',
    });

    expect(mixer.activeLayers).toEqual(['seed_drone']);
  });

  it('should unlock all layers for mythic', () => {
    const mixer = createLayerMixer({
      rarity: 'mythic',
      style: 'celestial',
      seed: 'test',
    });

    expect(mixer.activeLayers).toEqual(RARITY_AUDIO_CONFIG.mythic.layers);
  });

  it('should provide individual layer volume control', () => {
    const mixer = createLayerMixer({
      rarity: 'legendary',
      style: 'runic',
      seed: 'test',
    });

    expect(mixer.getLayerVolume('seed_drone')).toBeDefined();
    expect(mixer.setLayerVolume).toBeDefined();
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd apps/backbay/client/web && bun test layers.test.ts`
Expected: FAIL

**Step 3: Implement layer mixer**

```typescript
// apps/backbay/client/web/src/lib/sigil/audio/layers.ts
import {
  SigilStyle,
  RarityTier,
  AudioLayer,
  RARITY_AUDIO_CONFIG,
  STYLE_AUDIO_PROFILES,
} from './types';
import { calculateLfoParams, createLfoNode, LfoParams } from './lfo';
import { calculateHarmonicPanPositions, calculateLayerPanZones, createStereoPanner } from './stereo';
import { createLayeredReverb, LayeredReverb } from './reverb';
import { calculateShimmerParams, createShimmerLayer, ShimmerLayer } from './shimmer';

export interface LayerMixerConfig {
  rarity: RarityTier;
  style: SigilStyle;
  seed: string;
  element?: string;
  symmetry?: string;
}

export interface LayerState {
  volume: number;
  muted: boolean;
  nodes: AudioNode[];
}

export interface LayerMixer {
  activeLayers: AudioLayer[];
  masterGain: GainNode;
  layerGains: Map<AudioLayer, GainNode>;
  getLayerVolume: (layer: AudioLayer) => number;
  setLayerVolume: (layer: AudioLayer, volume: number) => void;
  muteLayer: (layer: AudioLayer, muted: boolean) => void;
  connect: (destination: AudioNode) => void;
  disconnect: () => void;
}

// Default layer volumes (relative to master)
const DEFAULT_LAYER_VOLUMES: Record<AudioLayer, number> = {
  seed_drone: 1.0,
  trait_texture: 0.6,
  shimmer: 0.4,
  lfo_movement: 0.5,
  epoch_atmosphere: 0.3,
};

export function createLayerMixer(
  config: LayerMixerConfig,
  audioContext?: AudioContext
): LayerMixer {
  const rarityConfig = RARITY_AUDIO_CONFIG[config.rarity];
  const activeLayers = [...rarityConfig.layers];

  const layerGains = new Map<AudioLayer, GainNode>();
  let masterGain: GainNode | null = null;

  // If we have an audio context, create the actual nodes
  if (audioContext) {
    masterGain = audioContext.createGain();
    masterGain.gain.value = rarityConfig.volumeMultiplier;

    activeLayers.forEach(layer => {
      const gain = audioContext.createGain();
      gain.gain.value = DEFAULT_LAYER_VOLUMES[layer];
      gain.connect(masterGain!);
      layerGains.set(layer, gain);
    });
  }

  return {
    activeLayers,
    masterGain: masterGain!,
    layerGains,

    getLayerVolume(layer: AudioLayer): number {
      const gain = layerGains.get(layer);
      return gain?.gain.value ?? 0;
    },

    setLayerVolume(layer: AudioLayer, volume: number): void {
      const gain = layerGains.get(layer);
      if (gain) {
        gain.gain.value = Math.max(0, Math.min(1, volume));
      }
    },

    muteLayer(layer: AudioLayer, muted: boolean): void {
      const gain = layerGains.get(layer);
      if (gain) {
        gain.gain.value = muted ? 0 : DEFAULT_LAYER_VOLUMES[layer];
      }
    },

    connect(destination: AudioNode): void {
      masterGain?.connect(destination);
    },

    disconnect(): void {
      masterGain?.disconnect();
      layerGains.forEach(gain => gain.disconnect());
    },
  };
}

export interface FullSynthesizerConfig extends LayerMixerConfig {
  baseFrequency: number;
}

export interface FullSynthesizer {
  mixer: LayerMixer;
  oscillators: OscillatorNode[];
  shimmerLayer: ShimmerLayer | null;
  reverb: LayeredReverb | null;
  lfos: OscillatorNode[];
  start: (when?: number) => void;
  stop: (when?: number) => void;
}

export async function createFullSynthesizer(
  audioContext: AudioContext,
  config: FullSynthesizerConfig
): Promise<FullSynthesizer> {
  const mixer = createLayerMixer(config, audioContext);
  const rarityConfig = RARITY_AUDIO_CONFIG[config.rarity];
  const styleProfile = STYLE_AUDIO_PROFILES[config.style];

  const oscillators: OscillatorNode[] = [];
  const lfos: OscillatorNode[] = [];

  // Create seed drone oscillators (always active)
  const harmonicCount = Math.floor(
    (rarityConfig.harmonicCount.min + rarityConfig.harmonicCount.max) / 2
  );
  const harmonicPans = calculateHarmonicPanPositions(
    harmonicCount,
    config.symmetry ?? 'bilateral',
    config.rarity
  );

  const droneGain = mixer.layerGains.get('seed_drone');

  for (let i = 0; i < harmonicCount; i++) {
    const osc = audioContext.createOscillator();
    osc.type = i === 0 ? styleProfile.oscillatorType : 'sine';
    osc.frequency.value = config.baseFrequency * (i + 1);

    const harmGain = audioContext.createGain();
    harmGain.gain.value = 1 / (i + 1); // Harmonic series falloff

    const panner = createStereoPanner(audioContext, harmonicPans[i]);

    osc.connect(harmGain);
    harmGain.connect(panner);
    if (droneGain) {
      panner.connect(droneGain);
    }

    oscillators.push(osc);
  }

  // Create shimmer layer if rarity allows
  let shimmerLayer: ShimmerLayer | null = null;
  if (mixer.activeLayers.includes('shimmer')) {
    const shimmerParams = calculateShimmerParams(config.style, config.rarity);
    shimmerLayer = createShimmerLayer(audioContext, config.baseFrequency, shimmerParams);

    if (shimmerLayer) {
      const shimmerGain = mixer.layerGains.get('shimmer');
      if (shimmerGain) {
        shimmerLayer.masterGain.connect(shimmerGain);
      }
    }
  }

  // Create LFO movement if rarity allows
  if (mixer.activeLayers.includes('lfo_movement')) {
    const lfoParams = calculateLfoParams({
      style: config.style,
      element: config.element,
      symmetry: config.symmetry ?? 'bilateral',
      rarity: config.rarity,
    });

    // Apply LFO to filter and pitch
    lfoParams.targets.forEach(target => {
      if (target.depth > 0) {
        const lfo = createLfoNode(audioContext, lfoParams);
        lfos.push(lfo);
        // Would connect to appropriate targets here
      }
    });
  }

  // Create reverb
  let reverb: LayeredReverb | null = null;
  if (rarityConfig.reverbWet.early > 0 || rarityConfig.reverbWet.tail > 0) {
    reverb = await createLayeredReverb(audioContext, {
      style: config.style,
      seed: config.seed,
      rarity: config.rarity,
    });

    // Route mixer through reverb
    mixer.masterGain.connect(reverb.earlyConvolver);
    mixer.masterGain.connect(reverb.lateConvolver);
    mixer.masterGain.connect(reverb.dryGain);
  }

  return {
    mixer,
    oscillators,
    shimmerLayer,
    reverb,
    lfos,

    start(when: number = 0): void {
      oscillators.forEach(osc => osc.start(when));
      lfos.forEach(lfo => lfo.start(when));
      if (shimmerLayer) {
        shimmerLayer.oscillators.forEach(osc => osc.start(when));
        shimmerLayer.lfo.start(when);
      }
    },

    stop(when: number = 0): void {
      oscillators.forEach(osc => osc.stop(when));
      lfos.forEach(lfo => lfo.stop(when));
      if (shimmerLayer) {
        shimmerLayer.oscillators.forEach(osc => osc.stop(when));
        shimmerLayer.lfo.stop(when);
      }
    },
  };
}
```

**Step 4: Run test to verify it passes**

Run: `cd apps/backbay/client/web && bun test layers.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add apps/backbay/client/web/src/lib/sigil/audio/layers.ts
git add apps/backbay/client/web/src/lib/sigil/audio/__tests__/layers.test.ts
git commit -m "feat(audio): implement full layer mixer with rarity-gated synthesis"
```

---

### Task 3.2: Create Generative Sample Fallback

**Files:**
- Modify: `apps/backbay/client/web/src/lib/sigil/audio/samples.ts`
- Create: `apps/backbay/client/web/src/lib/sigil/audio/__tests__/samples.test.ts`

**Step 1: Write failing test**

```typescript
// apps/backbay/client/web/src/lib/sigil/audio/__tests__/samples.test.ts
import { generateFallbackTexture, TextureType } from '../samples';

describe('Generative Fallback Textures', () => {
  it('should generate texture for each style', async () => {
    const audioContext = new OfflineAudioContext(2, 44100, 44100);

    const buffer = await generateFallbackTexture(audioContext, 'gothic');
    expect(buffer).toBeDefined();
    expect(buffer.numberOfChannels).toBe(2);
    expect(buffer.duration).toBeGreaterThan(0);
  });

  it('should generate different textures per style', async () => {
    const audioContext1 = new OfflineAudioContext(2, 44100, 44100);
    const audioContext2 = new OfflineAudioContext(2, 44100, 44100);

    const gothic = await generateFallbackTexture(audioContext1, 'gothic');
    const crystalline = await generateFallbackTexture(audioContext2, 'crystalline');

    // Compare RMS - should be noticeably different
    const gothicRms = calculateRms(gothic.getChannelData(0));
    const crystallineRms = calculateRms(crystalline.getChannelData(0));

    expect(Math.abs(gothicRms - crystallineRms)).toBeGreaterThan(0.01);
  });
});

function calculateRms(data: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    sum += data[i] * data[i];
  }
  return Math.sqrt(sum / data.length);
}
```

**Step 2: Run test to verify it fails**

Run: `cd apps/backbay/client/web && bun test samples.test.ts`
Expected: FAIL

**Step 3: Implement generative fallback**

```typescript
// apps/backbay/client/web/src/lib/sigil/audio/samples.ts
import { SigilStyle, STYLE_AUDIO_PROFILES } from './types';

export type TextureType = 'noise' | 'drone' | 'bell' | 'pad';

interface TextureConfig {
  type: TextureType;
  filterFreq: number;
  filterQ: number;
  noiseColor: 'white' | 'pink' | 'brown';
  modulationRate: number;
  duration: number;
}

const STYLE_TEXTURE_CONFIGS: Record<SigilStyle, TextureConfig> = {
  gothic: {
    type: 'noise',
    filterFreq: 400,
    filterQ: 2,
    noiseColor: 'brown',
    modulationRate: 0.3,
    duration: 2.0,
  },
  circuit: {
    type: 'noise',
    filterFreq: 2000,
    filterQ: 5,
    noiseColor: 'white',
    modulationRate: 8.0,
    duration: 0.5,
  },
  runic: {
    type: 'drone',
    filterFreq: 200,
    filterQ: 1,
    noiseColor: 'brown',
    modulationRate: 0.1,
    duration: 4.0,
  },
  organic: {
    type: 'noise',
    filterFreq: 800,
    filterQ: 1.5,
    noiseColor: 'pink',
    modulationRate: 0.8,
    duration: 1.5,
  },
  crystalline: {
    type: 'bell',
    filterFreq: 4000,
    filterQ: 8,
    noiseColor: 'white',
    modulationRate: 3.0,
    duration: 2.5,
  },
  abyssal: {
    type: 'drone',
    filterFreq: 100,
    filterQ: 0.5,
    noiseColor: 'brown',
    modulationRate: 0.05,
    duration: 6.0,
  },
  celestial: {
    type: 'pad',
    filterFreq: 2000,
    filterQ: 1,
    noiseColor: 'pink',
    modulationRate: 0.4,
    duration: 3.0,
  },
  spectral: {
    type: 'noise',
    filterFreq: 1200,
    filterQ: 3,
    noiseColor: 'pink',
    modulationRate: 0.6,
    duration: 3.5,
  },
};

function generateNoise(
  length: number,
  color: 'white' | 'pink' | 'brown'
): Float32Array {
  const data = new Float32Array(length);

  if (color === 'white') {
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  } else if (color === 'pink') {
    // Simple pink noise approximation
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
  } else { // brown
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (last + (0.02 * white)) / 1.02;
      last = data[i];
      data[i] *= 3.5; // Compensate for volume loss
    }
  }

  return data;
}

export async function generateFallbackTexture(
  audioContext: BaseAudioContext,
  style: SigilStyle
): Promise<AudioBuffer> {
  const config = STYLE_TEXTURE_CONFIGS[style];
  const sampleRate = audioContext.sampleRate;
  const length = Math.ceil(config.duration * sampleRate);

  const buffer = audioContext.createBuffer(2, length, sampleRate);
  const leftChannel = buffer.getChannelData(0);
  const rightChannel = buffer.getChannelData(1);

  // Generate base noise
  const noise = generateNoise(length, config.noiseColor);

  // Apply envelope and filtering (simple approximation)
  const filterCoeff = Math.exp(-2 * Math.PI * config.filterFreq / sampleRate);
  let filteredL = 0;
  let filteredR = 0;

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;

    // Envelope (fade in/out)
    let envelope = 1;
    if (t < 0.1) envelope = t / 0.1;
    if (t > config.duration - 0.2) envelope = (config.duration - t) / 0.2;

    // Modulation
    const mod = 1 + 0.3 * Math.sin(2 * Math.PI * config.modulationRate * t);

    // Simple low-pass filter
    const input = noise[i] * envelope * mod;
    filteredL = filteredL + (1 - filterCoeff) * (input - filteredL);
    filteredR = filteredR + (1 - filterCoeff) * (input * 0.9 + noise[(i + 100) % length] * 0.1 - filteredR);

    leftChannel[i] = filteredL;
    rightChannel[i] = filteredR;
  }

  // Normalize
  let max = 0;
  for (let i = 0; i < length; i++) {
    max = Math.max(max, Math.abs(leftChannel[i]), Math.abs(rightChannel[i]));
  }
  if (max > 0) {
    const norm = 0.8 / max;
    for (let i = 0; i < length; i++) {
      leftChannel[i] *= norm;
      rightChannel[i] *= norm;
    }
  }

  return buffer;
}

// Texture cache
const textureCache = new Map<string, AudioBuffer>();

export async function getOrGenerateTexture(
  audioContext: BaseAudioContext,
  style: SigilStyle,
  sampleUrl?: string
): Promise<AudioBuffer> {
  const cacheKey = sampleUrl ?? `generated-${style}`;

  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  let buffer: AudioBuffer;

  if (sampleUrl) {
    try {
      const response = await fetch(sampleUrl);
      const arrayBuffer = await response.arrayBuffer();
      buffer = await audioContext.decodeAudioData(arrayBuffer);
    } catch {
      // Fallback to generated
      buffer = await generateFallbackTexture(audioContext, style);
    }
  } else {
    buffer = await generateFallbackTexture(audioContext, style);
  }

  textureCache.set(cacheKey, buffer);
  return buffer;
}

export function clearTextureCache(): void {
  textureCache.clear();
}
```

**Step 4: Run test to verify it passes**

Run: `cd apps/backbay/client/web && bun test samples.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add apps/backbay/client/web/src/lib/sigil/audio/samples.ts
git add apps/backbay/client/web/src/lib/sigil/audio/__tests__/samples.test.ts
git commit -m "feat(audio): add generative fallback textures for each style"
```

---

## Phase 4: Epoch Integration

### Task 4.1: Create Epoch Audio Modulator

**Files:**
- Create: `apps/backbay/client/web/src/lib/sigil/audio/epochModulation.ts`
- Create: `apps/backbay/client/web/src/lib/sigil/audio/__tests__/epochModulation.test.ts`

**Step 1: Write failing test**

```typescript
// apps/backbay/client/web/src/lib/sigil/audio/__tests__/epochModulation.test.ts
import {
  calculateEpochModulation,
  EpochModulation,
  MoonPhase
} from '../epochModulation';

describe('Epoch Mood Tinting', () => {
  it('should brighten filter for light mood', () => {
    const mod = calculateEpochModulation({
      mood: { light: 0.8, dark: 0.2, energy: 0.5, tension: 0.3 },
      lunarPhase: 'full',
      epochHour: 6,
    });

    expect(mod.filterBias).toBeGreaterThan(0);
  });

  it('should darken filter for dark mood', () => {
    const mod = calculateEpochModulation({
      mood: { light: 0.2, dark: 0.8, energy: 0.5, tension: 0.3 },
      lunarPhase: 'new',
      epochHour: 21,
    });

    expect(mod.filterBias).toBeLessThan(0);
  });
});

describe('Lunar Phase Effects', () => {
  it('should maximize shimmer on full moon', () => {
    const full = calculateEpochModulation({
      mood: { light: 0.5, dark: 0.5, energy: 0.5, tension: 0.3 },
      lunarPhase: 'full',
      epochHour: 12,
    });

    const newMoon = calculateEpochModulation({
      mood: { light: 0.5, dark: 0.5, energy: 0.5, tension: 0.3 },
      lunarPhase: 'new',
      epochHour: 12,
    });

    expect(full.shimmerMultiplier).toBeGreaterThan(newMoon.shimmerMultiplier);
  });

  it('should slow LFO on new moon', () => {
    const newMoon = calculateEpochModulation({
      mood: { light: 0.5, dark: 0.5, energy: 0.5, tension: 0.3 },
      lunarPhase: 'new',
      epochHour: 12,
    });

    expect(newMoon.lfoMultiplier).toBeLessThan(1);
  });
});

describe('Time of Epoch Effects', () => {
  it('should be brightest at midday', () => {
    const midday = calculateEpochModulation({
      mood: { light: 0.5, dark: 0.5, energy: 0.5, tension: 0.3 },
      lunarPhase: 'full',
      epochHour: 7,  // midday is 6-9
    });

    const midnight = calculateEpochModulation({
      mood: { light: 0.5, dark: 0.5, energy: 0.5, tension: 0.3 },
      lunarPhase: 'full',
      epochHour: 22, // midnight is 21-24
    });

    expect(midday.filterBias).toBeGreaterThan(midnight.filterBias);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd apps/backbay/client/web && bun test epochModulation.test.ts`
Expected: FAIL

**Step 3: Implement epoch modulation**

```typescript
// apps/backbay/client/web/src/lib/sigil/audio/epochModulation.ts

export type MoonPhase =
  | 'new'
  | 'waxing_crescent'
  | 'first_quarter'
  | 'waxing_gibbous'
  | 'full'
  | 'waning_gibbous'
  | 'last_quarter'
  | 'waning_crescent';

export interface EpochMood {
  light: number;    // 0-1
  dark: number;     // 0-1
  energy: number;   // 0-1
  tension: number;  // 0-1
}

export interface EpochState {
  mood: EpochMood;
  lunarPhase: MoonPhase;
  epochHour: number;  // 0-24
}

export interface EpochModulation {
  filterBias: number;        // Hz adjustment to filter cutoff
  reverbDamping: number;     // 0-1 adjustment
  lfoMultiplier: number;     // multiplier on LFO rate
  shimmerMultiplier: number; // multiplier on shimmer amount
  stereoActivity: number;    // 0-1 pan movement intensity
  attackMultiplier: number;  // envelope speed adjustment
  harmonicEmphasis: 'upper' | 'lower' | 'balanced';
  epochAtmosphereBlend: number; // 0-1 blend with epoch atmosphere
}

// Lunar phase effects
const LUNAR_EFFECTS: Record<MoonPhase, {
  lfoMult: number;
  reverbTailMult: number;
  shimmer: number;
}> = {
  new: { lfoMult: 0.5, reverbTailMult: 1.3, shimmer: 0 },
  waxing_crescent: { lfoMult: 0.7, reverbTailMult: 1.2, shimmer: 0.15 },
  first_quarter: { lfoMult: 0.9, reverbTailMult: 1.1, shimmer: 0.3 },
  waxing_gibbous: { lfoMult: 1.1, reverbTailMult: 1.0, shimmer: 0.5 },
  full: { lfoMult: 1.3, reverbTailMult: 0.9, shimmer: 1.0 },
  waning_gibbous: { lfoMult: 1.1, reverbTailMult: 1.0, shimmer: 0.7 },
  last_quarter: { lfoMult: 0.9, reverbTailMult: 1.1, shimmer: 0.4 },
  waning_crescent: { lfoMult: 0.6, reverbTailMult: 1.25, shimmer: 0.2 },
};

// Time of epoch periods
interface EpochPeriod {
  start: number;
  end: number;
  filterBias: number;
  lfoMult: number;
  character: string;
}

const EPOCH_PERIODS: EpochPeriod[] = [
  { start: 0, end: 3, filterBias: 200, lfoMult: 0.8, character: 'dawn' },
  { start: 3, end: 6, filterBias: 600, lfoMult: 1.1, character: 'morning' },
  { start: 6, end: 9, filterBias: 800, lfoMult: 1.2, character: 'midday' },
  { start: 9, end: 12, filterBias: 400, lfoMult: 1.0, character: 'afternoon' },
  { start: 12, end: 15, filterBias: 0, lfoMult: 0.9, character: 'dusk' },
  { start: 15, end: 18, filterBias: -200, lfoMult: 0.7, character: 'evening' },
  { start: 18, end: 21, filterBias: -500, lfoMult: 0.5, character: 'night' },
  { start: 21, end: 24, filterBias: -700, lfoMult: 0.4, character: 'midnight' },
];

function getEpochPeriod(hour: number): EpochPeriod {
  const normalizedHour = hour % 24;
  return EPOCH_PERIODS.find(p =>
    normalizedHour >= p.start && normalizedHour < p.end
  ) ?? EPOCH_PERIODS[0];
}

export function calculateEpochModulation(state: EpochState): EpochModulation {
  const { mood, lunarPhase, epochHour } = state;
  const lunar = LUNAR_EFFECTS[lunarPhase];
  const period = getEpochPeriod(epochHour);

  // Mood-based filter adjustment
  const moodFilterBias = (mood.light - mood.dark) * 800; // -800 to +800 Hz

  // Energy affects LFO and attack
  const energyLfoMult = 0.6 + mood.energy * 0.8; // 0.6 to 1.4
  const attackMult = 1.4 - mood.energy * 0.6;    // 0.8 to 1.4 (low energy = slow attack)

  // Tension affects detune and resonance (via stereo activity as proxy)
  const stereoActivity = 0.3 + mood.tension * 0.7;

  // Combine all effects
  const filterBias = moodFilterBias + period.filterBias;
  const lfoMultiplier = lunar.lfoMult * energyLfoMult * period.lfoMult;
  const shimmerMultiplier = lunar.shimmer;

  // Harmonic emphasis based on mood
  let harmonicEmphasis: 'upper' | 'lower' | 'balanced';
  if (mood.light - mood.dark > 0.3) {
    harmonicEmphasis = 'upper';
  } else if (mood.dark - mood.light > 0.3) {
    harmonicEmphasis = 'lower';
  } else {
    harmonicEmphasis = 'balanced';
  }

  // Reverb damping (darker = more damping = warmer)
  const reverbDamping = 0.3 + mood.dark * 0.4;

  return {
    filterBias,
    reverbDamping,
    lfoMultiplier,
    shimmerMultiplier,
    stereoActivity,
    attackMultiplier: attackMult,
    harmonicEmphasis,
    epochAtmosphereBlend: 0.4, // Fixed for mythic, scaled by rarity in mixer
  };
}

export function applyEpochModulation(
  audioContext: AudioContext,
  filter: BiquadFilterNode,
  modulation: EpochModulation,
  transitionTime: number = 2.0
): void {
  const now = audioContext.currentTime;

  // Smoothly transition filter
  filter.frequency.linearRampToValueAtTime(
    filter.frequency.value + modulation.filterBias,
    now + transitionTime
  );
}
```

**Step 4: Run test to verify it passes**

Run: `cd apps/backbay/client/web && bun test epochModulation.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add apps/backbay/client/web/src/lib/sigil/audio/epochModulation.ts
git add apps/backbay/client/web/src/lib/sigil/audio/__tests__/epochModulation.test.ts
git commit -m "feat(audio): add epoch modulation with mood, lunar, and time-of-epoch effects"
```

---

### Task 4.2: Create Epoch-Sigil Crossfade Mixer

**Files:**
- Create: `apps/backbay/client/web/src/lib/sigil/audio/epochCrossfade.ts`
- Create: `apps/backbay/client/web/src/lib/sigil/audio/__tests__/epochCrossfade.test.ts`

**Step 1: Write failing test**

```typescript
// apps/backbay/client/web/src/lib/sigil/audio/__tests__/epochCrossfade.test.ts
import { calculateCrossfadeParams, CrossfadeParams } from '../epochCrossfade';

describe('Epoch-Sigil Crossfade', () => {
  it('should return 100% sigil for common rarity', () => {
    const params = calculateCrossfadeParams('common');
    expect(params.sigilWeight).toBe(1.0);
    expect(params.epochWeight).toBe(0);
  });

  it('should blend for mythic rarity', () => {
    const params = calculateCrossfadeParams('mythic');
    expect(params.sigilWeight).toBeLessThan(1.0);
    expect(params.epochWeight).toBeGreaterThan(0);
    expect(params.sigilWeight + params.epochWeight).toBeCloseTo(1.0);
  });

  it('should define frequency split zones', () => {
    const params = calculateCrossfadeParams('mythic');
    expect(params.frequencySplit).toBeDefined();
    expect(params.frequencySplit.sigilBand).toEqual({ low: 80, high: 2000 });
    expect(params.frequencySplit.epochBand).toBeDefined();
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd apps/backbay/client/web && bun test epochCrossfade.test.ts`
Expected: FAIL

**Step 3: Implement crossfade mixer**

```typescript
// apps/backbay/client/web/src/lib/sigil/audio/epochCrossfade.ts
import { RarityTier, RARITY_AUDIO_CONFIG } from './types';

export interface FrequencyBand {
  low: number;
  high: number;
}

export interface FrequencySplit {
  sigilBand: FrequencyBand;      // Sigil owns mids
  epochSubBand: FrequencyBand;   // Epoch owns sub
  epochAirBand: FrequencyBand;   // Epoch owns air/highs
}

export interface CrossfadeParams {
  sigilWeight: number;       // 0-1
  epochWeight: number;       // 0-1
  frequencySplit: FrequencySplit;
  sidechainAmount: number;   // How much epoch ducks for sigil
  crossfadeTime: number;     // Seconds for blend transitions
}

// Rarity blend ratios (sigil : epoch)
const RARITY_BLEND: Record<RarityTier, { sigil: number; epoch: number }> = {
  common: { sigil: 1.0, epoch: 0 },
  uncommon: { sigil: 0.95, epoch: 0.05 },
  rare: { sigil: 0.85, epoch: 0.15 },
  legendary: { sigil: 0.70, epoch: 0.30 },
  mythic: { sigil: 0.60, epoch: 0.40 },
};

export function calculateCrossfadeParams(rarity: RarityTier): CrossfadeParams {
  const blend = RARITY_BLEND[rarity];

  return {
    sigilWeight: blend.sigil,
    epochWeight: blend.epoch,
    frequencySplit: {
      sigilBand: { low: 80, high: 2000 },      // Sigil owns the "body"
      epochSubBand: { low: 20, high: 80 },     // Epoch provides sub foundation
      epochAirBand: { low: 8000, high: 20000 }, // Epoch provides air/shimmer
    },
    sidechainAmount: blend.epoch > 0 ? 0.3 : 0,
    crossfadeTime: 2.0,
  };
}

export interface EpochSigilMixer {
  sigilInput: GainNode;
  epochInput: GainNode;
  output: GainNode;
  setSigilWeight: (weight: number, transitionTime?: number) => void;
  setEpochWeight: (weight: number, transitionTime?: number) => void;
}

export function createEpochSigilMixer(
  audioContext: AudioContext,
  params: CrossfadeParams
): EpochSigilMixer {
  const sigilInput = audioContext.createGain();
  const epochInput = audioContext.createGain();
  const output = audioContext.createGain();

  sigilInput.gain.value = params.sigilWeight;
  epochInput.gain.value = params.epochWeight;

  // Create frequency split filters for epoch
  const epochLowpass = audioContext.createBiquadFilter();
  epochLowpass.type = 'lowpass';
  epochLowpass.frequency.value = params.frequencySplit.epochSubBand.high;

  const epochHighpass = audioContext.createBiquadFilter();
  epochHighpass.type = 'highpass';
  epochHighpass.frequency.value = params.frequencySplit.epochAirBand.low;

  // Bandpass for sigil (mid frequencies)
  const sigilLowpass = audioContext.createBiquadFilter();
  sigilLowpass.type = 'lowpass';
  sigilLowpass.frequency.value = params.frequencySplit.sigilBand.high;

  const sigilHighpass = audioContext.createBiquadFilter();
  sigilHighpass.type = 'highpass';
  sigilHighpass.frequency.value = params.frequencySplit.sigilBand.low;

  // Route sigil through bandpass
  sigilInput.connect(sigilHighpass);
  sigilHighpass.connect(sigilLowpass);
  sigilLowpass.connect(output);

  // Route epoch through frequency splits
  epochInput.connect(epochLowpass);
  epochLowpass.connect(output);

  epochInput.connect(epochHighpass);
  epochHighpass.connect(output);

  // Also add some epoch mid for blending (reduced)
  const epochMidGain = audioContext.createGain();
  epochMidGain.gain.value = 0.3; // Reduced mid presence
  epochInput.connect(epochMidGain);
  epochMidGain.connect(output);

  return {
    sigilInput,
    epochInput,
    output,

    setSigilWeight(weight: number, transitionTime: number = 2.0): void {
      const now = audioContext.currentTime;
      sigilInput.gain.linearRampToValueAtTime(weight, now + transitionTime);
    },

    setEpochWeight(weight: number, transitionTime: number = 2.0): void {
      const now = audioContext.currentTime;
      epochInput.gain.linearRampToValueAtTime(weight, now + transitionTime);
    },
  };
}
```

**Step 4: Run test to verify it passes**

Run: `cd apps/backbay/client/web && bun test epochCrossfade.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add apps/backbay/client/web/src/lib/sigil/audio/epochCrossfade.ts
git add apps/backbay/client/web/src/lib/sigil/audio/__tests__/epochCrossfade.test.ts
git commit -m "feat(audio): add epoch-sigil crossfade mixer with frequency splitting"
```

---

## Phase 5: Integration - Update useSigilAudio Hook

### Task 5.1: Refactor useSigilAudio to Use New System

**Files:**
- Modify: `apps/backbay/client/web/src/components/apps/Baia/hooks/useSigilAudio.ts`
- Modify: `apps/backbay/client/web/src/components/apps/Baia/hooks/__tests__/useSigilAudio.test.ts`

**Step 1: Update tests for new capabilities**

```typescript
// Add to useSigilAudio.test.ts
describe('useSigilAudio - Full System', () => {
  it('should use layer mixer based on rarity', () => {
    const { result } = renderHook(() =>
      useSigilAudio(createMockSigil({ rarity: 'legendary' }))
    );

    expect(result.current.state.activeLayers).toContain('lfo_movement');
  });

  it('should apply style-specific reverb', () => {
    const { result } = renderHook(() =>
      useSigilAudio(createMockSigil({ style: 'crystalline', rarity: 'rare' }))
    );

    expect(result.current.state.reverbActive).toBe(true);
  });

  it('should respond to epoch state for mythic', () => {
    const { result } = renderHook(() =>
      useSigilAudio(createMockSigil({ rarity: 'mythic' }))
    );

    expect(result.current.state.epochBlendActive).toBe(true);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd apps/backbay/client/web && bun test useSigilAudio.test.ts`
Expected: FAIL - new state properties not present

**Step 3: Refactor hook to use new synthesis system**

```typescript
// apps/backbay/client/web/src/components/apps/Baia/hooks/useSigilAudio.ts
import { useState, useEffect, useCallback, useRef } from 'react';
import type { Sigil } from '@/lib/sigil/types';
import {
  createFullSynthesizer,
  FullSynthesizer,
  createLayerMixer,
} from '@/lib/sigil/audio/layers';
import { computeBaseFrequency } from '@/lib/sigil/audio/seedSynth';
import { RARITY_AUDIO_CONFIG, AudioLayer } from '@/lib/sigil/audio/types';
import { calculateEpochModulation, EpochState } from '@/lib/sigil/audio/epochModulation';
import {
  createEpochSigilMixer,
  calculateCrossfadeParams,
  EpochSigilMixer,
} from '@/lib/sigil/audio/epochCrossfade';
import { useEpochState } from '@/lib/epoch';

export interface SigilAudioState {
  isPlaying: boolean;
  isPaused: boolean;
  isMuted: boolean;
  volume: number;
  currentFrequency: number;
  effectiveVolume: number;
  activeLayers: AudioLayer[];
  reverbActive: boolean;
  shimmerActive: boolean;
  epochBlendActive: boolean;
}

export interface SigilAudioActions {
  play: () => void;
  pause: () => void;
  stop: () => void;
  toggle: () => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  setLayerVolume: (layer: AudioLayer, volume: number) => void;
}

export function useSigilAudio(sigil: Sigil | null): {
  state: SigilAudioState;
  actions: SigilAudioActions;
} {
  const audioContextRef = useRef<AudioContext | null>(null);
  const synthesizerRef = useRef<FullSynthesizer | null>(null);
  const epochMixerRef = useRef<EpochSigilMixer | null>(null);

  const epochState = useEpochState();

  const [state, setState] = useState<SigilAudioState>({
    isPlaying: false,
    isPaused: false,
    isMuted: false,
    volume: 0.7,
    currentFrequency: 0,
    effectiveVolume: 0,
    activeLayers: [],
    reverbActive: false,
    shimmerActive: false,
    epochBlendActive: false,
  });

  // Initialize audio context lazily
  const getAudioContext = useCallback(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContext();
    }
    return audioContextRef.current;
  }, []);

  // Setup synthesizer when sigil changes
  useEffect(() => {
    if (!sigil) return;

    const setupSynthesizer = async () => {
      const audioContext = getAudioContext();
      const baseFrequency = computeBaseFrequency(sigil.seed, sigil.style);
      const rarityConfig = RARITY_AUDIO_CONFIG[sigil.rarity];

      // Create full synthesizer with all layers
      const synthesizer = await createFullSynthesizer(audioContext, {
        rarity: sigil.rarity,
        style: sigil.style,
        seed: sigil.seed,
        element: sigil.traits?.specialElement,
        symmetry: sigil.traits?.symmetry ?? 'bilateral',
        baseFrequency,
      });

      // Create epoch mixer if mythic
      let epochMixer: EpochSigilMixer | null = null;
      if (sigil.rarity === 'mythic') {
        const crossfadeParams = calculateCrossfadeParams(sigil.rarity);
        epochMixer = createEpochSigilMixer(audioContext, crossfadeParams);

        // Connect synthesizer to epoch mixer
        if (synthesizer.reverb) {
          synthesizer.reverb.output.connect(epochMixer.sigilInput);
        } else {
          synthesizer.mixer.masterGain.connect(epochMixer.sigilInput);
        }

        epochMixer.output.connect(audioContext.destination);
      } else {
        // Direct connection for non-mythic
        if (synthesizer.reverb) {
          synthesizer.reverb.output.connect(audioContext.destination);
        } else {
          synthesizer.mixer.masterGain.connect(audioContext.destination);
        }
      }

      synthesizerRef.current = synthesizer;
      epochMixerRef.current = epochMixer;

      setState(prev => ({
        ...prev,
        currentFrequency: baseFrequency,
        effectiveVolume: prev.volume * rarityConfig.volumeMultiplier,
        activeLayers: synthesizer.mixer.activeLayers,
        reverbActive: synthesizer.reverb !== null,
        shimmerActive: synthesizer.shimmerLayer !== null,
        epochBlendActive: epochMixer !== null,
      }));
    };

    setupSynthesizer();

    return () => {
      if (synthesizerRef.current) {
        synthesizerRef.current.stop();
        synthesizerRef.current.mixer.disconnect();
      }
    };
  }, [sigil?.id, sigil?.seed, sigil?.style, sigil?.rarity, getAudioContext]);

  // Apply epoch modulation when epoch state changes (mythic only)
  useEffect(() => {
    if (!epochMixerRef.current || !synthesizerRef.current || !epochState) return;

    const modulation = calculateEpochModulation({
      mood: epochState.mood,
      lunarPhase: epochState.lunarPhase,
      epochHour: epochState.hour,
    });

    // Apply modulation to synthesizer
    // (Would apply to filters, LFO rates, etc.)

  }, [epochState]);

  const play = useCallback(() => {
    const audioContext = audioContextRef.current;
    const synthesizer = synthesizerRef.current;

    if (!audioContext || !synthesizer) return;

    if (audioContext.state === 'suspended') {
      audioContext.resume();
    }

    synthesizer.start();
    setState(prev => ({ ...prev, isPlaying: true, isPaused: false }));
  }, []);

  const pause = useCallback(() => {
    audioContextRef.current?.suspend();
    setState(prev => ({ ...prev, isPaused: true }));
  }, []);

  const stop = useCallback(() => {
    synthesizerRef.current?.stop();
    setState(prev => ({ ...prev, isPlaying: false, isPaused: false }));
  }, []);

  const toggle = useCallback(() => {
    if (state.isPlaying && !state.isPaused) {
      pause();
    } else {
      play();
    }
  }, [state.isPlaying, state.isPaused, play, pause]);

  const setVolume = useCallback((volume: number) => {
    const clampedVolume = Math.max(0, Math.min(1, volume));
    const synthesizer = synthesizerRef.current;

    if (synthesizer) {
      const rarityMult = RARITY_AUDIO_CONFIG[sigil?.rarity ?? 'common'].volumeMultiplier;
      synthesizer.mixer.masterGain.gain.value = clampedVolume * rarityMult;
    }

    setState(prev => ({
      ...prev,
      volume: clampedVolume,
      effectiveVolume: clampedVolume * (sigil ? RARITY_AUDIO_CONFIG[sigil.rarity].volumeMultiplier : 1),
    }));
  }, [sigil?.rarity]);

  const toggleMute = useCallback(() => {
    const synthesizer = synthesizerRef.current;
    const newMuted = !state.isMuted;

    if (synthesizer) {
      synthesizer.mixer.masterGain.gain.value = newMuted ? 0 : state.volume;
    }

    setState(prev => ({ ...prev, isMuted: newMuted }));
  }, [state.isMuted, state.volume]);

  const setLayerVolume = useCallback((layer: AudioLayer, volume: number) => {
    synthesizerRef.current?.mixer.setLayerVolume(layer, volume);
  }, []);

  return {
    state,
    actions: {
      play,
      pause,
      stop,
      toggle,
      setVolume,
      toggleMute,
      setLayerVolume,
    },
  };
}
```

**Step 4: Run test to verify it passes**

Run: `cd apps/backbay/client/web && bun test useSigilAudio.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Baia/hooks/useSigilAudio.ts
git add apps/backbay/client/web/src/components/apps/Baia/hooks/__tests__/useSigilAudio.test.ts
git commit -m "feat(audio): integrate full synthesis system into useSigilAudio hook"
```

---

### Task 5.2: Add Audio Index Exports

**Files:**
- Create: `apps/backbay/client/web/src/lib/sigil/audio/index.ts`

**Step 1: Create barrel export file**

```typescript
// apps/backbay/client/web/src/lib/sigil/audio/index.ts

// Types
export * from './types';

// Core synthesis
export { computeBaseFrequency } from './seedSynth';
export { calculateLfoParams, createLfoNode, connectLfoToTarget } from './lfo';
export type { LfoParams, LfoTarget, LfoTargetType } from './lfo';

// Stereo field
export {
  calculateHarmonicPanPositions,
  calculateLayerPanZones,
  createStereoPanner,
  createPanLfo,
} from './stereo';
export type { PanZone, StereoConfig } from './stereo';

// Effects
export {
  generateImpulseResponse,
  getOrCreateImpulseResponse,
  createLayeredReverb,
  STYLE_REVERB_SPACES,
} from './reverb';
export type { ReverbParams, ReverbSpace, LayeredReverb } from './reverb';

export {
  calculateShimmerParams,
  createShimmerLayer,
  startShimmerLayer,
  stopShimmerLayer,
} from './shimmer';
export type { ShimmerParams, ShimmerLayer } from './shimmer';

// Layers
export {
  createLayerMixer,
  createFullSynthesizer,
} from './layers';
export type { LayerMixer, LayerMixerConfig, FullSynthesizer } from './layers';

// Samples
export {
  generateFallbackTexture,
  getOrGenerateTexture,
  clearTextureCache,
} from './samples';
export type { TextureType } from './samples';

// Epoch integration
export { calculateEpochModulation, applyEpochModulation } from './epochModulation';
export type { EpochModulation, EpochState, EpochMood, MoonPhase } from './epochModulation';

export {
  calculateCrossfadeParams,
  createEpochSigilMixer,
} from './epochCrossfade';
export type { CrossfadeParams, EpochSigilMixer, FrequencyBand } from './epochCrossfade';

// Utilities
export { hashString } from './utils';
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/lib/sigil/audio/index.ts
git commit -m "feat(audio): add barrel exports for audio synthesis system"
```

---

### Task 5.3: Run Full Test Suite

**Files:** None (verification only)

**Step 1: Run all audio tests**

Run: `cd apps/backbay/client/web && bun test src/lib/sigil/audio`
Expected: All tests PASS

**Step 2: Run typecheck**

Run: `cd apps/backbay/client/web && bun typecheck`
Expected: No type errors in audio modules

**Step 3: Commit any fixes**

If any tests fail, fix them and commit.

---

## Summary

**Total Tasks:** 14 tasks across 5 phases

**New Files Created:**
- `lib/sigil/audio/lfo.ts` - LFO parameter calculation and node creation
- `lib/sigil/audio/stereo.ts` - Stereo field management
- `lib/sigil/audio/reverb.ts` - Layered reverb with per-style spaces
- `lib/sigil/audio/shimmer.ts` - Shimmer effect generator
- `lib/sigil/audio/epochModulation.ts` - Epoch mood/lunar/time effects
- `lib/sigil/audio/epochCrossfade.ts` - Sigil-epoch blend mixer
- `lib/sigil/audio/utils.ts` - Shared utilities
- `lib/sigil/audio/index.ts` - Barrel exports
- Test files for each module

**Modified Files:**
- `lib/sigil/audio/types.ts` - Extended with 4 new styles, rarity config
- `lib/sigil/audio/layers.ts` - Full layer mixer implementation
- `lib/sigil/audio/samples.ts` - Generative fallback textures
- `components/apps/Baia/hooks/useSigilAudio.ts` - Integrated new system

**Architecture:**
```
Sigil Input
    │
    ├── Seed → Base Frequency (8 styles)
    │
    ├── Rarity → Layer Unlock (5 tiers)
    │     ├── Common: Seed drone only
    │     ├── Uncommon: + Trait texture
    │     ├── Rare: + Shimmer + Filter LFO
    │     ├── Legendary: + All LFOs + Chorus
    │     └── Mythic: + Epoch atmosphere blend
    │
    ├── Element → LFO Rate/Depth Modulation
    │
    ├── Symmetry → Detune/Stereo Stability
    │
    └── Style → Reverb Space + Envelope + Character

Layer Mixer
    ├── Seed Drone (center, stable)
    ├── Trait Texture (mid-stereo)
    ├── Shimmer (wide, bright)
    ├── LFO Movement (animated)
    └── Epoch Atmosphere (surround, Mythic only)
            │
            ├── Mood Tinting
            ├── Lunar Phase
            └── Time-of-Epoch

Output → Layered Reverb → Epoch Crossfade → Destination
```
