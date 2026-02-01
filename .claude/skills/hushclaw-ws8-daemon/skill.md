---
name: hushclaw-ws8-daemon
description: Implement full hushd daemon with gRPC/HTTP API and audit ledger
---

# Workstream 8: Hushd Daemon

Implement the full hushd daemon with API server, audit ledger, and system integration.

## Important: Existing Repository

**The hushclaw repo already exists at `../hushclaw`** (sibling directory to glia-fab).
Daemon should be implemented in `../hushclaw/crates/hushd/`.

## Objective

Build production-ready daemon for policy enforcement, audit logging, and system integration.

## Deliverables

### 1. HTTP API (axum)

**File:** `crates/hushd/src/api/mod.rs`

```rust
use axum::{Router, Json, extract::State};
use crate::state::AppState;

pub fn create_router(state: AppState) -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/api/v1/check", post(check_action))
        .route("/api/v1/policy", get(get_policy).put(update_policy))
        .route("/api/v1/audit", get(query_audit))
        .route("/api/v1/events", get(stream_events))
        .with_state(state)
}

async fn check_action(
    State(state): State<AppState>,
    Json(request): Json<CheckRequest>,
) -> Json<CheckResponse> {
    let decision = state.engine.check(&request.action).await;
    Json(CheckResponse { decision })
}
```

### 2. Audit Ledger (SQLite)

**File:** `crates/hushd/src/audit/mod.rs`

```rust
use rusqlite::Connection;

pub struct AuditLedger {
    conn: Connection,
}

impl AuditLedger {
    pub fn new(path: &str) -> Result<Self> { ... }

    pub fn record(&self, event: &AuditEvent) -> Result<()> { ... }

    pub fn query(&self, filter: &AuditFilter) -> Result<Vec<AuditEvent>> { ... }

    pub fn export(&self, format: ExportFormat) -> Result<Vec<u8>> { ... }
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AuditEvent {
    pub id: String,
    pub timestamp: DateTime<Utc>,
    pub event_type: String,
    pub action: String,
    pub decision: Decision,
    pub guard: Option<String>,
    pub session_id: Option<String>,
    pub metadata: HashMap<String, Value>,
}
```

### 3. Real-time Event Streaming

**File:** `crates/hushd/src/api/events.rs`

```rust
use axum::response::sse::{Event, Sse};
use tokio::sync::broadcast;

pub async fn stream_events(
    State(state): State<AppState>,
) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let rx = state.event_tx.subscribe();
    Sse::new(ReceiverStream::new(rx).map(|event| {
        Ok(Event::default().json_data(event).unwrap())
    }))
}
```

### 4. Configuration

**File:** `crates/hushd/src/config.rs`

```rust
#[derive(Debug, Deserialize)]
pub struct Config {
    pub listen: String,           // "0.0.0.0:8080"
    pub policy_path: String,      // "/etc/hushd/policy.yaml"
    pub audit_db: String,         // "/var/lib/hushd/audit.db"
    pub log_level: String,        // "info"
    pub tls: Option<TlsConfig>,
}
```

### 5. System Integration

**File:** `deploy/hushd.service` (systemd)

```ini
[Unit]
Description=Hushclaw Security Daemon
After=network.target

[Service]
Type=simple
ExecStart=/usr/local/bin/hushd --config /etc/hushd/config.yaml
Restart=always
User=hushd

[Install]
WantedBy=multi-user.target
```

**File:** `deploy/com.hushclaw.hushd.plist` (macOS launchd)

### 6. Docker Image

**File:** `Dockerfile.hushd`

```dockerfile
FROM rust:1.75-alpine AS builder
WORKDIR /build
COPY . .
RUN cargo build --release -p hushd

FROM alpine:3.19
COPY --from=builder /build/target/release/hushd /usr/local/bin/
EXPOSE 8080
CMD ["hushd"]
```

### 7. CLI Commands

```
hush daemon start [--config <file>]
hush daemon stop
hush daemon status
hush daemon logs [--follow]
hush daemon reload  # Hot-reload policy
```

## Required Workflow

Follow these superpowers skills in order:

1. **`/superpowers:writing-plans`** - Create detailed plan
2. **`/superpowers:subagent-driven-development`** - Execute with fast iteration
3. **`/superpowers:verification-before-completion`** - Verify daemon runs correctly

## Acceptance Criteria

- [ ] HTTP API serves /health, /api/v1/check, /api/v1/policy, /api/v1/audit
- [ ] SQLite audit ledger records all events
- [ ] SSE event streaming works
- [ ] systemd service file works on Linux
- [ ] Docker image builds and runs
- [ ] `hush daemon start/stop/status` commands work
- [ ] Hot-reload policy without restart
