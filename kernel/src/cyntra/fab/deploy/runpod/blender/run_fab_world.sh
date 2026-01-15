#!/usr/bin/env bash
set -euo pipefail

if [[ "${FAB_USE_XVFB:-1}" == "1" ]]; then
  Xvfb :99 -screen 0 1920x1080x24 &
  export DISPLAY=:99
  sleep 1
fi

WORKDIR="${FAB_WORKDIR:-/workspace}"
cd "$WORKDIR"

if [[ -n "${FAB_WORLD_PATH:-}" ]]; then
  export PYTHONPATH="${WORKDIR}/kernel/src${PYTHONPATH:+:${PYTHONPATH}}"
  OUT_DIR="${FAB_OUTPUT_DIR:-${WORKDIR}/.cyntra/runs/runpod_${FAB_RUN_ID:-$(date -u +%Y%m%dT%H%M%SZ)}}"
  SEED="${FAB_SEED:-42}"

  CMD=(python -m cyntra.fab.world build --world "$FAB_WORLD_PATH" --output "$OUT_DIR" --seed "$SEED")
  if [[ -n "${FAB_UNTIL_STAGE:-}" ]]; then
    CMD+=(--until "$FAB_UNTIL_STAGE")
  fi

  echo "[fab-runpod] ${CMD[*]}"
  exec "${CMD[@]}"
fi

exec "$@"
