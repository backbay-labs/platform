#!/usr/bin/env bash
set -euo pipefail

prom_operator_version="${PROM_OPERATOR_VERSION:-v0.88.0}"

base_url="https://raw.githubusercontent.com/prometheus-operator/prometheus-operator/${prom_operator_version}/example/prometheus-operator-crd"

crd_files=(
  monitoring.coreos.com_alertmanagerconfigs.yaml
  monitoring.coreos.com_alertmanagers.yaml
  monitoring.coreos.com_podmonitors.yaml
  monitoring.coreos.com_probes.yaml
  monitoring.coreos.com_prometheusagents.yaml
  monitoring.coreos.com_prometheuses.yaml
  monitoring.coreos.com_prometheusrules.yaml
  monitoring.coreos.com_scrapeconfigs.yaml
  monitoring.coreos.com_servicemonitors.yaml
  monitoring.coreos.com_thanosrulers.yaml
)

crd_names=(
  alertmanagerconfigs.monitoring.coreos.com
  alertmanagers.monitoring.coreos.com
  podmonitors.monitoring.coreos.com
  probes.monitoring.coreos.com
  prometheusagents.monitoring.coreos.com
  prometheuses.monitoring.coreos.com
  prometheusrules.monitoring.coreos.com
  scrapeconfigs.monitoring.coreos.com
  servicemonitors.monitoring.coreos.com
  thanosrulers.monitoring.coreos.com
)

echo "== Prometheus Operator CRDs (server-side apply) =="
echo "Context: $(kubectl config current-context)"
echo "Version: ${prom_operator_version}"
echo

for crd_file in "${crd_files[@]}"; do
  url="${base_url}/${crd_file}"
  echo "Applying: ${url}"
  kubectl apply --server-side -f "${url}"
done

echo
echo "Waiting for CRDs to be Established..."
for crd_name in "${crd_names[@]}"; do
  kubectl wait --for=condition=Established "crd/${crd_name}" --timeout=120s >/dev/null
done

echo
echo "Prometheus Operator CRDs: OK"

