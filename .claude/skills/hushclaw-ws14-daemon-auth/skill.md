---
name: hushclaw-ws14-daemon-auth
description: Add API authentication to hushd daemon
---

# Workstream 14: Daemon Authentication

Add API key authentication to the hushd HTTP API.

## Important: Existing Repository

**The hushclaw repo already exists at `../hushclaw`** (sibling directory to glia-fab).
Work in `../hushclaw/crates/hushd/`.

## Priority

**P1** - Important for v0.1.0

## Current State

- hushd has full HTTP API (axum)
- No authentication on endpoints
- CORS layer present
- Config supports TLS settings

## Security Model

### API Key Authentication
- Simple bearer token authentication
- API keys stored in config file or environment
- Keys can have scopes (read, write, admin)
- Rate limiting per key (optional for v0.1)

### Endpoints by Auth Level
| Endpoint | Auth Required | Scope |
|----------|--------------|-------|
| GET /health | No | - |
| POST /api/v1/check | Yes | `check` or `*` |
| GET /api/v1/policy | Yes | `read` or `*` |
| PUT /api/v1/policy | Yes | `admin` |
| POST /api/v1/policy/reload | Yes | `admin` |
| GET /api/v1/audit | Yes | `read` or `*` |
| GET /api/v1/events | Yes | `read` or `*` |

## Deliverables

### 1. API Key Types

**File:** `crates/hushd/src/auth/mod.rs`

```rust
use std::collections::HashSet;

#[derive(Debug, Clone)]
pub struct ApiKey {
    pub id: String,
    pub key_hash: String,  // SHA-256 of the key
    pub name: String,
    pub scopes: HashSet<Scope>,
    pub created_at: chrono::DateTime<chrono::Utc>,
    pub expires_at: Option<chrono::DateTime<chrono::Utc>>,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub enum Scope {
    Check,   // Can call /check
    Read,    // Can read policy, audit, events
    Admin,   // Can modify policy, reload
    All,     // Wildcard - all scopes
}

impl Scope {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "check" => Some(Self::Check),
            "read" => Some(Self::Read),
            "admin" => Some(Self::Admin),
            "*" => Some(Self::All),
            _ => None,
        }
    }
}

impl ApiKey {
    pub fn has_scope(&self, required: &Scope) -> bool {
        self.scopes.contains(&Scope::All) || self.scopes.contains(required)
    }

    pub fn is_expired(&self) -> bool {
        if let Some(expires) = self.expires_at {
            chrono::Utc::now() > expires
        } else {
            false
        }
    }
}
```

### 2. Auth Middleware

**File:** `crates/hushd/src/auth/middleware.rs`

```rust
use axum::{
    body::Body,
    extract::State,
    http::{Request, StatusCode},
    middleware::Next,
    response::{IntoResponse, Response},
};
use std::sync::Arc;

use crate::state::AppState;
use super::{ApiKey, Scope, store::AuthStore};

/// Extension type to pass validated API key through request
#[derive(Clone)]
pub struct AuthenticatedKey(pub ApiKey);

/// Middleware that validates bearer token and adds ApiKey to extensions
pub async fn require_auth(
    State(state): State<AppState>,
    mut req: Request<Body>,
    next: Next,
) -> Result<Response, StatusCode> {
    // Skip auth if disabled in config
    if !state.config.auth.enabled {
        return Ok(next.run(req).await);
    }

    // Extract bearer token from Authorization header
    let auth_header = req
        .headers()
        .get("Authorization")
        .and_then(|v| v.to_str().ok());

    let token = match auth_header {
        Some(h) if h.starts_with("Bearer ") => &h[7..],
        Some(h) if h.starts_with("bearer ") => &h[7..],  // Case insensitive
        _ => return Err(StatusCode::UNAUTHORIZED),
    };

    // Validate token against store
    let key = state.auth_store.validate_key(token).await
        .map_err(|_| StatusCode::UNAUTHORIZED)?;

    // Check expiration
    if key.is_expired() {
        return Err(StatusCode::UNAUTHORIZED);
    }

    // Store validated key in request extensions for downstream handlers
    req.extensions_mut().insert(AuthenticatedKey(key));

    Ok(next.run(req).await)
}

/// Middleware that checks if authenticated user has required scope
pub async fn require_scope(
    scope: Scope,
    req: Request<Body>,
    next: Next,
) -> Result<Response, StatusCode> {
    // Get the authenticated key from extensions
    let auth_key = req.extensions()
        .get::<AuthenticatedKey>()
        .ok_or(StatusCode::UNAUTHORIZED)?;

    // Check if key has required scope
    if !auth_key.0.has_scope(&scope) {
        return Err(StatusCode::FORBIDDEN);
    }

    Ok(next.run(req).await)
}

/// Helper to create a scope-checking layer
pub fn with_scope(scope: Scope) -> impl Fn(Request<Body>, Next) -> impl std::future::Future<Output = Result<Response, StatusCode>> + Send + Clone {
    move |req, next| {
        let scope = scope.clone();
        async move { require_scope(scope, req, next).await }
    }
}
```

**Note:** The middleware uses `mut req` to allow inserting into extensions. The `AuthenticatedKey` wrapper allows the key to be cloned and stored in extensions.

### 3. Auth Store

**File:** `crates/hushd/src/auth/store.rs`

```rust
use std::collections::HashMap;
use sha2::{Sha256, Digest};
use tokio::sync::RwLock;

use super::ApiKey;

pub struct AuthStore {
    keys: RwLock<HashMap<String, ApiKey>>,  // hash -> key
}

impl AuthStore {
    pub fn new() -> Self {
        Self {
            keys: RwLock::new(HashMap::new()),
        }
    }

    pub fn hash_key(key: &str) -> String {
        let hash = Sha256::digest(key.as_bytes());
        hex::encode(hash)
    }

    pub async fn add_key(&self, key: ApiKey) {
        let mut keys = self.keys.write().await;
        keys.insert(key.key_hash.clone(), key);
    }

    pub async fn validate_key(&self, token: &str) -> Result<ApiKey, AuthError> {
        let hash = Self::hash_key(token);
        let keys = self.keys.read().await;

        keys.get(&hash)
            .cloned()
            .ok_or(AuthError::InvalidKey)
    }

    pub async fn remove_key(&self, key_hash: &str) {
        let mut keys = self.keys.write().await;
        keys.remove(key_hash);
    }

    pub async fn load_from_config(&self, config: &Config) -> Result<(), AuthError> {
        for key_config in &config.api_keys {
            let key = ApiKey {
                id: uuid::Uuid::new_v4().to_string(),
                key_hash: Self::hash_key(&key_config.key),
                name: key_config.name.clone(),
                scopes: key_config.scopes.iter()
                    .filter_map(|s| Scope::from_str(s))
                    .collect(),
                created_at: chrono::Utc::now(),
                expires_at: key_config.expires_at,
            };
            self.add_key(key).await;
        }
        Ok(())
    }
}

#[derive(Debug, thiserror::Error)]
pub enum AuthError {
    #[error("Invalid API key")]
    InvalidKey,
    #[error("Key expired")]
    KeyExpired,
    #[error("Insufficient scope")]
    InsufficientScope,
}
```

### 4. Config Updates

**File:** `crates/hushd/src/config.rs` (additions)

```rust
#[derive(Debug, Deserialize)]
pub struct Config {
    // ... existing fields ...

    /// API key authentication settings
    #[serde(default)]
    pub auth: AuthConfig,
}

#[derive(Debug, Deserialize, Default)]
pub struct AuthConfig {
    /// Whether authentication is required
    #[serde(default)]
    pub enabled: bool,

    /// API keys
    #[serde(default)]
    pub api_keys: Vec<ApiKeyConfig>,
}

#[derive(Debug, Deserialize)]
pub struct ApiKeyConfig {
    pub name: String,
    pub key: String,  // The actual key (will be hashed)
    pub scopes: Vec<String>,
    pub expires_at: Option<chrono::DateTime<chrono::Utc>>,
}
```

### 5. Update Router

**File:** `crates/hushd/src/api/mod.rs` (updates)

```rust
use axum::{middleware, Router, routing::{get, post, put}};
use crate::auth::{middleware::require_auth, Scope};
use crate::state::AppState;

pub fn create_router(state: AppState) -> Router {
    // Public routes - no auth required
    let public_routes = Router::new()
        .route("/health", get(health));

    // Routes requiring authentication (any valid key)
    let authenticated_routes = Router::new()
        .route("/api/v1/check", post(check_action))
        .route("/api/v1/policy", get(get_policy))
        .route("/api/v1/audit", get(query_audit))
        .route("/api/v1/audit/stats", get(audit_stats))
        .route("/api/v1/events", get(stream_events))
        .layer(middleware::from_fn_with_state(state.clone(), require_auth));

    // Admin routes - require admin scope
    let admin_routes = Router::new()
        .route("/api/v1/policy", put(update_policy))
        .route("/api/v1/policy/reload", post(reload_policy))
        .layer(middleware::from_fn_with_state(state.clone(), require_auth))
        .layer(middleware::from_fn(|req, next| async {
            crate::auth::middleware::require_scope(Scope::Admin, req, next).await
        }));

    Router::new()
        .merge(public_routes)
        .merge(authenticated_routes)
        .merge(admin_routes)
        .with_state(state)
}
```

### 6. Add Dependencies

**File:** `crates/hushd/Cargo.toml` (additions)

```toml
[dependencies]
# ... existing deps ...
uuid = { version = "1.6", features = ["v4"] }
chrono = { version = "0.4", features = ["serde"] }
thiserror = "1.0"
sha2 = "0.10"
hex = "0.4"
```

### 6. CLI Key Management

**File:** `crates/hush-cli/src/main.rs` (additions)

```rust
#[derive(Subcommand)]
enum DaemonCommands {
    // ... existing commands ...

    /// Generate a new API key
    Keygen {
        /// Key name
        #[arg(long)]
        name: String,

        /// Scopes (comma-separated: check,read,admin,*)
        #[arg(long, default_value = "check,read")]
        scopes: String,
    },
}
```

### 7. Example Config

**File:** `deploy/config.yaml` (updates)

```yaml
listen: "0.0.0.0:8080"
policy_path: "/etc/hushd/policy.yaml"
audit_db: "/var/lib/hushd/audit.db"

auth:
  enabled: true
  api_keys:
    - name: "default"
      key: "${HUSHD_API_KEY}"  # From environment
      scopes: ["check", "read"]
    - name: "admin"
      key: "${HUSHD_ADMIN_KEY}"
      scopes: ["*"]
```

### 8. Tests

**File:** `crates/hushd/src/auth/tests.rs`

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_scope_from_str() {
        assert_eq!(Scope::from_str("check"), Some(Scope::Check));
        assert_eq!(Scope::from_str("read"), Some(Scope::Read));
        assert_eq!(Scope::from_str("admin"), Some(Scope::Admin));
        assert_eq!(Scope::from_str("*"), Some(Scope::All));
        assert_eq!(Scope::from_str("invalid"), None);
    }

    #[test]
    fn test_api_key_has_scope() {
        let mut scopes = std::collections::HashSet::new();
        scopes.insert(Scope::Check);
        scopes.insert(Scope::Read);

        let key = ApiKey {
            id: "test".to_string(),
            key_hash: "hash".to_string(),
            name: "test".to_string(),
            scopes,
            created_at: chrono::Utc::now(),
            expires_at: None,
        };

        assert!(key.has_scope(&Scope::Check));
        assert!(key.has_scope(&Scope::Read));
        assert!(!key.has_scope(&Scope::Admin));
    }

    #[test]
    fn test_api_key_wildcard_scope() {
        let mut scopes = std::collections::HashSet::new();
        scopes.insert(Scope::All);

        let key = ApiKey {
            id: "admin".to_string(),
            key_hash: "hash".to_string(),
            name: "admin".to_string(),
            scopes,
            created_at: chrono::Utc::now(),
            expires_at: None,
        };

        assert!(key.has_scope(&Scope::Check));
        assert!(key.has_scope(&Scope::Read));
        assert!(key.has_scope(&Scope::Admin));
    }

    #[test]
    fn test_api_key_not_expired() {
        let key = ApiKey {
            id: "test".to_string(),
            key_hash: "hash".to_string(),
            name: "test".to_string(),
            scopes: std::collections::HashSet::new(),
            created_at: chrono::Utc::now(),
            expires_at: Some(chrono::Utc::now() + chrono::Duration::hours(1)),
        };

        assert!(!key.is_expired());
    }

    #[test]
    fn test_api_key_expired() {
        let key = ApiKey {
            id: "test".to_string(),
            key_hash: "hash".to_string(),
            name: "test".to_string(),
            scopes: std::collections::HashSet::new(),
            created_at: chrono::Utc::now(),
            expires_at: Some(chrono::Utc::now() - chrono::Duration::hours(1)),
        };

        assert!(key.is_expired());
    }

    #[test]
    fn test_hash_key_deterministic() {
        let key = "my-secret-key";
        let hash1 = AuthStore::hash_key(key);
        let hash2 = AuthStore::hash_key(key);
        assert_eq!(hash1, hash2);
        assert_eq!(hash1.len(), 64); // SHA-256 = 32 bytes = 64 hex chars
    }

    #[test]
    fn test_hash_key_different_inputs() {
        let hash1 = AuthStore::hash_key("key1");
        let hash2 = AuthStore::hash_key("key2");
        assert_ne!(hash1, hash2);
    }

    #[tokio::test]
    async fn test_auth_store_add_and_validate() {
        let store = AuthStore::new();
        let raw_key = "test-api-key-12345";

        let key = ApiKey {
            id: "1".to_string(),
            key_hash: AuthStore::hash_key(raw_key),
            name: "test".to_string(),
            scopes: [Scope::Check].into_iter().collect(),
            created_at: chrono::Utc::now(),
            expires_at: None,
        };

        store.add_key(key.clone()).await;

        let result = store.validate_key(raw_key).await;
        assert!(result.is_ok());
        assert_eq!(result.unwrap().name, "test");
    }

    #[tokio::test]
    async fn test_auth_store_invalid_key() {
        let store = AuthStore::new();
        let result = store.validate_key("nonexistent").await;
        assert!(result.is_err());
    }
}
```

## Required Workflow

1. **`/superpowers:writing-plans`** - Create detailed plan
2. **`/superpowers:test-driven-development`** - Write tests first
3. **`/superpowers:subagent-driven-development`** - Execute with fast iteration
4. **`/superpowers:verification-before-completion`** - Verify auth works

## Acceptance Criteria

- [ ] API keys stored as SHA-256 hashes (never plaintext)
- [ ] Scope system enforces check/read/admin permissions
- [ ] /health remains unauthenticated
- [ ] Protected endpoints return 401 without valid key
- [ ] Protected endpoints return 403 with wrong scope
- [ ] Keys can expire
- [ ] Config supports API key definitions
- [ ] `hush daemon keygen` generates new keys
- [ ] All existing tests still pass
- [ ] 10+ new auth tests
