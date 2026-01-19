# OpenRCT2 Runtime Container

This image wraps the OpenRCT2 RPC adapter in `OPENRCT2_MODE=runtime` so it can spawn
per-session OpenRCT2 runtimes with Xvfb + ffmpeg streaming.

## Expected mounts

- `/opt/openrct2` — OpenRCT2 binary + data assets.
- `/vault/rct2` — extracted RCT2 asset packs (one folder per `asset_pack_hash`).
- `/sessions` — runtime scratch for per-session logs/saves.

## Example run

```bash
docker build -t bb-openrct2-runtime ./apps/backbay/services/openrct2-rpc-adapter/runtime

docker run --rm -p 9877:9877 \
  -e OPENRCT2_MODE=runtime \
  -e OPENRCT2_RCT2_ASSET_ROOT=/vault/rct2 \
  -e OPENRCT2_RUNTIME_ROOT=/sessions \
  -e OPENRCT2_BIN=/opt/openrct2/openrct2 \
  -e OPENRCT2_DATA_PATH=/opt/openrct2/data \
  -v /absolute/path/to/openrct2:/opt/openrct2:ro \
  -v /absolute/path/to/rct2-assets:/vault/rct2:ro \
  -v /absolute/path/to/runtime:/sessions \
  bb-openrct2-runtime
```

The gateway should call `/sessions` on this adapter to spin up per-session OpenRCT2
processes and LiveKit streaming.
