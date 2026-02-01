// Canon v2: Extended Type Definitions
// The Seed-based creative system

import type { Entity, Link, OutputFormat, EntityType, LinkType } from '../types';

// Re-export v1 types that are still used
export type { Entity, Link, OutputFormat, EntityType, LinkType };

// ============================================
// SEED ARCHITECTURE (Layered Onion Model)
// ============================================

/**
 * CORE - The innermost layer
 * The thesis, the question being explored, the seed idea
 */
export interface SeedCore {
  thesis: string;
  questions: string[];
  constraints: string[];
}

/**
 * CONTEXT - The worldbuilding layer
 * Fragments, references, entity relationships
 */
export interface SeedContext {
  entities: Entity[];
  fragments: Fragment[];
  references: Reference[];
  relationships: Link[];
}

export interface Fragment {
  id: string;
  type: 'quote' | 'note' | 'inspiration' | 'research';
  content: string;
  source: string | null;
  tags: string[];
}

export interface Reference {
  id: string;
  type: 'url' | 'book' | 'paper' | 'media';
  title: string;
  url?: string;
  citation?: string;
  notes?: string;
}

/**
 * STRUCTURE - Document architecture layer
 * Format, outline, sections, pacing
 */
export interface SeedStructure {
  format: OutputFormat;
  outline: OutlineNode[];
  sections: SectionDef[];
  pacing: PacingProfile;
}

export interface OutlineNode {
  id: string;
  label: string;
  beats: string[];
  children: OutlineNode[];
  targetWordCount?: number;
}

export interface SectionDef {
  id: string;
  name: string;
  type: string;
  order: number;
}

export type PacingProfile = 'sparse' | 'balanced' | 'dense';

/**
 * VIBE - The outermost layer
 * Color, typography, ambient mood
 */
export interface SeedVibe {
  palette: {
    primary: string;
    secondary: string;
    accent: string;
    mood: 'dark' | 'light' | 'sepia' | 'custom';
  };
  typography: {
    display: string;
    body: string;
    mono: string;
  };
  ambient: {
    sound?: string;
    animation?: string;
    density: 'sparse' | 'balanced' | 'dense';
  };
}

/**
 * SEED - The complete layered structure
 */
export interface Seed {
  id: string;
  workspace_id: string;
  name: string;

  // Onion layers
  core: SeedCore;
  context: SeedContext;
  structure: SeedStructure;
  vibe: SeedVibe;

  // Provenance
  creator_id: string;
  forked_from: string | null;
  lineage: LineageEntry[];

  // Marketplace
  visibility: 'private' | 'unlisted' | 'public';
  license: License;
  price: Price | null;

  // Stats
  fork_count: number;
  star_count: number;

  // Timestamps
  created_at: string;
  updated_at: string;
}

export interface LineageEntry {
  id: string;
  creator_id: string;
  created_at: string;
  contribution: 'original' | 'fork' | 'modification';
}

export interface License {
  type: 'all_rights_reserved' | 'cc_by' | 'cc_by_sa' | 'cc_by_nc' | 'public_domain';
  customTerms?: string;
}

export interface Price {
  amount: number;
  currency: 'USD' | 'TOKEN';
  tiers?: {
    vibe_only: number;
    structure: number;
    full: number;
  };
}

// ============================================
// DOCUMENT TYPES (Extended from v1)
// ============================================

export type DocumentType =
  | 'script'
  | 'scene'
  | 'outline'
  | 'beat_sheet'
  | 'character_bible'
  | 'world_bible'
  | 'research'
  | 'fragment';

export interface Document {
  id: string;
  seed_id: string;
  name: string;
  type: DocumentType;
  content: string;
  version: number;
  parent_version: number | null;
  word_count: number;
  created_at: string;
  updated_at: string;
  last_edited_at: string;
}

// ============================================
// AI & AGENT TYPES
// ============================================

export interface AgentRun {
  id: string;
  agent_id: string;
  agent_name: string;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  prompt: string;
  toolchain: string;
  started_at: string;
  completed_at: string | null;
  output_preview: string | null;
  cost_usd: number;
}

export interface EmergentSpecialist {
  id: string;
  name: string;
  creator_id: string;
  domain: SpecialistDomain;
  capabilities: string[];
  reputation: number;
  hire_count: number;
  success_rate: number;
  price_model: 'per_run' | 'per_token' | 'subscription';
  price_usd: number;
  base_model: string;
  forked_from: string | null;
}

export type SpecialistDomain =
  | 'screenplay_format'
  | 'dialogue_polish'
  | 'academic_writing'
  | 'genre_noir'
  | 'genre_romance'
  | 'genre_scifi'
  | 'legal_writing'
  | 'technical_writing'
  | 'latex_typesetting'
  | 'continuity_checker'
  | 'research_assistant'
  | 'translation';

// ============================================
// VIEW & MODE TYPES
// ============================================

export type CanonView = 'canvas' | 'split' | 'graph' | 'research';

export type CanonMode = 'write' | 'structure' | 'research';
