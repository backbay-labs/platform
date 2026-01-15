/**
 * Agent UI (AG-UI) streaming routes.
 * Phase A/B: proxy AG-UI SSE streams from agents-api.
 */
import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { env } from "../../lib/env";

export const agentUiRoutes = new Elysia({
  name: "agent-ui-routes",
  prefix: "/agent-ui",
})
  .use(identityMiddleware)
  .get("/dev/stream", async ({ headers, identity, request, set }) => {
    const cookie = (headers as Record<string, string | undefined>).cookie;
    const authorization = (headers as Record<string, string | undefined>)
      .authorization;

    const upstream = await fetch(`${env.BACKEND_URL}/agent-ui/dev/stream`, {
      method: "GET",
      headers: {
        Accept: "text/event-stream",
        ...(cookie ? { Cookie: cookie } : {}),
        ...(authorization ? { Authorization: authorization } : {}),
        "X-User-Id": identity.userId,
      },
      signal: request.signal,
    });

    if (!upstream.ok || !upstream.body) {
      const detail = await upstream.text().catch(() => "");
      return new Response(detail || "Upstream SSE stream failed", {
        status: upstream.status || 502,
        headers: { "Content-Type": "text/plain" },
      });
    }

    set.headers["Content-Type"] = "text/event-stream";
    set.headers["Cache-Control"] = "no-cache";
    set.headers["Connection"] = "keep-alive";
    set.headers["X-Accel-Buffering"] = "no";

    return new Response(upstream.body, { status: upstream.status });
  })
  .get(
    "/missions/:missionId/runs/:missionRunId/stream",
    async ({ headers, identity, params, request, set }) => {
      const cookie = (headers as Record<string, string | undefined>).cookie;
      const authorization = (headers as Record<string, string | undefined>)
        .authorization;

      const decodeParam = (value: string) => {
        try {
          return decodeURIComponent(value);
        } catch {
          return value;
        }
      };

      const missionId = encodeURIComponent(decodeParam(params.missionId));
      const missionRunId = encodeURIComponent(decodeParam(params.missionRunId));

      const upstream = await fetch(
        `${env.BACKEND_URL}/agent-ui/missions/${missionId}/runs/${missionRunId}/stream`,
        {
          method: "GET",
          headers: {
            Accept: "text/event-stream",
            ...(cookie ? { Cookie: cookie } : {}),
            ...(authorization ? { Authorization: authorization } : {}),
            "X-User-Id": identity.userId,
          },
          signal: request.signal,
        }
      );

      if (!upstream.ok || !upstream.body) {
        const detail = await upstream.text().catch(() => "");
        return new Response(detail || "Upstream SSE stream failed", {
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
  );
