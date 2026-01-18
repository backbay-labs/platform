import { Elysia, t } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { success } from "../../core/types";
import {
  CreateProjectSchema,
  ListProjectsQuerySchema,
  ProjectIdParamSchema,
  UpdateProjectSchema,
  WorkspaceIdParamSchema,
  CanonGraphSchema,
  DesignSystemSchema,
} from "./projects.dto";
import { projectsService } from "./projects.service";

export const projectsRoutes = new Elysia({ name: "projects-routes", prefix: "/projects" })
  .use(identityMiddleware)
  // Direct project access by ID
  .get(
    "/:id",
    async ({ params, identity }) =>
      success(await projectsService.getProject(params.id, identity?.userId ?? "user-demo")),
    { params: ProjectIdParamSchema, detail: { tags: ["projects"], summary: "Get project by ID" } }
  )
  .patch(
    "/:id",
    async ({ params, body, identity }) =>
      success(
        await projectsService.updateProject(params.id, identity?.userId ?? "user-demo", {
          name: body.name,
          metadata: body.metadata,
          world_version: body.world_version,
        })
      ),
    {
      params: ProjectIdParamSchema,
      body: UpdateProjectSchema,
      detail: { tags: ["projects"], summary: "Update project" },
    }
  )
  .delete(
    "/:id",
    async ({ params, identity }) => {
      await projectsService.deleteProject(params.id, identity?.userId ?? "user-demo");
      return success({ deleted: true });
    },
    { params: ProjectIdParamSchema, detail: { tags: ["projects"], summary: "Delete project" } }
  )
  // Canon-specific: update canon graph
  .put(
    "/:id/canon-graph",
    async ({ params, body, identity }) =>
      success(
        await projectsService.updateCanonGraph(params.id, identity?.userId ?? "user-demo", body)
      ),
    {
      params: ProjectIdParamSchema,
      body: CanonGraphSchema,
      detail: { tags: ["projects"], summary: "Update Canon graph (CANON projects only)" },
    }
  )
  // Forge-specific: update design system
  .put(
    "/:id/design-system",
    async ({ params, body, identity }) =>
      success(
        await projectsService.updateDesignSystem(params.id, identity?.userId ?? "user-demo", body)
      ),
    {
      params: ProjectIdParamSchema,
      body: DesignSystemSchema,
      detail: { tags: ["projects"], summary: "Update design system (FORGE projects only)" },
    }
  );

// Workspace-scoped project routes (nested under workspaces)
export const workspaceProjectsRoutes = new Elysia({ name: "workspace-projects-routes" })
  .use(identityMiddleware)
  .get(
    "/workspaces/:id/projects",
    async ({ params, query, identity }) =>
      success(
        await projectsService.listProjects({
          workspace_id: params.id,
          user_id: identity?.userId ?? "user-demo",
          app: query.app,
          limit: query.limit,
          offset: query.offset,
        })
      ),
    {
      params: WorkspaceIdParamSchema,
      query: ListProjectsQuerySchema,
      detail: { tags: ["projects"], summary: "List projects in workspace" },
    }
  )
  .post(
    "/workspaces/:id/projects",
    async ({ params, body, identity }) =>
      success(
        await projectsService.createProject({
          workspace_id: params.id,
          user_id: identity?.userId ?? "user-demo",
          name: body.name,
          app: body.app,
          metadata: body.metadata,
        })
      ),
    {
      params: WorkspaceIdParamSchema,
      body: CreateProjectSchema,
      detail: { tags: ["projects"], summary: "Create project in workspace" },
    }
  );
