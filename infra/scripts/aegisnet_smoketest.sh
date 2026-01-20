#!/usr/bin/env bash
set -euo pipefail

namespace="${AEGISNET_SMOKETEST_NAMESPACE:-aegisnet-smoketest}"
manifests_dir="${AEGISNET_SMOKETEST_MANIFESTS_DIR:-apps/aegis/services/aegisnet/smoketest}"

echo "== AegisNet smoke test =="
echo "Context:   $(kubectl config current-context)"
echo "Namespace: ${namespace}"
echo "Manifests: ${manifests_dir}"

if [[ ! -d "${manifests_dir}" ]]; then
  echo "ERROR: manifests dir not found: ${manifests_dir}" >&2
  exit 1
fi

# Ensure namespace exists even if the caller deletes jobs first.
kubectl create namespace "${namespace}" --dry-run=client -o yaml | kubectl apply -f - >/dev/null

# Re-run friendly: delete previous jobs/pods, then re-apply.
kubectl -n "${namespace}" delete job -l app=aegisnet-smoketest --ignore-not-found >/dev/null || true
kubectl -n "${namespace}" delete pod -l app=aegisnet-smoketest --ignore-not-found >/dev/null || true

kubectl apply -k "${manifests_dir}"

echo
echo "Waiting for Jobs..."
kubectl -n "${namespace}" wait --for=condition=complete job/nats-jetstream-smoketest --timeout=300s
kubectl -n "${namespace}" wait --for=condition=complete job/spire-workloadapi-smoketest --timeout=180s

echo
echo "== Logs: nats-jetstream-smoketest =="
kubectl -n "${namespace}" logs job/nats-jetstream-smoketest

echo
echo "== Logs: spire-workloadapi-smoketest =="
kubectl -n "${namespace}" logs job/spire-workloadapi-smoketest

echo
echo "AegisNet smoke test: PASS"
