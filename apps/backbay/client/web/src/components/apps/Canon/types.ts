// CANON App Types

export type OutputFormat = 'screenplay' | 'manuscript' | 'research_paper' | 'pitch_deck' | 'serial_fiction';

export type EntityType = 'character' | 'location' | 'event' | 'claim' | 'theme' | 'object';

export type LinkType = 'timeline' | 'causality' | 'relationship' | 'evidence' | 'contradiction';

export interface Entity {
  id: string;
  type: EntityType;
  name: string;
  description: string;
  attributes: Record<string, unknown>;
  first_appearance: string | null; // Artifact ID
  position?: {
    x: number;
    y: number;
  };
}

export interface Link {
  id: string;
  type: LinkType;
  source_id: string;
  target_id: string;
  description: string;
}

export interface CanonGraph {
  entities: Entity[];
  links: Link[];
}

export interface VoiceProfile {
  id: string;
  name: string;
  tone: string;
  vocabulary_level: 'simple' | 'standard' | 'sophisticated';
  sentence_style: 'short' | 'varied' | 'complex';
  examples: string[];
}

export interface Document {
  id: string;
  name: string;
  type: 'script' | 'outline' | 'beat_sheet' | 'character_bible' | 'research';
  content: string;
  version: number;
  created_at: string;
  updated_at: string;
  word_count: number;
  outline?: OutlineItem[];
  revisions?: DocumentRevision[];
}

export interface CanonProject {
  id: string;
  workspace_id: string;
  name: string;
  world_id: string;
  world_version: string;
  revision_id: string;
  output_format: OutputFormat;
  canon_graph: CanonGraph;
  voice_profile: VoiceProfile | null;
  documents: Document[];
  created_at: string;
  updated_at: string;
}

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
  latency_ms?: number;
  token_count?: number;
}

export type CanonView = 'editor' | 'graph' | 'split';

export type CanonMode = 'write' | 'outline' | 'review';

// Entity type configuration
export const ENTITY_TYPE_CONFIG: Record<EntityType, { icon: string; color: string; label: string }> = {
  character: { icon: '👤', color: '#d4a84b', label: 'Character' },
  location: { icon: '📍', color: '#4a6fa5', label: 'Location' },
  event: { icon: '⚡', color: '#dc143c', label: 'Event' },
  claim: { icon: '💬', color: '#6b8cbe', label: 'Claim' },
  theme: { icon: '🎭', color: '#9b59b6', label: 'Theme' },
  object: { icon: '🔮', color: '#27ae60', label: 'Object' },
};

// Link type configuration
export const LINK_TYPE_CONFIG: Record<LinkType, { color: string; label: string; dashed: boolean }> = {
  timeline: { color: '#4a6fa5', label: 'Timeline', dashed: false },
  causality: { color: '#d4a84b', label: 'Causes', dashed: false },
  relationship: { color: '#6b8cbe', label: 'Relates', dashed: false },
  evidence: { color: '#27ae60', label: 'Supports', dashed: true },
  contradiction: { color: '#dc143c', label: 'Contradicts', dashed: true },
};

// Output format configuration
export const OUTPUT_FORMAT_CONFIG: Record<OutputFormat, { label: string; description: string }> = {
  screenplay: { label: 'Screenplay', description: 'Industry-standard screenplay format' },
  manuscript: { label: 'Manuscript', description: 'Novel or book manuscript' },
  research_paper: { label: 'Research Paper', description: 'Academic or research document' },
  pitch_deck: { label: 'Pitch Deck', description: 'Story bible / pitch document' },
  serial_fiction: { label: 'Serial Fiction', description: 'Chapter-based serialized story' },
};

export interface OutlineItem {
  id: string;
  title: string;
  summary: string;
  order: number;
}

export interface DocumentRevision {
  id: string;
  document_id: string;
  version: number;
  content: string;
  word_count: number;
  created_at: string;
}

export interface WriterTemplate {
  id: string;
  name: string;
  description: string;
  output_format: OutputFormat;
  document_type: Document['type'];
  content: string;
  outline?: OutlineItem[];
}

export interface CanonAgentProfile {
  id: string;
  name: string;
  description: string;
  price_usd: number;
  tasks: string[];
  toolchain?: string;
}
