/**
 * Kernel bridge routes.
 * Proxy kernel REST + SSE endpoints through the Aegis BFF.
 */
import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { kernelFetch } from "./kernel.client";

type QueryRecord = Record<string, string | number | boolean | undefined | Array<string | number | boolean>>;

async function proxyJson(
  path: string,
  {
    method = "GET",
    query,
    body,
  }: {
    method?: string;
    query?: QueryRecord;
    body?: unknown;
  } = {}
): Promise<Response> {
  const upstream = await kernelFetch(path, { method, query, body });
  const text = await upstream.text();
  const contentType = upstream.headers.get("Content-Type") ?? "application/json";
  return new Response(text, { status: upstream.status, headers: { "Content-Type": contentType } });
}

async function proxyStream(
  path: string,
  {
    query,
    request,
    set,
  }: {
    query?: QueryRecord;
    request: Request;
    set: { headers: Record<string, string> };
  }
): Promise<Response> {
  const upstream = await kernelFetch(path, {
    method: "GET",
    query,
    headers: { Accept: "text/event-stream" },
    signal: request.signal,
  });

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => "");
    return new Response(detail || "Upstream stream failed", {
      status: upstream.status || 502,
      headers: { "Content-Type": "text/plain" },
    });
  }

  set.headers["Content-Type"] = "text/event-stream";
  set.headers["Cache-Control"] = "no-cache";
  set.headers["Connection"] = "keep-alive";
  set.headers["X-Accel-Buffering"] = "no";

  return new Response(upstream.body, { status: upstream.status });
}

export const kernelRoutes = new Elysia({ name: "kernel-routes", prefix: "/kernel" })
  .use(identityMiddleware)
  // Status
  .get("/status", () => proxyJson("/api/status"), {
    detail: {
      tags: ["kernel"],
      summary: "Kernel status",
      description: "Proxy kernel status endpoint",
    },
  })
  .get("/health", () => proxyJson("/api/health"), {
    detail: {
      tags: ["kernel"],
      summary: "Kernel health",
      description: "Proxy kernel health endpoint",
    },
  })
  // Issues
  .get("/issues", ({ query }) => proxyJson("/api/issues", { query }), {
    detail: {
      tags: ["kernel"],
      summary: "List issues",
    },
  })
  .get("/issues/:issueId", ({ params }) => proxyJson(`/api/issues/${params.issueId}`), {
    detail: {
      tags: ["kernel"],
      summary: "Get issue",
    },
  })
  .post("/issues", ({ body }) => proxyJson("/api/issues", { method: "POST", body }), {
    detail: {
      tags: ["kernel"],
      summary: "Create issue",
    },
  })
  .patch(
    "/issues/:issueId",
    ({ params, body }) => proxyJson(`/api/issues/${params.issueId}`, { method: "PATCH", body }),
    {
      detail: {
        tags: ["kernel"],
        summary: "Update issue",
      },
    }
  )
  // Runs
  .get("/runs/:runId", ({ params }) => proxyJson(`/api/runs/${params.runId}`), {
    detail: {
      tags: ["kernel"],
      summary: "Run status",
    },
  })
  .get(
    "/runs/:runId/events",
    ({ params, query }) => proxyJson(`/api/runs/${params.runId}/events`, { query }),
    {
      detail: {
        tags: ["kernel"],
        summary: "Run events",
      },
    }
  )
  .get(
    "/runs/:runId/stream",
    ({ params, query, request, set }) =>
      proxyStream(`/api/runs/${params.runId}/stream`, { query, request, set }),
    {
      detail: {
        tags: ["kernel"],
        summary: "Run event stream",
      },
    }
  )
  // Kernel events
  .get("/events", ({ query }) => proxyJson("/api/events", { query }), {
    detail: {
      tags: ["kernel"],
      summary: "Kernel events",
    },
  })
  .get(
    "/events/stream",
    ({ query, request, set }) => proxyStream("/api/events/stream", { query, request, set }),
    {
      detail: {
        tags: ["kernel"],
        summary: "Kernel event stream",
      },
    }
  );
