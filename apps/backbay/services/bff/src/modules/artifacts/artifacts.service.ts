import { ForbiddenError, NotFoundError } from "../../core/errors";
import { liveService } from "../live/live.service";
import { projectsRepository } from "../projects/projects.repository";
import { workspacesRepository } from "../workspaces/workspaces.repository";
import {
  artifactsRepository,
  type Artifact,
  type ArtifactType,
  type ArtifactProvenance,
  type CreateArtifactInput,
  type UpdateArtifactInput,
} from "./artifacts.repository";

// Stub data for development
const stubArtifacts: Artifact[] = [
  {
    id: "art-001",
    project_id: "proj-canon-001",
    name: "Episode 1 Script",
    type: "script",
    mime_type: "text/markdown",
    storage_uri: "file://~/.backbay/workspaces/ws-demo-001/projects/proj-canon-001/artifacts/episode1.md",
    size_bytes: 24567,
    sha256: "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
    version: 3,
    parent_id: "art-001-v2",
    creator_type: "agent",
    creator_id: "canon-draft-v1",
    creator_name: "Canon Draft Agent",
    run_id: "run-canon-001",
    mintable: true,
    minted_listing_id: null,
    metadata: { word_count: 4500, format: "screenplay" },
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
  },
  {
    id: "art-002",
    project_id: "proj-forge-001",
    name: "Button Component",
    type: "component",
    mime_type: "text/tsx",
    storage_uri: "file://~/.backbay/workspaces/ws-demo-001/projects/proj-forge-001/artifacts/Button.tsx",
    size_bytes: 3200,
    sha256: "0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
    version: 1,
    parent_id: null,
    creator_type: "agent",
    creator_id: "forge-scaffold-v1",
    creator_name: "Forge Scaffold Agent",
    run_id: "run-forge-001",
    mintable: true,
    minted_listing_id: null,
    metadata: { variants: ["primary", "secondary", "ghost"], props: ["size", "disabled"] },
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 4).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 1).toISOString(),
  },
  {
    id: "art-003",
    project_id: "proj-baia-001",
    name: "Hero Character Concept",
    type: "image",
    mime_type: "image/png",
    storage_uri: "file://~/.backbay/workspaces/ws-demo-001/projects/proj-baia-001/artifacts/hero_v2.png",
    size_bytes: 2457600,
    sha256: "0x9876543210fedcba9876543210fedcba9876543210fedcba9876543210fedcba",
    version: 2,
    parent_id: "art-003-v1",
    creator_type: "human",
    creator_id: "user-demo",
    creator_name: "Demo User",
    run_id: null,
    mintable: true,
    minted_listing_id: null,
    metadata: { width: 2048, height: 2048, style: "semi-realistic" },
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 8).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 6).toISOString(),
  },
];

export const artifactsService = {
  async listArtifacts(params: {
    project_id: string;
    user_id: string;
    type?: ArtifactType;
    mintable?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<Artifact[]> {
    // Get workspace ID from project
    const workspaceId = await projectsRepository.getWorkspaceId(params.project_id);
    if (!workspaceId) {
      throw new NotFoundError("Project", params.project_id);
    }

    // Check workspace access
    const hasAccess = await workspacesRepository.hasAccess(workspaceId, params.user_id);
    if (!hasAccess) {
      throw new ForbiddenError("You do not have access to this project");
    }

    const artifacts = await artifactsRepository.listArtifacts({
      project_id: params.project_id,
      type: params.type,
      mintable: params.mintable,
      limit: params.limit ?? 50,
      offset: params.offset ?? 0,
    });

    // Return stub data if empty
    if (artifacts.length === 0) {
      return stubArtifacts.filter((a) => a.project_id === params.project_id);
    }

    return artifacts;
  },

  async getArtifact(id: string, userId: string): Promise<Artifact> {
    const artifact = await artifactsRepository.getArtifact(id);

    if (!artifact) {
      // Check stub data
      const stub = stubArtifacts.find((a) => a.id === id);
      if (stub) return stub;
      throw new NotFoundError("Artifact", id);
    }

    // Get workspace ID from project
    const workspaceId = await projectsRepository.getWorkspaceId(artifact.project_id);
    if (!workspaceId) {
      throw new NotFoundError("Project", artifact.project_id);
    }

    // Check workspace access
    const hasAccess = await workspacesRepository.hasAccess(workspaceId, userId);
    if (!hasAccess) {
      throw new ForbiddenError("You do not have access to this artifact");
    }

    return artifact;
  },

  async createArtifact(params: {
    project_id: string;
    user_id: string;
    name: string;
    type: ArtifactType;
    mime_type: string;
    storage_uri: string;
    size_bytes: number;
    sha256: string;
    creator_type?: "human" | "agent";
    creator_id?: string;
    creator_name?: string;
    run_id?: string;
    parent_id?: string;
    mintable?: boolean;
    metadata?: Record<string, unknown>;
  }): Promise<Artifact> {
    // Get workspace ID from project
    const workspaceId = await projectsRepository.getWorkspaceId(params.project_id);
    if (!workspaceId) {
      throw new NotFoundError("Project", params.project_id);
    }

    // Check workspace editor access
    const hasAccess = await workspacesRepository.hasAccess(workspaceId, params.user_id, "editor");
    if (!hasAccess) {
      throw new ForbiddenError("You do not have editor access to this project");
    }

    const artifact = await artifactsRepository.createArtifact({
      project_id: params.project_id,
      name: params.name,
      type: params.type,
      mime_type: params.mime_type,
      storage_uri: params.storage_uri,
      size_bytes: params.size_bytes,
      sha256: params.sha256,
      creator_type: params.creator_type ?? "human",
      creator_id: params.creator_id ?? params.user_id,
      creator_name: params.creator_name ?? "User",
      run_id: params.run_id,
      parent_id: params.parent_id,
      mintable: params.mintable,
      metadata: params.metadata,
    });

    // Emit event
    await liveService.ingest({
      event_id: `EVT-art-${artifact.id}`,
      category: "OPS",
      title: `ARTIFACT CREATED: ${artifact.name} (${artifact.type})`,
      severity: "info",
      timestamp: new Date().toISOString(),
      ref: { app: "creator", entity_type: "artifact", entity_id: artifact.id },
    });

    return artifact;
  },

  async updateArtifact(id: string, userId: string, input: UpdateArtifactInput): Promise<Artifact> {
    // Get project ID
    const projectId = await artifactsRepository.getProjectId(id);
    if (!projectId) {
      throw new NotFoundError("Artifact", id);
    }

    // Get workspace ID from project
    const workspaceId = await projectsRepository.getWorkspaceId(projectId);
    if (!workspaceId) {
      throw new NotFoundError("Project", projectId);
    }

    // Check workspace editor access
    const hasAccess = await workspacesRepository.hasAccess(workspaceId, userId, "editor");
    if (!hasAccess) {
      throw new ForbiddenError("You do not have editor access to this artifact");
    }

    const artifact = await artifactsRepository.updateArtifact(id, input);
    if (!artifact) {
      throw new NotFoundError("Artifact", id);
    }

    return artifact;
  },

  async deleteArtifact(id: string, userId: string): Promise<void> {
    // Get project ID
    const projectId = await artifactsRepository.getProjectId(id);
    if (!projectId) {
      throw new NotFoundError("Artifact", id);
    }

    // Get workspace ID from project
    const workspaceId = await projectsRepository.getWorkspaceId(projectId);
    if (!workspaceId) {
      throw new NotFoundError("Project", projectId);
    }

    // Check workspace editor access
    const hasAccess = await workspacesRepository.hasAccess(workspaceId, userId, "editor");
    if (!hasAccess) {
      throw new ForbiddenError("You do not have editor access to this artifact");
    }

    // Check if artifact is already minted
    const artifact = await artifactsRepository.getArtifact(id);
    if (artifact?.minted_listing_id) {
      throw new ForbiddenError("Cannot delete an artifact that has been minted");
    }

    const deleted = await artifactsRepository.deleteArtifact(id);
    if (!deleted) {
      throw new NotFoundError("Artifact", id);
    }

    // Emit event
    await liveService.ingest({
      event_id: `EVT-art-del-${id}`,
      category: "OPS",
      title: `ARTIFACT DELETED: ${id}`,
      severity: "warn",
      timestamp: new Date().toISOString(),
      ref: { app: "creator", entity_type: "artifact", entity_id: id },
    });
  },

  async getProvenance(id: string, userId: string): Promise<ArtifactProvenance> {
    // Check access first
    await this.getArtifact(id, userId);

    const provenance = await artifactsRepository.getProvenance(id);
    if (!provenance) {
      throw new NotFoundError("Artifact", id);
    }

    return provenance;
  },

  async getVersionHistory(id: string, userId: string): Promise<Artifact[]> {
    // Check access first
    await this.getArtifact(id, userId);

    return artifactsRepository.getVersionHistory(id);
  },
};
