/**
 * BAIA Sigil types for the Living Sigil Network.
 */

export type SigilStyle = "gothic" | "circuit" | "runic" | "organic";
export type SigilRarity = "common" | "uncommon" | "rare" | "legendary" | "mythic";
export type ShareFormat = "link" | "embed" | "video" | "card";

export interface SigilTraits {
  symmetry: "none" | "bilateral" | "radial4" | "radial6" | "radial8" | "perfect";
  glyphCount: number;
  nodeCount: number;
  hasInnerCircle: boolean;
  hasOuterRing: boolean;
  hasRunicMarks: boolean;
  concentricRings: number;
  specialElements: string[];
}

export interface SigilProvenance {
  creatorPubkey: string;
  signature: string;
  contentHash: string;
  epochId: string;
  epochStateHash: string | null;
  parentId: string | null;
}

export interface Sigil {
  id: string;
  seed: string;
  intention: string;
  style: SigilStyle;
  complexity: number;
  rarity: SigilRarity;
  creatorPubkey: string;
  signature: string;
  contentHash: string;
  epochId: string;
  epochStateHash: string | null;
  svgData: string | null;
  traits: SigilTraits | null;
  parentId: string | null;
  views: number;
  uniqueViewers: number;
  shares: number;
  forks: number;
  interpretation: string | null;
  interpretedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SigilWithLineage extends Sigil {
  parent: Sigil | null;
  children: Sigil[];
}

export interface ExposureMetrics {
  views: number;
  uniqueViewers: number;
  shares: number;
  embedViews: number;
  viralThreshold: number; // 10K for ascension
  reach: number; // Calculated reach score
}

export interface SigilSearchFilters {
  creatorPubkey?: string;
  epochId?: string;
  rarity?: SigilRarity;
  style?: SigilStyle;
  parentId?: string | null;
  minComplexity?: number;
  maxComplexity?: number;
  query?: string;
}

export interface SigilSearchResult {
  sigils: Sigil[];
  total: number;
  hasMore: boolean;
}

export interface PublishSigilInput {
  id: string;
  seed: string;
  intention: string;
  style: SigilStyle;
  complexity: number;
  rarity: SigilRarity;
  creatorPubkey: string;
  signature: string;
  contentHash: string;
  epochId: string;
  epochStateHash?: string | null;
  svgData?: string | null;
  traits?: SigilTraits | null;
  parentId?: string | null;
}

export interface RecordViewInput {
  sigilId: string;
  viewerId?: string | null;
  ipHash?: string | null;
}

export interface RecordShareInput {
  sigilId: string;
  sharerId?: string | null;
  format: ShareFormat;
  platform?: string | null;
}
