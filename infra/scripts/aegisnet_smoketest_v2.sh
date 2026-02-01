#!/usr/bin/env bash
set -euo pipefail

namespace="${AEGISNET_SMOKETEST_V2_NAMESPACE:-aegisnet-smoketest-v2}"
manifests_dir="${AEGISNET_SMOKETEST_V2_MANIFESTS_DIR:-apps/aegis/services/aegisnet/smoketest-v2}"

echo "== AegisNet smoke test v2 (E2E) =="
echo "Context:   $(kubectl config current-context)"
echo "Namespace: ${namespace}"
echo "Manifests: ${manifests_dir}"

if [[ ! -d "${manifests_dir}" ]]; then
  echo "ERROR: manifests dir not found: ${manifests_dir}" >&2
  exit 1
fi

kubectl create namespace "${namespace}" --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl -n "${namespace}" delete job -l app=aegisnet-smoketest-v2 --ignore-not-found >/dev/null || true
kubectl -n "${namespace}" delete pod -l app=aegisnet-smoketest-v2 --ignore-not-found >/dev/null || true

kubectl apply -k "${manifests_dir}"

echo
echo "Waiting for Job..."
kubectl -n "${namespace}" wait --for=condition=complete job/aegisnet-e2e-smoketest --timeout=180s

echo
echo "== Logs: aegisnet-e2e-smoketest =="
kubectl -n "${namespace}" logs job/aegisnet-e2e-smoketest

echo
echo "AegisNet smoke test v2: PASS"

