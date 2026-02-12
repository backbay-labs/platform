# OpenClaw x Cyntra Operations

## Local baseline

- Dashboard: `http://openclaw.localhost:18789`
- Gateway WS: `ws://127.0.0.1:18789`
- Plugin path:
  - `/Users/connor/Medica/backbay/platform/kernel/integrations/openclaw/cyntra-bridge`

## Hardening and secrets

- OpenClaw state perms:
  - `chmod 700 ~/.openclaw`
  - `chmod 700 ~/.openclaw/credentials`
- Runtime secrets in `~/.openclaw/.env`:
  - `OPENCLAW_GATEWAY_TOKEN`
  - `OPENCLAW_WIDE_AREA_DOMAIN`
- Keep webhook ingress disabled unless explicitly needed:
  - `hooks.enabled: false`
  - `hooks.internal.enabled: true`

## Cyntra bridge commands

- `openclaw cyntra status`
- `openclaw cyntra ready`
- `openclaw cyntra schedule`
- `openclaw cyntra events --limit 30`
- `openclaw cyntra dispatch <issue-id> --approve`

Chat aliases (auth-gated, no LLM dispatch):

- `/kernel status`
- `/kernel ready`
- `/kernel schedule`
- `/kernel events [--limit N]`
- `/kernel dispatch <issue-id> --approve [--status <value>] [--force] [--reason <text>]`

Dispatch is approval-gated and restricted by:

- `plugins.entries.cyntra-bridge.config.dispatch.requireApproval`
- `plugins.entries.cyntra-bridge.config.dispatch.allowedStatuses`

## Security checks

- `openclaw security audit --deep`
- `openclaw clawdstrike status`
- `openclaw clawdstrike check file_read ~/.ssh/id_rsa`
- `openclaw clawdstrike check network https://example.com`

## Maintenance

- `scripts/openclaw-maintenance.sh list-sessions`
- `scripts/openclaw-maintenance.sh prune-sessions 14`
- `scripts/openclaw-maintenance.sh rotate-webchat`

## Tailnet notes

Wide-area discovery is enabled, but beacon publication requires a logged-in Tailscale daemon with a tailnet IPv4.

- Validate: `openclaw gateway probe --json`
- DNS helper: `openclaw dns setup` (or `--apply` when root access is available)
- Tailnet-only gateway exposure (`gateway.tailscale.mode=serve`) also requires Tailscale Serve to be enabled for the tailnet:
  - `https://login.tailscale.com/f/serve?node=nd9APDu3Yy11CNTRL`
  - Verify with: `tailscale serve status`
  - If changed, restart gateway: `openclaw gateway restart`

### Tailscale version warning fix (macOS)

If you see:

- `client version ... != tailscaled server version ...`

it usually means Homebrew `tailscale` is talking to a Tailscale.app daemon built from a different commit.  
Use the app CLI as your default command:

```bash
mkdir -p ~/.local/bin
cat > ~/.local/bin/tailscale <<'EOF'
#!/usr/bin/env bash
exec /Applications/Tailscale.app/Contents/MacOS/Tailscale "$@"
EOF
chmod +x ~/.local/bin/tailscale
```

With `~/.local/bin` before `/opt/homebrew/bin` in `PATH`, warnings disappear and CLI/daemon builds match.
