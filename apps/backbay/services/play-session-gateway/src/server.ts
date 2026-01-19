import { Elysia, t } from "elysia";
import { env } from "./lib/env";
import { createPlaySession, completePlaySession, recordRpcEvent } from "./lib/playSessionService";
import { decodeCapabilityToken, encodeCapabilityToken, isTokenActive, verifyCapabilityToken } from "./lib/capabilities";
import { cleanupSessions, getSession, updateSession } from "./lib/sessionStore";
import { validateRpcRequest } from "./lib/rpcSchema";
import { mintLiveKitToken } from "./lib/livekit";
import { getAssetPack, importAssetPackFromPath, uploadAssetPackFromZip } from "./lib/assetStore";

const app = new Elysia({ name: "play-session-gateway" })
  .get("/", () => ({
    name: "Play Session Gateway",
    status: "ok",
  }))
  .post(
    "/play-sessions",
    async ({ body, set }) => {
      if (body.asset_pack_hash) {
        const pack = getAssetPack(body.asset_pack_hash);
        if (pack && !pack.valid) {
          set.status = 400;
          return {
            error: "Asset pack validation failed",
            details: pack.validation_errors,
          };
        }
      }
      const session = await createPlaySession(body);

      return {
        session_id: session.sessionId,
        run_id: session.runId,
        mode: session.mode,
        rpc_url: session.rpcUrl,
        control_api_hash: session.controlApiHash,
        capability_grants_hash: session.capabilityGrantsHash,
        capability_token: encodeCapabilityToken(session.capabilityToken),
        expires_at: session.capabilityToken.expires_at,
        livekit_room_id: session.sessionId,
        receipt_publish_mode: env.RECEIPT_PUBLISH_MODE,
      };
    },
    {
      body: t.Object({
        mode: t.Union([t.Literal("cfo"), t.Literal("builder"), t.Literal("full")]),
        subject: t.String(),
        title_id: t.String(),
        title_version: t.Optional(t.String()),
        engine: t.Optional(t.String()),
        engine_version: t.Optional(t.String()),
        scenario_id: t.Optional(t.String()),
        park_name: t.Optional(t.String()),
        asset_pack_hash: t.Optional(t.String()),
        save_base_hash: t.Optional(t.String()),
        universe: t.Optional(
          t.Object({
            id: t.String(),
            name: t.String(),
          })
        ),
        world: t.Optional(
          t.Object({
            id: t.String(),
            name: t.String(),
            version: t.Optional(t.String()),
          })
        ),
      }),
    }
  )
  .post(
    "/play-assets/rct2/import",
    async ({ body, set }) => {
      try {
        const record = await importAssetPackFromPath({
          sourcePath: body.source_path,
          label: body.label,
        });
        return record;
      } catch (error) {
        set.status = 400;
        return { error: error instanceof Error ? error.message : "Asset import failed" };
      }
    },
    {
      body: t.Object({
        source_path: t.String(),
        label: t.Optional(t.String()),
      }),
    }
  )
  .post("/play-assets/rct2/upload", async ({ request, set }) => {
    const form = await request.formData();
    const file = form.get("file");
    const label = form.get("label");

    if (!file || !(file instanceof File)) {
      set.status = 400;
      return { error: "file is required" };
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    try {
      const record = await uploadAssetPackFromZip({
        filename: file.name,
        buffer,
        label: typeof label === "string" ? label : undefined,
      });
      return record;
    } catch (error) {
      set.status = 400;
      return { error: error instanceof Error ? error.message : "Asset upload failed" };
    }
  })
  .get(
    "/play-assets/rct2/:hash",
    ({ params, set }) => {
      const record = getAssetPack(params.hash);
      if (!record) {
        set.status = 404;
        return { error: "Asset pack not found" };
      }
      return record;
    },
    {
      params: t.Object({
        hash: t.String(),
      }),
    }
  )
  .post(
    "/play-sessions/:id/rpc",
    async ({ params, request, body, set }) => {
      const session = getSession(params.id);
      if (!session) {
        set.status = 404;
        return { error: "Session not found" };
      }

      const token = await requireCapability(request, session.sessionId, session.runId, body?.method);
      if (!token.ok) {
        set.status = token.status;
        return { error: token.message };
      }

      const normalizedBody = { ...body, params: body.params ?? {} };
      const validation = validateRpcRequest(normalizedBody, {
        titleId: session.titleId,
        engine: session.engine,
      });
      if (!validation.valid) {
        set.status = 400;
        return { error: "Invalid RPC payload", details: validation.errors };
      }

      const constraintCheck = validateCapabilityConstraints(
        token.token!,
        normalizedBody.method,
        normalizedBody.params as Record<string, unknown>
      );
      if (!constraintCheck.ok) {
        set.status = 403;
        return { error: constraintCheck.message };
      }

      await recordRpcEvent({
        runId: session.runId,
        method: normalizedBody.method,
        params: normalizedBody.params,
      });

      const forwardHeaders: Record<string, string> = {
        "content-type": "application/json",
        "x-play-session-id": session.sessionId,
        "x-play-run-id": session.runId,
        "x-play-title-id": session.titleId,
        "x-play-mode": session.mode,
      };
      if (session.scenarioId) {
        forwardHeaders["x-play-scenario-id"] = session.scenarioId;
      }

      const upstream = await fetch(session.rpcUrl, {
        method: "POST",
        headers: forwardHeaders,
        body: JSON.stringify(normalizedBody),
      });

      const text = await upstream.text();
      set.status = upstream.status;
      set.headers["content-type"] = "application/json";
      return text;
    },
    {
      body: t.Object({
        jsonrpc: t.String(),
        id: t.Union([t.String(), t.Number(), t.Null()]),
        method: t.String(),
        params: t.Optional(t.Object({}, { additionalProperties: true })),
      }),
    }
  )
  .post(
    "/play-sessions/:id/tokens/livekit",
    async ({ params, request, body, set }) => {
      const session = getSession(params.id);
      if (!session) {
        set.status = 404;
        return { error: "Session not found" };
      }

      const token = await requireCapability(request, session.sessionId, session.runId, "stream.join");
      if (!token.ok) {
        set.status = token.status;
        return { error: token.message };
      }

      const roomId = session.stream?.roomId ?? session.sessionId;
      const jwt = mintLiveKitToken({
        room: roomId,
        identity: body.identity,
        name: body.name,
        ttlSeconds: body.ttl_seconds,
        metadata: { session_id: session.sessionId, run_id: session.runId },
      });

      return {
        token: jwt,
        url: env.LIVEKIT_URL,
        room_id: roomId,
      };
    },
    {
      body: t.Object({
        identity: t.String(),
        name: t.Optional(t.String()),
        ttl_seconds: t.Optional(t.Number()),
      }),
    }
  )
  .post(
    "/play-sessions/:id/end",
    async ({ params, request, body, set }) => {
      const session = getSession(params.id);
      if (!session) {
        set.status = 404;
        return { error: "Session not found" };
      }

      const token = await requireCapability(request, session.sessionId, session.runId, "session.end");
      if (!token.ok) {
        set.status = token.status;
        return { error: token.message };
      }

      if (body?.save_final_hash) {
        updateSession(session.sessionId, { saveFinalHash: body.save_final_hash });
      }

      const updated = getSession(session.sessionId);
      if (!updated) {
        set.status = 404;
        return { error: "Session not found" };
      }

      const { receipt, ledger } = await completePlaySession(updated);

      const publishRequested = body?.publish === true;
      const publishResult = await maybePublishReceipt(receipt, body?.bundle_cid, publishRequested);

      return {
        receipt,
        ledger,
        publish: publishResult,
      };
    },
    {
      body: t.Optional(
        t.Object({
          publish: t.Optional(t.Boolean()),
          bundle_cid: t.Optional(t.String()),
          save_final_hash: t.Optional(t.String()),
        })
      ),
    }
  );

app.listen(env.PORT);

console.log(`play-session-gateway listening on http://localhost:${env.PORT}`);

setInterval(() => {
  cleanupSessions(env.PLAY_SESSION_TTL_SECONDS * 1000);
}, 60_000);

async function requireCapability(
  request: Request,
  sessionId: string,
  runId: string,
  scope?: string
): Promise<{ ok: boolean; status: number; message?: string } & { token?: ReturnType<typeof decodeCapabilityToken> }> {
  const auth = request.headers.get("authorization") || "";
  const [, tokenRaw] = auth.split(" ");
  if (!tokenRaw) {
    return { ok: false, status: 401, message: "Missing capability token" };
  }

  let token;
  try {
    token = decodeCapabilityToken(tokenRaw);
  } catch {
    return { ok: false, status: 401, message: "Invalid capability token" };
  }

  const valid = await verifyCapabilityToken(token);
  if (!valid) {
    return { ok: false, status: 403, message: "Capability token signature invalid" };
  }

  if (!isTokenActive(token)) {
    return { ok: false, status: 403, message: "Capability token expired" };
  }

  if (token.constraints.session_id !== sessionId || token.constraints.run_id !== runId) {
    return { ok: false, status: 403, message: "Capability token does not match session" };
  }

  if (scope && !token.scopes.includes(scope)) {
    return { ok: false, status: 403, message: `Capability scope not granted: ${scope}` };
  }

  return { ok: true, status: 200, token };
}

async function maybePublishReceipt(receipt: Record<string, unknown>, cid: string | undefined, publish: boolean) {
  if (!publish) {
    return { status: "skipped", reason: "publish_disabled" };
  }
  if (!env.MEMBRANE_URL) {
    return { status: "skipped", reason: "membrane_not_configured" };
  }
  if (!cid) {
    return { status: "skipped", reason: "missing_bundle_cid" };
  }

  const response = await fetch(`${env.MEMBRANE_URL}/attest`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ receipt, cid }),
  });

  if (!response.ok) {
    const body = await response.text();
    return { status: "failed", reason: "membrane_error", details: body };
  }

  const data = await response.json();
  return { status: "published", attestation: data };
}

function validateCapabilityConstraints(
  token: ReturnType<typeof decodeCapabilityToken>,
  method: string,
  params: Record<string, unknown>
) {
  if (method === "observe.map_window" && token.constraints.tile_window) {
    const [maxWidth, maxHeight] = token.constraints.tile_window;
    const width = typeof params.width === "number" ? params.width : 0;
    const height = typeof params.height === "number" ? params.height : 0;
    if (width > maxWidth || height > maxHeight) {
      return { ok: false, message: "map window exceeds capability limits" };
    }
  }

  if (method.startsWith("act.path_") && Array.isArray((params as { tiles?: unknown }).tiles)) {
    const tiles = (params as { tiles: unknown[] }).tiles;
    if (token.constraints.max_path_len && tiles.length > token.constraints.max_path_len) {
      return { ok: false, message: "path action exceeds capability limits" };
    }
  }

  return { ok: true as const };
}
