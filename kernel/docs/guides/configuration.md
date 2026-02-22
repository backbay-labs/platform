# Configuration Guide

## Overview

Cyntra is configured via a YAML file at `.cyntra/config.yaml`. This guide covers all configuration options.

## Quick Start

```bash
# Initialize with default config
cyntra init

# Use custom config location
cyntra --config ./my-config.yaml run
```

## Full Configuration Reference

```yaml
version: "1.0"

# ============================================
# SCHEDULING
# ============================================
scheduling:
  # Maximum parallel workcells
  max_concurrent_workcells: 4

  # Token budget across all concurrent LLM calls
  max_concurrent_tokens: 500000

  # How often to re-evaluate ready set (seconds)
  scheduling_interval_seconds: 30

  # When to boost priority for waiting issues (hours)
  starvation_threshold_hours: 4

# ============================================
# TOOLCHAINS
# ============================================
toolchains:
  codex:
    enabled: true
    path: "codex" # CLI executable path
    default_model: "o3"
    timeout_minutes: 30
    config:
      approval_mode: "full-auto"
      json_output: true
      quiescence_timeout_seconds: 300 # Base prompt/output heartbeat window
      quiescence_timeout_seconds_by_reasoning_effort:
        medium: 240
        high: 420
      quiescence_timeout_seconds_by_model:
        gpt-5.3-codex: 420
      stall_confirmation_seconds: 5 # Re-check idle window before declaring stall
      post_exit_stream_drain_seconds: 30 # Allow stdout/stderr drain after process exit
      stall_exit_grace_seconds: 15 # Final grace before hard kill/retry

  claude:
    enabled: true
    path: "claude"
    timeout_minutes: 45
    config:
      output_format: "json"
      allowed_tools: ["Edit", "Write", "Bash", "Read"]

  opencode:
    enabled: true
    path: "opencode"
    timeout_minutes: 30
    config:
      non_interactive: true

  crush:
    enabled: false # Disabled by default
    path: "crush"
    timeout_minutes: 25

# ============================================
# ROUTING
# ============================================
routing:
  rules:
    # Match by explicit hint
    - match: { dk_tool_hint: "codex" }
      use: [codex]

    - match: { dk_tool_hint: "claude" }
      use: [claude]

    # Match by task characteristics
    - match:
        title_pattern: ".*refactor.*"
      use: claude

    - match:
        title_pattern: ".*test.*"
      use: codex

    - match:
        dk_size: ["L", "XL"]
      use: claude

    # Match by risk (triggers speculation)
    - match:
        dk_risk: ["high", "critical"]
      speculate: true
      parallelism: 2
      use: [codex, claude, opencode]

    # Default fallback
    - match: {}
      use: codex

  fallbacks:
    codex: [claude, opencode]
    claude: [codex, opencode]
    opencode: [codex, crush]
    crush: [opencode, codex]

  # Cost/quality/latency weights for selection
  cost_weights:
    codex: 1.0
    claude: 1.2
    opencode: 0.8
    crush: 0.7

  quality_weights:
    codex: 0.9
    claude: 0.95
    opencode: 0.85
    crush: 0.8

# ============================================
# QUALITY GATES (DEFAULT CODE GATES)
# ============================================
quality_gates:
  test_command: "npm test"
  typecheck_command: "npm run typecheck"
  lint_command: "npm run lint"
  build_command: "npm run build" # optional
  timeout_seconds: 300
  retry_flaky: 2
  parallel: true
  max_diff_lines: 2000
  max_diff_files: 100
  secret_detection: true
  secret_detection_scan_diff: true
  secret_detection_max_bytes: 200000

Per‑task gates can be added in `manifest.json` using the `quality_gates` map
(string command or structured config with `blocking`, `timeout`, `retries`, etc.).

# ============================================
# SPECULATION
# ============================================
speculation:
  enabled: true
  default_parallelism: 2
  max_parallelism: 3
  vote_threshold: 0.7 # 70% score required for auto-select

  auto_trigger:
    on_critical_path: true
    risk_levels: ["high", "critical"]

  adversarial_review:
    enabled: false
    required_approvals: 1

# ============================================
# RETRY POLICIES
# ============================================
retry:
  max_attempts: 3
  backoff_base_seconds: 60
  backoff_multiplier: 2
  max_backoff_seconds: 3600

  by_failure_class:
    test_failure:
      max_attempts: 3
      same_toolchain: true

    type_error:
      max_attempts: 2
      same_toolchain: true

    timeout:
      max_attempts: 2
      increase_timeout: 1.5
      try_different_toolchain: true

    security_violation:
      max_attempts: 1
      escalate_immediately: true

# ============================================
# SECURITY
# ============================================
security:
  forbidden_paths:
    - ".env*"
    - "**/secrets/**"
    - ".git/**"
    - ".beads/**"

  max_diff_lines: 500
  max_diff_files: 20

  secret_detection:
    enabled: true
    escalate_on_detection: true

  command_validation:
    enabled: true
    log_all_commands: true

# ============================================
# OBSERVABILITY
# ============================================
observability:
  log_level: "info"
  event_log_dir: ".cyntra/logs"
  archive_dir: ".cyntra/archives"
  beads_viewer_integration: true

  retention:
    event_logs_days: 30
    archived_workcells_days: 7

# ============================================
# FAILURE HANDLING
# ============================================
failure_handling:
  auto_create_fix_issues: true

  escalation:
    max_attempts: 3
    notify_webhook: null # Optional: webhook URL

  self_healing:
    try_different_toolchain_on_failure: true
    add_context_on_low_confidence: true
```

Codex stall supervision and operator recovery commands are documented in
[`docs/guides/codex-stall-recovery.md`](./codex-stall-recovery.md).

## Environment Variables

Some settings can be overridden via environment:

```bash
DEV_KERNEL_CONFIG=/path/to/config.yaml
DEV_KERNEL_LOG_LEVEL=debug
DEV_KERNEL_MAX_CONCURRENT=2
```

## Project-Specific Overrides

Create `.cyntra/config.local.yaml` for local overrides (git-ignored):

```yaml
# Local overrides (not committed)
scheduling:
  max_concurrent_workcells: 2 # Lower for my machine

toolchains:
  codex:
    default_model: "gpt-4" # Use different model locally
```

## Config Validation

```bash
# Validate config file
cyntra config validate

# Show effective config (merged with defaults)
cyntra config show
```

## Minimal Config

For a minimal setup, only specify what differs from defaults:

```yaml
version: "1.0"

quality_gates:
  test_command: "pytest"
  lint_command: "ruff check ."
  typecheck_command: "mypy ."
```
