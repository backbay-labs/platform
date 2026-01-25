# Inference Runtime POC Ops Notes

## Local Load Test

```bash
cd benchmarks/inference-runtime-poc
OPENAI_BASE_URL="https://ray-serve.example.com" \
OPENAI_API_KEY="<API_KEY>" \
MODEL="MODEL_ID" \
PAYLOAD_FILE="payloads/chat-short.json" \
VUS=25 \
DURATION="10m" \
k6 run k6-openai.js
```

## Cluster Load Test (ConfigMap + Job)

```bash
kubectl create namespace benchmarks
kubectl create configmap inference-poc-k6 \
  --from-file=benchmarks/inference-runtime-poc/k6-openai.js \
  --from-file=benchmarks/inference-runtime-poc/payloads/chat-short.json \
  --from-file=benchmarks/inference-runtime-poc/payloads/chat-long.json \
  -n benchmarks
```

Run a k6 Job using the configmap-mounted script and set env vars for the target endpoint.
