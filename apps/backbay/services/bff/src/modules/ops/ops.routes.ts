import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { requireIngest } from "../../core/ingest";
import { success } from "../../core/types";
import {
  AppendLogsSchema,
  CreateJobSchema,
  JobIdParamSchema,
  KernelDispatchSchema,
  ListJobsQuerySchema,
  UpdateJobSchema,
} from "./ops.dto";
import { opsService } from "./ops.service";

export const opsRoutes = new Elysia({ name: "ops-routes", prefix: "/ops" })
  .use(identityMiddleware)
  .get(
    "/jobs",
    async ({ query }) => success(await opsService.listJobs(query)),
    { query: ListJobsQuerySchema, detail: { tags: ["ops"], summary: "List jobs" } }
  )
  .post(
    "/jobs",
    async ({ body }) => {
      const created = await opsService.createJob({
        id: body.id,
        type: body.type,
        status: body.status,
        progress: body.progress,
        node_id: body.node_id,
        cost_estimate: body.cost_estimate,
        priority: body.priority,
        created_at: body.created_at,
        steps: body.steps ?? [],
        logs: [],
      });

      const dispatchRequested = body.kernel ? body.kernel.dispatch !== false : false;
      if (dispatchRequested) {
        const dispatched = await opsService.dispatchJob(created.id, body.kernel ?? {});
        return success(dispatched);
      }

      return success(created);
    },
    { body: CreateJobSchema, detail: { tags: ["ops"], summary: "Create job" } }
  )
  .post(
    "/jobs/:id/dispatch",
    async ({ params, body }) => success(await opsService.dispatchJob(params.id, body)),
    { params: JobIdParamSchema, body: KernelDispatchSchema, detail: { tags: ["ops"], summary: "Dispatch job to kernel" } }
  )
  .get(
    "/jobs/:id",
    async ({ params }) => success(await opsService.getJob(params.id)),
    { params: JobIdParamSchema, detail: { tags: ["ops"], summary: "Get job" } }
  )
  .get(
    "/jobs/:id/stream",
    async ({ params, request }) => {
      const encoder = new TextEncoder();
      let sentInitial = false;
      let sentLogCount = 0;
      let lastJobFingerprint = "";

      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          controller.enqueue(encoder.encode(`event: hello\ndata: {"jobId":"${params.id}"}\n\n`));

          const interval = setInterval(async () => {
            try {
              const job = await opsService.getJob(params.id);
              const fingerprint = `${job.status}|${job.progress}|${job.gate_status ?? ""}|${job.receipt_id ?? ""}`;

              if (!sentInitial) {
                controller.enqueue(encoder.encode(`event: job\ndata: ${JSON.stringify(job)}\n\n`));
                sentInitial = true;
                lastJobFingerprint = fingerprint;

                for (const line of job.logs) {
                  controller.enqueue(encoder.encode(`event: log\ndata: ${JSON.stringify({ line })}\n\n`));
                }
                sentLogCount = job.logs.length;
                return;
              }

              if (fingerprint !== lastJobFingerprint) {
                controller.enqueue(encoder.encode(`event: job\ndata: ${JSON.stringify(job)}\n\n`));
                lastJobFingerprint = fingerprint;
              }

              if (job.logs.length > sentLogCount) {
                const newLines = job.logs.slice(sentLogCount);
                for (const line of newLines) {
                  controller.enqueue(encoder.encode(`event: log\ndata: ${JSON.stringify({ line })}\n\n`));
                }
                sentLogCount = job.logs.length;
              }
            } catch {
              // ignore
            }
          }, 2_000);

          request.signal.addEventListener("abort", () => {
            clearInterval(interval);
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
    { params: JobIdParamSchema, detail: { tags: ["ops"], summary: "Job stream (SSE)" } }
  )
  .get(
    "/stats",
    async () => success(await opsService.stats()),
    { detail: { tags: ["ops"], summary: "Ops stats" } }
  )
  .use(requireIngest)
  .patch(
    "/jobs/:id",
    async ({ params, body }) =>
      success(
        await opsService.updateJob(params.id, {
          status: body.status,
          progress: body.progress,
          node_id: body.node_id,
          cost_estimate: body.cost_estimate,
          priority: body.priority,
          gate_status: body.gate_status,
          receipt_id: body.receipt_id,
          steps: body.steps,
        })
      ),
    { params: JobIdParamSchema, body: UpdateJobSchema, detail: { tags: ["ops"], summary: "Update job (ingest)" } }
  )
  .post(
    "/jobs/:id/logs",
    async ({ params, body }) => {
      await opsService.appendLogs(params.id, body.logs);
      return success({ ok: true });
    },
    { params: JobIdParamSchema, body: AppendLogsSchema, detail: { tags: ["ops"], summary: "Append logs (ingest)" } }
  );
