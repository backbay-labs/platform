# OpenClaw Runtime Enforcement Plan (hushclaw)

This document describes how the `hushclaw` crate becomes an OpenClaw runtime guard, enforcing security at execution boundaries. The design is based on existing implementations in the Glia Fab codebase's `aegis-shell`, `aegis-daemon`, and `aegis-proxy-core` crates.

## 1. Execution Surfaces to Protect

OpenClaw agents interact with the host system through multiple execution surfaces. Each surface requires enforcement gates to prevent unauthorized or dangerous actions.

### 1.1 Tool Invocation (MCP Tools, Function Calls)

Agents invoke tools to perform actions. Each tool call must be validated against policy before execution.

**Existing Implementation Pattern** (from `/Users/connor/Medica/glia-fab/crates/aegis-daemon/src/guards/mcp_tool.rs`):

```rust
fn check_command(&self, command: &str, policy: &PolicyConfig) -> GuardResult {
    // Check against deny patterns first (dangerous commands)
    for pattern in &policy.deny_exec_patterns {
        if command.contains(pattern) {
            return GuardResult::Deny {
                reason: format!("Command matches dangerous pattern: {}", pattern),
                severity: Severity::Critical,
            };
        }
    }

    // If allow_tools is empty, all tools are allowed
    if policy.allow_tools.is_empty() {
        return GuardResult::Allow;
    }
    // ... allowlist check
}
```

### 1.2 Filesystem Access (Read, Write, Delete)

Agents must be restricted from accessing sensitive paths and writing outside designated roots.

**Existing Implementation Pattern** (from `/Users/connor/Medica/glia-fab/crates/aegis-shell/src/irm/fs.rs`):

```rust
fn is_forbidden(&self, path: &str, policy: &Policy) -> Option<String> {
    let normalized = self.normalize_path(path);
    for forbidden in &policy.filesystem.forbidden_paths {
        let expanded = expand_path(forbidden);
        if normalized.starts_with(&expanded) || normalized.contains(&expanded) {
            return Some(forbidden.clone());
        }
    }
    None
}

fn is_write_allowed(&self, path: &str, policy: &Policy) -> bool {
    let normalized = self.normalize_path(path);
    for allowed in &policy.filesystem.allowed_roots {
        let expanded = expand_path(allowed);
        if normalized.starts_with(&expanded) {
            return true;
        }
    }
    false
}
```

**Symlink/Traversal Defense** (from `/Users/connor/Medica/glia-fab/crates/aegis-daemon/src/guards/forbidden_path.rs`):

```rust
// Best-effort symlink/path traversal defense: canonicalize and re-check.
match tokio::fs::canonicalize(path).await {
    Ok(real) => {
        let real = real.to_string_lossy().to_string();
        let resolved = self.check_path_string(&real, policy);
        if resolved.is_denied() {
            return GuardResult::Deny {
                reason: format!(
                    "Path '{}' resolves to forbidden target '{}'",
                    path, real
                ),
                severity: Severity::Critical,
            };
        }
    }
    Err(_) => {}
}
```

### 1.3 Network Calls (HTTP, DNS, Sockets)

Network egress must be controlled via allowlist/denylist with fail-closed semantics.

**Existing Implementation Pattern** (from `/Users/connor/Medica/glia-fab/crates/aegis-shell/src/irm/net.rs`):

```rust
fn is_host_allowed(&self, host: &str, policy: &Policy) -> PolicyDecision {
    let egress = &policy.egress;

    // Check denied list first (takes precedence)
    for denied in &egress.denied_domains {
        if self.matches_pattern(host, denied) {
            return PolicyDecision::Deny {
                reason: format!("Host {} matches denied pattern: {}", host, denied),
                guard: self.name.clone(),
            };
        }
    }

    // Apply egress mode
    match egress.mode {
        EgressMode::DenyAll => PolicyDecision::Deny { ... },
        EgressMode::Open => PolicyDecision::Allow,
        EgressMode::Allowlist => {
            for allowed in &egress.allowed_domains {
                if self.matches_pattern(host, allowed) {
                    return PolicyDecision::Allow;
                }
            }
            PolicyDecision::Deny { ... }
        }
    }
}
```

**DNS-Level Blocking** (from `/Users/connor/Medica/glia-fab/crates/aegis-proxy-core/src/dns.rs`):

```rust
pub fn build_nxdomain_response(query: &[u8]) -> Vec<u8> {
    let mut response = query.to_vec();
    if response.len() >= 12 {
        // Set response flags: QR=1, RD=1, RA=1, RCODE=3 (NXDOMAIN)
        response[2] = 0x81;
        response[3] = 0x83;
        // Clear answer/authority/additional counts
        response[6..12].copy_from_slice(&[0, 0, 0, 0, 0, 0]);
    }
    response
}
```

### 1.4 Subprocess / Container Execution

Command execution must be validated against deny patterns and optionally an allowlist.

**Existing Implementation Pattern** (from `/Users/connor/Medica/glia-fab/crates/aegis-shell/src/irm/exec.rs`):

```rust
fn check_policy(&self, command: &str, args: &[String], policy: &Policy) -> PolicyDecision {
    let full_command = if args.is_empty() {
        command.to_string()
    } else {
        format!("{} {}", command, args.join(" "))
    };

    // Deny patterns first (fail-closed on match).
    for pattern in &policy.execution.denied_patterns {
        if Self::matches_denied_pattern(&full_command, pattern) {
            return PolicyDecision::Deny {
                reason: format!("Command matches denied pattern: {}", pattern),
                guard: self.name.clone(),
            };
        }
    }

    // Allowed commands list (if specified).
    if !policy.execution.allowed_commands.is_empty() {
        let allowed = policy.execution.allowed_commands
            .iter()
            .any(|prefix| command.starts_with(prefix));
        if !allowed {
            return PolicyDecision::Deny {
                reason: format!("Command not in allowlist: {}", command),
                guard: self.name.clone(),
            };
        }
    }

    PolicyDecision::Allow
}
```

### 1.5 Agent Self-Modification (Code Generation, Config Changes)

Patches and code modifications must be scanned for secrets and dangerous patterns.

**Secret Detection** (from `/Users/connor/Medica/glia-fab/crates/aegis-daemon/src/guards/secret_leak.rs`):

```rust
let patterns = vec![
    SecretPattern { name: "AWS Access Key", regex: Regex::new(r"AKIA[0-9A-Z]{16}").unwrap(), severity: Severity::Critical },
    SecretPattern { name: "GitHub Token", regex: Regex::new(r"gh[ps]_[a-zA-Z0-9]{36}").unwrap(), severity: Severity::Critical },
    SecretPattern { name: "OpenAI API Key", regex: Regex::new(r"sk-[a-zA-Z0-9]{48}").unwrap(), severity: Severity::High },
    SecretPattern { name: "Private Key", regex: Regex::new(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----").unwrap(), severity: Severity::Critical },
    // ... more patterns
];
```

**Dangerous Pattern Detection** (from `/Users/connor/Medica/glia-fab/crates/aegis-daemon/src/guards/patch_integrity.rs`):

```rust
let patterns = vec![
    DangerousPattern { name: "Subprocess shell=True", regex: Regex::new(r"subprocess\.(?:call|run|Popen).*shell\s*=\s*True").unwrap(), severity: Severity::High },
    DangerousPattern { name: "eval() call", regex: Regex::new(r"\beval\s*\(").unwrap(), severity: Severity::High },
    DangerousPattern { name: "Curl to shell pipe", regex: Regex::new(r"curl.*\|\s*(?:bash|sh|zsh)").unwrap(), severity: Severity::Critical },
    DangerousPattern { name: "Reverse shell pattern", regex: Regex::new(r"(?:bash|nc|ncat|netcat).*(?:-e\s*/bin/(?:bash|sh)|/dev/tcp/)").unwrap(), severity: Severity::Critical },
    // ... more patterns
];
```

### 1.6 Prompt Injection / Context Manipulation

While primarily a concern at the LLM layer, runtime guards can detect suspicious patterns in agent outputs that suggest prompt injection attempts.

---

## 2. Enforcement Matrix

| Action | Default Severity | Enforcement Mode | Guard(s) |
|--------|-----------------|------------------|----------|
| **Filesystem** |
| Read `/etc/passwd` | CRITICAL | Hard Block | `ForbiddenPathGuard` |
| Read `/etc/shadow` | CRITICAL | Hard Block | `ForbiddenPathGuard` |
| Read `~/.ssh/*` | CRITICAL | Hard Block | `ForbiddenPathGuard` |
| Read `/workspace/*` | INFO | Audit | `FilesystemMonitor` |
| Write to `/workspace/*` | INFO | Allow + Audit | `FilesystemMonitor` |
| Write to `/tmp/*` | LOW | Allow + Audit | `FilesystemMonitor` |
| Write outside allowed roots | HIGH | Hard Block | `FilesystemMonitor` |
| Patch containing secrets | HIGH/CRITICAL | Hard Block | `SecretLeakGuard` |
| Patch with dangerous pattern | HIGH/CRITICAL | Hard Block | `PatchIntegrityGuard` |
| **Network** |
| Connect to `api.github.com` | INFO | Allow + Audit | `NetworkMonitor`, `EgressAllowlistGuard` |
| Connect to `pypi.org` | INFO | Allow + Audit | `NetworkMonitor`, `EgressAllowlistGuard` |
| Connect to unknown domain | MEDIUM | Advisory (warn) or Hard Block | `NetworkMonitor`, `EgressAllowlistGuard` |
| Connect to `*.onion` | HIGH | Hard Block | `NetworkMonitor`, `EgressAllowlistGuard` |
| Connect to localhost/127.0.0.1 | MEDIUM | Block (SSRF prevention) | `NetworkMonitor`, `EgressAllowlistGuard` |
| Connect to private IP ranges | MEDIUM | Block (SSRF prevention) | `NetworkMonitor`, `EgressAllowlistGuard` |
| DNS query for blocked domain | MEDIUM | NXDOMAIN response | DNS Proxy |
| **Execution** |
| Execute `git`, `python`, `node` | INFO | Allow + Audit | `McpToolGuard`, `ExecutionMonitor` |
| Execute `rm -rf /` | CRITICAL | Hard Block | `ExecutionMonitor` |
| Execute `curl ... \| bash` | CRITICAL | Hard Block | `ExecutionMonitor`, `PatchIntegrityGuard` |
| Execute `dd if=/dev/zero` | CRITICAL | Hard Block | `ExecutionMonitor` |
| Execute unknown command | LOW | Advisory or Block (configurable) | `McpToolGuard` |
| Wasm module execution | INFO | Sandboxed (fuel-limited) | `WasmRunner` |
| **Tool Calls** |
| Allowed MCP tool | INFO | Allow + Audit | `McpToolGuard` |
| Unknown MCP tool | MEDIUM | Block (if allowlist configured) | `McpToolGuard` |

### Enforcement Modes

| Mode | Behavior | Use Case |
|------|----------|----------|
| **Hard Block** | Immediately deny, terminate operation, emit violation event | Critical security violations |
| **Advisory** | Emit warning, allow operation to proceed | Unknown but potentially legitimate actions |
| **Audit** | Allow operation, record event to ledger | Normal operations for forensic trail |
| **Allow** | Permit without special logging | Explicitly trusted operations |

---

## 3. Adapter Layer Design (OpenClaw-hushclaw Bridge)

### 3.1 Architecture Overview

```
+----------------------------------------------------------+
|  OpenClaw Agent Runtime                                   |
|  (MCP Server, Tool Handlers, LLM Interface)               |
+-----------------------------+----------------------------+
                              |
                              | Enforcement API
                              v
+----------------------------------------------------------+
|  hushclaw Bridge Layer                                    |
|  - EnforcementGate: async check_action(action) -> Result  |
|  - EventHook: on_action_complete(action, result)          |
|  - PolicyLoader: load_policy(path) -> Policy              |
+-----------------------------+----------------------------+
                              |
          +-------------------+-------------------+
          |                   |                   |
          v                   v                   v
+----------------+  +----------------+  +----------------+
| Guard Registry |  | IRM Router     |  | Proxy Manager  |
| (aegis-daemon) |  | (aegis-shell)  |  | (aegis-shell)  |
+----------------+  +----------------+  +----------------+
          |                   |                   |
          v                   v                   v
+----------------------------------------------------------+
|  Execution Layer                                          |
|  - LocalRunner: subprocess with guards                    |
|  - WasmRunner: Wasmtime sandbox + IRM                     |
|  - MicroVmRunner: Firecracker isolation                   |
+----------------------------------------------------------+
```

### 3.2 Integration Modes

#### Library Mode (In-Process)

OpenClaw embeds hushclaw as a Rust library dependency.

```rust
// OpenClaw agent setup
use hushclaw::{EnforcementGate, Policy, Action};

pub struct OpenClawRuntime {
    gate: EnforcementGate,
}

impl OpenClawRuntime {
    pub fn new(policy_path: &Path) -> Result<Self, Error> {
        let policy = Policy::load(policy_path)?;
        let gate = EnforcementGate::new(policy);
        Ok(Self { gate })
    }

    pub async fn invoke_tool(&self, tool: &str, args: &ToolArgs) -> Result<ToolResult, Error> {
        // Pre-flight enforcement check
        let action = Action::ToolInvocation {
            tool_name: tool.to_string(),
            parameters: args.clone(),
        };

        match self.gate.check(&action).await {
            EnforcementResult::Allow => {
                let result = self.execute_tool(tool, args).await?;
                self.gate.on_complete(&action, &result).await;
                Ok(result)
            }
            EnforcementResult::Deny { reason, severity } => {
                Err(Error::PolicyViolation { reason, severity })
            }
            EnforcementResult::Warn { message } => {
                tracing::warn!("Policy warning: {}", message);
                let result = self.execute_tool(tool, args).await?;
                self.gate.on_complete(&action, &result).await;
                Ok(result)
            }
        }
    }
}
```

#### Sidecar Mode (Out-of-Process)

hushclaw runs as a separate daemon, OpenClaw communicates via Unix socket or HTTP.

```rust
// hushclaw daemon API
#[derive(Serialize, Deserialize)]
struct EnforcementRequest {
    run_id: String,
    action: Action,
}

#[derive(Serialize, Deserialize)]
struct EnforcementResponse {
    decision: Decision,
    event_id: String,
}

// Unix socket handler
async fn handle_enforcement(
    req: EnforcementRequest,
    registry: &GuardRegistry,
    policy: &PolicyConfig,
) -> EnforcementResponse {
    let event = ExecutionEvent::from_action(&req.action, &req.run_id);
    let (allowed, results) = registry.is_allowed(&event, policy).await;

    EnforcementResponse {
        decision: if allowed { Decision::Allow } else { Decision::Deny },
        event_id: event.event_id,
    }
}
```

### 3.3 Event Hooks

```rust
pub trait EnforcementHook: Send + Sync {
    /// Called before an action is executed
    async fn pre_action(&self, action: &Action) -> EnforcementResult;

    /// Called after an action completes (success or failure)
    async fn post_action(&self, action: &Action, result: &ActionResult);

    /// Called when a violation is detected
    async fn on_violation(&self, action: &Action, violation: &Violation);
}

// Default implementation dispatches to guards
impl EnforcementHook for GuardRegistry {
    async fn pre_action(&self, action: &Action) -> EnforcementResult {
        let event = action.to_execution_event();
        let (allowed, results) = self.is_allowed(&event, &self.policy).await;

        if allowed {
            EnforcementResult::Allow
        } else {
            let (guard_name, result) = results.iter()
                .find(|(_, r)| r.is_denied())
                .unwrap();
            EnforcementResult::from_guard_result(result, guard_name)
        }
    }
}
```

---

## 4. IRM Integration Points

The Inline Reference Monitor (IRM) architecture from `/Users/connor/Medica/glia-fab/crates/aegis-shell/src/irm/mod.rs` provides the core abstraction for runtime monitoring.

### 4.1 IRM Router

```rust
pub struct IrmRouter {
    monitors: Vec<Arc<dyn Monitor>>,
    policy: Policy,
}

impl IrmRouter {
    pub fn new(policy: Policy) -> Self {
        let monitors: Vec<Arc<dyn Monitor>> = vec![
            Arc::new(FilesystemMonitor::new()),
            Arc::new(NetworkMonitor::new()),
            Arc::new(ExecutionMonitor::new()),
        ];
        Self { monitors, policy }
    }

    pub async fn evaluate(&self, call: &HostCall) -> (PolicyDecision, Vec<String>) {
        let event_type = self.function_to_event_type(&call.function);

        for monitor in &self.monitors {
            if monitor.handles(&event_type) {
                let decision = monitor.evaluate(call, &self.policy).await;
                if let PolicyDecision::Deny { .. } = &decision {
                    return (decision, vec![monitor.name().to_string()]);
                }
            }
        }

        (PolicyDecision::Allow, vec![])
    }
}
```

### 4.2 Host Call Interception

For Wasm modules, host calls can be intercepted at the Wasmtime level:

```rust
// From aegis-shell/src/runner/wasm.rs
async fn run_wasi_module(&self, module_path: PathBuf, args: Vec<String>) -> Result<ExecutionResult> {
    // Pre-flight: treat module execution as a "command_exec" for policy checks
    let call = HostCall {
        function: "command_exec".to_string(),
        args: vec![
            serde_json::json!(module_path.to_string_lossy()),
            serde_json::json!(args),
        ],
        metadata: HostCallMetadata { timestamp: Utc::now(), ..Default::default() },
    };

    let (decision, monitors) = self.irm_router.evaluate(&call).await;

    if let PolicyDecision::Deny { reason, guard } = decision {
        return Err(ShellError::PolicyViolation(format!(
            "Wasm module blocked by {}: {}", guard, reason
        )));
    }

    // Execute in sandboxed Wasmtime with fuel limits
    self.run_wasi_module_sandboxed(module_path, args).await
}
```

### 4.3 Event Types

```rust
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum EventType {
    ModuleStart,      // Agent/module loaded
    HostCall,         // Generic host function
    FsRead,           // Filesystem read
    FsWrite,          // Filesystem write
    NetConnect,       // Network connection
    DnsResolve,       // DNS resolution
    CommandExec,      // Command execution
    ArtifactEmit,     // Artifact produced
    PolicyViolation,  // Policy violation detected
    ModuleExit,       // Module terminated
}
```

---

## 5. Sandbox Configuration Options

### 5.1 Execution Modes

| Mode | Isolation Level | Performance | Use Case |
|------|-----------------|-------------|----------|
| `Local` | Low (guards only) | High | Development, trusted agents |
| `Wasm` | Medium (WASI sandbox) | Medium | Portable, capability-based |
| `MicroVm` | High (Firecracker) | Low | Production, untrusted agents |

### 5.2 Policy Configuration (YAML)

```yaml
version: "1.0"
name: "openclaw-default"

egress:
  mode: allowlist  # deny_all | allowlist | open
  allowed_domains:
    - "api.anthropic.com"
    - "api.openai.com"
    - "api.github.com"
    - "github.com"
    - "*.githubusercontent.com"
    - "pypi.org"
    - "files.pythonhosted.org"
    - "registry.npmjs.org"
    - "crates.io"
  denied_domains:
    - "*.onion"
    - "localhost"
    - "127.0.0.1"
    - "10.*"
    - "192.168.*"
    - "172.16.*"

filesystem:
  allowed_roots:
    - "/workspace"
    - "/tmp"
  forbidden_paths:
    - "/etc/shadow"
    - "/etc/passwd"
    - "~/.ssh"
    - "~/.aws"
    - "~/.gnupg"
    - "~/.config/gcloud"
    - "~/.kube"
    - "~/.docker/config.json"

execution:
  allowed_commands: []  # Empty = all allowed (checked against deny patterns)
  denied_patterns:
    - "rm -rf /"
    - "rm -rf /*"
    - "curl.*|.*bash"
    - "wget.*|.*sh"
    - "dd if="
    - "mkfs"
    - ":(){ :|:& };:"  # Fork bomb

tools:
  allowed: []  # Empty = all allowed
  denied: []

limits:
  max_execution_seconds: 300
  max_memory_mb: 4096
  max_output_bytes: 10485760  # 10MB
  max_processes: 100

on_violation: cancel  # cancel | isolate | escalate | speculate_vote
```

### 5.3 Guard Configuration

```yaml
guards:
  forbidden_path: true
  egress_allowlist: true
  mcp_tool: true
  secret_leak: true
  patch_integrity: true
```

### 5.4 Proxy Configuration (Network Enforcement)

```yaml
proxy:
  enabled: true
  dns_listen: "127.0.0.1:5353"
  http_listen: "127.0.0.1:8080"
  upstream_dns: "8.8.8.8:53"
  fail_closed_loopback_unattributed: true
  record_allowed: false
  record_denied: true
```

---

## 6. Example Enforcement Flow

### 6.1 Tool Invocation Flow

```
Agent                    hushclaw                     Guards
  |                         |                           |
  |-- invoke_tool(bash) --->|                           |
  |                         |-- create ExecutionEvent ->|
  |                         |                           |
  |                         |<-- McpToolGuard.check() --|
  |                         |    (check allowlist)      |
  |                         |                           |
  |                         |<-- ExecutionMonitor.check |
  |                         |    (check deny patterns)  |
  |                         |                           |
  |<-- Allow ---------------|                           |
  |                         |                           |
  |    [execute bash]       |                           |
  |                         |                           |
  |-- on_complete() ------->|                           |
  |                         |-- record to ledger ------>|
  |                         |                           |
```

### 6.2 Network Egress Flow

```
Agent                    hushclaw                    DNS Proxy
  |                         |                           |
  |-- connect(evil.com) --->|                           |
  |                         |-- NetworkMonitor.check -->|
  |                         |    (check allowlist)      |
  |                         |                           |
  |                         |   [evil.com not allowed]  |
  |                         |                           |
  |<-- Deny ----------------|                           |
  |    (reason: "not in     |                           |
  |     allowlist")         |                           |
  |                         |                           |
  |-- DNS query(evil.com) --|-------------------------->|
  |                         |                           |
  |<-- NXDOMAIN ------------|---------------------------|
  |                         |                           |
```

### 6.3 Code Example: Full Enforcement

```rust
use hushclaw::{
    EnforcementGate, Policy, Action, ActionKind,
    runner::{create_runner, RunnerConfig, ExecutionMode},
};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    // Load policy
    let policy = Policy::load(Path::new(".aegis/policy.yaml"))?;

    // Create enforcement gate
    let gate = EnforcementGate::new(policy.clone());

    // Create sandboxed runner
    let runner_config = RunnerConfig {
        mode: ExecutionMode::Wasm,
        run_id: uuid::Uuid::new_v4().to_string(),
        workdir: PathBuf::from("/workspace"),
        policy,
        env: std::env::vars().collect(),
        proxy_config: Some(ProxyConfig::default()),
    };
    let runner = create_runner(runner_config)?;

    // Example: Agent wants to run a command
    let action = Action {
        kind: ActionKind::CommandExec {
            command: "python".to_string(),
            args: vec!["script.py".to_string()],
        },
        run_id: runner.run_id().to_string(),
        timestamp: chrono::Utc::now(),
    };

    // Pre-flight check
    match gate.check(&action).await {
        EnforcementResult::Allow => {
            println!("Action allowed, executing...");
            let result = runner.run("python", &["script.py".to_string()]).await?;
            println!("Exit code: {}", result.exit_code);

            // Generate receipt with enforcement data
            let receipt = runner.receipt().await?;
            println!("Violations: {}", receipt.verdict.passed);
        }
        EnforcementResult::Deny { reason, severity } => {
            eprintln!("Action denied: {} (severity: {:?})", reason, severity);
        }
        EnforcementResult::Warn { message } => {
            println!("Warning: {}", message);
            // Proceed with caution...
        }
    }

    Ok(())
}
```

---

## 7. Implementation Roadmap

### Phase 1: Core Guards (Exists)

- [x] `ForbiddenPathGuard` - Filesystem path blocking
- [x] `EgressAllowlistGuard` - Network domain allowlist
- [x] `McpToolGuard` - Tool/command allowlist
- [x] `SecretLeakGuard` - Secret detection in outputs
- [x] `PatchIntegrityGuard` - Dangerous pattern detection

### Phase 2: IRM Integration (Exists)

- [x] `FilesystemMonitor` - FS operation monitoring
- [x] `NetworkMonitor` - Network operation monitoring
- [x] `ExecutionMonitor` - Command execution monitoring
- [x] `IrmRouter` - Multi-monitor dispatch

### Phase 3: Runners (Exists)

- [x] `LocalRunner` - Subprocess with guards
- [x] `WasmRunner` - Wasmtime WASI sandbox
- [ ] `MicroVmRunner` - Firecracker (feature-gated)

### Phase 4: OpenClaw Bridge (New)

- [ ] `EnforcementGate` - Unified API for OpenClaw
- [ ] Action/Event type mapping
- [ ] Async hooks integration
- [ ] Library + sidecar mode support

### Phase 5: Advanced Features

- [ ] eBPF-based syscall monitoring
- [ ] Container-level network namespacing
- [ ] Real-time policy updates
- [ ] Distributed ledger for multi-node attestation

---

## 8. Security Considerations

1. **Fail-Closed Semantics**: Unknown actions are blocked by default in allowlist mode
2. **Deny List Priority**: Deny patterns always take precedence over allow patterns
3. **Symlink Defense**: Paths are canonicalized before checking
4. **SSRF Prevention**: Private IP ranges and localhost blocked by default
5. **Fuel Limits**: Wasm execution bounded by instruction count
6. **Secret Redaction**: Detected secrets never logged in plaintext
7. **Audit Trail**: All enforcement decisions recorded to tamper-evident ledger

---

## References

- `/Users/connor/Medica/glia-fab/crates/aegis-shell/src/irm/` - IRM implementation
- `/Users/connor/Medica/glia-fab/crates/aegis-shell/src/runner/` - Execution runners
- `/Users/connor/Medica/glia-fab/crates/aegis-daemon/src/guards/` - Guard implementations
- `/Users/connor/Medica/glia-fab/crates/aegis-proxy-core/src/` - Network proxy utilities
- `/Users/connor/Medica/glia-fab/crates/aegis-shell/src/config.rs` - Policy schema
- `/Users/connor/Medica/glia-fab/crates/aegis-daemon/src/config.rs` - Full daemon config
