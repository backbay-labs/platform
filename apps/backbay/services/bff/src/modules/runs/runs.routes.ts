import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { success } from "../../core/types";
import {
  CreateRunSchema,
  ListRunsQuerySchema,
  ProjectIdParamSchema,
  RunIdParamSchema,
} from "./runs.dto";
import { runsService } from "./runs.service";

export const runsRoutes = new Elysia({ name: "runs-routes", prefix: "/runs" })
  .use(identityMiddleware)
  // List all runs (optionally filtered by status) - for NPC.TV
  .get(
    "/",
    async ({ query, identity }) =>
      success(
        await runsService.listAllRuns({
          user_id: identity.userId,
          status: query.status,
          toolchain: query.toolchain,
          limit: query.limit,
          offset: query.offset,
        })
      ),
    {
      query: ListRunsQuerySchema,
      detail: { tags: ["runs"], summary: "List all runs (global)" },
    }
  )
  // Direct run access by ID
  .get(
    "/:id",
    async ({ params, identity }) =>
      success(await runsService.getRun(params.id, identity.userId)),
    { params: RunIdParamSchema, detail: { tags: ["runs"], summary: "Get run by ID" } }
  )
  .get(
    "/:id/receipt",
    async ({ params, identity }) =>
      success(await runsService.getReceipt(params.id, identity.userId)),
    { params: RunIdParamSchema, detail: { tags: ["runs"], summary: "Get run receipt" } }
  )
  .get(
    "/:id/output",
    async ({ params, identity }) =>
      success(await runsService.getRunOutput(params.id, identity.userId)),
    { params: RunIdParamSchema, detail: { tags: ["runs"], summary: "Get run output preview" } }
  )
  .post(
    "/:id/cancel",
    async ({ params, identity }) =>
      success(await runsService.cancelRun(params.id, identity.userId)),
    { params: RunIdParamSchema, detail: { tags: ["runs"], summary: "Cancel run" } }
  )
  // SSE stream for run events
  .get(
    "/:id/stream",
    async ({ params, request, identity }) => {
      // Verify access first
      await runsService.getRun(params.id, identity.userId);

      const encoder = new TextEncoder();

      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          // Send initial connection event
          controller.enqueue(encoder.encode(`event: connected\ndata: {"run_id":"${params.id}"}\n\n`));

          // Subscribe to run events
          const unsubscribe = runsService.subscribeToRun(params.id, (event) => {
            controller.enqueue(encoder.encode(`event: update\ndata: ${JSON.stringify(event)}\n\n`));
          });

          // Handle disconnect
          request.signal.addEventListener("abort", () => {
            unsubscribe();
            controller.close();
          });
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        },
      });
    },
    { params: RunIdParamSchema, detail: { tags: ["runs"], summary: "Run event stream (SSE)" } }
  );

// Project-scoped run routes (nested under projects)
export const projectRunsRoutes = new Elysia({ name: "project-runs-routes" })
  .use(identityMiddleware)
  .get(
    "/projects/:id/runs",
    async ({ params, query, identity }) =>
      success(
        await runsService.listRuns({
          project_id: params.id,
          user_id: identity.userId,
          status: query.status,
          toolchain: query.toolchain,
          limit: query.limit,
          offset: query.offset,
        })
      ),
    {
      params: ProjectIdParamSchema,
      query: ListRunsQuerySchema,
      detail: { tags: ["runs"], summary: "List runs in project" },
    }
  )
  .post(
    "/projects/:id/runs",
    async ({ params, body, identity }) => {
      // Get agent name from registry (simplified for now)
      const agentName = body.agent_id; // Would lookup from agent registry

      const run = await runsService.createRun({
        project_id: params.id,
        user_id: identity.userId,
        agent_id: body.agent_id,
        agent_name: agentName,
        toolchain: body.toolchain,
        prompt: body.prompt,
        parameters: body.parameters,
        access_scope: body.access_scope,
        input_artifact_ids: body.input_artifact_ids,
        cost_estimate_usd: body.cost_estimate_usd,
      });

      return success(run);
    },
    {
      params: ProjectIdParamSchema,
      body: CreateRunSchema,
      detail: { tags: ["runs"], summary: "Create run in project" },
    }
  );
