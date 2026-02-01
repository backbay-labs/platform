/**
 * Jobs API routes with REST CRUD and SSE streaming.
 */

import { Elysia } from "elysia";
import { success } from "../../core/types";
import {
  JobIdParamSchema,
  ListJobsQuerySchema,
  CreateJobSchema,
  UpdateJobSchema,
} from "./jobs.dto";
import * as store from "./jobs.store";

export const jobsRoutes = new Elysia({ name: "jobs-routes", prefix: "/jobs" })
  // List all jobs
  .get(
    "/",
    async ({ query }) => {
      const jobs = store.listJobs({
        status: query.status,
        type: query.type,
        limit: query.limit,
        offset: query.offset,
      });
      return success(jobs);
    },
    {
      query: ListJobsQuerySchema,
      detail: { tags: ["jobs"], summary: "List all jobs" },
    }
  )

  // Get single job
  .get(
    "/:id",
    async ({ params, set }) => {
      const job = store.getJob(params.id);
      if (!job) {
        set.status = 404;
        return { ok: false, error: "Job not found" };
      }
      return success(job);
    },
    {
      params: JobIdParamSchema,
      detail: { tags: ["jobs"], summary: "Get job by ID" },
    }
  )

  // Create job
  .post(
    "/",
    async ({ body }) => {
      const job = store.createJob(body);
      return success(job);
    },
    {
      body: CreateJobSchema,
      detail: { tags: ["jobs"], summary: "Create a new job" },
    }
  )

  // Update job
  .patch(
    "/:id",
    async ({ params, body, set }) => {
      const job = store.updateJob(params.id, body);
      if (!job) {
        set.status = 404;
        return { ok: false, error: "Job not found" };
      }
      return success(job);
    },
    {
      params: JobIdParamSchema,
      body: UpdateJobSchema,
      detail: { tags: ["jobs"], summary: "Update a job" },
    }
  )

  // Delete job
  .delete(
    "/:id",
    async ({ params, set }) => {
      const deleted = store.deleteJob(params.id);
      if (!deleted) {
        set.status = 404;
        return { ok: false, error: "Job not found" };
      }
      return success({ deleted: true });
    },
    {
      params: JobIdParamSchema,
      detail: { tags: ["jobs"], summary: "Delete a job" },
    }
  )

  // SSE stream for job events
  .get(
    "/stream",
    async ({ request }) => {
      const encoder = new TextEncoder();

      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          // Send initial connection event with current jobs
          const jobs = store.listJobs();
          controller.enqueue(
            encoder.encode(`event: connected\ndata: ${JSON.stringify({ jobs })}\n\n`)
          );

          // Subscribe to job events
          const unsubscribe = store.subscribe((event) => {
            controller.enqueue(
              encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)
            );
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
          "Access-Control-Allow-Origin": "*",
        },
      });
    },
    {
      detail: { tags: ["jobs"], summary: "Job events stream (SSE)" },
    }
  )

  // Demo: Start progress simulation
  .post(
    "/simulate",
    async () => {
      const stop = store.startProgressSimulation(2000);
      // Auto-stop after 60 seconds
      setTimeout(stop, 60000);
      return success({ message: "Progress simulation started for 60 seconds" });
    },
    {
      detail: { tags: ["jobs"], summary: "Start demo progress simulation" },
    }
  );
