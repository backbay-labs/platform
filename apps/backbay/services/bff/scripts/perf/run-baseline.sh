#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${DIRECT_URL:-}" ]]; then
  echo "DIRECT_URL is required." >&2
  exit 1
fi

API_BASE="${API_BASE:-http://localhost:3001}"

API_BASE="$API_BASE" AUTH_TOKEN="${AUTH_TOKEN:-}" REALM_ID="${REALM_ID:-}" bun run perf:api
psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f supabase/perf/pg-stat.sql
psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f supabase/perf/rls-query-pack.sql
