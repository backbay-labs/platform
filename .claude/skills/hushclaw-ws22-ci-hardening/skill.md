---
name: hushclaw-ws22-ci-hardening
description: Enable integration tests in CI and add rate limiting to the daemon
---

# WS22: CI Hardening

Enable integration tests in CI and add rate limiting to the daemon.

## Priority: P1 (Quality)

## Working Directory
`/Users/connor/Medica/hushclaw`

## Branch
`hushclaw/ws22-ci-hardening`

## Context

Current gaps:
1. 13 integration tests in `hushd/tests/integration.rs` are `#[ignore]` because they require a running daemon
2. No rate limiting on daemon API endpoints (DoS vulnerability)

## Deliverables

### Part 1: Enable Integration Tests in CI

#### 1.1 Add Integration Test Job

Add to `.github/workflows/ci.yml`:

```yaml
  integration-tests:
    name: Integration Tests
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Install Rust toolchain
        uses: dtolnay/rust-toolchain@stable

      - name: Cache cargo
        uses: actions/cache@v4
        with:
          path: |
            ~/.cargo/registry
            ~/.cargo/git
            target
          key: ${{ runner.os }}-cargo-integration-${{ hashFiles('**/Cargo.lock') }}

      - name: Build daemon
        run: cargo build --release -p hushd

      - name: Start daemon in background
        run: |
          ./target/release/hushd &
          DAEMON_PID=$!
          echo "DAEMON_PID=$DAEMON_PID" >> $GITHUB_ENV
          # Wait for daemon to be ready
          for i in {1..30}; do
            if curl -s http://127.0.0.1:9876/health > /dev/null; then
              echo "Daemon ready"
              break
            fi
            sleep 1
          done

      - name: Run integration tests
        run: cargo test --package hushd --test integration -- --ignored

      - name: Stop daemon
        if: always()
        run: kill $DAEMON_PID || true
```

#### 1.2 Update Integration Tests

Remove `#[ignore]` and add proper setup/teardown:

```rust
// crates/hushd/tests/integration.rs

use std::sync::Once;

static INIT: Once = Once::new();
static mut DAEMON_URL: Option<String> = None;

fn get_daemon_url() -> String {
    unsafe {
        INIT.call_once(|| {
            DAEMON_URL = Some(
                std::env::var("HUSHD_TEST_URL")
                    .unwrap_or_else(|_| "http://127.0.0.1:9876".to_string())
            );
        });
        DAEMON_URL.clone().unwrap()
    }
}

#[tokio::test]
async fn test_health_endpoint() {
    let url = get_daemon_url();
    let resp = reqwest::get(format!("{}/health", url)).await.unwrap();
    assert!(resp.status().is_success());
}
```

#### 1.3 Add Test Utilities

```rust
// crates/hushd/tests/common/mod.rs

pub struct TestDaemon {
    pub url: String,
    process: Option<std::process::Child>,
}

impl TestDaemon {
    pub async fn start() -> Self {
        // Check if daemon already running (CI case)
        if let Ok(url) = std::env::var("HUSHD_TEST_URL") {
            return Self { url, process: None };
        }

        // Start daemon for local testing
        let port = portpicker::pick_unused_port().unwrap();
        let child = std::process::Command::new("cargo")
            .args(["run", "-p", "hushd", "--", "--port", &port.to_string()])
            .spawn()
            .expect("Failed to start daemon");

        let url = format!("http://127.0.0.1:{}", port);

        // Wait for ready
        for _ in 0..30 {
            if reqwest::get(format!("{}/health", url)).await.is_ok() {
                break;
            }
            tokio::time::sleep(std::time::Duration::from_secs(1)).await;
        }

        Self { url, process: Some(child) }
    }
}

impl Drop for TestDaemon {
    fn drop(&mut self) {
        if let Some(mut process) = self.process.take() {
            let _ = process.kill();
        }
    }
}
```

### Part 2: Add Rate Limiting

#### 2.1 Add Dependencies

```toml
# crates/hushd/Cargo.toml
[dependencies]
governor = "0.6"
```

#### 2.2 Create Rate Limiter Middleware

```rust
// crates/hushd/src/rate_limit.rs

use axum::{
    extract::State,
    http::{Request, StatusCode},
    middleware::Next,
    response::Response,
};
use governor::{Quota, RateLimiter};
use nonzero_ext::nonzero;
use std::{net::IpAddr, sync::Arc};

pub type SharedRateLimiter = Arc<RateLimiter<IpAddr, governor::state::keyed::DefaultKeyedStateStore<IpAddr>, governor::clock::DefaultClock>>;

pub fn create_rate_limiter() -> SharedRateLimiter {
    // 100 requests per second per IP
    let quota = Quota::per_second(nonzero!(100u32));
    Arc::new(RateLimiter::keyed(quota))
}

pub async fn rate_limit_middleware<B>(
    State(limiter): State<SharedRateLimiter>,
    req: Request<B>,
    next: Next<B>,
) -> Result<Response, StatusCode> {
    // Extract client IP (simplified, should check X-Forwarded-For in production)
    let ip = req
        .extensions()
        .get::<axum::extract::ConnectInfo<std::net::SocketAddr>>()
        .map(|ci| ci.0.ip())
        .unwrap_or(IpAddr::from([127, 0, 0, 1]));

    match limiter.check_key(&ip) {
        Ok(_) => Ok(next.run(req).await),
        Err(_) => Err(StatusCode::TOO_MANY_REQUESTS),
    }
}
```

#### 2.3 Integrate with Router

```rust
// crates/hushd/src/api/mod.rs

use crate::rate_limit::{create_rate_limiter, rate_limit_middleware};

pub fn create_router(state: AppState) -> Router {
    let limiter = create_rate_limiter();

    Router::new()
        // Health endpoint NOT rate limited
        .route("/health", get(health))
        // API routes WITH rate limiting
        .nest("/api/v1", api_routes(state.clone()))
        .layer(axum::middleware::from_fn_with_state(limiter.clone(), rate_limit_middleware))
        .with_state(state)
}
```

#### 2.4 Configuration

```rust
// crates/hushd/src/config.rs

#[derive(Debug, Clone, Deserialize)]
pub struct RateLimitConfig {
    /// Enable rate limiting
    #[serde(default = "default_rate_limit_enabled")]
    pub enabled: bool,

    /// Requests per second per IP
    #[serde(default = "default_requests_per_second")]
    pub requests_per_second: u32,

    /// Burst size
    #[serde(default = "default_burst_size")]
    pub burst_size: u32,
}

fn default_rate_limit_enabled() -> bool { true }
fn default_requests_per_second() -> u32 { 100 }
fn default_burst_size() -> u32 { 50 }
```

#### 2.5 Tests

```rust
#[tokio::test]
async fn test_rate_limiting() {
    let daemon = TestDaemon::start().await;

    // Make many requests quickly
    let client = reqwest::Client::new();
    let mut success_count = 0;
    let mut rate_limited_count = 0;

    for _ in 0..200 {
        let resp = client.get(format!("{}/api/v1/policy", daemon.url)).send().await.unwrap();
        match resp.status() {
            StatusCode::OK => success_count += 1,
            StatusCode::TOO_MANY_REQUESTS => rate_limited_count += 1,
            _ => panic!("Unexpected status"),
        }
    }

    // Some requests should be rate limited
    assert!(rate_limited_count > 0, "Rate limiting not working");
    assert!(success_count > 0, "All requests rate limited");
}
```

### Part 3: Documentation

Update `docs/auth.md`:

```markdown
## Rate Limiting

The daemon enforces rate limits to prevent abuse:

- **Default:** 100 requests/second per IP
- **Burst:** 50 requests

When rate limited, the API returns `429 Too Many Requests`.

### Configuration

```yaml
rate_limit:
  enabled: true
  requests_per_second: 100
  burst_size: 50
```

### Disabling (not recommended)

```yaml
rate_limit:
  enabled: false
```
```

## Required Workflow

Follow these superpowers skills in order:

1. **`/superpowers:writing-plans`** - Create detailed implementation plan
2. **`/superpowers:subagent-driven-development`** - Execute with fast iteration + review stages
3. **`/superpowers:verification-before-completion`** - Verify CI runs and rate limiting works

## Acceptance Criteria

### Integration Tests
- [ ] Integration test job added to CI
- [ ] Tests run against real daemon
- [ ] All 13 previously-ignored tests pass
- [ ] Daemon starts/stops cleanly in CI

### Rate Limiting
- [ ] `governor` crate added
- [ ] Rate limit middleware implemented
- [ ] Configurable via `rate_limit` config section
- [ ] Returns `429 Too Many Requests` when exceeded
- [ ] `/health` endpoint NOT rate limited
- [ ] Tests verify rate limiting works
- [ ] Documentation updated

## Estimated Effort
3-4 hours

## Dependencies
None - can run immediately

## Source References

- `crates/hushd/tests/integration.rs` (existing ignored tests)
- `.github/workflows/ci.yml` (CI workflow to update)
- `crates/hushd/src/config.rs` (config to extend)
