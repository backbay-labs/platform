# BB DOOM RPC Adapter

## Here's what we reused from Play Session

- Reuses the play-session gateway create/session flow and capability token contract.
- Mirrors the `openrct2-rpc-adapter` service layout (Elysia + JSON-RPC `/rpc`).
- Exposes the same LiveKit token flow via the gateway (no new streaming contract).

## Here's what we implemented for DOOM

- File-backed bridge with `commands.jsonl`, `observations.json`, and `events.json` under `runtime/<sessionId>`.
- Mock runtime that simulates player/objective telemetry for the Aegis Drill scenario.
- Receipts written to `receipts/<sessionId>/<runId>.jsonl` with pre/post state hashes.
- Minimal mod stub packaged as `mod/bb_doom.pk3` describing the command queue format.
- Live runtime launcher for GZDoom (per-session process) with a `state.json` handshake.
- Stream metadata passthrough (`stream.json`) for LiveKit ingress parity.

## How to run locally

```bash
# Terminal 1: BB DOOM adapter (mock mode)
cd apps/backbay/services/bbdoom-rpc-adapter
bun install
BBDOOM_MODE=mock BBDOOM_RPC_PORT=9888 bun run dev

# Terminal 2: Play Session Gateway
cd apps/backbay/services/play-session-gateway
bun install
BBDOOM_RPC_URL=http://127.0.0.1:9888/rpc \
  PLAY_CAPABILITY_PRIVATE_KEY=<key> \
  PLAY_CAPABILITY_PUBLIC_KEY=<key> \
  bun run dev
```

### Demo UI

```bash
cd apps/backbay/client/web
bun install
NEXT_PUBLIC_PLAY_SESSION_GATEWAY_URL=http://localhost:7345 bun run dev
```

Select the **BB DOOM Aegis Drill** preset and use the observe/act buttons.

### Smoke Test

```bash
cd apps/backbay/services/bbdoom-rpc-adapter
PLAY_GATEWAY_URL=http://localhost:7345 bun run smoke
```

### Live Smoke Test

```bash
cd apps/backbay/services/bbdoom-rpc-adapter
export BBDOOM_MODE=live
export GZDOOM_BIN=/path/to/gzdoom
export FREEDOOM_IWAD=/path/to/freedoom2.wad
export BBDOOM_MOD=/path/to/bb_doom.pk3
PLAY_GATEWAY_URL=http://localhost:7345 bun run smoke:live
```

### Runtime Layout

```
runtime/<sessionId>/commands.jsonl
runtime/<sessionId>/observations.json
runtime/<sessionId>/events.json
runtime/<sessionId>/state.json
runtime/<sessionId>/stream.json
receipts/<sessionId>/<runId>.jsonl
```

### GZDoom Wiring (Live)

Live mode requires a patched GZDoom build that exposes `BBFile` to ZScript
for file-backed command queues. See `services/bbdoom-rpc-adapter/native/README.md`
for the build script and patch.

Set `BBDOOM_MODE=live` plus `GZDOOM_BIN`, `FREEDOOM_IWAD`, and `BBDOOM_MOD` to
launch a real runtime. The adapter starts/stops the GZDoom process per session
and waits for `runtime/<sessionId>/state.json` to report `ready: true`.

Optional live controls:

- `BBDOOM_READY_TIMEOUT_MS` (default 15000)
- `BBDOOM_GZDOOM_ARGS` (extra CLI args appended to GZDoom)
- `BBDOOM_SESSION_TTL_SECONDS` (default 3600)

Suggested GZDoom flags:

```bash
gzdoom -iwad /path/to/freedoom2.wad \\
  -file /path/to/bb_doom.pk3 \\
  +set bb_session_id <sessionId> \\
  +set bb_runtime_root /absolute/runtime/root \\
  +set bb_scenario_id aegis_drill
```
