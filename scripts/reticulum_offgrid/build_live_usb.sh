#!/usr/bin/env bash
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"
OUT_DIR="$ROOT/dist/reticulum_offgrid/images"
WHEELHOUSE="${WHEELHOUSE:-$ROOT/dist/reticulum_offgrid/wheels}"
MANUAL_PDF="$ROOT/dist/reticulum_offgrid/manual/reticulum_manual.pdf"
MANUAL_MD="$ROOT/docs/offgrid/reticulum_manual.md"
LIVE_ROOT="$ROOT/scripts/reticulum_offgrid/live_usb"
BUILD_ROOT="$ROOT/dist/reticulum_offgrid/live_usb_build"
LIVE_ARCH="${LIVE_ARCH:-amd64}"

mkdir -p "$OUT_DIR"

if [ ! -d "$WHEELHOUSE" ]; then
  echo "Wheelhouse not found at $WHEELHOUSE"
  echo "Run: scripts/reticulum_offgrid/build_wheelhouse.sh"
  exit 1
fi

if [ ! -d "$LIVE_ROOT" ]; then
  echo "Live USB config not found at $LIVE_ROOT"
  exit 1
fi

rm -rf "$BUILD_ROOT"
mkdir -p "$BUILD_ROOT"
rsync -a "$LIVE_ROOT/" "$BUILD_ROOT/"

echo "Staging wheelhouse into live-build config..."
mkdir -p "$BUILD_ROOT/config/includes.chroot/opt/cyntra/offgrid/wheels"
rsync -a "$WHEELHOUSE/" "$BUILD_ROOT/config/includes.chroot/opt/cyntra/offgrid/wheels/"

echo "Staging manual into live-build config..."
mkdir -p "$BUILD_ROOT/config/includes.chroot/opt/cyntra/offgrid/manual"
if [ -f "$MANUAL_PDF" ]; then
  cp "$MANUAL_PDF" "$BUILD_ROOT/config/includes.chroot/opt/cyntra/offgrid/manual/reticulum_manual.pdf"
else
  cp "$MANUAL_MD" "$BUILD_ROOT/config/includes.chroot/opt/cyntra/offgrid/manual/reticulum_manual.md"
fi

echo "Building live USB ISO (arch: $LIVE_ARCH)..."
if sudo -n true 2>/dev/null; then
  pushd "$BUILD_ROOT" >/dev/null
  LIVE_ARCH="$LIVE_ARCH" ./auto/config
  sudo lb build
  sudo cp ./*.iso "$OUT_DIR"/
  sudo chown "$(id -u)":"$(id -g)" "$OUT_DIR"/*.iso
  popd >/dev/null
elif command -v docker >/dev/null 2>&1; then
  docker run --rm --privileged \
    -e LIVE_ARCH="$LIVE_ARCH" \
    -v "$BUILD_ROOT":/work \
    -v "$OUT_DIR":/out \
    -w /work \
    debian:bookworm \
    /bin/bash -lc "apt-get update && apt-get install -y live-build && ./auto/config && lb build && cp ./*.iso /out/"
else
  echo "No passwordless sudo and docker not available. Cannot build live USB image."
  exit 1
fi

echo "Done. ISO(s) copied to $OUT_DIR"
