# Inference Runtime POC Benchmark Harness

This harness targets OpenAI-compatible chat endpoints for Ray Serve LLM and Dynamo.

## Quick Start (k6)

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

Run the same command against the Dynamo endpoint to compare results.

## Env Vars

- `OPENAI_BASE_URL` (required)
- `OPENAI_API_KEY` (optional)
- `OPENAI_PATH` (default: `/v1/chat/completions`)
- `MODEL` (overrides payload model)
- `PAYLOAD_FILE` (default: `payloads/chat-short.json`)
- `VUS` (default: 10)
- `DURATION` (default: 1m)
- `TIMEOUT` (default: 120s)
- `TENANT_ID` (optional header `x-tenant-id`)
- `SLEEP_SECONDS` (default: 1; set to 0 for max throughput)

## Payloads

- `payloads/chat-short.json`
- `payloads/chat-long.json`
