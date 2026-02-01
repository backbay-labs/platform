#!/usr/bin/env bash
set -euo pipefail

namespace="${AEGISNET_NAMESPACE:-aegisnet}"

generate_seed_hex() {
  python - <<'PY'
import secrets
print(secrets.token_hex(32))
PY
}

ensure_secret() {
  local name="$1"
  local key="$2"

  if kubectl -n "${namespace}" get secret "${name}" >/dev/null 2>&1; then
    echo "✓ secret exists: ${namespace}/${name}"
    return 0
  fi

  local seed_hex
  seed_hex="$(generate_seed_hex)"

  kubectl -n "${namespace}" create secret generic "${name}" \
    --from-literal="${key}=${seed_hex}" \
    --dry-run=client -o yaml | kubectl apply -f - >/dev/null

  echo "✓ created secret: ${namespace}/${name} (key=${key})"
}

echo "== AegisNet key bootstrap =="
echo "Context:   $(kubectl config current-context)"
echo "Namespace: ${namespace}"

kubectl create namespace "${namespace}" --dry-run=client -o yaml | kubectl apply -f - >/dev/null

ensure_secret "aegisnet-log-key" "seed_hex"
ensure_secret "aegisnet-witness-key" "seed_hex"

echo
echo "Next:"
echo "  kubectl -n ${namespace} rollout restart deploy/aegisnet-witness deploy/aegisnet-checkpointer deploy/aegisnet-proofs-api"

