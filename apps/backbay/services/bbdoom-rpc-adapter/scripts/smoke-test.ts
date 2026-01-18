const baseUrl =
  process.env.PLAY_GATEWAY_URL ||
  process.env.NEXT_PUBLIC_PLAY_SESSION_GATEWAY_URL ||
  process.env.NEXT_PUBLIC_PLAY_GATEWAY_URL ||
  "http://localhost:7345";

async function requestJson<T>(input: RequestInfo, init?: RequestInit): Promise<T> {
  const response = await fetch(input, init);
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Request failed (${response.status}): ${body}`);
  }
  return response.json() as Promise<T>;
}

async function main() {
  const session = await requestJson<{
    session_id: string;
    run_id: string;
    capability_token: string;
  }>(`${baseUrl}/play-sessions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      mode: "full",
      subject: "tester:bbdoom-smoke",
      title_id: "bbdoom-aegis-drill",
      engine: "gzdoom",
      scenario_id: "aegis_drill",
    }),
  });

  const rpc = async <T>(method: string, params: Record<string, unknown> = {}) =>
    requestJson<{ result?: T }>(`${baseUrl}/play-sessions/${session.session_id}/rpc`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${session.capability_token}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: Date.now(),
        method,
        params,
      }),
    });

  const before = await rpc<{ tick: number; position: { x: number; y: number; z: number } }>(
    "observe.player"
  );

  await rpc("act.move", { direction: "forward", duration_ms: 1000 });

  const after = await rpc<{ tick: number; position: { x: number; y: number; z: number } }>(
    "observe.player"
  );

  const beforePos = before.result?.position;
  const afterPos = after.result?.position;
  const moved =
    beforePos &&
    afterPos &&
    (beforePos.x !== afterPos.x || beforePos.y !== afterPos.y || beforePos.z !== afterPos.z);
  const tickAdvanced = (after.result?.tick ?? 0) > (before.result?.tick ?? 0);

  if (!moved && !tickAdvanced) {
    throw new Error("Expected player tick or position to change after act.move");
  }

  await requestJson(`${baseUrl}/play-sessions/${session.session_id}/end`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${session.capability_token}`,
    },
    body: JSON.stringify({ publish: false }),
  });

  console.log("BB DOOM smoke test passed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
