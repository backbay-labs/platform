#!/usr/bin/env bash
set -euo pipefail

if ! command -v docker >/dev/null 2>&1; then
  echo "docker not found; install Docker Desktop or set FAB_BLENDER to a local Blender binary." >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="${FAB_REPO_ROOT:-$(cd "${SCRIPT_DIR}/.." && pwd)}"
CONTAINER_ROOT="${FAB_DOCKER_WORKSPACE:-/workspace}"
IMAGE="${FAB_BLENDER_DOCKER_IMAGE:-fab-blender:5.0}"
PLATFORM="${FAB_BLENDER_DOCKER_PLATFORM:-}"

if ! docker image inspect "${IMAGE}" >/dev/null 2>&1; then
  echo "Blender image '${IMAGE}' not found. Build it with:" >&2
  echo "  docker build -f fab/ci/Dockerfile.blender -t fab-blender:5.0 ." >&2
  exit 1
fi

rewrite_path() {
  local value="$1"
  if [[ "${value}" == "${REPO_ROOT}"* ]]; then
    echo "${CONTAINER_ROOT}${value#${REPO_ROOT}}"
  else
    echo "${value}"
  fi
}

env_args=()
for var in FAB_RUN_DIR FAB_STAGE_DIR FAB_STAGE_ID FAB_RUN_ID FAB_SEED PYTHONHASHSEED \
  FAB_CPU_ONLY CYNTRA_CPU_ONLY FAB_RENDER_THREADS FAB_DETERMINISTIC FFMPEG_BIN; do
  value="${!var:-}"
  if [[ -n "${value}" ]]; then
    value="$(rewrite_path "${value}")"
    env_args+=("-e" "${var}=${value}")
  fi
done

args=()
for arg in "$@"; do
  args+=("$(rewrite_path "${arg}")")
done

platform_args=()
if [[ -n "${PLATFORM}" ]]; then
  platform_args=(--platform "${PLATFORM}")
fi

exec docker run --rm \
  "${platform_args[@]}" \
  -u "$(id -u):$(id -g)" \
  -v "${REPO_ROOT}:${CONTAINER_ROOT}" \
  -w "${CONTAINER_ROOT}" \
  "${env_args[@]}" \
  "${IMAGE}" \
  blender "${args[@]}"
