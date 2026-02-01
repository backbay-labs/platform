import { Elysia, t } from "elysia";
import { env } from "./lib/env";
import { createBridge } from "./lib/bridge";

const bridge = createBridge();

const app = new Elysia({ name: "openrct2-rpc-adapter" })
  .get("/", () => ({
    name: "OpenRCT2 RPC Adapter",
    status: "ok",
    mode: bridge.mode,
  }))
  .post(
    "/sessions",
    async ({ body, set }) => {
      const response = await bridge.startSession(body);
      if (!response.ok) {
        set.status = 400;
        return { error: response.error ?? "Failed to start session" };
      }
      return response.data ?? { ok: true };
    },
    {
      body: t.Object({
        session_id: t.String(),
        run_id: t.String(),
        scenario_id: t.Optional(t.String()),
        title_id: t.Optional(t.String()),
        engine: t.Optional(t.String()),
        mode: t.Optional(t.String()),
        asset_pack_hash: t.Optional(t.String()),
        stream: t.Optional(
          t.Object({
            ingress_url: t.Optional(t.String()),
            ingress_key: t.Optional(t.String()),
            room_id: t.Optional(t.String()),
          })
        ),
      }),
    }
  )
  .post(
    "/sessions/:id/end",
    async ({ params, set }) => {
      const response = await bridge.endSession(params.id);
      if (!response.ok) {
        set.status = 400;
        return { error: response.error ?? "Failed to end session" };
      }
      return response.data ?? { ok: true };
    },
    {
      params: t.Object({
        id: t.String(),
      }),
    }
  )
  .post(
    "/rpc",
    async ({ body, request, set }) => {
      const { jsonrpc, id, method } = body;

      if (jsonrpc !== "2.0" || typeof method !== "string") {
        set.status = 400;
        return jsonRpcError(id ?? null, -32600, "Invalid Request");
      }

      if (!method.startsWith("observe.") && !method.startsWith("act.")) {
        return jsonRpcError(id ?? null, -32601, "Method not found");
      }

      const payload = body.params && typeof body.params === "object" ? (body.params as Record<string, unknown>) : {};
      const context = buildContext(request, payload);
      const result = method.startsWith("observe.")
        ? await bridge.observe(method, payload, context)
        : await bridge.act(method, payload, context);

      if (!result.ok) {
        return jsonRpcError(id ?? null, -32000, result.error ?? "Command failed", result.data);
      }

      return {
        jsonrpc: "2.0",
        id,
        result: result.data ?? null,
      };
    },
    {
      body: t.Object({
        jsonrpc: t.String(),
        id: t.Union([t.String(), t.Number(), t.Null()]),
        method: t.String(),
        params: t.Optional(t.Object({}, { additionalProperties: true })),
      }),
    }
  );

app.listen(env.PORT);

console.log(`openrct2-rpc-adapter listening on http://localhost:${env.PORT}`);

function jsonRpcError(id: string | number | null, code: number, message: string, data?: unknown) {
  return {
    jsonrpc: "2.0",
    id,
    error: {
      code,
      message,
      ...(data ? { data } : {}),
    },
  };
}

function buildContext(request: Request, params: Record<string, unknown>) {
  const sessionId =
    request.headers.get("x-play-session-id") ||
    readParamString(params, "session_id") ||
    "default";
  const runId =
    request.headers.get("x-play-run-id") ||
    readParamString(params, "run_id") ||
    `play_${sessionId}`;
  const scenarioId =
    request.headers.get("x-play-scenario-id") ||
    readParamString(params, "scenario_id") ||
    undefined;

  return {
    sessionId,
    runId,
    scenarioId,
  };
}

function readParamString(params: Record<string, unknown>, key: string) {
  const value = params[key];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
