#!/usr/bin/env bash
set -euo pipefail

GATEWAY_URL="${PLAY_GATEWAY_URL:-http://localhost:7345}"
ASSET_PATH="${RCT2_ASSET_PATH:-}"
MODE="${PLAY_MODE:-builder}"
SUBJECT="${PLAY_SUBJECT:-user:demo}"
TITLE_ID="${PLAY_TITLE_ID:-openrct2-parkops}"
ENGINE="${PLAY_ENGINE:-openrct2}"
SCENARIO_ID="${PLAY_SCENARIO_ID:-forest_frontiers}"
PARK_NAME="${PLAY_PARK_NAME:-Backbay Commons}"
IDENTITY="${PLAY_IDENTITY:-viewer:demo}"

if [[ -z "$ASSET_PATH" ]]; then
  echo "RCT2_ASSET_PATH is required (path to extracted RCT2 assets)" >&2
  exit 1
fi

asset_response=$(curl -sS -X POST "$GATEWAY_URL/play-assets/rct2/import" \
  -H 'content-type: application/json' \
  -d "{\"source_path\":\"$ASSET_PATH\",\"label\":\"$PARK_NAME\"}")

asset_hash=$(python - <<'PY'
import json,sys
payload=json.loads(sys.stdin.read())
print(payload.get('asset_pack_hash',''))
PY
<<<"$asset_response")

if [[ -z "$asset_hash" ]]; then
  echo "Asset import failed: $asset_response" >&2
  exit 1
fi

session_response=$(curl -sS -X POST "$GATEWAY_URL/play-sessions" \
  -H 'content-type: application/json' \
  -d "{\"mode\":\"$MODE\",\"subject\":\"$SUBJECT\",\"title_id\":\"$TITLE_ID\",\"engine\":\"$ENGINE\",\"scenario_id\":\"$SCENARIO_ID\",\"park_name\":\"$PARK_NAME\",\"asset_pack_hash\":\"$asset_hash\"}")

session_id=$(python - <<'PY'
import json,sys
payload=json.loads(sys.stdin.read())
print(payload.get('session_id',''))
PY
<<<"$session_response")

cap_token=$(python - <<'PY'
import json,sys
payload=json.loads(sys.stdin.read())
print(payload.get('capability_token',''))
PY
<<<"$session_response")

if [[ -z "$session_id" || -z "$cap_token" ]]; then
  echo "Session create failed: $session_response" >&2
  exit 1
fi

echo "Session: $session_id"

rpc_response=$(curl -sS -X POST "$GATEWAY_URL/play-sessions/$session_id/rpc" \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $cap_token" \
  -d '{"jsonrpc":"2.0","id":1,"method":"observe.meta","params":{}}')

echo "observe.meta => $rpc_response"

livekit_response=$(curl -sS -X POST "$GATEWAY_URL/play-sessions/$session_id/tokens/livekit" \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $cap_token" \
  -d "{\"identity\":\"$IDENTITY\"}" || true)

echo "livekit => $livekit_response"

end_response=$(curl -sS -X POST "$GATEWAY_URL/play-sessions/$session_id/end" \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $cap_token" \
  -d '{"publish":false}')

echo "end => $end_response"
