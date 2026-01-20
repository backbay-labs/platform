import type { AVO, VisualState } from '@backbay/bb-ui';

/** Legacy state for backward compatibility */
export type GlyphState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'responding'
  | 'success'
  | 'error'
  | 'sleep';

export interface GlyphObjectProps {
  /** Legacy state (will be converted to AVO) */
  state?: GlyphState;
  /** Direct AVO dimensions (overrides state) */
  dimensions?: AVO;
  /** Pre-computed visual state (overrides dimensions) */
  visualState?: VisualState;
  /** Scale factor */
  scale?: number;
  /** Position in 3D space */
  position?: [number, number, number];
  /** Visual variant */
  variant?: 'sentinel' | 'console' | 'graph';
  /** Custom model URL */
  modelUrl?: string;
  /** Enable AVO-based animation blending (weights multiple animations by proximity) */
  enableBlending?: boolean;
  /** Enable particle system around the glyph (default: true for sentinel variant, false for others) */
  enableParticles?: boolean;
  /** Enable haptic feedback via gamepad vibration (maps arousal to vibration intensity) */
  enableHaptics?: boolean;
  /** Haptic intensity multiplier 0-1 (default: 0.8) */
  hapticIntensity?: number;
  /** Enable ambient audio feedback that responds to emotional state (click to activate) */
  enableAudio?: boolean;
  /** Master volume for audio feedback (0-1, default 0.2) */
  audioVolume?: number;
}
