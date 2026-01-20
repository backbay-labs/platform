#!/usr/bin/env bash
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"
OUT_DIR="$ROOT/dist/reticulum_offgrid/images"
WHEELHOUSE="$ROOT/dist/reticulum_offgrid/wheels"
OVERLAY="$ROOT/scripts/reticulum_offgrid/pi_overlay"

mkdir -p "$OUT_DIR"

if [ ! -d "$WHEELHOUSE" ]; then
  echo "Wheelhouse not found at $WHEELHOUSE"
  echo "Run: scripts/reticulum_offgrid/build_wheelhouse.sh"
  exit 1
fi

if [ -z "${PI_GEN_ROOT:-}" ]; then
  echo "PI_GEN_ROOT not set. Clone pi-gen and export PI_GEN_ROOT=/path/to/pi-gen"
  exit 1
fi

if [ ! -d "$PI_GEN_ROOT" ]; then
  echo "pi-gen directory not found: $PI_GEN_ROOT"
  exit 1
fi

echo "Staging overlay + wheelhouse into pi-gen..."
mkdir -p "$PI_GEN_ROOT/stage2/02-overlay/files"
rsync -a "$OVERLAY/" "$PI_GEN_ROOT/stage2/02-overlay/files/"
mkdir -p "$PI_GEN_ROOT/stage2/02-overlay/files/opt/cyntra/offgrid/wheels"
rsync -a "$WHEELHOUSE/" "$PI_GEN_ROOT/stage2/02-overlay/files/opt/cyntra/offgrid/wheels/"

cat > "$PI_GEN_ROOT/stage2/02-overlay/00-run.sh" <<'EOF'
#!/bin/bash -e
python -m pip install --no-index --find-links /opt/cyntra/offgrid/wheels "cyntra[reticulum]"
systemctl enable cyntra-reticulum.service
EOF
chmod +x "$PI_GEN_ROOT/stage2/02-overlay/00-run.sh"

echo "Building pi-gen image..."
pushd "$PI_GEN_ROOT" >/dev/null
if sudo -n true 2>/dev/null; then
  sudo ./build.sh
elif command -v docker >/dev/null 2>&1; then
  ./build-docker.sh
else
  echo "No passwordless sudo and docker not available. Cannot build pi-gen image."
  popd >/dev/null
  exit 1
fi
popd >/dev/null

echo "Copying output image(s) to $OUT_DIR"
find "$PI_GEN_ROOT/deploy" -type f -name "*.img" -exec cp {} "$OUT_DIR/" \;
echo "Done."
