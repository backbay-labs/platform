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
    "/rpc",
    async ({ body, set }) => {
      const { jsonrpc, id, method, params } = body;

      if (jsonrpc !== "2.0" || typeof method !== "string") {
        set.status = 400;
        return jsonRpcError(id ?? null, -32600, "Invalid Request");
      }

      if (!method.startsWith("observe.") && !method.startsWith("act.")) {
        return jsonRpcError(id ?? null, -32601, "Method not found");
      }

      const payload = params && typeof params === "object" ? (params as Record<string, unknown>) : {};
      const result = method.startsWith("observe.")
        ? await bridge.observe(method, payload)
        : await bridge.act(method, payload);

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
