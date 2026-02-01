## Glia Terminal

Glia is an open-source framework for building interconnected AI systems.
It provides **neural bridges** for machine collaboration — enabling agents to coordinate, share context, and achieve goals beyond individual capability.

This package ships:
- A **TUI** (interactive terminal UI) for operators
- A **local daemon** (Unix socket) that can run as a background service
- The original **read-only code assistant** commands (`diff`, `fix`, `where`, `context`, `session`)

### Install

```bash
cd apps/origin/terminal/glia
bun install
```

### TUI

```bash
# Launch the Glia terminal UI
gg
# or
gg tui
```

### Daemon (background service)

```bash
# Foreground daemon (Ctrl+C to stop)
gg daemon

# Background start (best-effort spawn)
gg daemon start --background

# Health check
gg daemon status
```

### Bridges

```bash
gg bridge list
gg bridge add local aegisnet /tmp/aegisnet.sock
gg bridge add market market.http http://127.0.0.1:8080
```

### Market

Glia talks to the Backbay/Cyntra “market” through the daemon.

```bash
# Needs a kernel API key (see kernel .cyntra/api_keys.json flow)
export CYNTRA_API_KEY="cyntra_..."

# List offers
gg market offers

# Request help (create a task)
gg market request <offerId> <manifestHash> <policyHash> [escrowAmount] [deadlineSec]

# Watch a task from the daemon (emits daemon events)
gg market watch <taskId>
gg market events

# Securely receive: verify receiptHash (and optional bundle hash), then mark usable
gg market accept <taskId> ./receipt.json [./bundle.bin]
gg market accepted
```

### Notes

- The daemon uses a local Unix socket (default: `/tmp/glia.sock`).
- Glia’s code-assistant mode remains **read-only**: it suggests diffs/commands but does not apply them.
