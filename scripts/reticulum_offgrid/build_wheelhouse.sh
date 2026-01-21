#!/usr/bin/env bash
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"
OUT="${1:-$ROOT/dist/reticulum_offgrid/wheels}"
TARGET_PLATFORM="${TARGET_PLATFORM:-}"
PYTHON_VERSION="${PYTHON_VERSION:-}"
PYTHON_IMPLEMENTATION="${PYTHON_IMPLEMENTATION:-cp}"
PYTHON_ABI="${PYTHON_ABI:-}"
ALLOW_SDIST="${ALLOW_SDIST:-0}"
PYTHON_BIN="${PYTHON_BIN:-}"

mkdir -p "$OUT"

if [ -z "$PYTHON_BIN" ]; then
  if command -v python3 >/dev/null 2>&1; then
    PYTHON_BIN="python3"
  else
    PYTHON_BIN="python"
  fi
fi

PIP_ARGS=()
if [ -n "$TARGET_PLATFORM" ]; then
  PIP_ARGS+=(--platform "$TARGET_PLATFORM" --implementation "$PYTHON_IMPLEMENTATION")
  if [ -n "$PYTHON_VERSION" ]; then
    PIP_ARGS+=(--python-version "$PYTHON_VERSION")
  fi
  if [ -n "$PYTHON_ABI" ]; then
    PIP_ARGS+=(--abi "$PYTHON_ABI")
  fi
  if [ "$ALLOW_SDIST" != "1" ]; then
    PIP_ARGS+=(--only-binary=:all:)
  fi
fi

if command -v uv >/dev/null 2>&1 && [ -z "$TARGET_PLATFORM" ]; then
  if uv pip --help 2>/dev/null | grep -q "download"; then
    uv pip download --dest "$OUT" "$ROOT/kernel[reticulum]"
    echo "Wheelhouse ready at: $OUT"
    exit 0
  fi
fi

"$PYTHON_BIN" -m pip download --dest "$OUT" "${PIP_ARGS[@]}" "$ROOT/kernel[reticulum]"

if [ "${INCLUDE_LOCAL_WHEEL:-1}" = "1" ]; then
  "$PYTHON_BIN" -m pip wheel --no-deps --wheel-dir "$OUT" "$ROOT/kernel"
fi

echo "Wheelhouse ready at: $OUT"
