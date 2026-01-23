/**
 * Kernel WebSocket relay.
 * Bridges kernel event SSE into BFF WebSocket clients.
 */
import { Elysia } from "elysia";
import { kernelFetch } from "./kernel.client";

type KernelEvent = {
  type?: string;
  issue_id?: string | null;
  issueId?: string | null;
  data?: Record<string, unknown> | null;
  timestamp?: string | null;
};

type KernelEventFilter = {
  eventTypes?: Set<string>;
  issueId?: string | null;
  taskId?: string | null;
};

type ClientRecord = {
  id: string;
  ws: { send: (data: string) => void; close: () => void };
  filter: KernelEventFilter;
};

const clients = new Map<string, ClientRecord>();
let streamAbort: AbortController | null = null;
let streamTask: Promise<void> | null = null;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function matchFilter(event: KernelEvent, filter: KernelEventFilter): boolean {
  if (!event) return false;
  const eventType = event.type ?? "";
  const issueId = event.issueId ?? event.issue_id ?? null;
  const data = event.data ?? {};
  const taskId = typeof data === "object" ? (data as Record<string, unknown>).task_id as string | undefined : undefined;

  if (filter.eventTypes && filter.eventTypes.size > 0 && !filter.eventTypes.has(eventType)) {
    return false;
  }
  if (filter.issueId && issueId && filter.issueId !== issueId) {
    return false;
  }
  if (filter.issueId && !issueId) {
    return false;
  }
  if (filter.taskId && filter.taskId !== taskId) {
    return false;
  }
  return true;
}

function broadcast(event: KernelEvent): void {
  const payload = JSON.stringify(event);
  for (const client of clients.values()) {
    if (matchFilter(event, client.filter)) {
      try {
        client.ws.send(payload);
      } catch {
        // ignore send errors
      }
    }
  }
}

function parseSsePayload(block: string): KernelEvent | null {
  const lines = block.split("\n");
  const dataLines = lines
    .map((line) => line.trim())
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.replace(/^data:\s?/, ""));

  if (dataLines.length === 0) return null;
  const data = dataLines.join("\n");
  if (!data) return null;
  try {
    return JSON.parse(data) as KernelEvent;
  } catch {
    return null;
  }
}

async function startKernelEventStream(): Promise<void> {
  if (streamTask) return;

  streamAbort = new AbortController();
  const controller = streamAbort;

  streamTask = (async () => {
    const decoder = new TextDecoder();
    while (clients.size > 0) {
      try {
        const upstream = await kernelFetch("/api/events/stream", {
          query: { timeout: 3600 },
          headers: { Accept: "text/event-stream" },
          signal: controller.signal,
        });

        if (!upstream.ok || !upstream.body) {
          await sleep(1000);
          continue;
        }

        const reader = upstream.body.getReader();
        let buffer = "";

        while (clients.size > 0) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split("\n\n");
          buffer = blocks.pop() ?? "";

          for (const block of blocks) {
            const event = parseSsePayload(block);
            if (event) {
              broadcast(event);
            }
          }
        }
      } catch (err) {
        if (controller.signal.aborted) break;
        await sleep(1000);
      }
    }
  })();
}

function stopKernelEventStream(): void {
  if (streamAbort) {
    streamAbort.abort();
    streamAbort = null;
  }
  streamTask = null;
}

function addClient(client: ClientRecord): void {
  clients.set(client.id, client);
  if (clients.size === 1) {
    startKernelEventStream().catch(() => undefined);
  }
}

function removeClient(clientId: string): void {
  clients.delete(clientId);
  if (clients.size === 0) {
    stopKernelEventStream();
  }
}

function updateClientFilter(clientId: string, filter: KernelEventFilter): void {
  const client = clients.get(clientId);
  if (!client) return;
  client.filter = filter;
}

function parseClientMessage(message: string): KernelEventFilter | null {
  try {
    const parsed = JSON.parse(message) as {
      type?: string;
      eventTypes?: string[];
      issueId?: string;
      taskId?: string;
    };
    if (parsed.type !== "subscribe") return null;
    return {
      eventTypes: parsed.eventTypes ? new Set(parsed.eventTypes) : undefined,
      issueId: parsed.issueId ?? null,
      taskId: parsed.taskId ?? null,
    };
  } catch {
    return null;
  }
}

function createClientId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
}

export const kernelWsRoutes = new Elysia({ name: "kernel-ws" })
  .ws("/ws/events", {
    open(ws) {
      const clientId = createClientId("events");
      (ws.data as { clientId?: string }).clientId = clientId;
      addClient({
        id: clientId,
        ws,
        filter: {},
      });
    },

    message(ws, message) {
      const clientId = (ws.data as { clientId?: string }).clientId;
      if (!clientId) return;
      const payload = typeof message === "string" ? message : message.toString();
      const filter = parseClientMessage(payload);
      if (filter) {
        updateClientFilter(clientId, filter);
      }
    },

    close(ws) {
      const clientId = (ws.data as { clientId?: string }).clientId;
      if (clientId) {
        removeClient(clientId);
      }
    },
  })
  .ws("/ws/hsm/:taskId", {
    open(ws) {
      const clientId = createClientId("hsm");
      const params = (ws.data as { params?: Record<string, string> }).params;
      const taskId = params?.taskId ?? null;
      (ws.data as { clientId?: string }).clientId = clientId;
      addClient({
        id: clientId,
        ws,
        filter: {
          eventTypes: new Set(["hsm.transition"]),
          taskId,
        },
      });
    },

    message(ws, message) {
      const clientId = (ws.data as { clientId?: string }).clientId;
      if (!clientId) return;
      const payload = typeof message === "string" ? message : message.toString();
      const filter = parseClientMessage(payload);
      if (filter) {
        updateClientFilter(clientId, {
          ...filter,
          eventTypes: filter.eventTypes ?? new Set(["hsm.transition"]),
        });
      }
    },

    close(ws) {
      const clientId = (ws.data as { clientId?: string }).clientId;
      if (clientId) {
        removeClient(clientId);
      }
    },
  });
