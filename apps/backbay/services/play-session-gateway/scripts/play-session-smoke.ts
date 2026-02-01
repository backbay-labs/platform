import { env } from "node:process";

const gatewayUrl = env.PLAY_GATEWAY_URL || "http://localhost:7345";
const mode = env.PLAY_SMOKE_MODE || "builder";
const subject = env.PLAY_SMOKE_SUBJECT || "user:smoke";
const titleId = env.PLAY_SMOKE_TITLE_ID || "openrct2-parkops";
const engine = env.PLAY_SMOKE_ENGINE || "openrct2";
const scenarioId = env.PLAY_SMOKE_SCENARIO_ID || "forest_frontiers";
const parkName = env.PLAY_SMOKE_PARK_NAME || "Backbay Commons";
const identity = env.PLAY_SMOKE_IDENTITY || "viewer:smoke";
const assetPath = env.PLAY_SMOKE_ASSET_PATH;
const requireLiveKit = env.PLAY_SMOKE_LIVEKIT === "1";

async function main() {
  let assetPackHash: string | undefined;

  if (assetPath) {
    const response = await fetch(`${gatewayUrl}/play-assets/rct2/import`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ source_path: assetPath, label: parkName }),
    });
    const body = await response.json();
    if (!response.ok) {
      throw new Error(`asset import failed: ${JSON.stringify(body)}`);
    }
    assetPackHash = body.asset_pack_hash;
  }

  const sessionResponse = await fetch(`${gatewayUrl}/play-sessions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      mode,
      subject,
      title_id: titleId,
      engine,
      scenario_id: scenarioId,
      park_name: parkName,
      asset_pack_hash: assetPackHash,
    }),
  });
  const session = await sessionResponse.json();
  if (!sessionResponse.ok) {
    throw new Error(`session create failed: ${JSON.stringify(session)}`);
  }

  const token = session.capability_token as string;
  const sessionId = session.session_id as string;

  const rpcResponse = await fetch(`${gatewayUrl}/play-sessions/${sessionId}/rpc`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "observe.meta",
      params: {},
    }),
  });

  const rpcBody = await rpcResponse.json();
  if (!rpcResponse.ok) {
    throw new Error(`rpc failed: ${JSON.stringify(rpcBody)}`);
  }

  if (requireLiveKit) {
    const livekitResponse = await fetch(`${gatewayUrl}/play-sessions/${sessionId}/tokens/livekit`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ identity }),
    });
    const livekitBody = await livekitResponse.json();
    if (!livekitResponse.ok) {
      throw new Error(`livekit token failed: ${JSON.stringify(livekitBody)}`);
    }
  }

  const endResponse = await fetch(`${gatewayUrl}/play-sessions/${sessionId}/end`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ publish: false }),
  });
  const endBody = await endResponse.json();
  if (!endResponse.ok) {
    throw new Error(`end session failed: ${JSON.stringify(endBody)}`);
  }

  console.log(JSON.stringify({ ok: true, session_id: sessionId }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
