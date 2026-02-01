// Canon-specific API client for project CRUD operations

import { get, post, patch, put, del } from './client';
import type { CanonGraph, Document, OutputFormat, VoiceProfile } from '../../components/apps/Canon/types';

function generateRevisionId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `rev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Canon project as returned from BFF API.
 * Maps Project.metadata to Canon-specific fields.
 */
export interface CanonProject {
  id: string;
  workspace_id: string;
  name: string;
  world_id: string;
  world_version: string;
  app: 'canon';
  revision_id: string;

  // Canon-specific metadata (extracted from metadata field)
  canon_graph: CanonGraph;
  output_format: OutputFormat;
  voice_profile: VoiceProfile | null;
  documents: Document[];

  created_at: string;
  updated_at: string;
  artifact_count?: number;
  run_count?: number;
}

/**
 * Raw project from BFF API before transformation
 */
interface RawProject {
  id: string;
  workspace_id: string;
  name: string;
  world_id: string;
  world_version: string;
  app: string;
  metadata?: {
    canon_graph?: CanonGraph;
    output_format?: OutputFormat;
    voice_profile?: VoiceProfile | null;
    documents?: Document[];
    revision_id?: string;
  };
  created_at: string;
  updated_at: string;
  artifact_count?: number;
  run_count?: number;
}

/**
 * Transform raw BFF project to CanonProject
 */
function toCanonProject(raw: RawProject): CanonProject {
  return {
    id: raw.id,
    workspace_id: raw.workspace_id,
    name: raw.name,
    world_id: raw.world_id,
    world_version: raw.world_version,
    app: 'canon',
    revision_id: raw.metadata?.revision_id ?? generateRevisionId(),
    canon_graph: raw.metadata?.canon_graph ?? { entities: [], links: [] },
    output_format: raw.metadata?.output_format ?? 'screenplay',
    voice_profile: raw.metadata?.voice_profile ?? null,
    documents: raw.metadata?.documents ?? [],
    created_at: raw.created_at,
    updated_at: raw.updated_at,
    artifact_count: raw.artifact_count,
    run_count: raw.run_count,
  };
}

/**
 * Transform CanonProject fields back to BFF metadata format
 */
function toMetadata(project: Partial<CanonProject>): Record<string, unknown> {
  const metadata: Record<string, unknown> = {};

  if (project.revision_id !== undefined) {
    metadata.revision_id = project.revision_id;
  }
  if (project.canon_graph !== undefined) {
    metadata.canon_graph = project.canon_graph;
  }
  if (project.output_format !== undefined) {
    metadata.output_format = project.output_format;
  }
  if (project.voice_profile !== undefined) {
    metadata.voice_profile = project.voice_profile;
  }
  if (project.documents !== undefined) {
    metadata.documents = project.documents;
  }

  return metadata;
}

export const canonApi = {
  /**
   * List all Canon projects in a workspace
   */
  async listProjects(workspaceId: string): Promise<CanonProject[]> {
    const projects = await get<RawProject[]>(`/workspaces/${workspaceId}/projects?app=canon`);
    return projects.map(toCanonProject);
  },

  /**
   * Get a single Canon project by ID
   */
  async getProject(projectId: string): Promise<CanonProject> {
    const project = await get<RawProject>(`/projects/${projectId}`);
    return toCanonProject(project);
  },

  /**
   * Create a new Canon project
   */
  async createProject(workspaceId: string, name: string): Promise<CanonProject> {
    const project = await post<RawProject>(`/workspaces/${workspaceId}/projects`, {
      name,
      app: 'canon',
      metadata: {
        revision_id: generateRevisionId(),
        canon_graph: { entities: [], links: [] },
        output_format: 'screenplay',
        voice_profile: null,
        documents: [],
      },
    });
    return toCanonProject(project);
  },

  /**
   * Update a Canon project's basic fields
   */
  async updateProject(projectId: string, updates: {
    name?: string;
    output_format?: OutputFormat;
    voice_profile?: VoiceProfile | null;
    base_revision?: string;
  }): Promise<CanonProject> {
    const body: { name?: string; metadata?: Record<string, unknown> } = {};

    if (updates.name !== undefined) {
      body.name = updates.name;
    }

    const metadata: Record<string, unknown> = {};
    if (updates.output_format !== undefined) {
      metadata.output_format = updates.output_format;
    }
    if (updates.voice_profile !== undefined) {
      metadata.voice_profile = updates.voice_profile;
    }

    if (Object.keys(metadata).length > 0) {
      body.metadata = metadata;
    }
    if (updates.base_revision !== undefined) {
      (body as { base_revision?: string }).base_revision = updates.base_revision;
    }

    const project = await patch<RawProject>(`/projects/${projectId}`, body);
    return toCanonProject(project);
  },

  /**
   * Update a Canon project with all metadata (documents, graph, etc.)
   * Used by sync layer for full project saves.
   */
  async updateProjectFull(projectId: string, updates: {
    name?: string;
    output_format?: OutputFormat;
    voice_profile?: VoiceProfile | null;
    canon_graph?: CanonGraph;
    documents?: Document[];
    base_revision?: string;
  }): Promise<CanonProject> {
    const body: { name?: string; metadata?: Record<string, unknown> } = {};

    if (updates.name !== undefined) {
      body.name = updates.name;
    }

    const metadata: Record<string, unknown> = {};
    if (updates.output_format !== undefined) {
      metadata.output_format = updates.output_format;
    }
    if (updates.voice_profile !== undefined) {
      metadata.voice_profile = updates.voice_profile;
    }
    if (updates.canon_graph !== undefined) {
      metadata.canon_graph = updates.canon_graph;
    }
    if (updates.documents !== undefined) {
      metadata.documents = updates.documents;
    }

    if (Object.keys(metadata).length > 0) {
      body.metadata = metadata;
    }
    if (updates.base_revision !== undefined) {
      (body as { base_revision?: string }).base_revision = updates.base_revision;
    }

    const project = await patch<RawProject>(`/projects/${projectId}`, body);
    return toCanonProject(project);
  },

  /**
   * Update the Canon graph (entities and links)
   */
  async updateCanonGraph(projectId: string, graph: CanonGraph, baseRevision?: string): Promise<CanonProject> {
    const project = await put<RawProject>(`/projects/${projectId}/canon-graph`, {
      ...graph,
      base_revision: baseRevision,
    });
    return toCanonProject(project);
  },

  /**
   * Save a document to a Canon project.
   * Updates the documents array in project metadata.
   */
  async saveDocument(projectId: string, document: Document): Promise<CanonProject> {
    // First get the current project to update documents
    const current = await this.getProject(projectId);

    // Update or add the document
    const existingIndex = current.documents.findIndex(d => d.id === document.id);
    const updatedDocuments = [...current.documents];

    if (existingIndex >= 0) {
      updatedDocuments[existingIndex] = document;
    } else {
      updatedDocuments.push(document);
    }

    // Update via metadata
    const project = await patch<RawProject>(`/projects/${projectId}`, {
      metadata: {
        ...toMetadata(current),
        documents: updatedDocuments,
      },
    });

    return toCanonProject(project);
  },

  /**
   * Delete a document from a Canon project
   */
  async deleteDocument(projectId: string, documentId: string): Promise<CanonProject> {
    const current = await this.getProject(projectId);
    const updatedDocuments = current.documents.filter(d => d.id !== documentId);

    const project = await patch<RawProject>(`/projects/${projectId}`, {
      metadata: {
        ...toMetadata(current),
        documents: updatedDocuments,
      },
    });

    return toCanonProject(project);
  },

  /**
   * Delete a Canon project
   */
  async deleteProject(projectId: string): Promise<void> {
    await del<{ deleted: boolean }>(`/projects/${projectId}`);
  },
};
