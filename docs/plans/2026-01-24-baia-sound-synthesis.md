# BAIA Sound Synthesis Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add Web Audio synthesis to sigils - deterministic drone generation from seed + trait-based audio modulation.

**Architecture:** Create audio module in `lib/sigil/audio/` with seed-to-synth conversion and trait textures. Expose via `useSigilAudio` React hook.

**Tech Stack:** Web Audio API, TypeScript, React hooks, vitest for testing.

---

## Overview

Phase 0 Sound Synthesis (parallel workstream):
1. Audio types and trait-to-audio mappings
2. Seed synthesizer core (seed → oscillator/filter chain)
3. Trait textures modulation layer
4. Module barrel exports
5. useSigilAudio React hook
6. Integration documentation

## Files to Create (No Overlap with Phase 0 Foundation)

```
apps/backbay/client/web/src/
├── lib/sigil/audio/
│   ├── types.ts              # Audio types, trait mappings
│   ├── seedSynth.ts          # Seed → synth chain
│   ├── traitTextures.ts      # Trait → modulation
│   ├── index.ts              # Barrel exports
│   └── __tests__/
│       ├── types.test.ts
│       ├── seedSynth.test.ts
│       └── traitTextures.test.ts
└── components/apps/Baia/hooks/
    ├── useSigilAudio.ts
    └── __tests__/
        └── useSigilAudio.test.ts
```

---

## Task 1: Audio Types and Trait Mappings

**Files:**
- Create: `apps/backbay/client/web/src/lib/sigil/audio/types.ts`
- Create: `apps/backbay/client/web/src/lib/sigil/audio/__tests__/types.test.ts`

**Step 1: Write the failing test**

```typescript
// __tests__/types.test.ts
import { describe, it, expect } from 'vitest';
import {
  SYMMETRY_INTERVALS,
  ELEMENT_TIMBRES,
  STYLE_AUDIO_PROFILES,
  type SeedAudioParams,
  type SigilAudioState,
} from '../types';

describe('Audio Type Definitions', () => {
  describe('SYMMETRY_INTERVALS', () => {
    it('should map all symmetry types to frequency ratios', () => {
      expect(SYMMETRY_INTERVALS.none).toBe(1.0);
      expect(SYMMETRY_INTERVALS.perfect).toBeCloseTo(1.5, 2);
    });
  });

  describe('ELEMENT_TIMBRES', () => {
    it('should map all elements to waveform configs', () => {
      const elements = ['eye', 'spiral', 'star', 'void', 'flame', 'crown'] as const;
      elements.forEach(el => {
        expect(ELEMENT_TIMBRES[el].waveform).toBeDefined();
        expect(ELEMENT_TIMBRES[el].filterFreq).toBeGreaterThan(0);
      });
    });
  });

  describe('STYLE_AUDIO_PROFILES', () => {
    it('should define profiles for all sigil styles', () => {
      expect(STYLE_AUDIO_PROFILES.gothic.baseOctave).toBe(1);
      expect(STYLE_AUDIO_PROFILES.circuit.baseOctave).toBe(2);
    });
  });
});
```

**Step 2: Run test to verify failure**

```bash
cd apps/backbay/client/web && bun test src/lib/sigil/audio/__tests__/types.test.ts
```

**Step 3: Create types.ts**

```typescript
// types.ts
import type { SymmetryType, SpecialElement, SigilStyle, SigilPalette } from '../types';

export type OscillatorWaveform = 'sine' | 'triangle' | 'square' | 'sawtooth';
export type FilterType = 'lowpass' | 'highpass' | 'bandpass' | 'notch';

export interface ADSREnvelope {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
}

export interface SeedAudioParams {
  seed: string;
  baseFrequency: number;
  harmonics: number[];
  envelope: ADSREnvelope;
  filterCutoff: number;
  filterResonance: number;
}

export interface SigilAudioState {
  isPlaying: boolean;
  isInitialized: boolean;
  volume: number;
  isMuted: boolean;
  currentFrequency: number;
  error: string | null;
}

export interface SigilAudioControls {
  play: () => void;
  pause: () => void;
  stop: () => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
}

export const SYMMETRY_INTERVALS: Record<SymmetryType, number> = {
  none: 1.0,
  bilateral: 1.125,
  radial4: 1.2,
  radial6: 1.333,
  radial8: 1.25,
  perfect: 1.5,
};

export const ELEMENT_TIMBRES: Record<SpecialElement, {
  waveform: OscillatorWaveform;
  filterType: FilterType;
  filterFreq: number;
  filterQ: number;
}> = {
  eye: { waveform: 'triangle', filterType: 'bandpass', filterFreq: 600, filterQ: 3.0 },
  spiral: { waveform: 'sine', filterType: 'lowpass', filterFreq: 300, filterQ: 1.5 },
  star: { waveform: 'triangle', filterType: 'highpass', filterFreq: 200, filterQ: 0.7 },
  void: { waveform: 'sine', filterType: 'lowpass', filterFreq: 150, filterQ: 5.0 },
  flame: { waveform: 'sawtooth', filterType: 'lowpass', filterFreq: 1200, filterQ: 2.0 },
  crown: { waveform: 'square', filterType: 'bandpass', filterFreq: 800, filterQ: 4.0 },
};

export const STYLE_AUDIO_PROFILES: Record<SigilStyle, {
  baseOctave: number;
  harmonicDensity: number;
  attackTime: number;
  releaseTime: number;
  filterBase: number;
}> = {
  gothic: { baseOctave: 1, harmonicDensity: 0.6, attackTime: 1.0, releaseTime: 3.0, filterBase: 200 },
  circuit: { baseOctave: 2, harmonicDensity: 0.8, attackTime: 0.1, releaseTime: 1.0, filterBase: 600 },
  runic: { baseOctave: 2, harmonicDensity: 0.4, attackTime: 0.8, releaseTime: 2.5, filterBase: 400 },
  organic: { baseOctave: 3, harmonicDensity: 0.5, attackTime: 0.5, releaseTime: 2.0, filterBase: 500 },
};

export const PALETTE_FREQUENCY_OFFSETS: Record<SigilPalette, number> = {
  gold: 0, steel: -5, mono: 0, ember: 10, void: -15,
};

export const BASE_FREQUENCY_A1 = 55;
export const DEFAULT_VOLUME = 0.3;
```

**Step 4: Run test to verify pass**

```bash
cd apps/backbay/client/web && bun test src/lib/sigil/audio/__tests__/types.test.ts
```

**Step 5: Commit**

```bash
git add apps/backbay/client/web/src/lib/sigil/audio/
git commit -m "feat(baia-audio): add audio types and trait mappings"
```

---

## Task 2: Seed Synthesizer Core

**Files:**
- Create: `apps/backbay/client/web/src/lib/sigil/audio/seedSynth.ts`
- Create: `apps/backbay/client/web/src/lib/sigil/audio/__tests__/seedSynth.test.ts`

**Step 1: Write the failing test**

```typescript
// __tests__/seedSynth.test.ts
import { describe, it, expect, vi } from 'vitest';
import { seedToAudioParams, seedToBaseFrequency } from '../seedSynth';

// Mock Web Audio API
vi.stubGlobal('AudioContext', vi.fn(() => ({
  createOscillator: vi.fn(() => ({
    type: 'sine', frequency: { value: 0 }, connect: vi.fn(), start: vi.fn(), stop: vi.fn()
  })),
  createGain: vi.fn(() => ({ gain: { value: 1 }, connect: vi.fn() })),
  createBiquadFilter: vi.fn(() => ({ type: 'lowpass', frequency: { value: 0 }, connect: vi.fn() })),
  destination: {},
  currentTime: 0,
})));

describe('seedSynth', () => {
  describe('seedToBaseFrequency', () => {
    it('should produce deterministic frequency', () => {
      const freq1 = seedToBaseFrequency('abcd1234abcd1234', 'gothic');
      const freq2 = seedToBaseFrequency('abcd1234abcd1234', 'gothic');
      expect(freq1).toBe(freq2);
    });

    it('should produce frequency in drone range (30-200 Hz)', () => {
      const freq = seedToBaseFrequency('abcd1234abcd1234', 'gothic');
      expect(freq).toBeGreaterThanOrEqual(30);
      expect(freq).toBeLessThanOrEqual(200);
    });
  });

  describe('seedToAudioParams', () => {
    it('should produce complete params', () => {
      const params = seedToAudioParams('abcd1234abcd1234', 'gothic', 'gold');
      expect(params.baseFrequency).toBeGreaterThan(0);
      expect(params.harmonics.length).toBeGreaterThanOrEqual(1);
      expect(params.envelope).toBeDefined();
    });
  });
});
```

**Step 2: Run test, verify failure**

**Step 3: Create seedSynth.ts**

```typescript
// seedSynth.ts
import { createPRNG } from '../prng';
import { seedToNumber } from '../hash';
import { STYLE_AUDIO_PROFILES, PALETTE_FREQUENCY_OFFSETS, BASE_FREQUENCY_A1, DEFAULT_VOLUME } from './types';
import type { SeedAudioParams, ADSREnvelope, OscillatorWaveform } from './types';
import type { SigilStyle, SigilPalette } from '../types';

export function seedToBaseFrequency(seed: string, style: SigilStyle, palette: SigilPalette = 'gold'): number {
  const rng = createPRNG(seedToNumber(seed));
  const profile = STYLE_AUDIO_PROFILES[style];
  const octaveMultiplier = Math.pow(2, profile.baseOctave - 1);
  const baseA = BASE_FREQUENCY_A1 * octaveMultiplier;
  const variation = 0.5 + rng.next() * 0.5;
  let frequency = baseA * variation;
  const centsOffset = PALETTE_FREQUENCY_OFFSETS[palette];
  frequency *= Math.pow(2, centsOffset / 1200);
  return frequency;
}

export function seedToHarmonics(seed: string, style: SigilStyle): number[] {
  const rng = createPRNG(seedToNumber(seed) + 1000);
  const profile = STYLE_AUDIO_PROFILES[style];
  const harmonics: number[] = [1];
  const maxHarmonics = Math.floor(2 + profile.harmonicDensity * 6);
  for (let i = 2; i <= maxHarmonics; i++) {
    if (rng.next() < profile.harmonicDensity * (1 - (i - 2) / maxHarmonics)) {
      harmonics.push(i);
    }
  }
  return harmonics;
}

export function seedToEnvelope(seed: string, style: SigilStyle): ADSREnvelope {
  const rng = createPRNG(seedToNumber(seed) + 2000);
  const profile = STYLE_AUDIO_PROFILES[style];
  return {
    attack: profile.attackTime * (0.5 + rng.next()),
    decay: 0.3 + rng.next() * 0.4,
    sustain: 0.5 + rng.next() * 0.4,
    release: profile.releaseTime * (0.5 + rng.next()),
  };
}

export function seedToAudioParams(seed: string, style: SigilStyle, palette: SigilPalette): SeedAudioParams {
  const rng = createPRNG(seedToNumber(seed) + 3000);
  const profile = STYLE_AUDIO_PROFILES[style];
  return {
    seed,
    baseFrequency: seedToBaseFrequency(seed, style, palette),
    harmonics: seedToHarmonics(seed, style),
    envelope: seedToEnvelope(seed, style),
    filterCutoff: profile.filterBase * (0.5 + rng.next() * 1.5),
    filterResonance: 0.5 + rng.next() * 3,
  };
}

export interface SynthChain {
  start: () => void;
  stop: () => void;
  setVolume: (v: number) => void;
  dispose: () => void;
}

export function createSynthChain(params: SeedAudioParams, waveform: OscillatorWaveform = 'sine'): SynthChain {
  const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
  const masterGain = ctx.createGain();
  masterGain.gain.value = DEFAULT_VOLUME;
  masterGain.connect(ctx.destination);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = params.filterCutoff;
  filter.Q.value = params.filterResonance;
  filter.connect(masterGain);

  const oscillators = params.harmonics.map((h) => {
    const osc = ctx.createOscillator();
    osc.type = waveform;
    osc.frequency.value = params.baseFrequency * h;
    const gain = ctx.createGain();
    gain.gain.value = 1 / (h * h);
    osc.connect(gain);
    gain.connect(filter);
    return osc;
  });

  let playing = false;

  return {
    start() {
      if (playing) return;
      oscillators.forEach(o => o.start());
      playing = true;
    },
    stop() {
      if (!playing) return;
      oscillators.forEach(o => o.stop());
      playing = false;
    },
    setVolume(v: number) {
      masterGain.gain.value = Math.max(0, Math.min(1, v));
    },
    dispose() {
      this.stop();
      ctx.close();
    },
  };
}
```

**Step 4: Run test, verify pass**

**Step 5: Commit**

```bash
git add apps/backbay/client/web/src/lib/sigil/audio/
git commit -m "feat(baia-audio): add seed-to-synth conversion"
```

---

## Task 3: Trait Textures Modulation

**Files:**
- Create: `apps/backbay/client/web/src/lib/sigil/audio/traitTextures.ts`
- Create: `apps/backbay/client/web/src/lib/sigil/audio/__tests__/traitTextures.test.ts`

**Step 1: Write failing test**

```typescript
// __tests__/traitTextures.test.ts
import { describe, it, expect } from 'vitest';
import { getSymmetryModulation, getElementModulation, getRarityBoost } from '../traitTextures';

describe('traitTextures', () => {
  it('should return interval for symmetry', () => {
    expect(getSymmetryModulation('perfect').intervalRatio).toBe(1.5);
  });

  it('should return null for undefined element', () => {
    expect(getElementModulation(undefined)).toBeNull();
  });

  it('should boost mythic rarity', () => {
    expect(getRarityBoost('mythic')).toBe(1.5);
  });
});
```

**Step 2-4: Run, implement, verify**

```typescript
// traitTextures.ts
import { SYMMETRY_INTERVALS, ELEMENT_TIMBRES } from './types';
import type { TraitAudioModulation } from './types';
import type { SymmetryType, SpecialElement, RarityTier } from '../types';

const RARITY_BOOST: Record<RarityTier, number> = {
  common: 1.0, uncommon: 1.1, rare: 1.2, legendary: 1.35, mythic: 1.5,
};

export function getSymmetryModulation(symmetry: SymmetryType) {
  return { intervalRatio: SYMMETRY_INTERVALS[symmetry], detuneOffset: symmetry === 'perfect' ? 0 : 5 };
}

export function getElementModulation(element: SpecialElement | undefined): TraitAudioModulation | null {
  if (!element) return null;
  const t = ELEMENT_TIMBRES[element];
  return { intervalRatio: 1.0, waveform: t.waveform, filterType: t.filterType, filterFreq: t.filterFreq, filterQ: t.filterQ, gainMultiplier: 0.5, detuneOffset: 0 };
}

export function getRarityBoost(rarity: RarityTier): number {
  return RARITY_BOOST[rarity];
}
```

**Step 5: Commit**

```bash
git commit -m "feat(baia-audio): add trait-based modulation"
```

---

## Task 4: Module Index

**File:** `apps/backbay/client/web/src/lib/sigil/audio/index.ts`

```typescript
export * from './types';
export * from './seedSynth';
export * from './traitTextures';
```

**Commit:**

```bash
git commit -m "feat(baia-audio): add barrel exports"
```

---

## Task 5: useSigilAudio Hook

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Baia/hooks/useSigilAudio.ts`
- Create: `apps/backbay/client/web/src/components/apps/Baia/hooks/__tests__/useSigilAudio.test.ts`

**Step 1: Write failing test**

```typescript
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSigilAudio } from '../useSigilAudio';

vi.stubGlobal('AudioContext', vi.fn(() => ({ /* mock */ })));

describe('useSigilAudio', () => {
  it('should initialize with default state', () => {
    const { result } = renderHook(() => useSigilAudio(null));
    expect(result.current.state.isPlaying).toBe(false);
    expect(result.current.state.volume).toBe(0.3);
  });

  it('should provide control methods', () => {
    const { result } = renderHook(() => useSigilAudio(null));
    expect(typeof result.current.controls.play).toBe('function');
    expect(typeof result.current.controls.setVolume).toBe('function');
  });
});
```

**Step 3: Create useSigilAudio.ts**

```typescript
'use client';
import { useState, useCallback, useEffect, useRef } from 'react';
import { seedToAudioParams, createSynthChain, DEFAULT_VOLUME } from '@/lib/sigil/audio';
import type { Sigil } from '@/lib/sigil/types';
import type { SigilAudioState, SigilAudioControls, SynthChain } from '@/lib/sigil/audio';

export function useSigilAudio(sigil: Sigil | null) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolumeState] = useState(DEFAULT_VOLUME);
  const [isMuted, setIsMuted] = useState(false);
  const synthRef = useRef<SynthChain | null>(null);

  const play = useCallback(() => {
    if (!sigil) return;
    if (!synthRef.current) {
      const params = seedToAudioParams(sigil.seed, sigil.style, sigil.palette);
      synthRef.current = createSynthChain(params);
    }
    synthRef.current.start();
    setIsPlaying(true);
  }, [sigil]);

  const pause = useCallback(() => {
    synthRef.current?.stop();
    setIsPlaying(false);
  }, []);

  const stop = useCallback(() => {
    synthRef.current?.dispose();
    synthRef.current = null;
    setIsPlaying(false);
  }, []);

  const setVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(1, v));
    setVolumeState(clamped);
    synthRef.current?.setVolume(isMuted ? 0 : clamped);
  }, [isMuted]);

  const toggleMute = useCallback(() => {
    setIsMuted(m => !m);
  }, []);

  useEffect(() => () => synthRef.current?.dispose(), []);

  const state: SigilAudioState = {
    isPlaying,
    isInitialized: synthRef.current !== null,
    volume,
    isMuted,
    currentFrequency: sigil ? seedToAudioParams(sigil.seed, sigil.style, sigil.palette).baseFrequency : 0,
    error: null,
  };

  const controls: SigilAudioControls = { play, pause, stop, setVolume, toggleMute };

  return { state, controls };
}
```

**Step 5: Commit**

```bash
git commit -m "feat(baia-audio): add useSigilAudio React hook"
```

---

## Task 6: Update Hooks Index

Update `apps/backbay/client/web/src/components/apps/Baia/hooks/index.ts`:

```typescript
export { useSigilAudio } from './useSigilAudio';
```

**Commit:**

```bash
git commit -m "feat(baia-audio): export useSigilAudio from hooks barrel"
```

---

## Test Commands

```bash
# All audio tests
cd apps/backbay/client/web && bun test src/lib/sigil/audio/

# Hook tests
cd apps/backbay/client/web && bun test src/components/apps/Baia/hooks/__tests__/useSigilAudio.test.ts
```

---

## Summary

| Task | Files | Description |
|------|-------|-------------|
| 1 | `audio/types.ts` | Audio types, trait mappings |
| 2 | `audio/seedSynth.ts` | Seed → oscillator/filter chain |
| 3 | `audio/traitTextures.ts` | Trait → modulation layer |
| 4 | `audio/index.ts` | Barrel exports |
| 5 | `hooks/useSigilAudio.ts` | React hook for audio controls |
| 6 | `hooks/index.ts` | Export hook |
