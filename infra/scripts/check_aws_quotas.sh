#!/usr/bin/env bash
set -euo pipefail

region="${1:-${AWS_REGION:-$(aws configure get region || true)}}"
region="${region:-us-east-1}"

get_quota_value() {
  local quota_code="$1"
  aws service-quotas get-service-quota \
    --service-code ec2 \
    --quota-code "$quota_code" \
    --region "$region" \
    --query 'Quota.Value' \
    --output text
}

standard_instances="$(get_quota_value 'L-1216C47A')"
gpu_g_vt_instances="$(get_quota_value 'L-DB2E81BA')"

cat <<EOF
EC2 service quotas (${region})

- Running On-Demand Standard (A, C, D, H, I, M, R, T, Z) instances (L-1216C47A): ${standard_instances}
- Running On-Demand G and VT instances (L-DB2E81BA): ${gpu_g_vt_instances}
EOF

python3 - <<PY
import sys

standard = float("${standard_instances}")
gpu = float("${gpu_g_vt_instances}")

if gpu < 1:
  print("\\nWARN: GPU quota is < 1. GPU node groups will not be able to scale.", file=sys.stderr)
  print("      Request quota increase for L-DB2E81BA (Running On-Demand G and VT instances).", file=sys.stderr)
  sys.exit(2)
PY
