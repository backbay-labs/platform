import { randomUUID } from "crypto";
import { ConflictError, ForbiddenError, NotFoundError } from "../../core/errors";
import { liveService } from "../live/live.service";
import { workspacesRepository } from "../workspaces/workspaces.repository";
import {
  projectsRepository,
  type Project,
  type AppType,
  type CreateProjectInput,
  type UpdateProjectInput,
} from "./projects.repository";

// Stub data for development
const stubProjects: Project[] = [
  {
    id: "proj-canon-001",
    workspace_id: "ws-demo-001",
    app: "canon",
    name: "Episode Scripts",
    world_id: "world-canon-proj-canon-001",
    world_version: "1.2.0",
    metadata: {
      canon_graph: { entities: [], links: [] },
      output_format: "screenplay",
      revision_id: "rev-stub-canon-001",
    },
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
    artifact_count: 12,
    run_count: 8,
  },
  {
    id: "proj-forge-001",
    workspace_id: "ws-demo-001",
    app: "forge",
    name: "UI Component Library",
    world_id: "world-forge-proj-forge-001",
    world_version: "2.0.0",
    metadata: {
      design_system: {
        tokens: {
          colors: { primary: "#6366f1", secondary: "#ec4899" },
        },
        components: [],
      },
      specs: [],
      revision_id: "rev-stub-forge-001",
    },
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 4).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 1).toISOString(),
    artifact_count: 24,
    run_count: 15,
  },
  {
    id: "proj-baia-001",
    workspace_id: "ws-demo-001",
    app: "baia",
    name: "Concept Art",
    world_id: "world-baia-proj-baia-001",
    world_version: "1.0.0",
    metadata: {
      style_library: { styles: [], prompt_kits: [] },
      palettes: [],
      revision_id: "rev-stub-baia-001",
    },
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 6).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
    artifact_count: 45,
    run_count: 22,
  },
];

export const projectsService = {
  async listProjects(params: {
    workspace_id: string;
    user_id: string;
    app?: AppType;
    limit?: number;
    offset?: number;
  }): Promise<Project[]> {
    // Check workspace access
    const hasAccess = await workspacesRepository.hasAccess(params.workspace_id, params.user_id);
    if (!hasAccess) {
      throw new ForbiddenError("You do not have access to this workspace");
    }

    const projects = await projectsRepository.listProjects({
      workspace_id: params.workspace_id,
      app: params.app,
      limit: params.limit ?? 50,
      offset: params.offset ?? 0,
    });

    // Return stub data if empty
    if (projects.length === 0 && params.workspace_id === "ws-demo-001") {
      return stubProjects.filter((p) => (params.app ? p.app === params.app : true));
    }

    return projects;
  },

  async getProject(id: string, userId: string): Promise<Project> {
    const project = await projectsRepository.getProject(id);

    if (!project) {
      // Check stub data
      const stub = stubProjects.find((p) => p.id === id);
      if (stub) return stub;
      throw new NotFoundError("Project", id);
    }

    // Check workspace access
    const hasAccess = await workspacesRepository.hasAccess(project.workspace_id, userId);
    if (!hasAccess) {
      throw new ForbiddenError("You do not have access to this project");
    }

    return project;
  },

  async createProject(params: {
    workspace_id: string;
    user_id: string;
    name: string;
    app: AppType;
    metadata?: Record<string, unknown>;
  }): Promise<Project> {
    // Check workspace editor access
    const hasAccess = await workspacesRepository.hasAccess(params.workspace_id, params.user_id, "editor");
    if (!hasAccess) {
      throw new ForbiddenError("You do not have editor access to this workspace");
    }

    // Initialize default metadata based on app type
    const defaultMetadata = getDefaultMetadata(params.app);
    const metadata = withRevision({ ...defaultMetadata, ...params.metadata });

    const project = await projectsRepository.createProject({
      workspace_id: params.workspace_id,
      app: params.app,
      name: params.name,
      metadata,
    });

    // Emit event
    await liveService.ingest({
      event_id: `EVT-proj-${project.id}`,
      category: "OPS",
      title: `PROJECT CREATED: ${project.name} (${project.app})`,
      severity: "info",
      timestamp: new Date().toISOString(),
      ref: { app: "creator", entity_type: "project", entity_id: project.id },
    });

    return project;
  },

  async updateProject(
    id: string,
    userId: string,
    input: UpdateProjectInput & { base_revision?: string }
  ): Promise<Project> {
    const project = await projectsRepository.getProject(id);
    if (!project) {
      throw new NotFoundError("Project", id);
    }

    // Check workspace editor access
    const hasAccess = await workspacesRepository.hasAccess(project.workspace_id, userId, "editor");
    if (!hasAccess) {
      throw new ForbiddenError("You do not have editor access to this project");
    }

    const currentRevision = getRevisionId(project.metadata);
    if (input.base_revision && currentRevision && input.base_revision !== currentRevision) {
      throw new ConflictError("Project update conflict", { project });
    }

    const nextMetadata = withRevision(input.metadata ?? project.metadata ?? {});
    const updated = await projectsRepository.updateProject(id, {
      name: input.name,
      metadata: nextMetadata,
      world_version: input.world_version,
    });
    if (!updated) {
      throw new NotFoundError("Project", id);
    }

    return updated;
  },

  async deleteProject(id: string, userId: string): Promise<void> {
    // Get workspace ID
    const workspaceId = await projectsRepository.getWorkspaceId(id);
    if (!workspaceId) {
      throw new NotFoundError("Project", id);
    }

    // Check workspace editor access
    const hasAccess = await workspacesRepository.hasAccess(workspaceId, userId, "editor");
    if (!hasAccess) {
      throw new ForbiddenError("You do not have editor access to this project");
    }

    const deleted = await projectsRepository.deleteProject(id);
    if (!deleted) {
      throw new NotFoundError("Project", id);
    }

    // Emit event
    await liveService.ingest({
      event_id: `EVT-proj-del-${id}`,
      category: "OPS",
      title: `PROJECT DELETED: ${id}`,
      severity: "warn",
      timestamp: new Date().toISOString(),
      ref: { app: "creator", entity_type: "project", entity_id: id },
    });
  },

  async updateCanonGraph(
    id: string,
    userId: string,
    canonGraph: { entities: unknown[]; links: unknown[]; base_revision?: string }
  ): Promise<Project> {
    const project = await this.getProject(id, userId);

    if (project.app !== "canon") {
      throw new ForbiddenError("Canon graph can only be updated on CANON projects");
    }

    const { base_revision, ...graph } = canonGraph;
    const metadata = {
      ...(project.metadata ?? {}),
      canon_graph: graph,
    };

    return this.updateProject(id, userId, { metadata, base_revision });
  },

  async updateDesignSystem(
    id: string,
    userId: string,
    designSystem: { tokens?: unknown; components?: unknown[] }
  ): Promise<Project> {
    const project = await this.getProject(id, userId);

    if (project.app !== "forge") {
      throw new ForbiddenError("Design system can only be updated on FORGE projects");
    }

    const currentDesignSystem = (project.metadata?.design_system as Record<string, unknown>) ?? {};
    const metadata = {
      ...(project.metadata ?? {}),
      design_system: {
        ...currentDesignSystem,
        ...designSystem,
      },
    };

    return this.updateProject(id, userId, { metadata });
  },
};

function getDefaultMetadata(app: AppType): Record<string, unknown> {
  switch (app) {
    case "baia":
      return {
        style_library: { styles: [], prompt_kits: [] },
        palettes: [],
        brush_systems: [],
      };
    case "musicae":
      return {
        bpm: 120,
        key: "C",
        time_signature: "4/4",
        stems: [],
        arrangements: [],
      };
    case "canon":
      return {
        canon_graph: { entities: [], links: [] },
        output_format: "screenplay",
        voice_profile: null,
      };
    case "forge":
      return {
        design_system: {
          tokens: { colors: {}, typography: {}, spacing: {}, radii: {}, shadows: {} },
          components: [],
        },
        specs: [],
        modules: [],
        boards: [],
      };
  }
}

function getRevisionId(metadata: Record<string, unknown> | null): string | null {
  if (!metadata) return null;
  const revision = metadata.revision_id;
  return typeof revision === "string" ? revision : null;
}

function withRevision(metadata: Record<string, unknown>): Record<string, unknown> {
  return { ...metadata, revision_id: randomUUID() };
}
