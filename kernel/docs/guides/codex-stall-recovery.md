# Codex Stall Recovery Runbook

## What This Guards

Kernel workcells can occasionally hang after `prompt_sent` with no agent output.
The Codex adapter now enforces an output heartbeat timeout so these runs fail
fast instead of occupying slots indefinitely.

## Deadlock Signature

When the guard trips, `proof.json` has:

- `status: "timeout"`
- `metadata.timeout_reason: "prompt_stall_no_output"`
- `metadata.heartbeat_timeout_seconds: <configured value>`
- `verification.blocking_failures: ["prompt_stall_no_output"]`

Telemetry pattern:

1. `started`
2. `prompt_sent`
3. `error` with `prompt_stall_no_output`

## Configuration

Set in `.cyntra/config.yaml` under `toolchains.codex.config`:

```yaml
toolchains:
  codex:
    config:
      quiescence_timeout_seconds: 120
```

Set `0` to disable heartbeat enforcement (not recommended).

## Operator Commands

Inspect recent stall failures:

```bash
rg -n "prompt_stall_no_output" .cyntra/archives .cyntra/logs
```

Inspect active workcells and run status:

```bash
scripts/cyntra/cyntra.sh status
ls -1 .workcells
```

Run one supervised cycle after patching config or credentials:

```bash
scripts/cyntra/run-once.sh
```

## Retry Policy

- Stall timeouts are treated as blocking failures and do not auto-close issues.
- Standard failure handling should requeue the issue according to retry policy.
- If repeated stalls occur, lower concurrency, verify credentials, and inspect
  adapter stderr logs in `.workcells/<id>/logs/`.
