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

### Runtime Layout

```
runtime/<sessionId>/commands.jsonl
runtime/<sessionId>/observations.json
runtime/<sessionId>/events.json
receipts/<sessionId>/<runId>.jsonl
```

### GZDoom Wiring (Optional)

Set `BBDOOM_MODE=file` plus `GZDOOM_BIN`, `FREEDOOM_IWAD`, and `BBDOOM_MOD` to
launch a real runtime. The adapter already emits command queues and reads
observation files, so a custom EventHandler in `bb_doom.pk3` can bridge to the
engine without changing the RPC surface.

Suggested GZDoom flags:

```bash
gzdoom -iwad /path/to/freedoom2.wad \\
  -file /path/to/bb_doom.pk3 \\
  +set bb_session_id <sessionId> \\
  +set bb_runtime_root /absolute/runtime/root \\
  +set bb_scenario_id aegis_drill
```
