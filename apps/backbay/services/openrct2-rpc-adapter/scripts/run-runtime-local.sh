#!/usr/bin/env bash
set -euo pipefail

OPENRCT2_BIN="${OPENRCT2_BIN:-/Users/connor/Medica/bb-rct/build-minimal/openrct2}"
OPENRCT2_DATA_PATH="${OPENRCT2_DATA_PATH:-/Users/connor/Medica/bb-rct/data}"
RCT2_DATA_PATH="${OPENRCT2_RCT2_DATA_PATH:-/Users/connor/Medica/bb-rct/local/rct2-data}"
RUNTIME_ROOT="${OPENRCT2_RUNTIME_ROOT:-/tmp/bb-rct-runtime}"
ASSET_ROOT="${OPENRCT2_RCT2_ASSET_ROOT:-/tmp/backbay-play-assets}"

export OPENRCT2_MODE=runtime
export OPENRCT2_BIN
export OPENRCT2_DATA_PATH
export OPENRCT2_RCT2_DATA_PATH="$RCT2_DATA_PATH"
export OPENRCT2_RUNTIME_ROOT="$RUNTIME_ROOT"
export OPENRCT2_RCT2_ASSET_ROOT="$ASSET_ROOT"
export OPENRCT2_RPC_AUTH_TOKEN="${OPENRCT2_RPC_AUTH_TOKEN:-}"

mkdir -p "$RUNTIME_ROOT" "$ASSET_ROOT"

bun run src/server.ts
