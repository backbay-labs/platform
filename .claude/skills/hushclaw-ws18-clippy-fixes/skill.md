---
name: hushclaw-ws18-clippy-fixes
description: Fix all clippy warnings in the hushclaw workspace
---

# WS18: Clippy Fixes

Fix all clippy warnings in the hushclaw workspace.

## Priority: P1 (Quality)

## Working Directory
`/Users/connor/Medica/hushclaw`

## Branch
`hushclaw/ws18-clippy-fixes`

## Current Warnings

Run `cargo clippy --all-targets --all-features` to see:

### 1. `derivable_impls` - hushd/src/config.rs:43

**Issue:** Manual `Default` implementation can be derived.

**Current:**
```rust
impl Default for AuthConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            api_keys: Vec::new(),
        }
    }
}
```

**Fix:**
```rust
#[derive(Default)]
pub struct AuthConfig {
    pub enabled: bool,
    pub api_keys: Vec<ApiKeyConfig>,
}
```

### 2. `field_reassign_with_default` - hushd/src/config.rs:266

**Issue:** Field assignment outside of initializer.

**Current:**
```rust
let mut config = Config::default();
config.log_level = "trace".to_string();
```

**Fix:**
```rust
let config = Config {
    log_level: "trace".to_string(),
    ..Default::default()
};
```

### 3. `field_reassign_with_default` - hushd/tests/integration.rs:182

**Issue:** Same pattern in integration tests.

**Current:**
```rust
let mut config = hushd::config::Config::default();
config.log_level = "debug".to_string();
```

**Fix:**
```rust
let config = hushd::config::Config {
    log_level: "debug".to_string(),
    ..Default::default()
};
```

### 4. `type_complexity` - hushd/src/auth/middleware.rs (if present)

**Issue:** Complex return type should use type alias.

**Fix:** Create a type alias for the complex type. Run `cargo clippy` to identify exact location.

### 5. `should_implement_trait` - hushd/src/auth/types.rs (if present)

**Issue:** `from_str` method should implement `FromStr` trait.

**Note:** Run `cargo clippy --all-targets --all-features` first to get the exact current warnings.

**Current:**
```rust
impl Scope {
    pub fn from_str(s: &str) -> Option<Self> {
        // ...
    }
}
```

**Fix:**
```rust
impl std::str::FromStr for Scope {
    type Err = ();

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s {
            "check" => Ok(Scope::Check),
            "read" => Ok(Scope::Read),
            "admin" => Ok(Scope::Admin),
            "*" => Ok(Scope::All),
            _ => Err(()),
        }
    }
}
```

## Tasks

1. Read each file with warnings
2. Apply the fixes
3. Run `cargo clippy --all-targets --all-features` to verify no warnings
4. Run `cargo test --workspace` to ensure no regressions
5. Commit changes

## Required Workflow

Follow these superpowers skills in order:

1. **`/superpowers:writing-plans`** - Create detailed plan after running clippy
2. **`/superpowers:subagent-driven-development`** - Execute fixes with fast iteration + review stages
3. **`/superpowers:verification-before-completion`** - Verify clippy clean and tests pass

## Acceptance Criteria

- [ ] `cargo clippy --all-targets --all-features` produces zero warnings
- [ ] `cargo test --workspace` passes
- [ ] All changes follow existing code style
- [ ] Changes are minimal and focused

## Estimated Effort
30 minutes - 1 hour

## Dependencies
None - can run immediately

## Source References

- Existing crate code in `/Users/connor/Medica/hushclaw/crates/`
