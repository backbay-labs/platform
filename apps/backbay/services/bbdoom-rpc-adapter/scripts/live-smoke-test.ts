import fs from "node:fs/promises";
import path from "node:path";
import { env as adapterEnv } from "../src/lib/env";

const baseUrl =
  process.env.PLAY_GATEWAY_URL ||
  process.env.NEXT_PUBLIC_PLAY_SESSION_GATEWAY_URL ||
  process.env.NEXT_PUBLIC_PLAY_GATEWAY_URL ||
  "http://localhost:7345";

if (process.env.BBDOOM_MODE && process.env.BBDOOM_MODE !== "live") {
  console.warn(`BBDOOM_MODE=${process.env.BBDOOM_MODE} (expected 'live' for this smoke test)`);
}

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
      subject: "tester:bbdoom-live-smoke",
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

  const before = await rpc<{
    tick: number;
    position: { x: number; y: number; z: number };
    ammo: { bullets: number };
  }>("observe.player");

  await rpc("act.move", { direction: "forward", duration_ms: 900, speed: 1.0 });
  await rpc("act.fire", { duration_ms: 240 });

  const after = await waitForAdvance(() => rpc("observe.player"), before.result?.tick ?? 0);

  const beforePos = before.result?.position;
  const afterPos = after.result?.position;
  const moved =
    beforePos &&
    afterPos &&
    (beforePos.x !== afterPos.x || beforePos.y !== afterPos.y || beforePos.z !== afterPos.z);
  const tickAdvanced = (after.result?.tick ?? 0) > (before.result?.tick ?? 0);

  if (!moved && !tickAdvanced) {
    throw new Error("Expected player tick or position to change after live actions");
  }

  await requestJson(`${baseUrl}/play-sessions/${session.session_id}/end`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${session.capability_token}`,
    },
    body: JSON.stringify({ publish: false }),
  });

  const receiptsPath = path.join(adapterEnv.RECEIPTS_ROOT, session.session_id, `${session.run_id}.jsonl`);
  const receipts = await readReceipts(receiptsPath);

  const summary = summarizeReceipts(receipts, {
    observedAfter: after.result ?? null,
  });

  console.log("BB DOOM live smoke test complete.");
  console.log(JSON.stringify(summary, null, 2));
}

async function waitForAdvance<T extends { result?: { tick?: number } }>(
  fetcher: () => Promise<T>,
  startTick: number
) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < 10_000) {
    const response = await fetcher();
    const tick = response.result?.tick ?? 0;
    if (tick > startTick) {
      return response;
    }
    await delay(300);
  }
  throw new Error("Timed out waiting for live observation tick advance");
}

async function readReceipts(filePath: string) {
  try {
    const payload = await fs.readFile(filePath, "utf8");
    return payload
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  } catch (error) {
    console.warn(`Failed to read receipts at ${filePath}`, error);
    return [] as Array<Record<string, unknown>>;
  }
}

function summarizeReceipts(
  receipts: Array<Record<string, any>>,
  options: {
    observedAfter: { tick?: number; position?: { x: number; y: number; z: number }; ammo?: { bullets: number } } | null;
  }
) {
  const methods = receipts.map((receipt) => receipt.method).filter(Boolean);
  const first = receipts[0];
  const last = receipts[receipts.length - 1];

  const receiptPost = last?.post_state?.player ?? null;
  const observedAfter = options.observedAfter;

  const positionDelta = receiptPost && first?.pre_state?.player?.position
    ? diffPosition(first.pre_state.player.position, receiptPost.position)
    : null;

  const ammoDelta = receiptPost && first?.pre_state?.player?.ammo
    ? receiptPost.ammo.bullets - first.pre_state.player.ammo.bullets
    : null;

  const observationDelta = receiptPost && observedAfter?.position
    ? diffPosition(receiptPost.position, observedAfter.position)
    : null;

  return {
    receipts_count: receipts.length,
    methods,
    position_delta: positionDelta,
    ammo_delta: ammoDelta,
    observation_delta: observationDelta,
    receipt_post_tick: receiptPost?.tick ?? null,
    observed_after_tick: observedAfter?.tick ?? null,
  };
}

function diffPosition(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) {
  return {
    dx: roundTo(b.x - a.x, 4),
    dy: roundTo(b.y - a.y, 4),
    dz: roundTo(b.z - a.z, 4),
  };
}

function roundTo(value: number, digits: number) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
