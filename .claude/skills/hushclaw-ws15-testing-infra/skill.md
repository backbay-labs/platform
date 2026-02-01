---
name: hushclaw-ws15-testing-infra
description: Add property-based testing, fuzzing targets, and doc-tests
---

# Workstream 15: Testing Infrastructure

Add advanced testing infrastructure: property-based tests, fuzzing, and doc-tests.

## Important: Existing Repository

**The hushclaw repo already exists at `../hushclaw`** (sibling directory to glia-fab).

## Priority

- Property-based tests: **P1**
- Fuzzing: **P2**
- Doc-tests: **P2**

## Current State

- 147 Rust unit tests passing
- 91 Python tests passing
- No property-based tests
- No fuzzing targets
- No doc-tests (0 doc-tests ran)

## Deliverables

### 1. Property-Based Tests (proptest)

**File:** `crates/hush-core/Cargo.toml` (additions)

```toml
[dev-dependencies]
proptest = "1.4"
```

**File:** `crates/hush-core/tests/proptest_crypto.rs`

```rust
use proptest::prelude::*;
use hush_core::{sha256, keccak256, Ed25519Keypair};

proptest! {
    #[test]
    fn sha256_deterministic(data in any::<Vec<u8>>()) {
        let h1 = sha256(&data);
        let h2 = sha256(&data);
        prop_assert_eq!(h1, h2);
    }

    #[test]
    fn sha256_length(data in any::<Vec<u8>>()) {
        let hash = sha256(&data);
        prop_assert_eq!(hash.len(), 32);
    }

    #[test]
    fn keccak256_deterministic(data in any::<Vec<u8>>()) {
        let h1 = keccak256(&data);
        let h2 = keccak256(&data);
        prop_assert_eq!(h1, h2);
    }

    #[test]
    fn sign_verify_roundtrip(message in any::<Vec<u8>>()) {
        let keypair = Ed25519Keypair::generate();
        let signature = keypair.sign(&message);
        prop_assert!(keypair.verify(&message, &signature).is_ok());
    }

    #[test]
    fn different_messages_different_signatures(
        msg1 in any::<Vec<u8>>(),
        msg2 in any::<Vec<u8>>().prop_filter("different", |m| !m.is_empty()),
    ) {
        prop_assume!(msg1 != msg2);
        let keypair = Ed25519Keypair::generate();
        let sig1 = keypair.sign(&msg1);
        let sig2 = keypair.sign(&msg2);
        prop_assert_ne!(sig1, sig2);
    }
}
```

**File:** `crates/hush-core/tests/proptest_merkle.rs`

```rust
use proptest::prelude::*;
use hush_core::merkle::{MerkleTree, hash_leaf};

proptest! {
    #[test]
    fn merkle_root_deterministic(leaves in prop::collection::vec(any::<Vec<u8>>(), 1..100)) {
        let hashes: Vec<_> = leaves.iter().map(|l| hash_leaf(l)).collect();
        let tree1 = MerkleTree::from_leaves(&hashes);
        let tree2 = MerkleTree::from_leaves(&hashes);
        prop_assert_eq!(tree1.root(), tree2.root());
    }

    #[test]
    fn merkle_proof_valid(
        leaves in prop::collection::vec(any::<Vec<u8>>(), 2..50),
        index_ratio in 0.0..1.0f64,
    ) {
        let hashes: Vec<_> = leaves.iter().map(|l| hash_leaf(l)).collect();
        let index = ((hashes.len() as f64) * index_ratio) as usize;
        let index = index.min(hashes.len() - 1);

        let tree = MerkleTree::from_leaves(&hashes);
        let proof = tree.generate_proof(index).unwrap();
        prop_assert!(proof.verify(tree.root()));
    }

    #[test]
    fn merkle_single_leaf(leaf in any::<Vec<u8>>()) {
        let hash = hash_leaf(&leaf);
        let tree = MerkleTree::from_leaves(&[hash]);
        prop_assert_eq!(tree.root(), hash);
    }
}
```

**File:** `crates/hushclaw/tests/proptest_guards.rs`

```rust
use proptest::prelude::*;
use hushclaw::guards::{ForbiddenPathGuard, SecretLeakGuard};

proptest! {
    #[test]
    fn forbidden_path_no_panic(path in ".*") {
        let guard = ForbiddenPathGuard::default();
        let _ = guard.check_path(&path);  // Should not panic
    }

    #[test]
    fn secret_leak_no_panic(content in ".*") {
        let guard = SecretLeakGuard::default();
        let _ = guard.check_content(&content);  // Should not panic
    }

    #[test]
    fn safe_paths_allowed(
        prefix in "[a-z]+",
        name in "[a-z0-9_]+",
        ext in "[a-z]{1,4}",
    ) {
        let path = format!("/tmp/{prefix}/{name}.{ext}");
        let guard = ForbiddenPathGuard::default();
        let result = guard.check_path(&path);
        // Should be allowed (no sensitive patterns)
        prop_assert!(result.is_ok() || result.unwrap_err().is_soft());
    }
}
```

### 2. Fuzzing Targets

**File:** `fuzz/Cargo.toml`

```toml
[package]
name = "hush-fuzz"
version = "0.0.0"
edition = "2021"
publish = false

[package.metadata]
cargo-fuzz = true

[dependencies]
libfuzzer-sys = "0.4"
hush-core = { path = "../crates/hush-core" }
hushclaw = { path = "../crates/hushclaw" }
arbitrary = { version = "1", features = ["derive"] }

[[bin]]
name = "fuzz_sha256"
path = "fuzz_targets/sha256.rs"
test = false
doc = false
bench = false

[[bin]]
name = "fuzz_merkle"
path = "fuzz_targets/merkle.rs"
test = false
doc = false
bench = false

[[bin]]
name = "fuzz_policy_parse"
path = "fuzz_targets/policy_parse.rs"
test = false
doc = false
bench = false
```

**File:** `fuzz/fuzz_targets/sha256.rs`

```rust
#![no_main]
use libfuzzer_sys::fuzz_target;
use hush_core::sha256;

fuzz_target!(|data: &[u8]| {
    let _ = sha256(data);
});
```

**File:** `fuzz/fuzz_targets/merkle.rs`

```rust
#![no_main]
use libfuzzer_sys::fuzz_target;
use hush_core::merkle::{MerkleTree, hash_leaf};
use arbitrary::Arbitrary;

#[derive(Arbitrary, Debug)]
struct MerkleInput {
    leaves: Vec<Vec<u8>>,
    proof_index: usize,
}

fuzz_target!(|input: MerkleInput| {
    if input.leaves.is_empty() || input.leaves.len() > 1000 {
        return;
    }

    let hashes: Vec<_> = input.leaves.iter().map(|l| hash_leaf(l)).collect();
    let tree = MerkleTree::from_leaves(&hashes);

    if input.proof_index < hashes.len() {
        if let Ok(proof) = tree.generate_proof(input.proof_index) {
            assert!(proof.verify(tree.root()));
        }
    }
});
```

**File:** `fuzz/fuzz_targets/policy_parse.rs`

```rust
#![no_main]
use libfuzzer_sys::fuzz_target;
use hushclaw::policy::Policy;

fuzz_target!(|data: &[u8]| {
    if let Ok(yaml) = std::str::from_utf8(data) {
        let _ = Policy::from_yaml(yaml);  // Should not panic
    }
});
```

### 3. Doc-Tests

**File:** `crates/hush-core/src/lib.rs` (additions)

```rust
//! # hush-core
//!
//! Cryptographic primitives for the hushclaw verification framework.
//!
//! ## Quick Start
//!
//! ```rust
//! use hush_core::{sha256, Ed25519Keypair};
//!
//! // Hash some data
//! let hash = sha256(b"hello world");
//! assert_eq!(hash.len(), 32);
//!
//! // Sign and verify
//! let keypair = Ed25519Keypair::generate();
//! let message = b"important message";
//! let signature = keypair.sign(message);
//! assert!(keypair.verify(message, &signature).is_ok());
//! ```

/// Compute SHA-256 hash of data.
///
/// # Examples
///
/// ```rust
/// use hush_core::sha256;
///
/// let hash = sha256(b"hello");
/// assert_eq!(hash.len(), 32);
/// ```
pub fn sha256(data: &[u8]) -> [u8; 32] {
    // ... implementation
}
```

**File:** `crates/hushclaw/src/guards/mod.rs` (additions)

```rust
//! Security guards for runtime policy enforcement.
//!
//! # Example
//!
//! ```rust
//! use hushclaw::guards::{ForbiddenPathGuard, GuardDecision};
//!
//! let guard = ForbiddenPathGuard::default();
//!
//! // Safe path - allowed
//! let result = guard.check_path("/tmp/myfile.txt");
//! assert!(matches!(result, Ok(GuardDecision::Allow)));
//!
//! // Sensitive path - denied
//! let result = guard.check_path("/home/user/.ssh/id_rsa");
//! assert!(matches!(result, Ok(GuardDecision::Deny { .. })));
//! ```
```

### 4. CI Integration

**File:** `.github/workflows/ci.yml` (additions)

```yaml
  proptest:
    name: Property Tests
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: dtolnay/rust-toolchain@stable
      - name: Run property tests
        run: cargo test --workspace -- --include-ignored proptest
        env:
          PROPTEST_CASES: 1000

  fuzz:
    name: Fuzz (Quick)
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: dtolnay/rust-toolchain@nightly
      - name: Install cargo-fuzz
        run: cargo install cargo-fuzz
      - name: Run fuzzers (30s each)
        run: |
          cd fuzz
          for target in sha256 merkle policy_parse; do
            cargo +nightly fuzz run $target -- -max_total_time=30
          done
```

## Required Workflow

1. **`/superpowers:writing-plans`** - Create detailed plan
2. **`/superpowers:subagent-driven-development`** - Execute with fast iteration
3. **`/superpowers:verification-before-completion`** - Verify tests pass

## Acceptance Criteria

- [ ] proptest added to hush-core, hushclaw
- [ ] 15+ property-based tests
- [ ] 3+ fuzz targets created
- [ ] Fuzzing runs without crashes (30s each)
- [ ] Doc-tests added to public APIs
- [ ] `cargo test --doc` runs 10+ doc-tests
- [ ] CI runs property tests
- [ ] CI runs quick fuzz check
