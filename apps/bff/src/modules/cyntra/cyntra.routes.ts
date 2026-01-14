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
  RealmIdParamSchema,
  RealmListQuerySchema,
  CreateRealmSchema,
  ActivityQuerySchema,
  LedgerIngestSchema,
  ReceiptIngestSchema,
  RealmAssetGenerationSchema,
  RequestIdParamSchema,
  RealmAssetCacheParamSchema,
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
// Realm routes
// ─────────────────────────────────────────────────────────────

export const cyntraRealmRoutes = new Elysia({
  name: "cyntra-realm-routes",
  prefix: "/cyntra/realms",
})
  .use(requireAuth)

  // List realms for user
  .get(
    "/",
    async ({ user, query }) => {
      const realms = await cyntraService.listRealms(user.id, query.projectId ?? null);
      return success(realms);
    },
    {
      query: RealmListQuerySchema,
      detail: {
        tags: ["cyntra"],
        summary: "List realms",
        description: "Returns realms owned by the current user",
      },
    }
  )

  // Create realm
  .post(
    "/",
    async ({ body, user }) => {
      const realm = await cyntraService.createRealm(user.id, body);
      return success(realm);
    },
    {
      body: CreateRealmSchema,
      detail: {
        tags: ["cyntra"],
        summary: "Create realm",
        description: "Create a new realm profile",
      },
    }
  )

  // Get realm by ID
  .get(
    "/:realmId",
    async ({ params, user }) => {
      const realm = await cyntraService.getRealm(params.realmId, user.id);
      return success(realm);
    },
    {
      params: RealmIdParamSchema,
      detail: {
        tags: ["cyntra"],
        summary: "Get realm",
        description: "Returns a realm by ID",
      },
    }
  );

// ─────────────────────────────────────────────────────────────
// Realm asset generator routes (stub)
// ─────────────────────────────────────────────────────────────

export const cyntraRealmAssetRoutes = new Elysia({
  name: "cyntra-realm-asset-routes",
  prefix: "/cyntra/realm",
})
  .use(requireAuth)

  // Submit generation request
  .post(
    "/generate",
    async ({ body, user }) => {
      const result = await cyntraService.generateRealmAsset(user.id, body);
      return success(result);
    },
    {
      body: RealmAssetGenerationSchema,
      detail: {
        tags: ["cyntra"],
        summary: "Generate realm asset",
        description: "Submit a realm asset generation request",
      },
    }
  )

  // Check status
  .get(
    "/status/:requestId",
    async ({ params }) => {
      const status = await cyntraService.getRealmAssetStatus(params.requestId);
      return success(status);
    },
    {
      params: RequestIdParamSchema,
      detail: {
        tags: ["cyntra"],
        summary: "Realm asset status",
        description: "Check status of a realm asset generation request",
      },
    }
  )

  // Cache lookup
  .get(
    "/cache/:type/:id",
    async () => {
      return success({ assetUrl: null });
    },
    {
      params: RealmAssetCacheParamSchema,
      detail: {
        tags: ["cyntra"],
        summary: "Realm asset cache",
        description: "Lookup a cached realm asset",
      },
    }
  );

// ─────────────────────────────────────────────────────────────
// Activity + ledger ingestion routes
// ─────────────────────────────────────────────────────────────

export const cyntraActivityRoutes = new Elysia({
  name: "cyntra-activity-routes",
  prefix: "/cyntra/activity",
})
  .use(requireAuth)

  // List activity for a project
  .get(
    "/:projectId",
    async ({ params, query, user }) => {
      const rawLimit = query.limit;
      const parsedLimit =
        typeof rawLimit === "string" ? Number.parseInt(rawLimit, 10) : rawLimit ?? 50;
      const limit =
        Number.isFinite(parsedLimit) && parsedLimit > 0
          ? Math.min(parsedLimit, 200)
          : 50;
      const activity = await cyntraService.listActivity(user.id, params.projectId, limit);
      return success(activity);
    },
    {
      params: ProjectIdParamSchema,
      query: ActivityQuerySchema,
      detail: {
        tags: ["cyntra"],
        summary: "List activity",
        description: "Returns recent activity for a project",
      },
    }
  )

  // Ingest ledger events
  .post(
    "/ledger",
    async ({ body, user }) => {
      const result = await cyntraService.ingestLedgerEvents(user.id, body);
      return success(result);
    },
    {
      body: LedgerIngestSchema,
      detail: {
        tags: ["cyntra"],
        summary: "Ingest ledger events",
        description: "Map ledger events into activity feed entries",
      },
    }
  );

// ─────────────────────────────────────────────────────────────
// Receipt ingestion routes
// ─────────────────────────────────────────────────────────────

export const cyntraReceiptRoutes = new Elysia({
  name: "cyntra-receipt-routes",
  prefix: "/cyntra/receipts",
})
  .use(requireAuth)

  .post(
    "/",
    async ({ body, user }) => {
      const result = await cyntraService.ingestReceipt(user.id, body);
      return success(result);
    },
    {
      body: ReceiptIngestSchema,
      detail: {
        tags: ["cyntra"],
        summary: "Ingest receipt",
        description: "Attach a run receipt and optional attestation metadata",
      },
    }
  );

// ─────────────────────────────────────────────────────────────
// Combined routes
// ─────────────────────────────────────────────────────────────

export const cyntraRoutes = new Elysia({ name: "cyntra-routes" })
  .use(cyntraProjectRoutes)
  .use(cyntraSyncRoutes)
  .use(cyntraRealmRoutes)
  .use(cyntraRealmAssetRoutes)
  .use(cyntraActivityRoutes)
  .use(cyntraReceiptRoutes)
  .use(cyntraUploadRoutes);
