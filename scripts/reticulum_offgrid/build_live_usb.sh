#!/usr/bin/env bash
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"
OUT_DIR="$ROOT/dist/reticulum_offgrid/images"
WHEELHOUSE="$ROOT/dist/reticulum_offgrid/wheels"
MANUAL="$ROOT/docs/offgrid/reticulum_manual.md"

mkdir -p "$OUT_DIR"

if [ ! -d "$WHEELHOUSE" ]; then
  echo "Wheelhouse not found at $WHEELHOUSE"
  echo "Run: scripts/reticulum_offgrid/build_wheelhouse.sh"
  exit 1
fi

echo "This script is a scaffold. Choose a live-build toolchain:"
echo "  - Debian live-build (lb)"
echo "  - Ubuntu livecd-rootfs / ubuntu-image"
echo
echo "Suggested steps:"
echo "  1) Create a live-build config."
echo "  2) Add the wheelhouse to /opt/cyntra/offgrid/wheels."
echo "  3) Run: python -m pip install --no-index --find-links /opt/cyntra/offgrid/wheels \"cyntra[reticulum]\""
echo "  4) Add $MANUAL to /opt/cyntra/offgrid/manual/"
echo "  5) Produce ISO in $OUT_DIR"
