# Hush Engine Integration Design

This document specifies how `hush` (the rules engine extracted from Glia Fab) integrates as a library into OpenClaw.

## 1. Overview

Hush is a security policy enforcement engine that evaluates execution events against configurable rules. It provides:

- **Event evaluation**: Sync/async checking of file, network, command, and tool events
- **Guard framework**: Composable, modular guards for different security concerns
- **Policy compilation**: Transform high-level policies into enforcement artifacts
- **Cryptographic primitives**: Signing, hashing, merkle trees for audit trails

### Source Modules

The hush core is extracted from these Glia Fab modules:

| Module | Path | Purpose |
|--------|------|---------|
| cyntra-trust | `crates/cyntra-trust/src/` | Crypto primitives (Ed25519, SHA-256, Keccak-256, merkle trees, canonical JSON) |
| aegis-daemon/guards | `crates/aegis-daemon/src/guards/` | Guard implementations |
| aegis-daemon/policy | `crates/aegis-daemon/src/policy.rs` | Policy engine and modes |
| aegis-daemon/config | `crates/aegis-daemon/src/config.rs` | Configuration schema |
| aegis-daemon/run_policy | `crates/aegis-daemon/src/run_policy.rs` | Per-run policy lifecycle |
| aegis-daemon/error | `crates/aegis-daemon/src/error.rs` | Error types and severity levels |

## 2. Core API Design

### 2.1 HushEngine Trait

```rust
use std::sync::Arc;

/// Core evaluation engine trait
pub trait HushEngine: Send + Sync {
    /// Evaluate an event synchronously
    /// Returns immediately with a decision
    fn evaluate_sync(&self, event: &Event) -> Decision;

    /// Evaluate an event asynchronously
    /// Allows guards that need I/O (e.g., symlink resolution)
    async fn evaluate(&self, event: &Event) -> Decision;

    /// Batch evaluate multiple events
    /// Useful for pre-flight checks before a multi-step operation
    async fn evaluate_batch(&self, events: &[Event]) -> Vec<Decision>;

    /// Load or replace the active policy
    fn load_policy(&mut self, policy: Policy) -> Result<(), PolicyError>;

    /// Hot-reload policy without interrupting evaluation
    fn reload_policy(&self, policy: Policy) -> Result<(), PolicyError>;

    /// Get currently active policy (for introspection)
    fn current_policy(&self) -> &Policy;

    /// Get list of enabled guards
    fn enabled_guards(&self) -> Vec<&str>;
}

/// Engine builder for configuration
pub struct HushEngineBuilder {
    policy: Option<Policy>,
    guards: GuardSet,
    mode: EvaluationMode,
    cache_config: CacheConfig,
}

impl HushEngineBuilder {
    pub fn new() -> Self;
    pub fn with_policy(self, policy: Policy) -> Self;
    pub fn with_guards(self, guards: GuardSet) -> Self;
    pub fn with_mode(self, mode: EvaluationMode) -> Self;
    pub fn with_cache(self, config: CacheConfig) -> Self;
    pub fn build(self) -> Result<Arc<dyn HushEngine>, BuildError>;
}
```

### 2.2 Event Schema

Events represent actions that OpenClaw wants to perform or has observed.

```rust
use std::collections::HashMap;
use chrono::{DateTime, Utc};

/// Execution event to be evaluated
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Event {
    /// Unique event identifier (UUID or ULID)
    pub event_id: String,

    /// Event type discriminator
    pub event_type: EventType,

    /// When the event occurred or was requested
    pub timestamp: DateTime<Utc>,

    /// Associated session/run identifier (for per-session policies)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub session_id: Option<String>,

    /// Event-specific payload
    pub data: EventData,

    /// Optional metadata for context
    #[serde(default, skip_serializing_if = "HashMap::is_empty")]
    pub metadata: HashMap<String, serde_json::Value>,
}

/// Event type discriminator
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EventType {
    /// File read operation
    FileRead,
    /// File write operation
    FileWrite,
    /// Command/process execution
    CommandExec,
    /// Network egress (outbound connection)
    NetworkEgress,
    /// MCP tool invocation
    ToolCall,
    /// Patch/diff application
    PatchApply,
    /// Secret/credential access
    SecretAccess,
}

/// Event-specific data payloads
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum EventData {
    File(FileEventData),
    Command(CommandEventData),
    Network(NetworkEventData),
    Tool(ToolEventData),
    Patch(PatchEventData),
    Secret(SecretEventData),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileEventData {
    /// Absolute path to the file
    pub path: String,
    /// Optional content hash (for write verification)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub content_hash: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandEventData {
    /// Command name or path
    pub command: String,
    /// Command arguments
    #[serde(default)]
    pub args: Vec<String>,
    /// Working directory
    #[serde(skip_serializing_if = "Option::is_none")]
    pub working_dir: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetworkEventData {
    /// Target hostname or IP
    pub host: String,
    /// Target port
    pub port: u16,
    /// Protocol (tcp, udp, etc.)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub protocol: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolEventData {
    /// Tool name (e.g., "bash", "file_write", "web_search")
    pub tool_name: String,
    /// Tool parameters
    #[serde(default)]
    pub parameters: HashMap<String, serde_json::Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PatchEventData {
    /// Target file path
    pub file_path: String,
    /// Patch content (diff or full content)
    pub patch_content: String,
    /// Optional patch hash
    #[serde(skip_serializing_if = "Option::is_none")]
    pub patch_hash: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecretEventData {
    /// Secret identifier or name
    pub secret_name: String,
    /// Scope (environment, file, etc.)
    pub scope: String,
}
```

### 2.3 Decision Types

```rust
/// Result of policy evaluation
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "decision", rename_all = "lowercase")]
pub enum Decision {
    /// Event is allowed to proceed
    Allow,

    /// Event is allowed but with a warning
    /// OpenClaw should log this and potentially inform the user
    Warn {
        message: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        guard: Option<String>,
    },

    /// Event is denied and must not proceed
    Deny {
        reason: String,
        guard: String,
        severity: Severity,
    },
}

impl Decision {
    /// Check if the event should proceed
    pub fn is_allowed(&self) -> bool {
        matches!(self, Decision::Allow | Decision::Warn { .. })
    }

    /// Check if the event is denied
    pub fn is_denied(&self) -> bool {
        matches!(self, Decision::Deny { .. })
    }

    /// Get severity if denied
    pub fn severity(&self) -> Option<Severity> {
        match self {
            Decision::Deny { severity, .. } => Some(*severity),
            _ => None,
        }
    }
}

/// Severity level for denials
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    /// Low severity - unusual but not dangerous
    Low,
    /// Medium severity - potentially problematic
    Medium,
    /// High severity - likely dangerous
    High,
    /// Critical severity - definitely dangerous, immediate threat
    Critical,
}
```

## 3. Policy Schema

### 3.1 Policy Structure

```rust
/// Security policy configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Policy {
    /// Policy version identifier (e.g., "default-v1.0")
    #[serde(default)]
    pub version: Option<String>,

    /// Network egress configuration
    pub egress: EgressPolicy,

    /// Filesystem access configuration
    pub filesystem: FilesystemPolicy,

    /// Command execution configuration
    pub execution: ExecutionPolicy,

    /// Tool/MCP restrictions
    pub tools: ToolPolicy,

    /// Resource limits
    #[serde(default)]
    pub limits: ResourceLimits,

    /// Action to take on violation
    #[serde(default)]
    pub on_violation: ViolationAction,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EgressPolicy {
    /// Egress mode: allowlist, denylist, or open
    pub mode: EgressMode,
    /// Allowed domains (for allowlist mode)
    #[serde(default)]
    pub allowed_domains: Vec<String>,
    /// Allowed IP CIDRs
    #[serde(default)]
    pub allowed_cidrs: Vec<String>,
    /// Explicitly denied domains (takes precedence)
    #[serde(default)]
    pub denied_domains: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FilesystemPolicy {
    /// Directories where writes are allowed
    #[serde(default)]
    pub allowed_write_roots: Vec<String>,
    /// Paths that must never be accessed
    #[serde(default)]
    pub forbidden_paths: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionPolicy {
    /// Allowed commands (empty = all allowed)
    #[serde(default)]
    pub allowed_commands: Vec<String>,
    /// Denied command patterns
    #[serde(default)]
    pub denied_patterns: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolPolicy {
    /// Allowed tools (empty = all allowed)
    #[serde(default)]
    pub allowed: Vec<String>,
    /// Denied tools
    #[serde(default)]
    pub denied: Vec<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ResourceLimits {
    pub max_execution_seconds: Option<u64>,
    pub max_memory_mb: Option<u64>,
    pub max_output_bytes: Option<u64>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EgressMode {
    /// Block all network access
    DenyAll,
    /// Only allow listed domains
    #[default]
    Allowlist,
    /// Allow all (no restrictions)
    Open,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ViolationAction {
    /// Cancel the operation
    #[default]
    Cancel,
    /// Warn but allow
    Warn,
    /// Isolate the session
    Isolate,
    /// Escalate to human review
    Escalate,
}
```

### 3.2 YAML Policy Example

```yaml
# OpenClaw default policy
version: "openclaw-v1.0"

egress:
  mode: allowlist
  allowed_domains:
    # AI Provider APIs
    - api.anthropic.com
    - api.openai.com
    # Package registries
    - pypi.org
    - registry.npmjs.org
    - crates.io
    # Source control
    - "*.github.com"
    - "*.githubusercontent.com"
  denied_domains:
    - "*.onion"
    - localhost
    - "127.*"
    - "10.*"
    - "192.168.*"

filesystem:
  allowed_write_roots:
    - "/workspace"
    - "/tmp"
    - "~/.cache"
  forbidden_paths:
    - "~/.ssh"
    - "~/.aws"
    - "~/.gnupg"
    - "/etc/shadow"
    - "/etc/passwd"
    - ".env"
    - "*.pem"
    - "*.key"

execution:
  denied_patterns:
    - "rm -rf /"
    - "curl.*|.*bash"
    - "wget.*|.*sh"
    - "sudo"
    - "chmod 777"

tools:
  allowed: []  # Empty = all allowed
  denied: []

limits:
  max_execution_seconds: 300
  max_output_bytes: 10485760

on_violation: cancel
```

## 4. Guard Framework

### 4.1 Guard Trait

```rust
use async_trait::async_trait;

/// Guard trait for modular policy enforcement
#[async_trait]
pub trait Guard: Send + Sync {
    /// Guard name for identification and logging
    fn name(&self) -> &str;

    /// Check an event against the policy
    async fn check(&self, event: &Event, policy: &Policy) -> GuardResult;

    /// Whether this guard is enabled (can be toggled at runtime)
    fn is_enabled(&self) -> bool {
        true
    }

    /// Event types this guard handles (optimization for routing)
    fn handles(&self) -> &[EventType] {
        &[]  // Empty = handles all
    }
}

/// Result from a single guard check
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "lowercase")]
pub enum GuardResult {
    Allow,
    Deny { reason: String, severity: Severity },
    Warn { message: String },
}
```

### 4.2 Built-in Guards

| Guard | Source | Purpose |
|-------|--------|---------|
| `ForbiddenPathGuard` | `guards/forbidden_path.rs` | Blocks access to sensitive paths (SSH keys, cloud creds, system files) |
| `EgressAllowlistGuard` | `guards/egress_allowlist.rs` | Enforces domain allowlist for network connections |
| `McpToolGuard` | `guards/mcp_tool.rs` | Controls which tools/commands are allowed |
| `SecretLeakGuard` | `guards/secret_leak.rs` | Detects API keys and secrets in outputs |
| `PatchIntegrityGuard` | `guards/patch_integrity.rs` | Blocks dangerous patterns in patches (eval, shell injection) |

### 4.3 Guard Registry

```rust
/// Registry of all guards
pub struct GuardRegistry {
    guards: Vec<Arc<dyn Guard>>,
}

impl GuardRegistry {
    /// Create with default guards
    pub fn with_defaults() -> Self;

    /// Create with specific guards enabled
    pub fn with_guards(guards: Vec<Arc<dyn Guard>>) -> Self;

    /// Register a custom guard
    pub fn register(&mut self, guard: Arc<dyn Guard>);

    /// Check all guards
    pub async fn check_all(
        &self,
        event: &Event,
        policy: &Policy,
    ) -> Vec<(String, GuardResult)>;

    /// Check if event is allowed (any deny = denied)
    pub async fn is_allowed(
        &self,
        event: &Event,
        policy: &Policy,
    ) -> (bool, Vec<(String, GuardResult)>);
}
```

## 5. Integration Patterns

### 5.1 Sync vs Async Evaluation

```rust
// Pattern 1: Synchronous pre-flight check
// Use when you need immediate blocking before an action
fn before_file_write(engine: &dyn HushEngine, path: &str) -> Result<(), PolicyError> {
    let event = Event {
        event_id: Uuid::new_v4().to_string(),
        event_type: EventType::FileWrite,
        timestamp: Utc::now(),
        session_id: None,
        data: EventData::File(FileEventData {
            path: path.to_string(),
            content_hash: None,
        }),
        metadata: HashMap::new(),
    };

    match engine.evaluate_sync(&event) {
        Decision::Allow => Ok(()),
        Decision::Warn { message, .. } => {
            log::warn!("Policy warning: {}", message);
            Ok(())
        }
        Decision::Deny { reason, .. } => {
            Err(PolicyError::Denied(reason))
        }
    }
}

// Pattern 2: Async evaluation with symlink resolution
// Use when guards need filesystem I/O
async fn before_file_read(engine: &dyn HushEngine, path: &str) -> Result<(), PolicyError> {
    let event = Event {
        event_id: Uuid::new_v4().to_string(),
        event_type: EventType::FileRead,
        timestamp: Utc::now(),
        session_id: None,
        data: EventData::File(FileEventData {
            path: path.to_string(),
            content_hash: None,
        }),
        metadata: HashMap::new(),
    };

    match engine.evaluate(&event).await {
        Decision::Allow => Ok(()),
        Decision::Warn { message, .. } => {
            log::warn!("Policy warning: {}", message);
            Ok(())
        }
        Decision::Deny { reason, .. } => {
            Err(PolicyError::Denied(reason))
        }
    }
}
```

### 5.2 Per-Step vs Per-Session Evaluation

```rust
// Per-step: Evaluate each action individually
// Best for: Most operations, fine-grained control
async fn execute_step(
    engine: &dyn HushEngine,
    step: &AgentStep,
) -> Result<StepResult, Error> {
    let event = step.to_event();
    let decision = engine.evaluate(&event).await;

    if decision.is_denied() {
        return Err(Error::PolicyViolation(decision));
    }

    // Proceed with step execution
    step.execute().await
}

// Per-session: Load session-specific policy
// Best for: Multi-tenant scenarios, different trust levels
async fn start_session(
    engine: &mut dyn HushEngine,
    session: &Session,
) -> Result<(), Error> {
    // Load session-specific policy
    let policy = load_policy_for_session(session)?;
    engine.load_policy(policy)?;

    Ok(())
}
```

### 5.3 Deterministic vs Advisory Modes

```rust
/// Evaluation mode configuration
#[derive(Debug, Clone, Copy)]
pub enum EvaluationMode {
    /// Hard block: Deny = stop execution
    Deterministic,
    /// Advisory: Deny = warn but allow (for testing/gradual rollout)
    Advisory,
    /// Audit: Log all decisions but never block
    AuditOnly,
}

impl HushEngine {
    fn apply_mode(&self, decision: Decision) -> Decision {
        match (self.mode, &decision) {
            // Deterministic mode: pass through as-is
            (EvaluationMode::Deterministic, _) => decision,

            // Advisory mode: convert Deny to Warn
            (EvaluationMode::Advisory, Decision::Deny { reason, .. }) => {
                Decision::Warn {
                    message: format!("[ADVISORY] Would deny: {}", reason),
                    guard: None,
                }
            }
            (EvaluationMode::Advisory, _) => decision,

            // Audit mode: always Allow but log
            (EvaluationMode::AuditOnly, d) => {
                log::info!("Audit decision: {:?}", d);
                Decision::Allow
            }
        }
    }
}
```

## 6. OpenClaw Integration Example

```rust
use hush::{HushEngine, HushEngineBuilder, Event, Decision, Policy};

/// OpenClaw agent with hush policy enforcement
pub struct OpenClawAgent {
    engine: Arc<dyn HushEngine>,
    // ... other fields
}

impl OpenClawAgent {
    pub fn new(policy_path: &str) -> Result<Self, Error> {
        // Load policy from YAML
        let policy: Policy = serde_yaml::from_str(
            &std::fs::read_to_string(policy_path)?
        )?;

        // Build engine with default guards
        let engine = HushEngineBuilder::new()
            .with_policy(policy)
            .with_mode(EvaluationMode::Deterministic)
            .with_cache(CacheConfig::default())
            .build()?;

        Ok(Self { engine })
    }

    /// Execute a tool with policy enforcement
    pub async fn execute_tool(
        &self,
        tool_name: &str,
        params: serde_json::Value,
    ) -> Result<ToolResult, Error> {
        // Create event for evaluation
        let event = Event {
            event_id: Uuid::new_v4().to_string(),
            event_type: EventType::ToolCall,
            timestamp: Utc::now(),
            session_id: self.session_id.clone(),
            data: EventData::Tool(ToolEventData {
                tool_name: tool_name.to_string(),
                parameters: params.as_object()
                    .map(|m| m.iter()
                        .map(|(k, v)| (k.clone(), v.clone()))
                        .collect())
                    .unwrap_or_default(),
            }),
            metadata: HashMap::new(),
        };

        // Evaluate policy
        let decision = self.engine.evaluate(&event).await;

        match decision {
            Decision::Allow => {
                // Proceed with tool execution
                self.do_execute_tool(tool_name, params).await
            }
            Decision::Warn { message, .. } => {
                log::warn!("Tool {} triggered warning: {}", tool_name, message);
                // Still proceed but with warning logged
                self.do_execute_tool(tool_name, params).await
            }
            Decision::Deny { reason, guard, severity } => {
                log::error!(
                    "Tool {} denied by {}: {} (severity: {:?})",
                    tool_name, guard, reason, severity
                );
                Err(Error::PolicyDenied {
                    tool: tool_name.to_string(),
                    reason,
                    guard,
                })
            }
        }
    }

    /// Write a file with policy enforcement
    pub async fn write_file(
        &self,
        path: &str,
        content: &str,
    ) -> Result<(), Error> {
        // Pre-check: is this path writable?
        let event = Event {
            event_id: Uuid::new_v4().to_string(),
            event_type: EventType::FileWrite,
            timestamp: Utc::now(),
            session_id: self.session_id.clone(),
            data: EventData::File(FileEventData {
                path: path.to_string(),
                content_hash: Some(sha256_hex(content.as_bytes())),
            }),
            metadata: HashMap::new(),
        };

        if self.engine.evaluate(&event).await.is_denied() {
            return Err(Error::ForbiddenPath(path.to_string()));
        }

        // Check for secrets in content (via PatchApply event)
        let patch_event = Event {
            event_id: Uuid::new_v4().to_string(),
            event_type: EventType::PatchApply,
            timestamp: Utc::now(),
            session_id: self.session_id.clone(),
            data: EventData::Patch(PatchEventData {
                file_path: path.to_string(),
                patch_content: content.to_string(),
                patch_hash: None,
            }),
            metadata: HashMap::new(),
        };

        match self.engine.evaluate(&patch_event).await {
            Decision::Deny { reason, .. } => {
                return Err(Error::ContentViolation(reason));
            }
            Decision::Warn { message, .. } => {
                log::warn!("Content warning for {}: {}", path, message);
            }
            Decision::Allow => {}
        }

        // Proceed with write
        std::fs::write(path, content)?;
        Ok(())
    }

    /// Make HTTP request with egress policy
    pub async fn http_request(
        &self,
        url: &str,
    ) -> Result<Response, Error> {
        let parsed = url::Url::parse(url)?;
        let host = parsed.host_str()
            .ok_or_else(|| Error::InvalidUrl(url.to_string()))?;
        let port = parsed.port_or_known_default().unwrap_or(443);

        let event = Event {
            event_id: Uuid::new_v4().to_string(),
            event_type: EventType::NetworkEgress,
            timestamp: Utc::now(),
            session_id: self.session_id.clone(),
            data: EventData::Network(NetworkEventData {
                host: host.to_string(),
                port,
                protocol: Some(parsed.scheme().to_string()),
            }),
            metadata: HashMap::new(),
        };

        if self.engine.evaluate(&event).await.is_denied() {
            return Err(Error::EgressDenied {
                host: host.to_string(),
                port,
            });
        }

        // Proceed with request
        self.http_client.get(url).send().await
    }
}
```

## 7. Policy Loading and Hot-Reload

### 7.1 Policy Loading

```rust
/// Policy loading utilities
pub mod policy {
    use super::*;

    /// Load policy from YAML file
    pub fn from_yaml_file(path: &str) -> Result<Policy, PolicyError> {
        let content = std::fs::read_to_string(path)
            .map_err(|e| PolicyError::Io(e))?;
        from_yaml_str(&content)
    }

    /// Load policy from YAML string
    pub fn from_yaml_str(yaml: &str) -> Result<Policy, PolicyError> {
        serde_yaml::from_str(yaml)
            .map_err(|e| PolicyError::Parse(e.to_string()))
    }

    /// Load policy from JSON
    pub fn from_json(json: &str) -> Result<Policy, PolicyError> {
        serde_json::from_str(json)
            .map_err(|e| PolicyError::Parse(e.to_string()))
    }

    /// Validate policy (bounds, format, consistency)
    pub fn validate(policy: &Policy) -> Result<(), PolicyError> {
        // Check for excessively large lists
        const MAX_ENTRIES: usize = 1000;

        if policy.egress.allowed_domains.len() > MAX_ENTRIES {
            return Err(PolicyError::Validation(
                format!("Too many allowed_domains: {}", policy.egress.allowed_domains.len())
            ));
        }

        // Check for path traversal in filesystem paths
        for path in &policy.filesystem.forbidden_paths {
            if path.contains("..") || path.contains('\0') {
                return Err(PolicyError::Validation(
                    format!("Invalid path (traversal or null): {}", path)
                ));
            }
        }

        // Validate CIDR format
        for cidr in &policy.egress.allowed_cidrs {
            if cidr.parse::<ipnet::IpNet>().is_err()
                && cidr.parse::<std::net::IpAddr>().is_err()
            {
                return Err(PolicyError::Validation(
                    format!("Invalid CIDR/IP: {}", cidr)
                ));
            }
        }

        Ok(())
    }

    /// Compute canonical hash of policy (for audit/provenance)
    pub fn hash(policy: &Policy) -> Result<String, PolicyError> {
        let value = serde_json::to_value(policy)?;
        let canonical = hush_trust::canonicalize_json(&value)?;
        Ok(hush_trust::sha256_hex(canonical.as_bytes()))
    }
}
```

### 7.2 Hot-Reload Pattern

```rust
use tokio::sync::RwLock;

/// Thread-safe engine with hot-reload support
pub struct HotReloadableEngine {
    inner: RwLock<PolicyState>,
    guards: Arc<GuardRegistry>,
}

struct PolicyState {
    policy: Policy,
    policy_hash: String,
    loaded_at: DateTime<Utc>,
}

impl HotReloadableEngine {
    /// Reload policy without blocking readers
    pub async fn reload(&self, new_policy: Policy) -> Result<(), PolicyError> {
        policy::validate(&new_policy)?;
        let hash = policy::hash(&new_policy)?;

        let mut state = self.inner.write().await;
        state.policy = new_policy;
        state.policy_hash = hash;
        state.loaded_at = Utc::now();

        log::info!("Policy reloaded: {}", state.policy_hash);
        Ok(())
    }

    /// Watch a policy file and reload on changes
    pub async fn watch_file(
        self: Arc<Self>,
        path: PathBuf,
    ) -> Result<(), Error> {
        use notify::{Watcher, RecursiveMode, watcher};

        let (tx, rx) = std::sync::mpsc::channel();
        let mut watcher = watcher(tx, Duration::from_secs(2))?;
        watcher.watch(&path, RecursiveMode::NonRecursive)?;

        tokio::spawn(async move {
            loop {
                if let Ok(_) = rx.recv() {
                    match policy::from_yaml_file(path.to_str().unwrap()) {
                        Ok(policy) => {
                            if let Err(e) = self.reload(policy).await {
                                log::error!("Policy reload failed: {}", e);
                            }
                        }
                        Err(e) => {
                            log::error!("Policy parse failed: {}", e);
                        }
                    }
                }
            }
        });

        Ok(())
    }
}
```

## 8. Performance Considerations

### 8.1 Caching

```rust
/// Cache configuration for evaluation results
#[derive(Debug, Clone)]
pub struct CacheConfig {
    /// Enable caching
    pub enabled: bool,
    /// Maximum cache entries
    pub max_entries: usize,
    /// TTL for cache entries
    pub ttl: Duration,
    /// Events types to cache (empty = all)
    pub cache_event_types: Vec<EventType>,
}

impl Default for CacheConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            max_entries: 10_000,
            ttl: Duration::from_secs(60),
            cache_event_types: vec![
                EventType::FileRead,
                EventType::NetworkEgress,
            ],
        }
    }
}

/// Cache key generation
fn cache_key(event: &Event) -> String {
    use sha2::{Sha256, Digest};
    let mut hasher = Sha256::new();
    hasher.update(format!("{:?}", event.event_type).as_bytes());
    hasher.update(serde_json::to_string(&event.data).unwrap_or_default().as_bytes());
    format!("{:x}", hasher.finalize())
}
```

### 8.2 Guard Routing

```rust
/// Optimized guard dispatch based on event type
impl GuardRegistry {
    /// Route event to relevant guards only
    async fn route_check(
        &self,
        event: &Event,
        policy: &Policy,
    ) -> Vec<(String, GuardResult)> {
        let mut results = Vec::new();

        for guard in &self.guards {
            // Skip guards that don't handle this event type
            let handles = guard.handles();
            if !handles.is_empty() && !handles.contains(&event.event_type) {
                continue;
            }

            if guard.is_enabled() {
                let result = guard.check(event, policy).await;
                results.push((guard.name().to_string(), result));

                // Short-circuit on first deny for performance
                if matches!(result, GuardResult::Deny { .. }) {
                    break;
                }
            }
        }

        results
    }
}
```

### 8.3 Benchmarks

Target performance characteristics:

| Operation | Target Latency | Notes |
|-----------|---------------|-------|
| Sync evaluation (cached) | < 1ms | Cache hit for file/network |
| Sync evaluation (uncached) | < 5ms | All guards, no I/O |
| Async evaluation | < 20ms | With symlink resolution |
| Policy load | < 100ms | Initial load from YAML |
| Policy reload | < 50ms | Hot-reload swap |

## 9. Cryptographic Primitives

Hush includes crypto primitives from `cyntra-trust` for audit trails:

```rust
/// Re-exports from hush-trust
pub mod trust {
    // Signing
    pub use hush_trust::{Keypair, PublicKey, Signature};

    // Hashing
    pub use hush_trust::{Hash, sha256, sha256_hex, keccak256};

    // Canonical JSON (RFC 8785)
    pub use hush_trust::canonicalize_json;

    // Merkle trees
    pub use hush_trust::{MerkleTree, MerkleProof};
}

/// Sign a decision for audit trail
pub fn sign_decision(
    keypair: &Keypair,
    event: &Event,
    decision: &Decision,
) -> Signature {
    let value = serde_json::json!({
        "event_id": event.event_id,
        "event_type": event.event_type,
        "decision": decision,
        "timestamp": Utc::now().to_rfc3339(),
    });
    let canonical = trust::canonicalize_json(&value).unwrap();
    keypair.sign(canonical.as_bytes())
}
```

## 10. Module Structure

Proposed crate structure for hush:

```
hush/
  Cargo.toml
  src/
    lib.rs              # Public API exports
    engine.rs           # HushEngine trait and implementation
    event.rs            # Event types and data
    decision.rs         # Decision types
    policy.rs           # Policy schema and loading
    guards/
      mod.rs            # Guard trait and registry
      forbidden_path.rs
      egress_allowlist.rs
      mcp_tool.rs
      secret_leak.rs
      patch_integrity.rs
    cache.rs            # Evaluation cache
    error.rs            # Error types

hush-trust/
  Cargo.toml
  src/
    lib.rs
    signing.rs          # Ed25519
    hashing.rs          # SHA-256, Keccak-256
    canonical_json.rs   # RFC 8785
    merkle.rs           # Merkle trees
    error.rs
```

## References

- Source: `/Users/connor/Medica/glia-fab/crates/cyntra-trust/src/`
- Source: `/Users/connor/Medica/glia-fab/crates/aegis-daemon/src/guards/`
- Source: `/Users/connor/Medica/glia-fab/crates/aegis-daemon/src/policy.rs`
- Source: `/Users/connor/Medica/glia-fab/crates/aegis-daemon/src/config.rs`
- Source: `/Users/connor/Medica/glia-fab/.aegis/default-policy.yaml`
