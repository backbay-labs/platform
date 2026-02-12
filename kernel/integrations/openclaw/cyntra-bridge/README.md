# Cyntra Bridge Plugin for OpenClaw

`cyntra-bridge` exposes a safe operator surface for Cyntra kernel from OpenClaw.

## Features

- OpenClaw tools:
  - `cyntra_status`
  - `cyntra_ready`
  - `cyntra_schedule`
  - `cyntra_events`
  - `cyntra_dispatch_safe`
- OpenClaw CLI namespace:
  - `openclaw cyntra status`
  - `openclaw cyntra ready`
  - `openclaw cyntra schedule`
  - `openclaw cyntra events --limit 25`
  - `openclaw cyntra dispatch <issue-id> --approve`
- Chat slash alias:
  - `/kernel status`
  - `/kernel ready`
  - `/kernel schedule`
  - `/kernel events [--limit N]`
  - `/kernel dispatch <issue-id> --approve [--status <value>] [--force] [--reason <text>]`
- Plugin hooks:
  - `agent:bootstrap` (inject kernel context for kernel-focused sessions)
  - `tool_result_persist` (audit/annotation for Cyntra tool calls)

## Runtime model

This plugin calls a local Python bridge runner:

- `scripts/cyntra_bridge.py`

The runner imports Cyntra code from:

- `<kernelRoot>/src`

By default `kernelRoot` is resolved relative to this plugin path.

In Backbay, run it through the kernel project env:

```json
{
  "plugins": {
    "entries": {
      "cyntra-bridge": {
        "config": {
          "mcp": {
            "command": "uv",
            "args": [
              "run",
              "--project",
              "/Users/connor/Medica/backbay/platform/kernel",
              "python"
            ]
          }
        }
      }
    }
  }
}
```

## Config shape

```json
{
  "plugins": {
    "entries": {
      "cyntra-bridge": {
        "enabled": true,
        "config": {
          "kernel": {
            "root": "/Users/connor/Medica/backbay/platform/kernel",
            "configPath": "/Users/connor/Medica/backbay/platform/.cyntra/config.yaml"
          },
          "mcp": {
            "command": "uv",
            "args": [
              "run",
              "--project",
              "/Users/connor/Medica/backbay/platform/kernel",
              "python"
            ]
          },
          "allowedTools": [
            "cyntra_status",
            "cyntra_ready",
            "cyntra_schedule",
            "cyntra_events",
            "cyntra_dispatch_safe"
          ],
          "dispatch": {
            "requireApproval": true,
            "allowedStatuses": ["in_progress"]
          },
          "timeouts": {
            "pythonMs": 30000,
            "eventsLimitMax": 100
          }
        }
      }
    }
  }
}
```

## Operator workflow

- Status: `openclaw cyntra status`
- Ready queue: `openclaw cyntra ready`
- Schedule: `openclaw cyntra schedule`
- Events: `openclaw cyntra events --limit 25`
- Dispatch (approval required): `openclaw cyntra dispatch <issue-id> --approve`

## Session hygiene helpers

- `scripts/openclaw-maintenance.sh list-sessions`
- `scripts/openclaw-maintenance.sh prune-sessions 14`
- `scripts/openclaw-maintenance.sh rotate-webchat`
