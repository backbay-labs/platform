#!/usr/bin/env bash
set -euo pipefail

cmd="${1:-help}"
days="${2:-14}"

case "$cmd" in
  list-sessions)
    openclaw sessions --json
    ;;

  prune-sessions)
    session_store="$HOME/.openclaw/agents/main/sessions/sessions.json"
    if [[ ! -f "$session_store" ]]; then
      echo "session store missing: $session_store"
      exit 1
    fi
    cp "$session_store" "${session_store}.bak.$(date +%Y%m%d%H%M%S)"
    node - <<'NODE' "$session_store" "$days"
const fs = require("fs");
const [storePath, daysRaw] = process.argv.slice(2);
const days = Number(daysRaw);
const ttlMs = Number.isFinite(days) ? days * 24 * 60 * 60 * 1000 : 14 * 24 * 60 * 60 * 1000;
const now = Date.now();
const data = JSON.parse(fs.readFileSync(storePath, "utf8"));
const before = Object.keys(data).length;
for (const key of Object.keys(data)) {
  const updated = Number(data[key]?.updatedAt ?? 0);
  if (!updated || now - updated > ttlMs) {
    delete data[key];
  }
}
const after = Object.keys(data).length;
fs.writeFileSync(storePath, JSON.stringify(data, null, 2) + "\n");
console.log(JSON.stringify({ before, after, removed: before - after }, null, 2));
NODE
    ;;

  rotate-webchat)
    tmp_json="$(mktemp)"
    openclaw devices list --json > "$tmp_json"
    node - <<'NODE' "$tmp_json"
const fs = require("fs");
const path = process.argv[2];
const raw = fs.readFileSync(path, "utf8");
const start = raw.indexOf("{");
const end = raw.lastIndexOf("}");
if (start < 0 || end <= start) {
  throw new Error("Could not locate JSON payload in devices output");
}
const data = JSON.parse(raw.slice(start, end + 1));
const targets = (data.paired || []).filter((d) => d.clientMode === "webchat" && d.clientId === "openclaw-control-ui");
console.log(JSON.stringify(targets.map((d) => d.deviceId), null, 2));
NODE
    while IFS= read -r id; do
      [[ -z "$id" ]] && continue
      clean_id="$(echo "$id" | tr -d '"' | xargs)"
      [[ -z "$clean_id" ]] && continue
      openclaw devices rotate --device "$clean_id" --role operator >/dev/null
      echo "rotated: $clean_id"
    done < <(node - <<'NODE' "$tmp_json"
const fs = require("fs");
const raw = fs.readFileSync(process.argv[2], "utf8");
const start = raw.indexOf("{");
const end = raw.lastIndexOf("}");
if (start < 0 || end <= start) {
  throw new Error("Could not locate JSON payload in devices output");
}
const data = JSON.parse(raw.slice(start, end + 1));
for (const d of (data.paired || [])) {
  if (d.clientMode === "webchat" && d.clientId === "openclaw-control-ui") {
    console.log(d.deviceId);
  }
}
NODE
)
    rm -f "$tmp_json"
    ;;

  help|*)
    cat <<'EOF'
Usage:
  openclaw-maintenance.sh list-sessions
  openclaw-maintenance.sh prune-sessions [days]
  openclaw-maintenance.sh rotate-webchat
EOF
    ;;
esac
