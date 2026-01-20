#!/usr/bin/env bash
set -euo pipefail

secret_name="${GHCR_PULL_SECRET_NAME:-ghcr-pull-secret}"
server="${GHCR_SERVER:-ghcr.io}"
username="${GHCR_USERNAME:-}"
token="${GHCR_TOKEN:-}"

namespaces="${AEGISNET_GHCR_NAMESPACES:-aegisnet aegisnet-smoketest-v2}"

if [[ -z "${username}" || -z "${token}" ]]; then
  cat >&2 <<EOF
ERROR: Missing GHCR credentials.

Set:
  GHCR_USERNAME=<github-username>
  GHCR_TOKEN=<github-pat>

The token should have:
  - read:packages
  - (if the repo/package is private) repo
EOF
  exit 1
fi

echo "== GHCR image pull secret bootstrap =="
echo "Context:     $(kubectl config current-context)"
echo "Server:      ${server}"
echo "Secret:      ${secret_name}"
echo "Namespaces:  ${namespaces}"

for ns in ${namespaces}; do
  kubectl create namespace "${ns}" --dry-run=client -o yaml | kubectl apply -f - >/dev/null

  kubectl -n "${ns}" create secret docker-registry "${secret_name}" \
    --docker-server="${server}" \
    --docker-username="${username}" \
    --docker-password="${token}" \
    --docker-email="unused@example.com" \
    --dry-run=client -o yaml | kubectl apply -f - >/dev/null

  echo "✓ ensured image pull secret: ${ns}/${secret_name}"
done

echo
echo "Next:"
echo "  kubectl -n aegisnet rollout restart deploy/aegisnet-witness deploy/aegisnet-checkpointer deploy/aegisnet-proofs-api"
