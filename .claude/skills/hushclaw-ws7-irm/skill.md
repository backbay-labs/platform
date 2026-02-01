---
name: hushclaw-ws7-irm
description: Implement Isolation Runtime Manager for filesystem/network/exec interception
---

# Workstream 7: Isolation Runtime Manager (IRM)

Implement the IRM for intercepting and controlling filesystem, network, and execution operations.

## Important: Existing Repository

**The hushclaw repo already exists at `../hushclaw`** (sibling directory to glia-fab).
IRM should be implemented in `../hushclaw/crates/hushclaw/src/irm/`.

## Objective

Port the IRM from aegis-shell to provide runtime isolation capabilities.

## Source Code to Port

From glia-fab:
- `/Users/connor/Medica/glia-fab/crates/aegis-shell/src/irm/mod.rs`
- `/Users/connor/Medica/glia-fab/crates/aegis-shell/src/irm/fs.rs`
- `/Users/connor/Medica/glia-fab/crates/aegis-shell/src/irm/net.rs`
- `/Users/connor/Medica/glia-fab/crates/aegis-shell/src/irm/exec.rs`

## Deliverables

### 1. IRM Module Structure

```
crates/hushclaw/src/irm/
├── mod.rs          # IRM trait and types
├── fs.rs           # Filesystem interception
├── net.rs          # Network interception
├── exec.rs         # Execution interception
└── sandbox.rs      # Sandbox orchestration
```

### 2. IRM Trait

**File:** `crates/hushclaw/src/irm/mod.rs`

```rust
use async_trait::async_trait;
use crate::error::Result;
use crate::policy::Policy;

/// Isolation Runtime Manager trait
#[async_trait]
pub trait IsolationManager: Send + Sync {
    /// Initialize isolation for a session
    async fn init(&self, policy: &Policy) -> Result<()>;

    /// Check if a filesystem operation is allowed
    async fn check_fs(&self, op: &FsOperation) -> Result<Decision>;

    /// Check if a network operation is allowed
    async fn check_net(&self, op: &NetOperation) -> Result<Decision>;

    /// Check if an execution is allowed
    async fn check_exec(&self, op: &ExecOperation) -> Result<Decision>;

    /// Cleanup isolation
    async fn cleanup(&self) -> Result<()>;
}

#[derive(Debug, Clone)]
pub enum FsOperation {
    Read { path: String },
    Write { path: String, content_hash: Option<String> },
    Delete { path: String },
    List { path: String },
}

#[derive(Debug, Clone)]
pub enum NetOperation {
    Connect { host: String, port: u16 },
    Dns { domain: String },
    Listen { port: u16 },
}

#[derive(Debug, Clone)]
pub enum ExecOperation {
    Spawn { command: String, args: Vec<String> },
    Signal { pid: u32, signal: i32 },
}

#[derive(Debug, Clone)]
pub enum Decision {
    Allow,
    Deny { reason: String },
    Audit { message: String },
}
```

### 3. Filesystem IRM

**File:** `crates/hushclaw/src/irm/fs.rs`

Features:
- Path canonicalization
- Symlink resolution and defense
- Chroot-like path restriction
- Read/write/delete interception
- Audit logging

### 4. Network IRM

**File:** `crates/hushclaw/src/irm/net.rs`

Features:
- DNS interception (integrate with hush-proxy)
- TCP/UDP connection control
- TLS SNI inspection
- Allowlist/denylist enforcement

### 5. Execution IRM

**File:** `crates/hushclaw/src/irm/exec.rs`

Features:
- Command allowlist/denylist
- Argument sanitization
- Environment variable filtering
- Resource limits (CPU, memory, time)

### 6. Sandbox Orchestration

**File:** `crates/hushclaw/src/irm/sandbox.rs`

```rust
pub struct Sandbox {
    policy: Policy,
    fs_irm: FsIrm,
    net_irm: NetIrm,
    exec_irm: ExecIrm,
}

impl Sandbox {
    pub fn new(policy: Policy) -> Self { ... }

    pub async fn run<F, T>(&self, f: F) -> Result<T>
    where
        F: FnOnce() -> T + Send,
    { ... }
}
```

## Required Workflow

Follow these superpowers skills in order:

1. **`/superpowers:writing-plans`** - Create detailed plan
2. **`/superpowers:test-driven-development`** - Write tests first
3. **`/superpowers:subagent-driven-development`** - Execute with fast iteration
4. **`/superpowers:verification-before-completion`** - Verify all tests pass

## Acceptance Criteria

- [ ] IRM trait defined with fs/net/exec operations
- [ ] Filesystem IRM blocks forbidden paths
- [ ] Network IRM enforces egress allowlist
- [ ] Execution IRM validates commands
- [ ] Sandbox orchestrates all IRMs
- [ ] Integration tests pass
- [ ] No breaking changes to existing guards
