#!/usr/bin/env bash
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"
OUT="${1:-$ROOT/dist/reticulum_offgrid/wheels}"

mkdir -p "$OUT"

if command -v uv >/dev/null 2>&1; then
  if uv pip --help 2>/dev/null | grep -q "download"; then
    uv pip download --dest "$OUT" "$ROOT/kernel[reticulum]"
    echo "Wheelhouse ready at: $OUT"
    exit 0
  fi
fi

python -m pip download --dest "$OUT" "$ROOT/kernel[reticulum]"

echo "Wheelhouse ready at: $OUT"
