/**
 * Sigil Generation Type Definitions
 * Core types for the Baia algorithmic art system
 */

export type SigilStyle =
  | 'gothic'
  | 'circuit'
  | 'runic'
  | 'organic'
  | 'crystalline'
  | 'abyssal'
  | 'celestial'
  | 'spectral';

export type SigilPalette = 'gold' | 'steel' | 'mono' | 'ember' | 'void';

export type SymmetryType =
  | 'none'
  | 'bilateral'
  | 'radial4'
  | 'radial6'
  | 'radial8'
  | 'perfect';

export type SpecialElement =
  | 'eye'
  | 'spiral'
  | 'star'
  | 'void'
  | 'flame'
  | 'crown';

export type RarityTier =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'legendary'
  | 'mythic';

export interface Vector2 {
  x: number;
  y: number;
}

export interface SigilTraits {
  symmetry: SymmetryType;
  glyphCount: number;
  nodeCount: number;
  hasInnerCircle: boolean;
  hasOuterRing: boolean;
  hasRunicMarks: boolean;
  hasConcentric: boolean;
  specialElement?: SpecialElement;
}

export interface SigilPath {
  id: string;
  d: string;           // SVG path data
  type: 'line' | 'arc' | 'circle' | 'glyph' | 'special';
  strokeWidth?: number;
  delay?: number;       // Animation delay in ms
  duration?: number;    // Animation duration in ms
}

export interface SigilNode {
  id: string;
  position: Vector2;
  radius: number;
  type: 'junction' | 'terminal' | 'rune' | 'special';
  glow?: boolean;
}

export interface SigilGeometry {
  paths: SigilPath[];
  nodes: SigilNode[];
  bounds: {
    width: number;
    height: number;
    center: Vector2;
  };
  baseRadius: number;
}

/**
 * Cryptographic provenance for signed sigils
 */
export interface SigilProvenance {
  /** Ed25519 public key of creator (hex) */
  creator_pubkey: string;
  /** Ed25519 signature over content hash (hex) */
  signature: string;
  /** Keccak256 hash of canonical sigil data (0x-prefixed) */
  content_hash: `0x${string}`;
  /** Epoch ID at creation time */
  epoch_id: string;
  /** Hash of epoch state at creation */
  epoch_state_hash: `0x${string}`;
  /** Creation timestamp (ms) */
  created_at: number;
  /** Parent sigil ID if forked */
  parent_id?: string;
}

/**
 * On-chain attestation metadata (after crystallization)
 */
export interface SigilAttestation {
  /** EAS attestation UID */
  uid: string;
  /** Chain ID where attested (8453 = Base) */
  chain_id: number;
  /** IPFS CID of stored sigil data */
  ipfs_cid?: string;
  /** Attestation timestamp */
  attested_at?: number;
}

export interface Sigil {
  id: string;
  seed: string;
  intention: string;
  style: SigilStyle;
  complexity: number;      // 1-10
  palette: SigilPalette;
  geometry: SigilGeometry;
  traits: SigilTraits;
  rarity: RarityTier;
  createdAt: Date;
  /** Cryptographic provenance (if signed) */
  provenance?: SigilProvenance;
  /** On-chain attestation (if crystallized) */
  attestation?: SigilAttestation;
}

export interface SigilGenerationParams {
  intention: string;
  style: SigilStyle;
  complexity: number;
  palette: SigilPalette;
  seed?: string;          // Override seed (for daily/intercept seeds)
  userSketch?: import('./drawing/types').UserSketchGeometry;
  hybridMode?: 'pure' | 'enhance' | 'blend';
}

export const RARITY_CONFIG: Record<RarityTier, {
  minTraits: number;
  color: string;
  label: string;
  glowIntensity: number;
}> = {
  common:    { minTraits: 0, color: '#888888', label: 'COMMON', glowIntensity: 0.2 },
  uncommon:  { minTraits: 2, color: '#4a6fa5', label: 'UNCOMMON', glowIntensity: 0.4 },
  rare:      { minTraits: 3, color: '#d4a84b', label: 'RARE', glowIntensity: 0.6 },
  legendary: { minTraits: 4, color: '#b44a9d', label: 'LEGENDARY', glowIntensity: 0.8 },
  mythic:    { minTraits: 5, color: '#ffffff', label: 'MYTHIC', glowIntensity: 1.0 },
};

export const PALETTE_COLORS: Record<SigilPalette, {
  primary: string;
  secondary: string;
  glow: string;
  bg: string;
}> = {
  gold: {
    primary: '#d4a84b',
    secondary: '#a67c35',
    glow: '#d4a84b66',
    bg: '#0a0a0a',
  },
  steel: {
    primary: '#4a6fa5',
    secondary: '#6b8cbe',
    glow: '#4a6fa566',
    bg: '#0a0a0a',
  },
  mono: {
    primary: '#cccccc',
    secondary: '#888888',
    glow: '#ffffff44',
    bg: '#0a0a0a',
  },
  ember: {
    primary: '#e85d04',
    secondary: '#dc2f02',
    glow: '#e85d0466',
    bg: '#0a0a0a',
  },
  void: {
    primary: '#7b2cbf',
    secondary: '#5a189a',
    glow: '#7b2cbf66',
    bg: '#010100',
  },
};
