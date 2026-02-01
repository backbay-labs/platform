import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { requireIngest } from "../../core/ingest";
import { success } from "../../core/types";
import { CreateLiveEventSchema, LiveEventsQuerySchema } from "./live.dto";
import { liveService } from "./live.service";

export const liveRoutes = new Elysia({ name: "live-routes", prefix: "/live" })
  .use(identityMiddleware)
  .get(
    "/events",
    async ({ query }) => {
      const events = await liveService.list({
        category: query.category,
        limit: query.limit,
        since: query.since,
      });
      return success(events);
    },
    { query: LiveEventsQuerySchema, detail: { tags: ["live"], summary: "List LIVE events" } }
  )
  .get("/stream", async ({ query, request }) => {
    const encoder = new TextEncoder();
    const category = query.category as string | undefined;

    let lastSentAt = new Date(0);

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(encoder.encode(`event: hello\ndata: {"ok":true}\n\n`));

        const initial = await liveService.list({ limit: 50, category: category as never });
        for (const event of initial.reverse()) {
          controller.enqueue(encoder.encode(`event: live\ndata: ${JSON.stringify(event)}\n\n`));
          const ts = new Date(event.timestamp);
          if (ts > lastSentAt) lastSentAt = ts;
        }

        const interval = setInterval(async () => {
          try {
            const events = await liveService.list({
              since: lastSentAt.toISOString(),
              limit: 200,
              category: category as never,
            });
            for (const event of events.reverse()) {
              controller.enqueue(encoder.encode(`event: live\ndata: ${JSON.stringify(event)}\n\n`));
              const ts = new Date(event.timestamp);
              if (ts > lastSentAt) lastSentAt = ts;
            }
          } catch {
            // Ignore polling errors for SSE stream.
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
  }, {
    query: LiveEventsQuerySchema,
    detail: { tags: ["live"], summary: "LIVE event stream (SSE)" },
  })
  .use(requireIngest)
  .post(
    "/events",
    async ({ body }) => {
      const { metadata, ...event } = body;
      const created = await liveService.ingest(event, metadata);
      return success(created);
    },
    {
      body: CreateLiveEventSchema,
      detail: { tags: ["live"], summary: "Ingest LIVE event" },
    }
  );
