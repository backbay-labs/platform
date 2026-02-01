# OpenRCT2 RPC Adapter

Bridges Backbay Play JSON-RPC calls to the OpenRCT2 TCP RPC service and optionally
spawns per-session runtimes with Xvfb + ffmpeg streaming.

## Modes

- `mock` (default): returns deterministic stub data.
- `direct`: forwards RPC to a single OpenRCT2 TCP endpoint (`OPENRCT2_RPC_HOST` + `OPENRCT2_RPC_PORT`).
- `runtime`: spawns OpenRCT2 per session, starts Xvfb + ffmpeg streaming, and forwards RPC.

## Env

```
OPENRCT2_ADAPTER_PORT=9877
OPENRCT2_MODE=runtime
OPENRCT2_RPC_HOST=127.0.0.1
OPENRCT2_RPC_PORT=9876
OPENRCT2_RPC_AUTH_TOKEN=...
OPENRCT2_RPC_PORT_BASE=9876
OPENRCT2_DISPLAY_BASE=99
OPENRCT2_RUNTIME_ROOT=/tmp/bb-rct-runtime
OPENRCT2_RCT2_ASSET_ROOT=/tmp/bb-rct-assets
OPENRCT2_RCT2_DATA_PATH=/path/to/RCT2
OPENRCT2_DATA_PATH=/path/to/openrct2/data
OPENRCT2_BIN=/path/to/openrct2
OPENRCT2_FFMPEG_BIN=ffmpeg
OPENRCT2_XVFB_BIN=Xvfb
OPENRCT2_STREAM_WIDTH=1280
OPENRCT2_STREAM_HEIGHT=720
OPENRCT2_STREAM_FPS=30
OPENRCT2_STREAM_VIDEO_KBPS=2000
OPENRCT2_STREAM_AUDIO_KBPS=96
```

## Session lifecycle

- `POST /sessions` to start a session (gateway should pass `asset_pack_hash` + LiveKit ingress info).
- `POST /rpc` for observe/act calls.
- `POST /sessions/:id/end` to stop and clean up.

## Local runtime helper

```
./scripts/run-runtime-local.sh
```
