#!/usr/bin/env bash
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"
OUT_DIR="$ROOT/dist/reticulum_offgrid/manual"
SRC="$ROOT/docs/offgrid/reticulum_manual.md"
OUT="$OUT_DIR/reticulum_manual.pdf"

mkdir -p "$OUT_DIR"

if ! command -v pandoc >/dev/null 2>&1; then
  echo "pandoc not found. Install pandoc to build the PDF."
  exit 1
fi

PDF_ENGINE=""
if command -v tectonic >/dev/null 2>&1; then
  PDF_ENGINE="--pdf-engine=tectonic"
fi

pandoc "$SRC" $PDF_ENGINE -o "$OUT"
echo "Manual PDF written to: $OUT"
