/**
 * Epoch Evolution Engine
 * Implements the DRIFT → INFLUENCE → ANCHOR → REACT → BLEND pipeline
 */

import type {
  EpochState,
  EpochPalette,
  GeometryBias,
  EpochMood,
  EpochEvolutionConfig,
  EpochKeyframe,
  SigilStyle,
} from './types';
import { DEFAULT_EVOLUTION_CONFIG, DEFAULT_EPOCH } from './types';
import {
  computeCurrentSignals,
  lunarPhaseToAesthetic,
  timeOfDayToMoodFactor,
  type CollectiveMetrics,
} from './signals';

/**
 * Seeded random number generator for deterministic evolution
 */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
}

/**
 * Interpolate between two colors (hex format)
 */
function lerpColor(color1: string, color2: string, t: number): string {
  const c1 = parseInt(color1.slice(1, 7), 16);
  const c2 = parseInt(color2.slice(1, 7), 16);

  const r1 = (c1 >> 16) & 0xff;
  const g1 = (c1 >> 8) & 0xff;
  const b1 = c1 & 0xff;

  const r2 = (c2 >> 16) & 0xff;
  const g2 = (c2 >> 8) & 0xff;
  const b2 = c2 & 0xff;

  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);

  const hex = ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');

  // Preserve alpha if present
  if (color1.length > 7) {
    const alpha = color1.slice(7);
    return `#${hex}${alpha}`;
  }
  return `#${hex}`;
}

/**
 * Interpolate a numeric value with clamping
 */
function lerpClamped(a: number, b: number, t: number, min = 0, max = 1): number {
  const result = a + (b - a) * t;
  return Math.max(min, Math.min(max, result));
}

/**
 * Normalize style weights to sum to 1
 */
function normalizeStyleWeights(weights: Record<SigilStyle, number>): Record<SigilStyle, number> {
  const sum = Object.values(weights).reduce((a, b) => a + b, 0);
  if (sum === 0) return { gothic: 0.25, circuit: 0.25, runic: 0.25, organic: 0.25 };

  return {
    gothic: weights.gothic / sum,
    circuit: weights.circuit / sum,
    runic: weights.runic / sum,
    organic: weights.organic / sum,
  };
}

/**
 * DRIFT: Apply procedural noise to epoch parameters
 */
function applyDrift(
  epoch: EpochState,
  config: EpochEvolutionConfig,
  timestamp: number
): EpochState {
  const rand = seededRandom(timestamp);
  const drift = config.driftRate;

  // Drift palette colors slightly (hue shift)
  const hueDrift = (rand() - 0.5) * drift * 0.1;

  // Drift geometry bias
  const newGeometryBias: GeometryBias = {
    curves_vs_angles: lerpClamped(
      epoch.geometry_bias.curves_vs_angles,
      epoch.geometry_bias.curves_vs_angles + (rand() - 0.5) * drift,
      1
    ),
    density: lerpClamped(
      epoch.geometry_bias.density,
      epoch.geometry_bias.density + (rand() - 0.5) * drift,
      1
    ),
    symmetry_preference: lerpClamped(
      epoch.geometry_bias.symmetry_preference,
      epoch.geometry_bias.symmetry_preference + (rand() - 0.5) * drift,
      1
    ),
    style_weights: normalizeStyleWeights({
      gothic: epoch.geometry_bias.style_weights.gothic + (rand() - 0.5) * drift * 0.1,
      circuit: epoch.geometry_bias.style_weights.circuit + (rand() - 0.5) * drift * 0.1,
      runic: epoch.geometry_bias.style_weights.runic + (rand() - 0.5) * drift * 0.1,
      organic: epoch.geometry_bias.style_weights.organic + (rand() - 0.5) * drift * 0.1,
    }),
  };

  // Drift mood
  const newMood: EpochMood = {
    light_dark: lerpClamped(
      epoch.mood.light_dark,
      epoch.mood.light_dark + (rand() - 0.5) * drift,
      1
    ),
    energy: lerpClamped(
      epoch.mood.energy,
      epoch.mood.energy + (rand() - 0.5) * drift,
      1
    ),
    tempo_bpm: lerpClamped(
      epoch.mood.tempo_bpm,
      epoch.mood.tempo_bpm + (rand() - 0.5) * drift * 10,
      1,
      40,
      120
    ),
  };

  return {
    ...epoch,
    geometry_bias: newGeometryBias,
    mood: newMood,
    updated_at: timestamp,
  };
}

/**
 * INFLUENCE: Weight toward collective user creation patterns
 */
function applyInfluence(
  epoch: EpochState,
  config: EpochEvolutionConfig,
  collectiveMetrics: CollectiveMetrics | null
): EpochState {
  if (!collectiveMetrics || collectiveMetrics.creations_24h === 0) {
    return epoch;
  }

  const weight = config.influenceWeight;
  const traits = collectiveMetrics.dominant_traits;

  // Adjust style weights based on dominant traits
  const traitStyleMap: Record<string, SigilStyle> = {
    eye: 'circuit',
    spiral: 'organic',
    flame: 'runic',
    crown: 'gothic',
    void: 'gothic',
    crystal: 'circuit',
    serpent: 'organic',
    wing: 'runic',
  };

  const newWeights = { ...epoch.geometry_bias.style_weights };
  for (const trait of traits) {
    const style = traitStyleMap[trait];
    if (style) {
      newWeights[style] = (newWeights[style] ?? 0) + weight * 0.1;
    }
  }

  // Adjust energy based on creation activity
  const activityFactor = Math.min(collectiveMetrics.creations_24h / 500, 1);
  const newEnergy = lerpClamped(epoch.mood.energy, activityFactor, weight);

  return {
    ...epoch,
    geometry_bias: {
      ...epoch.geometry_bias,
      style_weights: normalizeStyleWeights(newWeights),
    },
    mood: {
      ...epoch.mood,
      energy: newEnergy,
    },
  };
}

/**
 * ANCHOR: Blend toward curated designer keyframes
 */
function applyAnchor(
  epoch: EpochState,
  config: EpochEvolutionConfig,
  keyframe: EpochKeyframe | null
): EpochState {
  if (!keyframe) return epoch;

  const weight = config.anchorBlend;

  const newPalette: EpochPalette = {
    primary: lerpColor(epoch.palette.primary, keyframe.palette.primary, weight),
    secondary: lerpColor(epoch.palette.secondary, keyframe.palette.secondary, weight),
    accent: lerpColor(epoch.palette.accent, keyframe.palette.accent, weight),
    void: lerpColor(epoch.palette.void, keyframe.palette.void, weight),
    glow: lerpColor(epoch.palette.glow, keyframe.palette.glow, weight),
  };

  const newGeometryBias: GeometryBias = {
    curves_vs_angles: lerpClamped(
      epoch.geometry_bias.curves_vs_angles,
      keyframe.geometry_bias.curves_vs_angles,
      weight
    ),
    density: lerpClamped(
      epoch.geometry_bias.density,
      keyframe.geometry_bias.density,
      weight
    ),
    symmetry_preference: lerpClamped(
      epoch.geometry_bias.symmetry_preference,
      keyframe.geometry_bias.symmetry_preference,
      weight
    ),
    style_weights: normalizeStyleWeights({
      gothic: lerpClamped(
        epoch.geometry_bias.style_weights.gothic,
        keyframe.geometry_bias.style_weights.gothic,
        weight
      ),
      circuit: lerpClamped(
        epoch.geometry_bias.style_weights.circuit,
        keyframe.geometry_bias.style_weights.circuit,
        weight
      ),
      runic: lerpClamped(
        epoch.geometry_bias.style_weights.runic,
        keyframe.geometry_bias.style_weights.runic,
        weight
      ),
      organic: lerpClamped(
        epoch.geometry_bias.style_weights.organic,
        keyframe.geometry_bias.style_weights.organic,
        weight
      ),
    }),
  };

  const newMood: EpochMood = {
    light_dark: lerpClamped(epoch.mood.light_dark, keyframe.mood.light_dark, weight),
    energy: lerpClamped(epoch.mood.energy, keyframe.mood.energy, weight),
    tempo_bpm: lerpClamped(epoch.mood.tempo_bpm, keyframe.mood.tempo_bpm, weight, 40, 120),
  };

  return {
    ...epoch,
    palette: newPalette,
    geometry_bias: newGeometryBias,
    mood: newMood,
  };
}

/**
 * REACT: Modulate based on external reality signals
 */
function applyReact(
  epoch: EpochState,
  config: EpochEvolutionConfig,
  timestamp: number
): EpochState {
  const signals = computeCurrentSignals(null, timestamp);
  const weight = config.signalReactivity;

  // Lunar phase affects curves and glow
  const lunar = lunarPhaseToAesthetic(signals.lunar_phase);

  // Time of day affects mood
  const timeFactors = timeOfDayToMoodFactor(signals.time_of_day);

  const newGeometryBias: GeometryBias = {
    ...epoch.geometry_bias,
    curves_vs_angles: lerpClamped(
      epoch.geometry_bias.curves_vs_angles,
      lunar.curves_factor,
      weight
    ),
  };

  const newMood: EpochMood = {
    light_dark: lerpClamped(epoch.mood.light_dark, timeFactors.light_dark, weight),
    energy: lerpClamped(epoch.mood.energy, timeFactors.energy, weight),
    tempo_bpm: lerpClamped(
      epoch.mood.tempo_bpm,
      epoch.mood.tempo_bpm * timeFactors.tempo_factor,
      weight,
      40,
      120
    ),
  };

  return {
    ...epoch,
    geometry_bias: newGeometryBias,
    mood: newMood,
    signals,
  };
}

/**
 * BLEND: Smooth interpolation and final combination
 * This step ensures all parameters are within valid ranges
 * and smoothly transitions from previous state
 */
function applyBlend(
  previousEpoch: EpochState,
  evolvedEpoch: EpochState,
  blendFactor: number = 0.5
): EpochState {
  const t = Math.max(0, Math.min(1, blendFactor));

  const blendedPalette: EpochPalette = {
    primary: lerpColor(previousEpoch.palette.primary, evolvedEpoch.palette.primary, t),
    secondary: lerpColor(previousEpoch.palette.secondary, evolvedEpoch.palette.secondary, t),
    accent: lerpColor(previousEpoch.palette.accent, evolvedEpoch.palette.accent, t),
    void: lerpColor(previousEpoch.palette.void, evolvedEpoch.palette.void, t),
    glow: lerpColor(previousEpoch.palette.glow, evolvedEpoch.palette.glow, t),
  };

  const blendedGeometry: GeometryBias = {
    curves_vs_angles: lerpClamped(
      previousEpoch.geometry_bias.curves_vs_angles,
      evolvedEpoch.geometry_bias.curves_vs_angles,
      t
    ),
    density: lerpClamped(
      previousEpoch.geometry_bias.density,
      evolvedEpoch.geometry_bias.density,
      t
    ),
    symmetry_preference: lerpClamped(
      previousEpoch.geometry_bias.symmetry_preference,
      evolvedEpoch.geometry_bias.symmetry_preference,
      t
    ),
    style_weights: normalizeStyleWeights({
      gothic: lerpClamped(
        previousEpoch.geometry_bias.style_weights.gothic,
        evolvedEpoch.geometry_bias.style_weights.gothic,
        t
      ),
      circuit: lerpClamped(
        previousEpoch.geometry_bias.style_weights.circuit,
        evolvedEpoch.geometry_bias.style_weights.circuit,
        t
      ),
      runic: lerpClamped(
        previousEpoch.geometry_bias.style_weights.runic,
        evolvedEpoch.geometry_bias.style_weights.runic,
        t
      ),
      organic: lerpClamped(
        previousEpoch.geometry_bias.style_weights.organic,
        evolvedEpoch.geometry_bias.style_weights.organic,
        t
      ),
    }),
  };

  const blendedMood: EpochMood = {
    light_dark: lerpClamped(previousEpoch.mood.light_dark, evolvedEpoch.mood.light_dark, t),
    energy: lerpClamped(previousEpoch.mood.energy, evolvedEpoch.mood.energy, t),
    tempo_bpm: lerpClamped(
      previousEpoch.mood.tempo_bpm,
      evolvedEpoch.mood.tempo_bpm,
      t,
      40,
      120
    ),
  };

  return {
    ...evolvedEpoch,
    palette: blendedPalette,
    geometry_bias: blendedGeometry,
    mood: blendedMood,
  };
}

/**
 * EpochEvolver Class
 * Manages the evolution of epoch state over time
 */
export class EpochEvolver {
  private config: EpochEvolutionConfig;
  private currentEpoch: EpochState;
  private keyframe: EpochKeyframe | null = null;
  private collectiveMetrics: CollectiveMetrics | null = null;

  constructor(
    initialEpoch?: EpochState,
    config: Partial<EpochEvolutionConfig> = {}
  ) {
    this.config = { ...DEFAULT_EVOLUTION_CONFIG, ...config };
    const now = Date.now();
    this.currentEpoch = initialEpoch ?? {
      ...DEFAULT_EPOCH,
      updated_at: now,
      next_major_shift: now + 7 * 24 * 60 * 60 * 1000,
    };
  }

  /**
   * Get current epoch state
   */
  getEpoch(): EpochState {
    return { ...this.currentEpoch };
  }

  /**
   * Set designer keyframe for anchoring
   */
  setKeyframe(keyframe: EpochKeyframe | null): void {
    this.keyframe = keyframe;
  }

  /**
   * Update collective metrics from user activity
   */
  setCollectiveMetrics(metrics: CollectiveMetrics): void {
    this.collectiveMetrics = metrics;
  }

  /**
   * Execute one evolution tick
   * DRIFT → INFLUENCE → ANCHOR → REACT → BLEND
   */
  tick(timestamp: number = Date.now()): EpochState {
    const previousEpoch = this.currentEpoch;

    // Step 1: DRIFT - Apply procedural noise
    let evolved = applyDrift(previousEpoch, this.config, timestamp);

    // Step 2: INFLUENCE - Weight toward user behavior
    evolved = applyInfluence(evolved, this.config, this.collectiveMetrics);

    // Step 3: ANCHOR - Blend toward designer keyframe
    evolved = applyAnchor(evolved, this.config, this.keyframe);

    // Step 4: REACT - Ingest external signals
    evolved = applyReact(evolved, this.config, timestamp);

    // Step 5: BLEND - Smooth interpolation
    evolved = applyBlend(previousEpoch, evolved, 0.3);

    // Update timestamp
    evolved.updated_at = timestamp;

    // Update epoch day if needed
    const dayMs = 24 * 60 * 60 * 1000;
    const epochStartMs = timestamp - (evolved.epoch_day - 1) * dayMs;
    const newDay = Math.floor((timestamp - epochStartMs) / dayMs) + 1;
    if (newDay !== evolved.epoch_day && newDay <= evolved.epoch_total_days) {
      evolved.epoch_day = newDay;
    }

    this.currentEpoch = evolved;
    return evolved;
  }

  /**
   * Force set epoch state (for loading from persistence)
   */
  setState(epoch: EpochState): void {
    this.currentEpoch = epoch;
  }

  /**
   * Get evolution configuration
   */
  getConfig(): EpochEvolutionConfig {
    return { ...this.config };
  }

  /**
   * Update evolution configuration
   */
  updateConfig(config: Partial<EpochEvolutionConfig>): void {
    this.config = { ...this.config, ...config };
  }
}

// Export singleton instance for server-wide state
let globalEvolver: EpochEvolver | null = null;

export function getGlobalEvolver(): EpochEvolver {
  if (!globalEvolver) {
    globalEvolver = new EpochEvolver();
  }
  return globalEvolver;
}

export function initializeGlobalEvolver(
  initialEpoch?: EpochState,
  config?: Partial<EpochEvolutionConfig>
): EpochEvolver {
  globalEvolver = new EpochEvolver(initialEpoch, config);
  return globalEvolver;
}
