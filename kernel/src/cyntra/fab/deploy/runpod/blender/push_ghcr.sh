#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

IMAGE_BASE="${IMAGE_BASE:-ghcr.io/glia-fab/fab-blender-runpod}"
VERSION="${VERSION:-4.2.3}"
TAG="${TAG:-$VERSION}"
PLATFORM="${PLATFORM:-linux/amd64}"
PUSH_LATEST="${PUSH_LATEST:-0}"

if ! docker info >/dev/null 2>&1; then
  echo "Docker daemon not available."
  exit 1
fi

echo "Building ${IMAGE_BASE}:${TAG} (${PLATFORM}) from ${ROOT_DIR}"

if docker buildx version >/dev/null 2>&1; then
  docker buildx build \
    --platform "${PLATFORM}" \
    -f "${ROOT_DIR}/Dockerfile" \
    -t "${IMAGE_BASE}:${TAG}" \
    --push \
    "${ROOT_DIR}"

  if [[ "${PUSH_LATEST}" == "1" ]]; then
    docker buildx build \
      --platform "${PLATFORM}" \
      -f "${ROOT_DIR}/Dockerfile" \
      -t "${IMAGE_BASE}:latest" \
      --push \
      "${ROOT_DIR}"
  fi
else
  docker build -f "${ROOT_DIR}/Dockerfile" -t "${IMAGE_BASE}:${TAG}" "${ROOT_DIR}"
  docker push "${IMAGE_BASE}:${TAG}"

  if [[ "${PUSH_LATEST}" == "1" ]]; then
    docker tag "${IMAGE_BASE}:${TAG}" "${IMAGE_BASE}:latest"
    docker push "${IMAGE_BASE}:latest"
  fi
fi
