/**
 * Cyntra sync module routes.
 * HTTP endpoints for project management and sync operations.
 */
import { Elysia } from "elysia";
import { requireAuth } from "../../core/auth";
import { success } from "../../core/types";
import { cyntraService } from "./cyntra.service";
import {
  ProjectIdParamSchema,
  CreateProjectSchema,
  UpdateProjectSchema,
  PushRequestSchema,
  PullRequestSchema,
  ResolveConflictSchema,
} from "./cyntra.dto";
import { cyntraUploadRoutes } from "./upload.routes";

// ─────────────────────────────────────────────────────────────
// Project routes
// ─────────────────────────────────────────────────────────────

export const cyntraProjectRoutes = new Elysia({
  name: "cyntra-project-routes",
  prefix: "/cyntra/projects",
})
  .use(requireAuth)

  // List user's projects
  .get(
    "/",
    async ({ user }) => {
      const projects = await cyntraService.listProjects(user.id);
      return success(projects);
    },
    {
      detail: {
        tags: ["cyntra"],
        summary: "List projects",
        description: "Returns all Cyntra projects the user has access to",
      },
    }
  )

  // Create project
  .post(
    "/",
    async ({ body, user }) => {
      const project = await cyntraService.createProject(user.id, body);
      return success(project);
    },
    {
      body: CreateProjectSchema,
      detail: {
        tags: ["cyntra"],
        summary: "Create project",
        description: "Create a new Cyntra project",
      },
    }
  )

  // Get project by ID
  .get(
    "/:projectId",
    async ({ params, user }) => {
      const project = await cyntraService.getProject(params.projectId, user.id);
      return success(project);
    },
    {
      params: ProjectIdParamSchema,
      detail: {
        tags: ["cyntra"],
        summary: "Get project",
        description: "Returns a single project by ID",
      },
    }
  )

  // Update project
  .put(
    "/:projectId",
    async ({ params, body, user }) => {
      const project = await cyntraService.updateProject(params.projectId, user.id, body);
      return success(project);
    },
    {
      params: ProjectIdParamSchema,
      body: UpdateProjectSchema,
      detail: {
        tags: ["cyntra"],
        summary: "Update project",
        description: "Update project settings",
      },
    }
  );

// ─────────────────────────────────────────────────────────────
// Sync routes
// ─────────────────────────────────────────────────────────────

export const cyntraSyncRoutes = new Elysia({
  name: "cyntra-sync-routes",
  prefix: "/cyntra/sync",
})
  .use(requireAuth)

  // Get sync status
  .get(
    "/status/:projectId",
    async ({ params, user }) => {
      const status = await cyntraService.getSyncStatus(params.projectId, user.id);
      return success(status);
    },
    {
      params: ProjectIdParamSchema,
      detail: {
        tags: ["cyntra-sync"],
        summary: "Get sync status",
        description: "Check sync status for a project",
      },
    }
  )

  // Push changes (local → cloud)
  .post(
    "/push",
    async ({ body, user }) => {
      const result = await cyntraService.push(user.id, body);
      return success(result);
    },
    {
      body: PushRequestSchema,
      detail: {
        tags: ["cyntra-sync"],
        summary: "Push changes",
        description: "Push local changes to cloud. Returns conflicts if any.",
      },
    }
  )

  // Pull changes (cloud → local)
  .post(
    "/pull",
    async ({ body, user }) => {
      const result = await cyntraService.pull(user.id, body);
      return success(result);
    },
    {
      body: PullRequestSchema,
      detail: {
        tags: ["cyntra-sync"],
        summary: "Pull changes",
        description: "Pull changes from cloud since last sync version",
      },
    }
  )

  // Resolve conflicts
  .post(
    "/resolve",
    async ({ body, user }) => {
      // For now, just acknowledge - full resolution logic TBD
      return success({
        resolved: body.conflicts.length,
        message: "Conflicts marked as resolved",
      });
    },
    {
      body: ResolveConflictSchema,
      detail: {
        tags: ["cyntra-sync"],
        summary: "Resolve conflicts",
        description: "Resolve sync conflicts with chosen strategy",
      },
    }
  );

// ─────────────────────────────────────────────────────────────
// Combined routes
// ─────────────────────────────────────────────────────────────

export const cyntraRoutes = new Elysia({ name: "cyntra-routes" })
  .use(cyntraProjectRoutes)
  .use(cyntraSyncRoutes)
  .use(cyntraUploadRoutes);
