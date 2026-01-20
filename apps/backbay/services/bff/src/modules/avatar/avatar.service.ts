/**
 * Mock Avatar Forcing service.
 *
 * Generates synthetic motion data that slowly animates over time
 * to simulate a working avatar model. Uses smooth sin/cos waves
 * with varying frequencies to create natural-looking movement.
 */

import type { MotionData, Blendshapes, HeadPose, AvatarEvent } from "./avatar.dto";
import { ARKIT_BLENDSHAPE_KEYS } from "./avatar.dto";
import { isNeuralAvatarEnabled, renderNeuralFrame } from "./avatar.neural";

// -----------------------------------------------------------------------------
// Animation Parameters
// -----------------------------------------------------------------------------

/**
 * Animation config for each blendshape.
 * - baseFreq: Base oscillation frequency
 * - amplitude: Max value (0-1)
 * - phase: Phase offset for variety
 * - noiseAmp: Random noise amplitude
 */
interface BlendshapeAnim {
  baseFreq: number;
  amplitude: number;
  phase: number;
  noiseAmp: number;
}

// Pre-compute animation parameters for each blendshape
const blendshapeAnims: Map<string, BlendshapeAnim> = new Map();

function initBlendshapeAnims(): void {
  // Use deterministic seeding based on blendshape name
  ARKIT_BLENDSHAPE_KEYS.forEach((key, index) => {
    const seed = hashString(key);
    blendshapeAnims.set(key, {
      baseFreq: 0.1 + (seed % 100) / 500, // 0.1-0.3 Hz
      amplitude: getAmplitudeForKey(key),
      phase: (seed % 628) / 100, // 0-2PI
      noiseAmp: 0.02 + (seed % 50) / 1000, // Small noise
    });
  });
}

// Simple hash function for deterministic randomness
function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash;
  }
  return Math.abs(hash);
}

// Amplitude varies by blendshape type
function getAmplitudeForKey(key: string): number {
  // Subtle movements for most expressions
  if (key.includes("brow")) return 0.2;
  if (key.includes("eye") && key.includes("Blink")) return 0.0; // Handled separately
  if (key.includes("eye") && key.includes("Look")) return 0.15;
  if (key.includes("eye") && key.includes("Squint")) return 0.1;
  if (key.includes("eye") && key.includes("Wide")) return 0.08;
  if (key.includes("cheek")) return 0.05;
  if (key.includes("nose")) return 0.05;
  if (key.includes("mouth") && key.includes("Smile")) return 0.25;
  if (key.includes("mouth") && key.includes("Frown")) return 0.1;
  if (key.includes("mouth")) return 0.1;
  if (key.includes("jaw") && key.includes("Open")) return 0.15;
  if (key.includes("jaw")) return 0.05;
  if (key.includes("tongue")) return 0.0; // Typically not animated in idle
  return 0.1;
}

// Initialize on module load
initBlendshapeAnims();

// -----------------------------------------------------------------------------
// Blink State Machine
// -----------------------------------------------------------------------------

interface BlinkState {
  nextBlinkTime: number;
  isBlinking: boolean;
  blinkStartTime: number;
}

const blinkStates: Map<string, BlinkState> = new Map();

function getBlinkValue(sessionId: string, time: number): number {
  let state = blinkStates.get(sessionId);
  if (!state) {
    state = {
      nextBlinkTime: time + 2000 + Math.random() * 4000,
      isBlinking: false,
      blinkStartTime: 0,
    };
    blinkStates.set(sessionId, state);
  }

  // Check if we should start a blink
  if (!state.isBlinking && time >= state.nextBlinkTime) {
    state.isBlinking = true;
    state.blinkStartTime = time;
    // Schedule next blink (2-6 seconds)
    state.nextBlinkTime = time + 2000 + Math.random() * 4000;
  }

  // If blinking, calculate blink value (quick close, slower open)
  if (state.isBlinking) {
    const blinkDuration = 150; // ms
    const elapsed = time - state.blinkStartTime;

    if (elapsed >= blinkDuration) {
      state.isBlinking = false;
      return 0;
    }

    // Quick close (first 40%), slow open (remaining 60%)
    const progress = elapsed / blinkDuration;
    if (progress < 0.4) {
      // Closing: ease out
      return Math.pow(progress / 0.4, 0.5);
    } else {
      // Opening: ease in
      const openProgress = (progress - 0.4) / 0.6;
      return 1 - Math.pow(openProgress, 2);
    }
  }

  return 0;
}

// -----------------------------------------------------------------------------
// Motion Generation
// -----------------------------------------------------------------------------

/**
 * Generate synthetic motion data for a given frame.
 *
 * @param frameIndex - The current frame number (used for animation timing)
 * @param sessionId - Optional session ID for session-specific state (like blinks)
 * @returns MotionData with blendshapes and head pose
 */
export function generateMotionData(
  frameIndex: number,
  sessionId: string = "default"
): MotionData {
  const time = frameIndex * 33; // Approximate ms at 30fps
  const timeSeconds = time / 1000;

  // Generate blendshapes
  const blendshapes: Blendshapes = {};

  for (const key of ARKIT_BLENDSHAPE_KEYS) {
    const anim = blendshapeAnims.get(key)!;

    // Handle blinks separately
    if (key === "eyeBlinkLeft" || key === "eyeBlinkRight") {
      blendshapes[key] = getBlinkValue(sessionId, time);
      continue;
    }

    // Skip certain blendshapes
    if (anim.amplitude === 0) {
      blendshapes[key] = 0;
      continue;
    }

    // Calculate animated value
    const wave = Math.sin(timeSeconds * anim.baseFreq * Math.PI * 2 + anim.phase);
    const secondaryWave = Math.sin(timeSeconds * anim.baseFreq * 1.7 * Math.PI * 2 + anim.phase * 0.5);
    const noise = (Math.random() - 0.5) * 2 * anim.noiseAmp;

    // Combine waves with bias toward center
    const combined = wave * 0.7 + secondaryWave * 0.3;
    const normalized = (combined + 1) / 2; // 0-1 range

    blendshapes[key] = Math.max(0, Math.min(1, normalized * anim.amplitude + noise));
  }

  // Add subtle baseline smile for friendly appearance
  const smileBase = 0.1 + Math.sin(timeSeconds * 0.2) * 0.05;
  blendshapes["mouthSmileLeft"] = (blendshapes["mouthSmileLeft"] || 0) + smileBase;
  blendshapes["mouthSmileRight"] = (blendshapes["mouthSmileRight"] || 0) + smileBase;

  // Generate head pose (subtle idle movement)
  const headPose: HeadPose = [
    Math.sin(timeSeconds * 0.15) * 0.05 + Math.sin(timeSeconds * 0.4) * 0.02, // rx (nod)
    Math.sin(timeSeconds * 0.1 + 1) * 0.08 + Math.sin(timeSeconds * 0.3) * 0.03, // ry (turn)
    Math.sin(timeSeconds * 0.08 + 2) * 0.03, // rz (tilt)
  ];

  return {
    blendshapes,
    headPose,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Process an input frame and return motion data.
 * In a real implementation, this would run the avatar forcing model.
 *
 * @param frameData - Base64 encoded frame data
 * @param timestamp - Frame timestamp
 * @param frameIndex - Current frame index for animation
 * @returns MotionData extracted from the frame
 */
export async function processFrame(params: {
  sessionId: string;
  frameData: string;
  timestamp: string;
  frameIndex: number;
}): Promise<AvatarEvent> {
  if (isNeuralAvatarEnabled()) {
    const render = await renderNeuralFrame({
      sessionId: params.sessionId,
      frameData: params.frameData,
      timestamp: params.timestamp,
    });
    return { type: "render", ...render };
  }

  // For now, generate synthetic motion with slight variation based on input
  const variation = hashString(params.frameData.slice(0, 100)) % 1000 / 10000;
  const motion = generateMotionData(params.frameIndex, params.sessionId);

  // Add small variation based on input
  for (const key of Object.keys(motion.blendshapes)) {
    motion.blendshapes[key] = Math.max(
      0,
      Math.min(1, motion.blendshapes[key] + (Math.random() - 0.5) * variation)
    );
  }

  motion.timestamp = params.timestamp;
  return {
    type: "motion",
    blendshapes: motion.blendshapes,
    headPose: motion.headPose,
    timestamp: motion.timestamp,
  };
}
