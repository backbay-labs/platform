# Play Session Gateway

API gateway for Backbay Play sessions: capability tokens, LiveKit token minting, JSON-RPC proxy, and RunReceipt emission.

## Key endpoints

- `POST /play-sessions` → create session + capability token
- `POST /play-sessions/:id/rpc` → JSON-RPC proxy (capability enforced)
- `POST /play-sessions/:id/tokens/livekit` → LiveKit viewer token
- `POST /play-sessions/:id/end` → finalize run + receipt
- `POST /play-assets/rct2/import` → register local asset pack path
- `POST /play-assets/rct2/upload` → upload zip + extract

## Env

```
PLAY_GATEWAY_PORT=7345
OPENRCT2_RPC_URL=http://127.0.0.1:9877/rpc
BBDOOM_RPC_URL=http://127.0.0.1:9880/rpc
LIVEKIT_URL=wss://<cluster>.livekit.cloud
LIVEKIT_API_KEY=...
LIVEKIT_API_SECRET=...
PLAY_CAPABILITY_PRIVATE_KEY=aegis:ed25519:...
PLAY_CAPABILITY_PUBLIC_KEY=aegis:ed25519:...
PLAY_ASSET_ROOT=/tmp/backbay-play-assets
PLAY_RECEIPT_ROOT=/tmp/backbay-play-receipts
MEMBRANE_URL=http://127.0.0.1:7788
```

## Notes

- Asset packs are stored in `PLAY_ASSET_ROOT/<hash>`; the OpenRCT2 runtime uses the same root.
- Receipts + ledgers are written to `PLAY_RECEIPT_ROOT/<session_id>/`.

## Smoke test

```
PLAY_GATEWAY_URL=http://localhost:7345 \\
PLAY_SMOKE_ASSET_PATH=/path/to/rct2 \\
PLAY_SMOKE_LIVEKIT=1 \\
bun run smoke
```
