/**
 * Epoch Audio Modulation
 * Applies mood, lunar phase, and time-of-epoch effects to audio parameters
 */

// =============================================================================
// Types
// =============================================================================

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

// =============================================================================
// Lunar Phase Effects
// =============================================================================

interface LunarEffect {
  lfoMult: number;
  reverbTailMult: number;
  shimmer: number;
}

export const LUNAR_EFFECTS: Record<MoonPhase, LunarEffect> = {
  new: { lfoMult: 0.5, reverbTailMult: 1.3, shimmer: 0 },
  waxing_crescent: { lfoMult: 0.7, reverbTailMult: 1.2, shimmer: 0.15 },
  first_quarter: { lfoMult: 0.9, reverbTailMult: 1.1, shimmer: 0.3 },
  waxing_gibbous: { lfoMult: 1.1, reverbTailMult: 1.0, shimmer: 0.5 },
  full: { lfoMult: 1.3, reverbTailMult: 0.9, shimmer: 1.0 },
  waning_gibbous: { lfoMult: 1.1, reverbTailMult: 1.0, shimmer: 0.7 },
  last_quarter: { lfoMult: 0.9, reverbTailMult: 1.1, shimmer: 0.4 },
  waning_crescent: { lfoMult: 0.6, reverbTailMult: 1.25, shimmer: 0.2 },
};

// =============================================================================
// Epoch Time Periods
// =============================================================================

export interface EpochPeriod {
  start: number;
  end: number;
  filterBias: number;
  lfoMult: number;
  character: string;
}

export const EPOCH_PERIODS: EpochPeriod[] = [
  { start: 0, end: 3, filterBias: 200, lfoMult: 0.8, character: 'dawn' },
  { start: 3, end: 6, filterBias: 600, lfoMult: 1.1, character: 'morning' },
  { start: 6, end: 9, filterBias: 800, lfoMult: 1.2, character: 'midday' },
  { start: 9, end: 12, filterBias: 400, lfoMult: 1.0, character: 'afternoon' },
  { start: 12, end: 15, filterBias: 0, lfoMult: 0.9, character: 'dusk' },
  { start: 15, end: 18, filterBias: -200, lfoMult: 0.7, character: 'evening' },
  { start: 18, end: 21, filterBias: -500, lfoMult: 0.5, character: 'night' },
  { start: 21, end: 24, filterBias: -700, lfoMult: 0.4, character: 'midnight' },
];

/**
 * Get the epoch period for a given hour
 */
function getEpochPeriod(hour: number): EpochPeriod {
  const normalizedHour = ((hour % 24) + 24) % 24; // Handle negative hours
  return EPOCH_PERIODS.find(p =>
    normalizedHour >= p.start && normalizedHour < p.end
  ) ?? EPOCH_PERIODS[0];
}

// =============================================================================
// Modulation Calculation
// =============================================================================

/**
 * Calculate audio modulation parameters based on epoch state
 */
export function calculateEpochModulation(state: EpochState): EpochModulation {
  const { mood, lunarPhase, epochHour } = state;
  const lunar = LUNAR_EFFECTS[lunarPhase];
  const period = getEpochPeriod(epochHour);

  // Mood-based filter adjustment
  const moodFilterBias = (mood.light - mood.dark) * 800; // -800 to +800 Hz

  // Energy affects LFO and attack
  const energyLfoMult = 0.6 + mood.energy * 0.8; // 0.6 to 1.4
  const attackMult = 1.4 - mood.energy * 0.6;    // 0.8 to 1.4 (low energy = slow attack)

  // Tension affects stereo activity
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

// =============================================================================
// Audio Node Application
// =============================================================================

/**
 * Apply epoch modulation to a filter node with smooth transition
 */
export function applyFilterModulation(
  audioContext: AudioContext,
  filter: BiquadFilterNode,
  modulation: EpochModulation,
  transitionTime: number = 2.0
): void {
  const now = audioContext.currentTime;
  const targetFreq = Math.max(20, filter.frequency.value + modulation.filterBias);

  filter.frequency.linearRampToValueAtTime(targetFreq, now + transitionTime);
}

/**
 * Apply epoch modulation to reverb gain nodes
 */
export function applyReverbModulation(
  audioContext: AudioContext,
  earlyGain: GainNode,
  lateGain: GainNode,
  modulation: EpochModulation,
  transitionTime: number = 2.0
): void {
  const now = audioContext.currentTime;

  // Increase late reverb when damping is lower (darker mood)
  const lateMultiplier = 1 + (1 - modulation.reverbDamping) * 0.5;
  lateGain.gain.linearRampToValueAtTime(
    lateGain.gain.value * lateMultiplier,
    now + transitionTime
  );
}

/**
 * Apply epoch modulation to LFO rate
 */
export function applyLfoModulation(
  lfo: OscillatorNode,
  baseRate: number,
  modulation: EpochModulation,
  transitionTime: number = 1.0
): void {
  const now = lfo.context.currentTime;
  const targetRate = baseRate * modulation.lfoMultiplier;

  lfo.frequency.linearRampToValueAtTime(targetRate, now + transitionTime);
}

// =============================================================================
// Epoch Atmosphere Generator
// =============================================================================

export interface EpochAtmosphere {
  oscillators: OscillatorNode[];
  gains: GainNode[];
  masterGain: GainNode;
  filter: BiquadFilterNode;
}

/**
 * Create an epoch atmosphere layer (for mythic sigils)
 * Generates a subtle ambient bed based on current epoch state
 */
export function createEpochAtmosphere(
  audioContext: AudioContext,
  state: EpochState
): EpochAtmosphere {
  const modulation = calculateEpochModulation(state);
  const oscillators: OscillatorNode[] = [];
  const gains: GainNode[] = [];

  const masterGain = audioContext.createGain();
  masterGain.gain.value = 0.15; // Very subtle

  const filter = audioContext.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 800 + modulation.filterBias * 0.5;
  filter.Q.value = 0.5;

  // Create drone oscillators based on mood
  const baseFreq = state.mood.dark > state.mood.light ? 55 : 82.5; // A1 or E2

  for (let i = 0; i < 3; i++) {
    const osc = audioContext.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = baseFreq * (i + 1);

    // Subtle detuning based on tension
    osc.detune.value = (Math.random() - 0.5) * state.mood.tension * 20;

    const gain = audioContext.createGain();
    gain.gain.value = 0.3 / (i + 1); // Harmonic falloff

    osc.connect(gain);
    gain.connect(filter);

    oscillators.push(osc);
    gains.push(gain);
  }

  filter.connect(masterGain);

  return {
    oscillators,
    gains,
    masterGain,
    filter,
  };
}

/**
 * Start epoch atmosphere
 */
export function startEpochAtmosphere(atmosphere: EpochAtmosphere, when: number = 0): void {
  atmosphere.oscillators.forEach(osc => osc.start(when));
}

/**
 * Stop epoch atmosphere
 */
export function stopEpochAtmosphere(atmosphere: EpochAtmosphere, when: number = 0): void {
  atmosphere.oscillators.forEach(osc => osc.stop(when));
}

/**
 * Update epoch atmosphere based on new state
 */
export function updateEpochAtmosphere(
  atmosphere: EpochAtmosphere,
  state: EpochState,
  transitionTime: number = 5.0
): void {
  const modulation = calculateEpochModulation(state);
  const now = atmosphere.filter.context.currentTime;

  // Update filter
  const targetFreq = 800 + modulation.filterBias * 0.5;
  atmosphere.filter.frequency.linearRampToValueAtTime(targetFreq, now + transitionTime);

  // Update master gain based on atmosphere blend
  atmosphere.masterGain.gain.linearRampToValueAtTime(
    0.15 * modulation.epochAtmosphereBlend,
    now + transitionTime
  );
}
